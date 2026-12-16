// Small toolkit for building island worlds: merged static geometry, signed-distance shapes
// and marching-squares contours (flat ground tops with cliff walls for any 2D shape).
import * as THREE from 'three';
import { toon, LAYER_FX } from './render.js';
import { groundMaterial, glows } from './looks.js';

// ---------- signed distance helpers (negative = inside) ----------
// wobbly blob: radius varies with angle, like the classic island outline
export function sdBlob(cx, cz, r, seed, amp = 1) {
  const a = seed * 1.7, b = seed * 0.6;
  const rf = th => r * (1 + amp * (0.055 * Math.sin(3 * th + a) + 0.04 * Math.sin(5 * th + b) + 0.025 * Math.sin(8 * th + a * 2)));
  const f = (x, z) => { const dx = x - cx, dz = z - cz; return Math.hypot(dx, dz) - rf(Math.atan2(dz, dx)); };
  f.radiusAt = rf;
  return f;
}
export const sdBox = (cx, cz, hx, hz, round = 0) => (x, z) => {
  const qx = Math.abs(x - cx) - hx + round, qz = Math.abs(z - cz) - hz + round;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - round;
};
export const sdEllipse = (cx, cz, a, b) => (x, z) => {
  const dx = (x - cx) / a, dz = (z - cz) / b;
  return (Math.hypot(dx, dz) - 1) * Math.min(a, b);
};
export function sdCapsule(ax, az, bx, bz, r) {
  const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1;
  return (x, z) => {
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
    return Math.hypot(x - ax - vx * t, z - az - vz * t) - r;
  };
}
export const sdUnion = (...fs) => (x, z) => { let d = Infinity; for (const f of fs) d = Math.min(d, f(x, z)); return d; };

// push a point back inside a region (keeps it at least `m` from the edge)
export function projectInside(sd, p, m) {
  for (let k = 0; k < 4; k++) {
    const s = sd(p.x, p.z);
    if (s <= -m) return;
    const e = 0.05;
    let gx = sd(p.x + e, p.z) - sd(p.x - e, p.z), gz = sd(p.x, p.z + e) - sd(p.x, p.z - e);
    const gl = Math.hypot(gx, gz) || 1;
    gx /= gl; gz /= gl;
    p.x -= gx * (s + m + 1e-3); p.z -= gz * (s + m + 1e-3);
  }
}

// ---------- marching squares ----------
// Closed loops (arrays of THREE.Vector2 in x,z) of the sd = 0 line, interior always on the left.
export function contours(sd, x0, z0, x1, z1, step = 0.5) {
  const nx = Math.ceil((x1 - x0) / step) + 2, nz = Math.ceil((z1 - z0) / step) + 2;
  x0 -= step; z0 -= step;
  const W = nx + 1;
  const v = new Float32Array(W * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    let s = sd(x0 + i * step, z0 + j * step);
    if (i === 0 || j === 0 || i === nx || j === nz) s = Math.max(s, 0.01);
    if (Math.abs(s) < 1e-4) s = 1e-4;
    v[j * W + i] = s;
  }
  const pts = new Map(); // edge key -> point
  const pt = (key, ax, az, va, bx, bz, vb) => {
    if (!pts.has(key)) { const t = va / (va - vb); pts.set(key, new THREE.Vector2(ax + (bx - ax) * t, az + (bz - az) * t)); }
    return key;
  };
  const adj = new Map();
  const link = (a, b) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push(b); adj.get(b).push(a);
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const c0 = v[j * W + i], c1 = v[j * W + i + 1], c2 = v[(j + 1) * W + i + 1], c3 = v[(j + 1) * W + i];
    const idx = (c0 < 0 ? 1 : 0) | (c1 < 0 ? 2 : 0) | (c2 < 0 ? 4 : 0) | (c3 < 0 ? 8 : 0);
    if (idx === 0 || idx === 15) continue;
    const X = x0 + i * step, Z = z0 + j * step;
    const e = [];
    if ((c0 < 0) !== (c1 < 0)) e[0] = pt((j * W + i) * 2, X, Z, c0, X + step, Z, c1);
    if ((c1 < 0) !== (c2 < 0)) e[1] = pt((j * W + i + 1) * 2 + 1, X + step, Z, c1, X + step, Z + step, c2);
    if ((c3 < 0) !== (c2 < 0)) e[2] = pt(((j + 1) * W + i) * 2, X, Z + step, c3, X + step, Z + step, c2);
    if ((c0 < 0) !== (c3 < 0)) e[3] = pt((j * W + i) * 2 + 1, X, Z, c0, X, Z + step, c3);
    if (idx === 5 || idx === 10) {
      const centre = (c0 + c1 + c2 + c3) / 4 < 0;
      // join the inside corners through the centre when the centre is inside
      if ((idx === 5) === centre) { link(e[0], e[1]); link(e[2], e[3]); } else { link(e[3], e[0]); link(e[1], e[2]); }
    } else {
      const ks = e.filter(k => k !== undefined);
      link(ks[0], ks[1]);
    }
  }
  const loops = [];
  const used = new Set();
  for (const start of adj.keys()) {
    if (used.has(start)) continue;
    const loop = [];
    let prev = null, cur = start;
    while (cur !== undefined && !used.has(cur)) {
      used.add(cur);
      loop.push(pts.get(cur));
      const nb = adj.get(cur);
      const next = nb[0] !== prev && !used.has(nb[0]) ? nb[0] : nb[1] !== prev && !used.has(nb[1]) ? nb[1] : undefined;
      prev = cur; cur = next;
    }
    if (loop.length < 3) continue;
    // orient: interior on the left of the direction of travel
    const a = loop[0], b = loop[1];
    const mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2;
    const dx = b.x - a.x, dz = b.y - a.y, dl = Math.hypot(dx, dz) || 1;
    // left of (dx,dz) in the x/z plane viewed from above (+y) with z pointing down-screen is (dz,-dx)
    const lx = dz / dl, lz = -dx / dl;
    if (sd(mx + lx * 0.02, mz + lz * 0.02) > sd(mx - lx * 0.02, mz - lz * 0.02)) loop.reverse();
    if (Math.abs(THREE.ShapeUtils.area(loop)) < 0.3) continue;
    loops.push(loop);
  }
  return loops;
}

// group loops into outer shapes with holes
function shapesOf(loops) {
  const outers = [], holes = [];
  for (const l of loops) (THREE.ShapeUtils.area(l) < 0 ? outers : holes).push(l);
  const res = outers.map(o => ({ outer: o, holes: [] }));
  for (const h of holes) {
    const p = h[0];
    const owner = res.find(r => pointInPoly(p, r.outer));
    if (owner) owner.holes.push(h);
  }
  return res;
}
function pointInPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// flat top surface of a region at height y (non-indexed, normals up)
export function topGeometry(loops, y) {
  const pos = [];
  for (const s of shapesOf(loops)) {
    const all = s.outer.concat(...s.holes);
    const tris = THREE.ShapeUtils.triangulateShape(s.outer, s.holes);
    for (const t of tris) {
      const a = all[t[0]], b = all[t[1]], c = all[t[2]];
      // make it face up
      const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (cross > 0) pos.push(a.x, y, a.y, c.x, y, c.y, b.x, y, b.y);
      else pos.push(a.x, y, a.y, b.x, y, b.y, c.x, y, c.y);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const n = new Float32Array(pos.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return g;
}

// vertical walls along the loops from y0 (top) down to y1, smooth normals facing outwards.
// taper > 0 pulls the bottom edge inwards (rock undersides).
// strata { h, ledge, shades, wave }: the wall is cut into bands about h tall (layers of earth and rock), each a shade
// of the wall's colour (carried in the geometry's own colours) and stepping in or out by up to `ledge`; the lines
// between them rise and fall by `wave` as they run round the island (the bands draw from drng; rng is only ever
// asked for the jag, once a point, as it always was)
export function wallGeometry(loops, y0, y1, taper = 0, jag = 0, rng = Math.random, strata = null, drng = rng) {
  const pos = [], nor = [], col = [];
  const H = y0 - y1;
  // the bands, top down: [depth below y0, how far in, shade]
  const rows = [[0, 0, 1]];
  if (strata && H > strata.h * 1.4) {
    const n = Math.max(2, Math.round(H / strata.h));
    for (let k = 1; k < n; k++) rows.push([(H * (k + (drng() - 0.5) * 0.35)) / n, (drng() - 0.35) * strata.ledge, 1]);
    rows.forEach((r, k) => { r[2] = strata.shades[k % strata.shades.length] * (0.98 + drng() * 0.04); });
  }
  for (const l of loops) {
    const n = l.length;
    const nrm = [];
    for (let i = 0; i < n; i++) {
      const a = l[(i - 1 + n) % n], b = l[(i + 1) % n];
      // interior on the left: outward normal is the right side (-dz, dx) of travel
      let nx = -(b.y - a.y), nz = b.x - a.x;
      const len = Math.hypot(nx, nz) || 1;
      nrm.push([nx / len, nz / len]);
    }
    const jags = l.map(() => (jag ? (rng() - 0.5) * jag : 0));
    // ring k: every point of the loop at that band's depth, moved in along its normal
    const ph = drng() * 6.283, wave = strata?.wave ?? 0;
    const ring = (k) => {
      if (k === rows.length) return l.map((p, i) => [p.x - nrm[i][0] * (taper + jags[i]), y1, p.y - nrm[i][1] * (taper + jags[i])]);
      const [dep, inset] = rows[k];
      return l.map((p, i) => {
        const dd = k === 0 ? 0 : Math.min(H * 0.97, dep + Math.sin((i / n) * Math.PI * 2 * Math.max(2, Math.round(n / 14)) + ph + k * 1.7) * wave);
        const off = k === 0 ? 0 : (taper + jags[i] * 0.6) * (dd / H) + inset;
        return [p.x - nrm[i][0] * off, y0 - dd, p.y - nrm[i][1] * off];
      });
    };
    const ty = taper ? taper / H : 0; // tilt normals for tapered walls
    let top = ring(0);
    for (let k = 0; k < rows.length; k++) {
      const bot = ring(k + 1), sh = rows[k][2];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const A = top[i], B = top[j], C = bot[j], D = bot[i];
        const na = norm3(nrm[i][0], -ty, nrm[i][1]), nb = norm3(nrm[j][0], -ty, nrm[j][1]);
        pos.push(...A, ...D, ...B, ...B, ...D, ...C);
        nor.push(...na, ...na, ...nb, ...nb, ...na, ...nb);
        for (let v = 0; v < 6; v++) col.push(sh, sh, sh);
      }
      top = bot;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (rows.length > 1) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
const norm3 = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

// ---------- merged static geometry ----------
// Everything added is baked into a few vertex-coloured meshes, split into spatial tiles so the
// interaction ray and frustum culling only touch nearby triangles.
const glowPatch = sh => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.55;');
};
export class Batch {
  constructor(tile = 14) { this.tile = tile; this.parts = new Map(); this._m = new THREE.Matrix4(); this._c = new THREE.Color(); this._v = new THREE.Vector3(); }
  // kind: 'solid' (outlined, casts + receives shadows), 'ground' (outlined, receives only),
  //       'glow' (outlined, self-lit), 'fx' (no outline, receives shadows)
  // tint(p, n, c, box): paints each vertex its own shade (p, n: its place and normal once placed; c: the colour to
  // change, starting from `color`; box: the placed shape's bounds), for gradients such as moss on top or a dark foot
  add(geo, color, matrix = null, kind = 'solid', tint = null) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    // (a shape may bring shades of its own, in its colours: they multiply `color`)
    const own = g.attributes.color || null;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (matrix) g.applyMatrix4(matrix);
    g.computeBoundingBox();
    const c = g.boundingBox.getCenter(this._v);
    const key = `${kind}|${Math.floor(c.x / this.tile)},${Math.floor(c.z / this.tile)}`;
    if (!this.parts.has(key)) this.parts.set(key, { kind, list: [] });
    const base = this._c.set(color).clone();
    let cols = null;
    if (tint || own) {
      const pa = g.attributes.position, na = g.attributes.normal, p = new THREE.Vector3(), n = new THREE.Vector3(), cc = new THREE.Color();
      cols = new Float32Array(pa.count * 3);
      for (let i = 0; i < pa.count; i++) {
        cc.copy(base);
        if (own) { cc.r *= own.getX(i); cc.g *= own.getY(i); cc.b *= own.getZ(i); }
        if (tint) tint(p.fromBufferAttribute(pa, i), na ? n.fromBufferAttribute(na, i) : n.set(0, 1, 0), cc, g.boundingBox);
        cols[i * 3] = cc.r; cols[i * 3 + 1] = cc.g; cols[i * 3 + 2] = cc.b;
      }
    }
    this.parts.get(key).list.push({ g, color: base, cols });
    return this;
  }
  // a one-off shape (not from GEO): added, then freed
  own(geo, color, matrix = null, kind = 'solid', tint = null) {
    this.add(geo, color, matrix, kind, tint);
    geo.dispose();
    return this;
  }
  // convenience: transform from position / rotation / scale
  put(geo, color, x, y, z, { sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, kind = 'solid', tint = null } = {}) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    this._m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
    return this.add(geo, color, this._m, kind, tint);
  }
  // wear: the ground wears round a pedestal at the middle
  build(group, blockers, { wear = false } = {}) {
    const mats = {
      solid: toon(0xffffff, { vertexColors: true }),
      glow: toon(0xffffff, { vertexColors: true }),
      fx: toon(0xffffff, { vertexColors: true }),
    };
    mats.glow.onBeforeCompile = glowPatch;
    mats.glow.customProgramCacheKey = () => 'vx-glow';
    mats.ground = groundMaterial(toon(0xffffff, { vertexColors: true }), wear);
    const meshes = [];
    for (const { kind, list } of this.parts.values()) {
      let n = 0;
      for (const p of list) n += p.g.attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
      let o = 0;
      for (const p of list) {
        const pa = p.g.attributes.position.array, na = p.g.attributes.normal?.array;
        pos.set(pa, o * 3);
        if (na) nor.set(na, o * 3);
        const cnt = p.g.attributes.position.count;
        if (p.cols) col.set(p.cols, o * 3);
        else for (let i = 0; i < cnt; i++) { col[(o + i) * 3] = p.color.r; col[(o + i) * 3 + 1] = p.color.g; col[(o + i) * 3 + 2] = p.color.b; }
        o += cnt;
        p.g.dispose();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, mats[kind]);
      m.castShadow = kind === 'solid' || kind === 'glow';
      m.receiveShadow = true;
      if (kind === 'fx') m.layers.set(LAYER_FX);
      else blockers.push(m);
      if (kind === 'glow') glows(m);
      m.userData.static = true;
      group.add(m);
      meshes.push(m);
    }
    this.parts.clear();
    return meshes;
  }
}

// shared unit geometries for props (only their merged copies are disposed with the world group)
const cache = {};
const geo = (k, f) => cache[k] || (cache[k] = f(), cache[k].userData.shared = true, cache[k]);
export const GEO = {
  box: () => geo('box', () => new THREE.BoxGeometry(1, 1, 1)),
  blob: () => geo('blob', () => new THREE.IcosahedronGeometry(1, 1)),
  ico: () => geo('ico', () => new THREE.IcosahedronGeometry(1, 0)),
  // (its faces' normals lean towards its corners, so its edges round off without an ink line: softFacets)
  rock: () => geo('rock', () => softFacets(new THREE.DodecahedronGeometry(1, 0))),
  cyl: (n = 8) => geo('cyl' + n, () => new THREE.CylinderGeometry(1, 1, 1, n)),
  cone: (n = 7) => geo('cone' + n, () => new THREE.ConeGeometry(1, 1, n)),
  octa: () => geo('octa', () => new THREE.OctahedronGeometry(1, 0)),
  dome: () => geo('dome', () => new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)),
  // a low-poly dome for small things (heaps of snow, leaves, dollops): a fraction of dome's triangles
  mound: () => geo('mound', () => new THREE.SphereGeometry(1, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2)),
  // a cylinder that narrows to `top` of its radius (trunks, posts, chimneys); unit height, centred
  taper: (n = 8, top = 0.6) => geo(`taper${n}:${top}`, () => new THREE.CylinderGeometry(top, 1, 1, n)),
  // a unit box with its edges cut off by b (stone blocks, beams): the cut catches the light and the ink line
  bevel: (b = 0.08) => geo(`bevel${b}`, () => bevelBox(1, 1, 1, b)),
  // a lumpy ball (boulders, leafy crowns): one of a few fixed shapes, k picks which
  lump: (k = 0, detail = 1) => geo(`lump${k % 4}:${detail}`, () => lumpGeo(k % 4, detail)),
  // a five-sided, slightly leaning shard (ice, crystal): unit height, standing on its base
  // a smooth ball (smooth-shaded icosphere): detail 2 for things you walk up to, 1 for small or far ones
  ball: (detail = 2) => geo('ball' + detail, () => new THREE.IcosahedronGeometry(1, detail)),
  shard: () => geo('shard', () => { const g = new THREE.CylinderGeometry(0.34, 1, 1, 5).translate(0, 0.5, 0); const c = new THREE.ConeGeometry(0.34, 0.42, 5).translate(0, 1.21, 0); return mergeGeos([g, c]); }),
};

// a box of w × h × d with every edge cut off by b (a chamfer), flat-shaded
export function bevelBox(w, h, d, b) {
  const hx = w / 2, hy = h / 2, hz = d / 2, pos = [];
  const quad = (a, b2, c, e) => pos.push(...a, ...b2, ...c, ...a, ...c, ...e);
  const tri = (a, b2, c) => pos.push(...a, ...b2, ...c);
  // each axis: the two faces, pulled in by b; then the twelve edge strips and eight corner triangles
  const P = (sx, sy, sz, ax) => [sx * (hx - (ax === 0 ? 0 : b)), sy * (hy - (ax === 1 ? 0 : b)), sz * (hz - (ax === 2 ? 0 : b))];
  for (const s of [-1, 1]) {
    // x faces
    quad(P(s, -1, -s, 0), P(s, 1, -s, 0), P(s, 1, s, 0), P(s, -1, s, 0));
    // y faces
    quad(P(-s, s, -1, 1), P(-s, s, 1, 1), P(s, s, 1, 1), P(s, s, -1, 1));
    // z faces
    quad(P(-s, -1, s, 2), P(s, -1, s, 2), P(s, 1, s, 2), P(-s, 1, s, 2));
  }
  // edges along z (between x and y faces), along x (between y and z), along y (between x and z)
  for (const a of [-1, 1]) for (const c of [-1, 1]) {
    const f = a * c;
    const q = (p0, p1, p2, p3) => (f > 0 ? quad(p0, p1, p2, p3) : quad(p3, p2, p1, p0));
    q(P(a, c, -1, 0), P(a, c, -1, 1), P(a, c, 1, 1), P(a, c, 1, 0));
    q(P(-1, a, c, 1), P(-1, a, c, 2), P(1, a, c, 2), P(1, a, c, 1));
    q(P(a, -1, c, 2), P(a, -1, c, 0), P(a, 1, c, 0), P(a, 1, c, 2));
  }
  for (const a of [-1, 1]) for (const c of [-1, 1]) for (const e of [-1, 1]) {
    const p0 = P(a, c, e, 0), p1 = P(a, c, e, 1), p2 = P(a, c, e, 2);
    if (a * c * e > 0) tri(p0, p1, p2); else tri(p0, p2, p1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// an icosphere pushed in and out by a few fixed waves: lumpy, still round
function lumpGeo(k, detail, wave = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const r = lumpR(k, v.x, v.y, v.z, wave);
    p.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  g.computeVertexNormals();
  return g;
}

// several geometries as one (positions and normals only)
export function mergeGeos(list) {
  const parts = list.map(g => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3);
    if (!g.attributes.normal) g.computeVertexNormals();
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  for (const g of new Set([...list, ...parts])) g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// a small seeded random source for decoration (kept apart from a layout's own, so adding detail never moves the
// things the layout places)
export function seeded(n) {
  let a = (n * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// soft round sprite for particles: dotTexture() makes a fresh one (the caller disposes it),
// sharedDot() returns one cached copy that world.dispose() leaves alone
export function dotTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.9)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let dot = null;
export function sharedDot() {
  if (!dot) { dot = dotTexture(); dot.userData.shared = true; }
  return dot;
}

// Smooth shading for any shape: each corner's normal becomes the average of the faces that meet there, except across
// edges sharper than `crease` degrees, which stay crisp (a log's cut end, a cap's rim). Rounded things (leafy
// crowns, snow, bodies, mushroom caps) read as soft curves under the toon steps instead of facets. Returns a
// non-indexed geometry (the one given, or a non-indexed copy of an indexed one).
export function smoothNormals(geo, crease = 50) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pa = g.attributes.position, n = pa.count, cos = Math.cos((crease * Math.PI) / 180);
  const fn = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pa, i); b.fromBufferAttribute(pa, i + 1).sub(a); c.fromBufferAttribute(pa, i + 2).sub(a);
    b.cross(c); // (area-weighted)
    for (let k = 0; k < 3; k++) fn.set([b.x, b.y, b.z], (i + k) * 3);
  }
  const groups = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pa.getX(i) * 1e4)},${Math.round(pa.getY(i) * 1e4)},${Math.round(pa.getZ(i) * 1e4)}`;
    let l = groups.get(k);
    if (!l) groups.set(k, (l = []));
    l.push(i);
  }
  const unit = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = fn[i * 3], y = fn[i * 3 + 1], z = fn[i * 3 + 2], l = Math.hypot(x, y, z) || 1;
    unit[i * 3] = x / l; unit[i * 3 + 1] = y / l; unit[i * 3 + 2] = z / l;
  }
  const out = new Float32Array(n * 3);
  for (const list of groups.values()) for (const i of list) {
    let sx = 0, sy = 0, sz = 0;
    for (const j of list) {
      if (unit[i * 3] * unit[j * 3] + unit[i * 3 + 1] * unit[j * 3 + 1] + unit[i * 3 + 2] * unit[j * 3 + 2] < cos) continue;
      sx += fn[j * 3]; sy += fn[j * 3 + 1]; sz += fn[j * 3 + 2];
    }
    const l = Math.hypot(sx, sy, sz) || 1;
    out[i * 3] = sx / l; out[i * 3 + 1] = sy / l; out[i * 3 + 2] = sz / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}

// ---------- second pass helpers: shared models, part two ----------

// Triangles gathered for one shape, with normals and colours (shades that multiply the colour it's put in)
const triSet = () => ({ pos: [], nor: [], col: [] });
function triGeo(o) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3));
  return g;
}
const _q1 = new THREE.Vector3(), _q2 = new THREE.Vector3(), _q3 = new THREE.Vector3(), _q4 = new THREE.Vector3();
// a quad's normal (corners a, b, c, d in order round it), turned to the side `ref` lies on
function quadN(a, b, c, d, ref) {
  _q3.crossVectors(_q1.subVectors(c, a), _q2.subVectors(d, b));
  if (ref && _q3.dot(ref) < 0) _q3.negate();
  return _q3;
}
// A grid of points P[i][j] as triangles. N: each point's normal (null: smooth over the grid's own faces, on the side
// of R, each point's rough outward way); C: each point's colour [r, g, b]. Each quad faces the way its normals do.
function gridTris(o, P, R, C, N = null) {
  const ni = P.length, nj = P[0].length;
  if (!N) {
    N = P.map(r => r.map(() => new THREE.Vector3()));
    for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) {
      const n = quadN(P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1], R[i][j]);
      N[i][j].add(n); N[i + 1][j].add(n); N[i + 1][j + 1].add(n); N[i][j + 1].add(n);
    }
    for (const r of N) for (const n of r) n.normalize();
  }
  for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) {
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    _q4.copy(N[i][j]).add(N[i + 1][j + 1]);
    const order = quadN(P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1], null).dot(_q4) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const k of order) {
      const [a, b] = q[k];
      o.pos.push(P[a][b].x, P[a][b].y, P[a][b].z); o.nor.push(N[a][b].x, N[a][b].y, N[a][b].z); o.col.push(...C[a][b]);
    }
  }
}
// 0, b, the n - 1 steps between, 1 - b, 1: the rows of a block with a rounded rim b wide
const rimSteps = (n, b) => [0, b, ...Array.from({ length: n - 1 }, (_, k) => b + ((1 - 2 * b) * (k + 1)) / n), 1 - b, 1];
// A block laid on a surface like a pillow: surf(s, t) gives the surface's point and outward normal ({ p, n }); the
// block covers [s0, s1] × [t0, t1], stands `thick` proud of the surface and bulges `bulge` more in its middle, and its
// rim (bs, bt: the share of its width and height the rounding takes) rounds over and down to `dip` under the surface,
// so its edge sinks into the joint and no ink line is drawn round it. Smooth within; its rim takes the `edge` shade.
// paint(u, v, c) may change a point's colour (u, v from 0 to 1 across the block).
function pillowBlock(o, surf, s0, s1, t0, t1, { ns = 3, nt = 2, bs = 0.15, bt = 0.15, thick = 0.04, bulge = 0.02, dip = 0.015, shade = [1, 1, 1], edge = [0.8, 0.85, 0.94], paint = null } = {}) {
  const us = rimSteps(ns, bs), vs = rimSteps(nt, bt), P = [], R = [], C = [];
  for (let i = 0; i < us.length; i++) {
    const pr = [], rr = [], cr = [], u = us[i];
    for (let j = 0; j < vs.length; j++) {
      const v = vs[j], { p, n } = surf(s0 + (s1 - s0) * u, t0 + (t1 - t0) * v);
      const rim = i === 0 || j === 0 || i === us.length - 1 || j === vs.length - 1;
      const near = i === 1 || j === 1 || i === us.length - 2 || j === vs.length - 2;
      pr.push(p.addScaledVector(n, rim ? -dip : thick + bulge * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)));
      rr.push(n);
      const e = rim ? 1 : near ? 0.3 : 0;
      const c = shade.map((x, k) => x * (1 - e + e * edge[k]));
      cr.push(paint ? paint(u, v, c) : c);
    }
    P.push(pr); R.push(rr); C.push(cr);
  }
  gridTris(o, P, R, C);
}
// a plain sheet of a surface over [s0, s1] × [t0, t1] in ns × nt quads, its normals the surface's own; col(p, s, t)
// gives each point's colour; skip(p) leaves out a quad whose corners all lie where it says
function sheet(o, surf, s0, s1, t0, t1, ns, nt, col, skip = null) {
  const P = [], N = [], C = [];
  for (let i = 0; i <= ns; i++) {
    const pr = [], nr = [], cr = [];
    for (let j = 0; j <= nt; j++) {
      const s = s0 + ((s1 - s0) * i) / ns, t = t0 + ((t1 - t0) * j) / nt, { p, n } = surf(s, t);
      pr.push(p); nr.push(n); cr.push(col(p, s, t));
    }
    P.push(pr); N.push(nr); C.push(cr);
  }
  if (!skip) return gridTris(o, P, N, C, N);
  for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) {
    if (skip(P[i][j]) && skip(P[i + 1][j]) && skip(P[i + 1][j + 1]) && skip(P[i][j + 1])) continue;
    const sub = a => [[a[i][j], a[i][j + 1]], [a[i + 1][j], a[i + 1][j + 1]]];
    gridTris(o, sub(P), sub(N), sub(C), sub(N));
  }
}
const lerp3 = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);

// An igloo of snow blocks, as one shape in its own shades (they multiply the snow's colour), its tunnel facing +z and
// standing on y = 0: a dome R across and H high of courses of blocks, each block a pillow sinking into the joints
// at its rim, laid over the joints of the course below and fewer to a course towards the top, a round key block
// with a smoke hole, and an ice window over the tunnel. The tunnel is a vault of blocks in rings over the joints of
// the next, its mouth an arch of blocks; inside it goes dark, then the igloo's own doorway glows (`glow`: that
// doorway, for a glowing batch). Snow drifts up against its foot. k scales its blocks and tunnel; low: fewer, plainer
// blocks. Cached.
const _igloos = {};
export function iglooGeo({ R = 2, H = 1.6, k = 1, tunnel = 2.4, low = false } = {}) {
  const key = `${R}:${H}:${k}:${tunnel}:${low}`;
  if (_igloos[key]) return _igloos[key];
  const o = triSet(), og = triSet(), rnd = seeded(Math.round(R * 1000 + H * 100 + tunnel * 10 + k * 7));
  const JOINT = [0.64, 0.73, 0.87], BLUE = [0.876, 0.92, 0.973], EDGE = [0.76, 0.83, 0.94], DARK = [0.15, 0.17, 0.26], WARM = [0.42, 0.3, 0.24];
  const gap = 0.024 * k, thick = 0.045 * k, bulge = 0.03 * k, dip = 0.02 * k, rimW = 0.085 * k, len = 0.62 * k;
  // the tunnel's arch: half as wide as A, B high over its springing at y0 (both ends on the ground); its bore is the
  // same arch a wall's thickness in
  const A = 0.68 * k, B = 0.9 * k, y0 = 0.25 * k, wall = 0.22 * k, Ai = A - wall, Bi = B - wall, zM = tunnel;
  const ph0 = -Math.asin(y0 / B), ph0i = -Math.asin(y0 / Bi);
  const outer = ph => [A * Math.cos(ph), y0 + B * Math.sin(ph)];
  const inner = ph => { const q = ph0i + ((ph - ph0) * (Math.PI - 2 * ph0i)) / (Math.PI - 2 * ph0); return [Ai * Math.cos(q), y0 + Bi * Math.sin(q)]; };
  const boreW = y => (Math.abs(y - y0) < Bi ? Ai * Math.sqrt(1 - ((y - y0) / Bi) ** 2) : 0);
  const inBore = p => p.z > 0 && p.y > -0.01 && Math.abs(p.x) < boreW(p.y) - 0.02;
  const domeR = y => R * Math.sqrt(Math.max(0, 1 - (y / H) ** 2));

  // ---- the dome
  const dome = (th, u) => {
    const cu = Math.cos(u), su = Math.sin(u);
    return { p: new THREE.Vector3(R * cu * Math.sin(th), H * su, R * cu * Math.cos(th)), n: new THREE.Vector3((cu * Math.sin(th)) / R, su / H, (cu * Math.cos(th)) / R).normalize() };
  };
  const nC = low ? 5 : 6, uTop = 1.3, ns = low ? 2 : 3, nt = low ? 1 : 2;
  let windowDone = false;
  for (let c = 0; c < nC; c++) {
    const u0 = (c * uTop) / nC, u1 = ((c + 1) * uTop) / nC, um = (u0 + u1) / 2, ya = H * Math.sin(u0), yb = H * Math.sin(u1);
    const rho = R * Math.cos(um), speed = Math.hypot(R * Math.sin(um), H * Math.cos(um));
    const gu = gap / 2 / speed, gt = gap / 2 / rho, tall = (u1 - u0) * speed;
    // courses the bore runs through stop at it, a little wider than it
    let bw = 0;
    for (let y = ya; y <= yb + 1e-6; y += (yb - ya) / 4) bw = Math.max(bw, boreW(y));
    const thW = bw > 0 ? Math.asin(Math.min(0.95, (bw + 0.05 * k) / (R * Math.cos(u1)))) : 0;
    const span = Math.PI * 2 - 2 * thW, n = Math.max(thW ? 2 : 4, Math.round((span * rho) / len));
    const win = !windowDone && !thW && ya >= y0 + B * 0.97 && c < nC - 1;
    const a0 = thW ? thW : win ? -Math.PI / n : c * 0.37 + (c % 2) * (Math.PI / n);
    for (let i = 0; i < n; i++) {
      const t0 = a0 + (span * i) / n + gt, t1 = a0 + (span * (i + 1)) / n - gt, w = (t1 - t0) * rho;
      const f = rnd(), lo = 0.93 + 0.07 * (c / (nC - 1));
      const shade = lerp3([1, 1, 1], BLUE, f < 0.45 ? 0.15 + rnd() * 0.5 : rnd() * 0.12).map(x => x * lo * (0.97 + rnd() * 0.03));
      const opt = { ns, nt, bs: Math.min(0.3, rimW / w), bt: Math.min(0.3, rimW / tall), thick, bulge, dip, shade, edge: EDGE };
      if (win && i === 0) {
        // the ice window: clear blue ice, set a little in, with a pale streak of light across it and a frosty rim
        windowDone = true;
        Object.assign(opt, { ns: low ? 2 : 5, nt: low ? 1 : 3, thick: thick * 0.4, bulge: bulge * 0.4, shade: [0.6, 0.8, 0.95], edge: [1.05, 1.08, 1.04],
          paint: (u, v, c2) => { const g = Math.max(0, 1 - Math.abs(u * 0.9 + v * 0.7 - 0.85) / 0.22); return lerp3(c2, [0.92, 0.98, 1.02], g * 0.75); } });
      }
      pillowBlock(o, dome, t0, t1, u0 + gu, u1 - gu, opt);
    }
  }
  // the key block, round over the top, with its smoke hole a little to the back
  {
    const nth = low ? 10 : 16, vs = [0, 0.45, 0.75, 0.88, 1], P = [], Rr = [], C = [];
    for (let i = 0; i <= nth; i++) {
      const th = (i / nth) * Math.PI * 2, pr = [], rr = [], cr = [];
      for (let j = 0; j < vs.length; j++) {
        const v = vs[j], u = Math.PI / 2 - (Math.PI / 2 - uTop - gap / 2 / H) * v, { p, n } = dome(th, u);
        pr.push(p.addScaledVector(n, v === 1 ? -dip : thick + bulge * 1.4 * Math.cos(v * Math.PI / 2)));
        rr.push(n); cr.push(v === 1 ? EDGE : v > 0.8 ? lerp3([1, 1, 1], EDGE, 0.3) : [1, 1, 1]);
      }
      P.push(pr); Rr.push(rr); C.push(cr);
    }
    gridTris(o, P, Rr, C);
    const hz = -0.3 * k, hy = H * Math.sqrt(Math.max(0, 1 - (hz / R) ** 2)) + thick + bulge * 1.2, hr = 0.075 * k;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2;
      o.pos.push(0, hy + 0.005, hz, Math.cos(b) * hr, hy, hz + Math.sin(b) * hr, Math.cos(a) * hr, hy, hz + Math.sin(a) * hr);
      for (let m = 0; m < 3; m++) { o.nor.push(0, 1, 0); o.col.push(0.36, 0.42, 0.56); }
    }
  }
  // the dome's core, the colour of the joints, dark where the bore runs into it
  sheet(o, dome, 0, Math.PI * 2, 0, Math.PI / 2, low ? 28 : 48, low ? 7 : 10, p => (inBore(p) ? DARK : JOINT));

  // ---- the tunnel
  const vault = (ph, z) => { const [x, y] = outer(ph); return { p: new THREE.Vector3(x, y, z), n: new THREE.Vector3(Math.cos(ph) / A, Math.sin(ph) / B, 0).normalize() }; };
  const zJ = domeR(y0 + B) - 0.08 * k, zC = zJ - 0.3 * k, m = low ? 4 : 5, nr = Math.max(1, Math.round((zM - zJ) / (0.52 * k)));
  sheet(o, vault, ph0, Math.PI - ph0, zC, zM, low ? 10 : 18, 2, () => JOINT);
  for (let r = 0; r < nr; r++) {
    const z0 = zJ + ((zM - zJ) * r) / nr + gap / 2, z1 = zJ + ((zM - zJ) * (r + 1)) / nr - gap / 2;
    const cuts = [];
    for (let j = 0; j <= m; j++) cuts.push(Math.min(1, (j + (r % 2 ? -0.5 : 0)) / m));
    if (r % 2) cuts[0] = 0, cuts.push(1);
    for (let j = 0; j < cuts.length - 1; j++) {
      if (cuts[j + 1] <= cuts[j]) continue;
      const pa = ph0 + (Math.PI - 2 * ph0) * cuts[j], pb = ph0 + (Math.PI - 2 * ph0) * cuts[j + 1], pm = (pa + pb) / 2;
      const speed = Math.hypot(A * Math.sin(pm), B * Math.cos(pm)), g = gap / 2 / speed, w = (pb - pa) * speed;
      const shade = lerp3([1, 1, 1], BLUE, rnd() < 0.45 ? 0.2 + rnd() * 0.45 : rnd() * 0.12).map(x => x * 0.95);
      pillowBlock(o, vault, pa + (j ? g : 0), pb - (j < cuts.length - 2 ? g : 0), z0, z1,
        { ns: low ? 2 : 3, nt: low ? 1 : 2, bs: Math.min(0.3, rimW / w), bt: Math.min(0.3, rimW / (z1 - z0)), thick, bulge, dip, shade, edge: EDGE });
    }
  }
  // the mouth: an arch of blocks round the doorway, on the vault's end
  const mouth = (ph, t) => { const a = inner(ph), b = outer(ph); return { p: new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, zM), n: new THREE.Vector3(0, 0, 1) }; };
  sheet(o, mouth, ph0, Math.PI - ph0, 0, 1, low ? 10 : 18, 1, () => JOINT);
  const mv = low ? 5 : 7;
  for (let j = 0; j < mv; j++) {
    const pa = ph0 + ((Math.PI - 2 * ph0) * j) / mv, pb = ph0 + ((Math.PI - 2 * ph0) * (j + 1)) / mv, pm = (pa + pb) / 2;
    const speed = Math.hypot((A + Ai) / 2 * Math.sin(pm), (B + Bi) / 2 * Math.cos(pm)), g = gap / 2 / speed, w = (pb - pa) * speed;
    const shade = lerp3([1, 1, 1], BLUE, j % 2 ? 0.45 : 0.05);
    pillowBlock(o, mouth, pa + (j ? g : 0), pb - (j < mv - 1 ? g : 0), 0.04, 0.96,
      { ns: low ? 2 : 3, nt: low ? 1 : 2, bs: Math.min(0.3, rimW / w), bt: Math.min(0.3, rimW / wall), thick: thick * 1.2, bulge, dip, shade, edge: EDGE });
  }
  // inside the bore: darker the deeper, its floor too
  // (deeper in, the doorway's light falls on it warm)
  const zIn = zC - 0.1 * k, zD = Math.sqrt(Math.max(0, domeR(Bi * 0.5) ** 2)) + 0.05 * k;
  const inside = (c0, z) => { const t = Math.min(1, Math.max(0, (zM - z) / (zM - zD))); return t < 0.6 ? lerp3(c0, DARK, t / 0.6) : lerp3(DARK, WARM, (t - 0.6) / 0.4); };
  const bore = (ph, z) => { const [x, y] = inner(ph); return { p: new THREE.Vector3(x, y, z), n: new THREE.Vector3(-Math.cos(ph) / Ai, -Math.sin(ph) / Bi, 0).normalize() }; };
  sheet(o, bore, ph0, Math.PI - ph0, zIn, zM, low ? 10 : 18, 3, p => inside([0.24, 0.28, 0.42], p.z));
  const fw = inner(ph0)[0];
  sheet(o, (x, z) => ({ p: new THREE.Vector3(x, 0.012, z), n: new THREE.Vector3(0, 1, 0) }), -fw, fw, zIn, zM, 2, 3, p => inside([0.34, 0.39, 0.52], p.z));
  // the igloo's own doorway, lit from within, on the dome's core where the bore meets it
  {
    const dw = Ai * 0.72, dh = Bi * 0.88, P = [], N = [], C = [];
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (i / 10), pr = [], nr = [], cr = [];
      for (const t of [0, 0.3, 0.6, 0.82, 1]) {
        const x = Math.cos(a) * dw * t, y = 0.02 + Math.sin(a) * dh * t, zz = Math.sqrt(Math.max(0, domeR(y) ** 2 - x * x)) + 0.03;
        pr.push(new THREE.Vector3(x, y, zz)); nr.push(new THREE.Vector3(0, 0, 1)); cr.push(t < 0.5 ? [1, 0.93, 0.8] : t < 0.9 ? [0.94, 0.84, 0.68] : [0.62, 0.46, 0.34]);
      }
      P.push(pr); N.push(nr); C.push(cr);
    }
    gridTris(og, P, N, C, N);
  }

  // ---- snow drifted up against its foot, all round but the tunnel, rising and falling as it goes
  {
    const thV = Math.asin(Math.min(0.9, (A + 0.12 * k) / R)), nth = low ? 24 : 44, vs = low ? [0, 0.45, 1] : [0, 0.25, 0.55, 1], P = [], Rr = [], C = [];
    for (let i = 0; i <= nth; i++) {
      const th = thV + ((Math.PI * 2 - 2 * thV) * i) / nth, end = Math.min(1, Math.min(th - thV, Math.PI * 2 - thV - th) / 0.5);
      const fade = end * end * (3 - 2 * end);
      const hf = k * (0.3 + 0.1 * Math.sin(3 * th + 1) + 0.06 * Math.sin(7 * th + 2)) * fade + 0.02;
      const wf = k * (0.45 + 0.12 * Math.sin(2 * th + 0.5) + 0.07 * Math.sin(5 * th + 1.3)) * fade;
      const pr = [], rr = [], cr = [];
      for (const v of vs) {
        const y = hf * v, rr0 = domeR(y) + thick * 0.6 + wf * (1 - v) ** 2;
        pr.push(new THREE.Vector3(Math.sin(th) * rr0, y + (v === 0 ? -0.02 : 0), Math.cos(th) * rr0));
        rr.push(new THREE.Vector3(Math.sin(th), 1, Math.cos(th)));
        cr.push(lerp3([1, 1, 1], [0.9, 0.94, 1], v));
      }
      P.push(pr); Rr.push(rr); C.push(cr);
    }
    gridTris(o, P, Rr, C);
  }
  const body = triGeo(o), glow = triGeo(og);
  body.userData.shared = glow.userData.shared = true;
  return (_igloos[key] = { body, glow });
}

// A penguin, 0.78 tall standing on y = 0 and facing +z, as one shape in its own colours (put it in white): one soft
// body that runs up into its head over a slight neck, navy, darker at the foot and lighter on the crown; its front
// white from its feet up to a heart round its face (a thin skin following the body's own curve, its outline a
// smooth curve, so its edge is crisp and draws no ink); oval eyes in the heart's lobes with a glint, an orange beak,
// flippers held a little out, orange feet splayed, a little tail. low: coarser, no glints or tail. Cached.
const _penguins = {};
export function penguinGeo(low = false) {
  if (_penguins[low]) return _penguins[low];
  const NAVY = 0x2f3550, ORANGE = 0xffa94d, EYE = 0x1d1a2a, FZ = 0.9;
  // the body's outline (radius by height), smooth
  const curve = new THREE.SplineCurve([[0.001, 0.035], [0.1, 0.045], [0.168, 0.1], [0.2, 0.19], [0.205, 0.28], [0.19, 0.37], [0.16, 0.45], [0.142, 0.52], [0.14, 0.57], [0.144, 0.63], [0.132, 0.69], [0.1, 0.745], [0.05, 0.775], [0.001, 0.785]].map(([r, y]) => new THREE.Vector2(r, y)));
  const dense = curve.getSpacedPoints(160);
  const rAt = y => { for (let i = 1; i < dense.length; i++) if (dense[i].y >= y) { const a = dense[i - 1], b = dense[i]; return a.x + ((b.x - a.x) * (y - a.y)) / Math.max(1e-6, b.y - a.y); } return 0.001; };
  const surf = (th, y, off = 0) => {
    const e = 0.002, P = (t, h) => { const r = rAt(h); return new THREE.Vector3(r * Math.sin(t), h, FZ * r * Math.cos(t)); };
    const p = P(th, y), n = new THREE.Vector3().crossVectors(P(th, y + e).sub(P(th, y - e)), P(th + e, y).sub(P(th - e, y))).normalize();
    if (n.x * Math.sin(th) + n.z * Math.cos(th) < 0) n.negate();
    return { p: p.addScaledVector(n, off), n };
  };
  const body = new THREE.LatheGeometry(curve.getSpacedPoints(low ? 8 : 11), low ? 10 : 12).toNonIndexed();
  {
    const pa = body.attributes.position, na = body.attributes.normal, col = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i), f = 0.76 + 0.32 * Math.min(1, y / 0.6) + 0.14 * Math.max(0, na.getY(i)) * (y > 0.5 ? 1 : 0);
      col[i * 3] = f * 0.98; col[i * 3 + 1] = f; col[i * 3 + 2] = f * 1.04;
    }
    body.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  // the white front: its outline round (angle on the body, height), a smooth closed curve; filled as rings in from it
  // towards a middle, every point on the body's skin a few millimetres out
  const half = [[0, 0.065], [0.55, 0.08], [0.95, 0.15], [1.12, 0.27], [1.02, 0.39], [0.7, 0.48], [0.52, 0.545], [0.6, 0.605], [0.7, 0.66], [0.56, 0.712], [0.3, 0.722], [0.1, 0.69], [0, 0.675]];
  const ctrl = [...half, ...half.slice(1, -1).reverse().map(([t, y]) => [-t, y])].map(([t, y]) => new THREE.Vector3(t, y, 0));
  const rim = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal').getSpacedPoints(low ? 20 : 28).slice(0, -1);
  const front = { pos: [], nor: [], col: [] }, mid = [0, 0.36], rings = low ? [0, 0.55, 1] : [0, 0.45, 0.8, 1];
  {
    const P = [], N = [], C = [];
    for (let i = 0; i <= rim.length; i++) {
      const q = rim[i % rim.length], pr = [], nr = [], cr = [];
      for (const t of rings) {
        const { p, n } = surf(mid[0] + (q.x - mid[0]) * t, mid[1] + (q.y - mid[1]) * t, low ? 0.014 : 0.007);
        pr.push(p); nr.push(n);
        const y = p.y; cr.push(y < 0.2 ? [0.9, 0.93, 0.98].map(c => c + (1 - c) * (y / 0.2)) : [1, 1, 1]);
      }
      P.push(pr); N.push(nr); C.push(cr);
    }
    gridTris(front, P, N, C, N);
  }
  const frontGeo = triGeo(front);
  const M = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
  // a part set on the body's skin at (th, y), standing `off` out of it, turned to face out along it
  const onSkin = (th, y, off, sx, sy, sz, tilt = 0) => {
    const { p, n } = surf(th, y, off);
    return M(p.x, p.y, p.z, sx, sy, sz, -Math.asin(Math.max(-1, Math.min(1, n.y))) + tilt, Math.atan2(n.x, n.z));
  };
  const small = geo('ovoid', () => new THREE.SphereGeometry(1, 8, 5)), bead = GEO.bead();
  const parts = [
    [body, NAVY, M(0, 0, 0, 1, 1, FZ)],
    [frontGeo, 0xfafcff, new THREE.Matrix4()],
    // flippers, held a little out from the sides; feet splayed; the beak, pointing a little down
    [small, NAVY, M(-0.19, 0.31, -0.01, 0.034, 0.15, 0.075, 0, 0, -0.3)],
    [small, NAVY, M(0.19, 0.31, -0.01, 0.034, 0.15, 0.075, 0, 0, 0.3)],
    [small, ORANGE, M(-0.072, 0.02, 0.075, 0.055, 0.026, 0.088, 0, -0.32)],
    [small, ORANGE, M(0.072, 0.02, 0.075, 0.055, 0.026, 0.088, 0, 0.32)],
  ];
  { const { p } = surf(0, 0.612, 0); parts.push([GEO.softCone(low ? 6 : 9), ORANGE, M(p.x, p.y - 0.004, p.z + 0.03, 0.032, 0.085, 0.026, Math.PI / 2 + 0.22)]); }
  for (const e of [-1, 1]) {
    parts.push([bead, EYE, onSkin(e * 0.34, 0.654, 0.004, 0.021, 0.029, 0.012)]);
    if (!low) parts.push([bead, 0xffffff, onSkin(e * 0.34 + 0.07, 0.664, 0.014, 0.008, 0.008, 0.005)]);
  }
  if (!low) parts.push([GEO.softCone(6), NAVY, M(0, 0.075, -0.15, 0.05, 0.1, 0.025, -2.0)]);
  const g = mergeColored(parts);
  body.dispose(); frontGeo.dispose();
  g.userData.shared = true;
  return (_penguins[low] = g);
}

// A strap laid along a path (a scarf's tail, a belt, a strap): pts the path's points, outs the way out of whatever it
// lies on at each, w wide and th thick; band(i) gives segment i its colour [r, g, b] (each segment its own, so bands
// of colour stay crisp). Pushes triangles to o.
function strapTris(o, pts, outs, w, th, band) {
  const fr = pts.map((p, i) => {
    const t = (i < pts.length - 1 ? pts[i + 1].clone().sub(p) : p.clone().sub(pts[i - 1])).normalize();
    const n = outs[i].clone().addScaledVector(t, -outs[i].dot(t)).normalize(), b = new THREE.Vector3().crossVectors(t, n).normalize();
    return { p, n, b, t };
  });
  const corner = (f, sb, sn) => f.p.clone().addScaledVector(f.b, (sb * w) / 2).addScaledVector(f.n, (sn * th) / 2);
  for (let i = 0; i < fr.length - 1; i++) {
    const A = fr[i], B = fr[i + 1], c = band(i);
    for (const [sb0, sn0, sb1, sn1, nn] of [[-1, 1, 1, 1, 'n'], [1, -1, -1, -1, '-n'], [1, 1, 1, -1, 'b'], [-1, -1, -1, 1, '-b']]) {
      const P = [[corner(A, sb0, sn0), corner(A, sb1, sn1)], [corner(B, sb0, sn0), corner(B, sb1, sn1)]];
      const nrm = f => (nn === 'n' ? f.n : nn === '-n' ? f.n.clone().negate() : nn === 'b' ? f.b : f.b.clone().negate());
      const N = [[nrm(A), nrm(A)], [nrm(B), nrm(B)]];
      gridTris(o, P, N, [[c, c], [c, c]], N);
    }
  }
}

// A snowman, standing on y = 0 and facing +z, as one shape in its own colours (put it in white): three snowballs,
// squashed a little and sunk into each other, lumpy as packed snow, mottled a shade darker here and there and blue
// underneath; a skirt of snow at its foot with two spare snowballs by it. Coal eyes with a glint, a coal smile, a
// carrot nose with grooves round it, three coal buttons; stick arms with twig fingers, one raised in a wave; a red
// knitted scarf (ribbed) knotted at the side, its two tails striped and fringed; an upturned bucket for a hat, with
// a rolled rim, two pressed bands and its handle hanging behind. low: coarser, fewer bits. Cached.
const _snowmen = {};
export function snowmanGeo(low = false) {
  if (_snowmen[low]) return _snowmen[low];
  const RED = 0xd9443b, COAL = 0x2a2438, BARK = 0x6b4a36, CARROT = 0xff8a3d, TIN = 0x5c6a8a;
  const parts = [], made = [];
  const M = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
  const own = g => (made.push(g), g);
  // a snowball: a ball pushed in and out a little (packed snow), smooth, mottled, blue underneath
  const ball = (seed, detail) => {
    const g = new THREE.IcosahedronGeometry(1, low ? Math.min(2, detail) : detail), pa = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i).normalize();
      const r = 1 + 0.03 * wave3(v.x * 3, v.y * 3, v.z * 3, seed) + 0.014 * wave3(v.x * 7, v.y * 7, v.z * 7, seed + 5);
      pa.setXYZ(i, v.x * r, v.y * r, v.z * r);
    }
    const sg = smoothNormals(g, 80), na = sg.attributes.normal, qa = sg.attributes.position, col = new Float32Array(qa.count * 3);
    for (let i = 0; i < qa.count; i++) {
      const ny = na.getY(i), m = Math.min(1, Math.max(0, wave3(qa.getX(i) * 5, qa.getY(i) * 5, qa.getZ(i) * 5, seed + 9) * 1.6 - 0.2));
      let c = [1 - 0.11 * m, 1 - 0.08 * m, 1 - 0.03 * m];
      if (ny < 0.15) c = lerp3(c, [0.78, 0.86, 0.98], Math.min(1, (0.15 - ny) * 1.1));
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return own(sg);
  };
  const BALLS = [[0, 0.36, 0, 0.47, 0.41, 0.47], [0, 0.915, 0, 0.345, 0.31, 0.345], [0, 1.36, 0, 0.245, 0.232, 0.245]];
  BALLS.forEach(([x, y, z, a, b, c], k) => parts.push([ball(k * 3 + 1, k < 2 ? 3 : 2), 0xfafcff, M(x, y, z, a, b, c, 0, k * 1.3)]));
  // a point on ball k's skin, `sideways` across and `y` up, standing `off` out of it; and the way out there
  const skin = (k, sideways, y, off = 0) => {
    const [cx, cy, cz, a, b, c] = BALLS[k], u = sideways / a, w = (y - cy) / b, zz = Math.sqrt(Math.max(0, 1 - u * u - w * w));
    const n = new THREE.Vector3(u / a, w / b, zz / c).normalize();
    return { p: new THREE.Vector3(cx + sideways, y, cz + c * zz).addScaledVector(n, off), n };
  };
  const facing = (n, tilt = 0) => [-Math.asin(Math.max(-1, Math.min(1, n.y))) + tilt, Math.atan2(n.x, n.z)];
  // the skirt of snow at its foot, and two spare snowballs
  parts.push([snowMoundGeo(low), 0xf4f8ff, M(0, 0, 0, 0.58, 0.15, 0.55)]);
  if (!low) for (const [x, z, r] of [[0.58, 0.32, 0.085], [0.66, 0.12, 0.065]]) parts.push([ball(11, 1), 0xfafcff, M(x, r * 0.7, z, r, r * 0.9, r)]);
  // coal: eyes (with a glint), a smile, buttons
  const coal = GEO.rock();
  for (const e of [-1, 1]) {
    const { p, n } = skin(2, e * 0.088, 1.425, 0.004), [rx, ry] = facing(n);
    parts.push([coal, COAL, M(p.x, p.y, p.z, 0.042, 0.047, 0.024, rx, ry)]);
    if (!low) { const g2 = skin(2, e * 0.088 - 0.014, 1.44, 0.024); parts.push([GEO.bead(), 0xffffff, M(g2.p.x, g2.p.y, g2.p.z, 0.012, 0.012, 0.008)]); }
  }
  for (let k = 0; k < (low ? 5 : 7); k++) {
    const t = (k / ((low ? 5 : 7) - 1)) * 2 - 1, { p, n } = skin(2, t * 0.095, 1.285 + 0.035 * t * t, 0.002), [rx, ry] = facing(n);
    parts.push([coal, COAL, M(p.x, p.y, p.z, 0.018, 0.018, 0.013, rx, ry + k)]);
  }
  for (const y of [0.78, 0.93, 1.08]) { const { p, n } = skin(1, 0, y, 0.004), [rx, ry] = facing(n); parts.push([coal, COAL, M(p.x, p.y, p.z, 0.032, 0.032, 0.02, rx, ry + y * 5)]); }
  // the carrot: a cone with grooves round it, darker in them, pointing out and a little down
  {
    const L = 0.27, prof = [], grooves = [0.22, 0.42, 0.62, 0.8], rows = low ? 8 : 16;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows; let r = 0.05 * Math.pow(1 - t, 0.85);
      for (const g of grooves) r *= 1 - 0.18 * Math.max(0, 1 - Math.abs(t - g) / 0.05);
      prof.push(new THREE.Vector2(Math.max(0.0015, r), t * L));
    }
    const lg = new THREE.LatheGeometry(prof, low ? 6 : 9).toNonIndexed(), pa = lg.attributes.position, col = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) {
      const t = pa.getY(i) / L; let f = 1;
      for (const g of grooves) f -= 0.28 * Math.max(0, 1 - Math.abs(t - g) / 0.04);
      col[i * 3] = f; col[i * 3 + 1] = f * (0.92 + 0.08 * t); col[i * 3 + 2] = f;
    }
    lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    lg.deleteAttribute('uv');
    const { p } = skin(2, 0, 1.36, -0.03);
    parts.push([own(lg), CARROT, M(p.x, p.y, p.z, 1, 1, 1, Math.PI / 2 + 0.12, 0.1)]);
  }
  // stick arms: a stick from a to b, r thick at a, thinner towards b
  const stick = (a, b, r, top = 0.7) => {
    const d = b.clone().sub(a), len = d.length();
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(r, len, r));
    parts.push([GEO.taper(low ? 5 : 7, top), BARK, m]);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const [sh, el, ha, fingers] of [
    [V(0.26, 1.0, 0), V(0.5, 1.18, 0.05), V(0.6, 1.43, 0.08), [V(0.6, 1.58, 0.1), V(0.72, 1.53, 0.08), V(0.68, 1.4, 0.16)]],
    [V(-0.26, 0.97, 0), V(-0.53, 1.04, 0.06), V(-0.74, 0.97, 0.12), [V(-0.86, 1.04, 0.13), V(-0.85, 0.92, 0.16), V(-0.8, 1.0, 0.24)]],
  ]) {
    stick(sh, el, 0.04, 0.8); stick(el.clone().sub(sh).multiplyScalar(-0.06).add(el), ha, 0.034, 0.7);
    for (const f of fingers.slice(0, low ? 2 : 3)) stick(ha, f, 0.022, 0.55);
  }
  // the scarf: a ribbed ring round the neck, a knot at the side, two striped tails with a fringe
  {
    const ring = new THREE.TorusGeometry(0.2, 0.052, low ? 6 : 8, low ? 20 : 28).toNonIndexed(), pa = ring.attributes.position, col = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) { const a = Math.atan2(pa.getY(i), pa.getX(i)), f = 0.88 + 0.12 * Math.abs(Math.cos(a * 14)); col[i * 3] = f; col[i * 3 + 1] = f; col[i * 3 + 2] = f; }
    ring.setAttribute('color', new THREE.BufferAttribute(col, 3));
    ring.deleteAttribute('uv');
    parts.push([own(ring), RED, M(0, 1.165, 0.01, 1, 1, 0.82, Math.PI / 2, 0, 0.07)]);
    { const { p } = skin(1, 0.1, 1.12, 0.05); parts.push([GEO.ball(1), RED, M(p.x, p.y, p.z, 0.062, 0.056, 0.045)]); }
    const tails = triSet(), red = new THREE.Color(RED).toArray(), cream = new THREE.Color(0xf4e6d0).toArray(), band = i => (i === 2 || i === 4 ? cream : red);
    const fringe = [];
    for (const [x0, x1, y0, y1, w, lift] of [[0.07, 0.11, 1.1, 0.74, 0.11, 0.03], [0.14, 0.24, 1.09, 0.85, 0.095, 0.05]]) {
      const pts = [], outs = [];
      for (let i = 0; i <= 7; i++) {
        const t = i / 7, y = y0 + (y1 - y0) * t, x = x0 + (x1 - x0) * t, { p, n } = skin(1, x, y, lift);
        pts.push(p); outs.push(n);
      }
      strapTris(tails, pts, outs, w, 0.024, band);
      // the fringe: tassels hanging from the tail's end
      const end = pts[7], dir = pts[7].clone().sub(pts[6]).normalize(), b = new THREE.Vector3().crossVectors(dir, outs[7]).normalize();
      if (!low) for (let k = 0; k < 5; k++) fringe.push([end.clone().addScaledVector(b, (k / 4 - 0.5) * w * 0.85), dir, k % 2]);
    }
    const tg = own(triGeo(tails));
    parts.push([tg, 0xffffff, new THREE.Matrix4()]);
    for (const [p, dir, odd] of fringe) {
      const q = p.clone().addScaledVector(dir, 0.05), m = new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(0.011, 0.05, 0.011));
      parts.push([GEO.taper(4, 0.6), odd ? 0xf4e6d0 : RED, m]);
    }
  }
  // the bucket: upturned, its rolled rim round the head, two pressed bands, the base on top, its handle behind
  {
    const prof = [[0.205, 1.525], [0.226, 1.535], [0.228, 1.552], [0.212, 1.565], [0.205, 1.6], [0.198, 1.618], [0.204, 1.626], [0.196, 1.636], [0.186, 1.69], [0.18, 1.708], [0.186, 1.716], [0.178, 1.726], [0.17, 1.77], [0.172, 1.79], [0.16, 1.795], [0.001, 1.79]];
    const bg = smoothNormals(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y - 1.66)), low ? 10 : 18), 50);
    const pa = bg.attributes.position, na = bg.attributes.normal, col = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) { const f = 0.86 + 0.2 * Math.max(0, na.getY(i)) + 0.12 * ((pa.getY(i) + 0.14) / 0.27); col[i * 3] = f; col[i * 3 + 1] = f; col[i * 3 + 2] = f * 1.02; }
    bg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    bg.deleteAttribute('uv');
    const tilt = M(0, 1.66, -0.01, 1, 1, 1, -0.08, 0, 0.12);
    parts.push([own(bg), TIN, tilt]);
    if (!low) {
      const h = new THREE.TorusGeometry(0.215, 0.011, 5, 16, Math.PI); h.deleteAttribute('uv');
      parts.push([own(h), 0x4a5670, tilt.clone().multiply(M(0, -0.1, 0, 1, 1, 1, Math.PI / 2 + 0.9, 0, Math.PI))]);
    }
  }
  const g = mergeColored(parts);
  for (const m of made) m.dispose();
  g.userData.shared = true;
  return (_snowmen[low] = g);
}

// A clinker-built hull, bow towards +x, keel on y = 0: L long, B in beam, D deep, its sheer rising by `sheer` towards
// the ends; K strakes (planks running stern to bow), each flat across and smooth along its length, its lower edge
// lapped out (lap) over the one below; an inside skin, a rail capping the top, a flat stern board. N stations along
// it. plank(j, run, sg) gives a strake's colour [r, g, b] for each run between butt joints (every five stations,
// staggered strake to strake), paint(t, s, sg, c) may change a point's colour (t: stern -1 … bow 1, s: keel 0 … rail
// 1, sg: side), hole(i, j, sg) leaves a plank piece out and closes the planks round it with end grain (grain). Returns
// { geo, P, at, half, top, keel, plankAt }: P(t, s, sg, inner) a point of the skin, at(t, s, sg) its frame (p; n out of
// the skin; up along it towards the rail; along it towards the bow), plankAt(i, j, sg) a piece's colour.
export function lapHull({ L = 5, B = 1.8, D = 0.9, N = 16, K = 6, sheer = 0.3, lap = 0.03, plank = () => [1, 1, 1], paint = null, hole = null, inner = 0.6, grain = [0.6, 0.5, 0.4] } = {}) {
  const half = t => (t > 0 ? Math.pow(Math.max(0, 1 - Math.pow(t, 2.1)), 0.55) : 0.62 + 0.38 * (1 - t * t)) * B / 2;
  const top = t => D * (1 + sheer * t * t + (t > 0.4 ? 0.5 * sheer * (t - 0.4) : 0));
  const keel = t => (t > 0.55 ? D * 0.75 * Math.pow((t - 0.55) / 0.45, 1.6) : 0);
  const P = (t, s, sg, inn = false) => {
    const a = (s * Math.PI) / 2, y0 = keel(t);
    return new THREE.Vector3(t * L / 2 * (inn ? 0.985 : 1), y0 + (top(t) - y0) * (1 - Math.cos(a)) + (inn ? 0.05 * (1 - s) : 0), sg * half(t) * Math.pow(Math.sin(a), 0.75) * (inn ? 0.9 : 1));
  };
  const at = (t, s, sg) => {
    const p = P(t, s, sg), up = P(t, Math.min(1, s + 0.03), sg).sub(P(t, Math.max(0, s - 0.03), sg)).normalize();
    const along = P(Math.min(1, t + 0.03), s, sg).sub(P(Math.max(-1, t - 0.03), s, sg)).normalize();
    const n = new THREE.Vector3().crossVectors(along, up).multiplyScalar(sg).normalize();
    return { p, n, up, along };
  };
  const o = triSet(), st = i => -1 + (2 * i) / N, gone = (i, j, sg) => i >= 0 && i < N && j >= 0 && j < K && !!hole?.(i, j, sg);
  const plankAt = (i, j, sg) => plank(j, Math.floor((i + ((j * 3) % 5)) / 5), sg);
  const col = (t, s, sg, c) => (paint ? paint(t, s, sg, c.slice()) : c);
  const flat = (o, Pq, n, c) => { const Nq = [[n, n], [n, n]]; gridTris(o, Pq, Nq, [[c, c], [c, c]], Nq); };
  for (const sg of [-1, 1]) for (let j = 0; j < K; j++) {
    const s0 = j / K, s1 = (j + 1) / K, sm = (s0 + s1) / 2;
    const edge = (i, s, out) => { const t = st(i), p = P(t, s, sg); if (out) p.z += sg * lap * Math.min(1, half(t) / 0.35); return p; };
    const nrm = i => at(st(i), sm, sg).n;
    for (let i = 0; i < N; i++) {
      if (gone(i, j, sg)) continue;
      const c = plankAt(i, j, sg), t0 = st(i), t1 = st(i + 1);
      const Pq = [[edge(i, s0, j > 0), edge(i, s1, false)], [edge(i + 1, s0, j > 0), edge(i + 1, s1, false)]];
      const Nq = [[nrm(i), nrm(i)], [nrm(i + 1), nrm(i + 1)]];
      gridTris(o, Pq, Nq, [[col(t0, s0, sg, c), col(t0, s1, sg, c)], [col(t1, s0, sg, c), col(t1, s1, sg, c)]], Nq);
      // the inside skin, darker
      const Pi = [[P(t0, s0, sg, true), P(t0, s1, sg, true)], [P(t1, s0, sg, true), P(t1, s1, sg, true)]];
      const Ni = Nq.map(r => r.map(n => n.clone().negate())), ci = c.map(x => x * (j % 2 ? inner * 1.08 : inner));
      gridTris(o, Pi, Ni, [[ci, ci], [ci, ci]], Ni);
      // the lap's lower edge, a narrow strip facing down
      if (j > 0) {
        const Pl = [[P(t0, s0, sg), edge(i, s0, true)], [P(t1, s0, sg), edge(i + 1, s0, true)]];
        const dn = k => at(st(k), s0, sg).up.negate();
        const Nl = [[dn(i), dn(i)], [dn(i + 1), dn(i + 1)]], cl = k => col(st(k), s0, sg, c).map(x => x * 0.72);
        gridTris(o, Pl, Nl, [[cl(i), cl(i)], [cl(i + 1), cl(i + 1)]], Nl);
      }
      // end grain where the next piece is gone
      for (const [di, k] of [[-1, i], [1, i + 1]]) if (gone(i + di, j, sg)) {
        const n = at(st(k), sm, sg).along.multiplyScalar(di);
        flat(o, [[edge(k, s0, j > 0), edge(k, s1, false)], [P(st(k), s0, sg, true), P(st(k), s1, sg, true)]], n, grain);
      }
      for (const [dj, s] of [[-1, s0], [1, s1]]) if (gone(i, j + dj, sg)) {
        const n = at((t0 + t1) / 2, s, sg).up.multiplyScalar(dj);
        flat(o, [[dj < 0 ? edge(i, s, j > 0) : P(t0, s, sg), P(t0, s, sg, true)], [dj < 0 ? edge(i + 1, s, j > 0) : P(t1, s, sg), P(t1, s, sg, true)]], n, grain);
      }
    }
  }
  // the rail capping the top, the stern board inside and out
  const up = new THREE.Vector3(0, 1, 0), bk = new THREE.Vector3(-1, 0, 0), fw = new THREE.Vector3(1, 0, 0);
  for (const sg of [-1, 1]) for (let i = 0; i < N; i++) {
    const t0 = st(i), t1 = st(i + 1), c = plankAt(i, K, sg).map(x => x * 1.1);
    const Pr = [[P(t0, 1, sg, true), P(t0, 1, sg)], [P(t1, 1, sg, true), P(t1, 1, sg)]].map(r => r.map(p => p.add(new THREE.Vector3(0, 0.012, 0))));
    Pr[0][1].z += sg * 0.03; Pr[1][1].z += sg * 0.03;
    flat(o, Pr, up, c);
  }
  for (let j = 0; j < K; j++) {
    const s0 = j / K, s1 = (j + 1) / K, c = plankAt(0, j, 1).map(x => x * 0.82), ci = c.map(x => x * 0.72);
    flat(o, [[P(-1, s0, -1), P(-1, s1, -1)], [P(-1, s0, 1), P(-1, s1, 1)]], bk, c);
    flat(o, [[P(-1, s0, -1, true), P(-1, s1, -1, true)], [P(-1, s0, 1, true), P(-1, s1, 1, true)]], fw, ci);
  }
  return { geo: triGeo(o), P, at, half, top, keel, plankAt };
}

// a bar along a path (strapTris: w wide, th thick, outs the way its th side faces), one colour, closed at both ends
function barTris(o, pts, outs, w, th, c) {
  strapTris(o, pts, outs, w, th, () => c);
  for (const [k, sg] of [[0, -1], [pts.length - 1, 1]]) {
    const t = (k ? pts[k].clone().sub(pts[k - 1]) : pts[1].clone().sub(pts[0])).normalize();
    const n = outs[k].clone().addScaledVector(t, -outs[k].dot(t)).normalize(), b = new THREE.Vector3().crossVectors(t, n).normalize();
    const cr = (sb, sn) => pts[k].clone().addScaledVector(b, (sb * w) / 2).addScaledVector(n, (sn * th) / 2), N = t.multiplyScalar(sg);
    gridTris(o, [[cr(-1, -1), cr(-1, 1)], [cr(1, -1), cr(1, 1)]], [[N, N], [N, N]], [[c, c], [c, c]], [[N, N], [N, N]]);
  }
}
// one flat triangle facing away from `mid`
function triOut(o, a, b, c, mid, col) {
  const n = new THREE.Vector3().crossVectors(_q1.subVectors(b, a), _q2.subVectors(c, a)).normalize();
  if (n.dot(_q1.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(mid)) < 0) { n.negate(); [b, c] = [c, b]; }
  for (const p of [a, b, c]) { o.pos.push(p.x, p.y, p.z); o.nor.push(n.x, n.y, n.z); o.col.push(...col); }
}
// a splinter: a point (tip) drawn out of a base (a ring of points), cols[k] the face over base edge k
function spikeTris(o, base, tip, cols) {
  const mid = base.reduce((a, p) => a.add(p), new THREE.Vector3()).add(tip).multiplyScalar(1 / (base.length + 1));
  base.forEach((a, k) => triOut(o, a, base[(k + 1) % base.length], tip, mid, cols[k % cols.length]));
}
// A pole snapped off: n sides, h tall from y = 0, r0 at its foot and r1 at the break, smooth round; its top broken in
// a jagged rim of splinters up to jag deep and a torn face of fresh wood (fresh) inside it. d: its random source.
function snappedPole(o, n, h, r0, r1, jag, bark, fresh, d) {
  const rim = [], ys = [];
  for (let k = 0; k < n; k++) ys.push(h - jag * (k % 2 ? 0.45 + 0.55 * d() : 0.25 * d()));
  ys[Math.floor(d() * n)] = h + jag * 0.35; // one long splinter
  for (let k = 0; k <= n; k++) {
    const a = ((k % n) / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), y = ys[k % n], r = r0 + (r1 - r0) * (y / h);
    rim.push([new THREE.Vector3(c * r0, 0, s * r0), new THREE.Vector3(c * r * 0.97, y, s * r * 0.97)]);
  }
  const N = rim.map(([p]) => [p.clone().setY(0).normalize(), p.clone().setY(0).normalize()]);
  gridTris(o, rim, N, rim.map(() => [bark, bark.map(x => x * 1.06)]), N);
  const mid = new THREE.Vector3(0, h - jag * 0.6, 0), below = new THREE.Vector3(0, h - jag * 2, 0);
  for (let k = 0; k < n; k++) triOut(o, rim[k][1], rim[k + 1][1], mid, below, k % 2 ? fresh : fresh.map(x => x * 0.86));
}

// A ragged sheet of cloth hanging from its top edge (w across along x, h down), bellying out (+z) a little, its foot
// torn to uneven lengths and holes torn in it, darker and stained towards the foot; both sides. d: its random source.
export function raggedCloth(w, h, { belly = 0.15, nx = 8, ny = 5, holes = 2, d = Math.random } = {}) {
  const foot = [];
  for (let i = 0; i <= nx; i++) foot.push(1 - 0.06 - d() * 0.22 - (i > 0 && i < nx && d() < 0.25 ? 0.3 : 0));
  const gone = new Set();
  for (let k = 0; k < holes; k++) gone.add(`${1 + Math.floor(d() * (nx - 2))},${1 + Math.floor(d() * (ny - 2))}`);
  const at = (i, j) => { const u = i / nx, v = (j / ny) * foot[i]; return new THREE.Vector3((u - 0.5) * w, -v * h, belly * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.2)) + 0.03 * Math.sin(u * 9 + v * 4)); };
  const o = triSet();
  const P = [], C = [];
  for (let i = 0; i <= nx; i++) { const pr = [], cr = []; for (let j = 0; j <= ny; j++) { pr.push(at(i, j)); const k = 1 - 0.2 * (j / ny) * foot[i] - (j > 1 && (i + j) % 3 === 0 ? 0.05 : 0); cr.push([k, k * 0.98, k * 0.93]); } P.push(pr); C.push(cr); }
  // normals over the grid, both ways
  const R = P.map(r => r.map(() => new THREE.Vector3(0, 0, 1)));
  for (const flip of [false, true]) {
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      if (gone.has(`${i},${j}`)) continue;
      const sub = a => [[a[i][j], a[i][j + 1]], [a[i + 1][j], a[i + 1][j + 1]]];
      const Rr = sub(R).map(r => r.map(n => (flip ? n.clone().negate() : n)));
      gridTris(o, sub(P), Rr, sub(C));
    }
  }
  return triGeo(o);
}

// A wrecked sailing boat, bow towards +x, keel on y = 0, as two shapes in their own colours (put them in white):
// body (solid) and bits (no ink). A clinker hull of weathered timber, warm grey-brown plank by plank, some silvered,
// green and darker with weed below an old waterline; its upper side (-z) stove in amidships, each strake broken off
// over its own stretch with splintered ends pushed inwards, the ribs running unbroken across the hole; ribs inside,
// two thwarts, a keel running up into the stem, a sternpost with the rudder hanging askew. The mast snapped off above
// its yard, splintered; the yard hanging askew from it with a tattered sail (a ragged foot, holes torn in it), slack
// ropes. Barnacles in clusters and strands of weed along the waterline (bits). down: the way down in the boat's own
// frame (the sail and ropes hang that way). Cached.
const _wrecks = {};
export function shipwreckGeo(L = 5.2, low = false, down = new THREE.Vector3(0, -1, 0)) {
  const g = down.clone().normalize(), key = `${L}:${low}:${g.toArray().map(v => v.toFixed(2))}`;
  if (_wrecks[key]) return _wrecks[key];
  const lin = h => new THREE.Color(h).toArray(), d = seeded(53);
  const TIMBER = [0x907a5e, 0x9b8465, 0x836d53, 0xa49276, 0x8c7458].map(lin), SILVER = lin(0xb4a68c), WEED = lin(0x4e6038);
  const GRAIN = lin(0xb59a7a), RIB = lin(0x6a5442), DARK = lin(0x5a4636), BARK = lin(0x8a7560), FRESH = lin(0xd6b88e);
  const B = L * 0.36, D = L * 0.17, N = low ? 12 : 18, K = low ? 5 : 6;
  // the hole: on the upper side (-z), aft of the mast, each strake broken over its own stretch of pieces
  const span = low ? { 1: [4, 4], 2: [3, 5], 3: [4, 5] } : { 1: [6, 7], 2: [5, 8], 3: [5, 9], 4: [6, 8] };
  const hole = (i, j, sg) => sg < 0 && !!span[j] && i >= span[j][0] && i <= span[j][1];
  const wl = (t, sg) => 0.36 + 0.05 * Math.sin(t * 5 + sg);
  const paint = (t, s, sg, c) => {
    const w = wl(t, sg);
    if (s < w) { const k = Math.min(1, ((w - s) / w) * 1.3); c = lerp3(c, WEED, 0.3 + 0.4 * k).map(x => x * (1 - 0.18 * k)); }
    else if (s < w + 0.14) c = c.map(x => x * 1.08);
    if (s > 0.8) c = lerp3(c, SILVER, 0.25);
    return c;
  };
  const H = lapHull({ L, B, D, N, K, sheer: 0.3, lap: 0.03, hole, paint, inner: 0.62, grain: GRAIN, plank: (j, run, sg) => TIMBER[(j * 7 + run * 3 + (sg > 0 ? 2 : 0)) % TIMBER.length] });
  const o = triSet(), st = i => -1 + (2 * i) / N;
  // splinters: each broken plank end drawn out into two jagged points, pushed in
  for (const [j, [a, b]] of Object.entries(span).map(([j, v]) => [+j, v])) {
    const s0 = j / K, s1 = (j + 1) / K, sm = (s0 + s1) / 2;
    for (const [k, dir] of [[a, 1], [b + 1, -1]]) {
      const t = st(k), c = H.plankAt(k - (dir > 0 ? 1 : 0), j, -1);
      for (const [sa, sb] of [[s0, sm], [sm, s1]]) {
        const len = (0.35 + 0.6 * d()) * (2 / N), tip = H.P(t + dir * len, (sa + sb) / 2 + (d() - 0.5) * 0.04, -1);
        tip.addScaledVector(H.at(t, sm, -1).n, -(0.03 + 0.09 * d()));
        spikeTris(o, [H.P(t, sa, -1), H.P(t, sb, -1), H.P(t, sb, -1, true), H.P(t, sa, -1, true)], tip, [c, GRAIN, c.map(x => x * 0.62), GRAIN]);
      }
    }
  }
  // ribs: every other station, keel to rail on both sides, standing on the inside skin
  const ns = low ? 4 : 6;
  for (let i = 2; i <= N - 2; i += low ? 3 : 2) {
    const t = st(i), pts = [], outs = [];
    for (const sg of [-1, 1]) for (let k = sg < 0 ? 0 : 1; k <= ns; k++) {
      const s = sg < 0 ? 1 - k / ns : k / ns, inn = H.at(t, s, sg).n.negate();
      pts.push(H.P(t, s, sg, true).addScaledVector(inn, 0.03).add(new THREE.Vector3(0, s === 1 ? 0.02 : 0, 0))); outs.push(inn);
    }
    barTris(o, pts, outs, 0.08, 0.06, RIB);
  }
  // two thwarts across, the keel running up into the stem, the sternpost
  const Y = new THREE.Vector3(0, 1, 0);
  for (const t of [-0.55, 0.3]) { const y = H.top(t) - 0.16, z = H.half(t) * 0.84; barTris(o, [new THREE.Vector3((t * L) / 2, y, -z), new THREE.Vector3((t * L) / 2, y, z)], [Y, Y], 0.24, 0.06, TIMBER[3].map(x => x * 0.9)); }
  const kp = [];
  for (let k = 0; k <= 12; k++) { const t = -1.01 + (2.01 * k) / 12; kp.push(new THREE.Vector3((t * L) / 2, H.keel(t), 0)); }
  kp.push(new THREE.Vector3(L / 2, H.top(1) + 0.14, 0));
  const kout = kp.map((p, k) => { const T = kp[Math.min(k + 1, kp.length - 1)].clone().sub(kp[Math.max(k - 1, 0)]).normalize(); return new THREE.Vector3(T.y, -T.x, 0); });
  barTris(o, kp.map((p, k) => p.clone().addScaledVector(kout[k], 0.04)), kout, 0.11, 0.1, DARK);
  const X = new THREE.Vector3(-1, 0, 0);
  barTris(o, [new THREE.Vector3(-L / 2 - 0.04, -0.04, 0), new THREE.Vector3(-L / 2 - 0.04, H.top(-1) + 0.1, 0)], [X, X], 0.1, 0.08, DARK);
  const parts = [[triGeo(o), 0xffffff, new THREE.Matrix4()], [H.geo, 0xffffff, new THREE.Matrix4()]];
  const m = (x, y, z, q, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  const e = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
  // the rudder, swung over and hanging from the sternpost, its tiller gone
  const rq = e(0.08, 0.7, 0), rc = new THREE.Vector3(-0.27, 0, 0).applyQuaternion(rq);
  parts.push([GEO.bevel(0.06), 0x6e5947, m(-L / 2 - 0.08 + rc.x, D * 0.5, rc.z, rq, 0.5, D * 0.95, 0.07)]);
  parts.push([GEO.box(), 0x4a3a2e, m(-L / 2 - 0.06, D * 0.78, 0, rq, 0.16, 0.05, 0.12)]);
  // the mast: snapped off above the yard
  const pole = triSet(), mq = e(0, 0, 0.06), mx = L * 0.15, mh = low ? 1.7 : 1.75;
  snappedPole(pole, low ? 7 : 10, mh, 0.1, 0.085, 0.28, BARK, FRESH, d);
  parts.push([triGeo(pole), 0xffffff, m(mx, 0.04, 0, mq, 1, 1, 1)]);
  const axis = Y.clone().applyQuaternion(mq), at = h => new THREE.Vector3(mx, 0.04, 0).addScaledVector(axis, h);
  // the yard hanging askew from it, the sail hanging from the yard
  const xh = new THREE.Vector3(1, 0, 0).addScaledVector(g, -g.x).normalize(), u = xh.clone().multiplyScalar(Math.cos(0.4)).addScaledVector(g, Math.sin(0.4)).normalize();
  let sn = new THREE.Vector3().crossVectors(u, g).normalize();
  if (sn.dot(axis) > 0) sn.negate(); // (away from the mast below the yard)
  const yc = at(mh * 0.72).addScaledVector(sn, 0.14).addScaledVector(u, -0.12), yl = 1.5;
  parts.push([GEO.cyl(8), 0x6e5a48, m(yc.x, yc.y, yc.z, new THREE.Quaternion().setFromUnitVectors(Y, u), 0.045, yl, 0.045)]);
  for (const k of [-1, 1]) { const p = yc.clone().addScaledVector(u, (k * yl) / 2); parts.push([GEO.cyl(8), 0x5a4838, m(p.x, p.y, p.z, new THREE.Quaternion().setFromUnitVectors(Y, u), 0.055, 0.06, 0.055)]); }
  const gp = g.clone().addScaledVector(u, -g.dot(u)).normalize(), sy = gp.clone().negate(), sz = sn.clone(), sx = new THREE.Vector3().crossVectors(sy, sz);
  const sailM = new THREE.Matrix4().makeBasis(sx, sy, sz).setPosition(yc.clone().addScaledVector(gp, 0.05).addScaledVector(sn, 0.03));
  parts.push([raggedCloth(1.3, 0.95, { belly: 0.12, nx: low ? 5 : 8, ny: low ? 3 : 5, holes: low ? 1 : 2, d }), 0xd9cbb0, sailM]);
  const body = mergeColored(parts);
  // ropes, hanging slack
  const bits = [], rope = (pts, r = 0.022) => bits.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), low ? 6 : 12, r, low ? 4 : 5), 0xb89c74, new THREE.Matrix4()]);
  const sag = (a, b, k) => [0, 0.25, 0.5, 0.75, 1].map(f => a.clone().lerp(b, f).addScaledVector(g, k * 4 * f * (1 - f)));
  rope(sag(at(mh * 0.9), H.P(0.08, 1, -1).add(new THREE.Vector3(0, 0.03, -0.02)), 0.16));
  rope(sag(at(mh * 0.86), H.P(0.42, 1, 1).add(new THREE.Vector3(0, 0.03, 0.02)), 0.3));
  const a0 = at(mh * 0.95).addScaledVector(sn, 0.09), y1 = yc.clone().addScaledVector(u, yl / 2);
  rope([a0, a0.clone().addScaledVector(g, 0.3).addScaledVector(u, 0.12), a0.clone().addScaledVector(g, 0.55).addScaledVector(sn, 0.1), a0.clone().addScaledVector(g, 0.78).addScaledVector(u, 0.05).addScaledVector(sn, 0.18)]);
  rope([y1, y1.clone().addScaledVector(g, 0.2).addScaledVector(sn, 0.05), y1.clone().addScaledVector(g, 0.42).addScaledVector(u, -0.06), y1.clone().addScaledVector(g, 0.58).addScaledVector(sn, 0.1)]);
  // barnacles in clusters below the waterline, strands of weed hanging from it
  const sea = triSet(), BAR = lin(0xd9d1bf), HOLE = lin(0x6f6a60);
  const barnacle = (t, s, sg, r) => {
    const f = H.at(t, s, sg), b = new THREE.Vector3().crossVectors(f.n, f.along).normalize(), base = f.p.addScaledVector(f.n, 0.012), sides = low ? 5 : 6;
    const ring = (rr, hh) => Array.from({ length: sides + 1 }, (_, k) => { const a = (k / sides) * Math.PI * 2; return base.clone().addScaledVector(f.along, Math.cos(a) * rr).addScaledVector(b, Math.sin(a) * rr).addScaledVector(f.n, hh); });
    const r0 = ring(r, -0.01), r1 = ring(r * 0.5, r * 0.75), N0 = r0.map((p, k) => [p.clone().sub(base).addScaledVector(f.n, r * 0.4).normalize(), r1[k].clone().sub(base).addScaledVector(f.n, -r * 0.2).normalize().lerp(f.n, 0.4).normalize()]);
    const c = BAR.map(x => x * (0.9 + 0.15 * d()));
    gridTris(sea, r0.map((p, k) => [p, r1[k]]), N0, r0.map(() => [c.map(x => x * 0.85), c]), N0);
    const mid = r1.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / r1.length).addScaledVector(f.n, -r * 0.3);
    for (let k = 0; k < sides; k++) triOut(sea, r1[k], r1[k + 1], mid, base.clone().addScaledVector(f.n, r * 3), HOLE);
  };
  const clusters = low ? 5 : 11;
  for (let c = 0; c < clusters; c++) {
    const sg = c % 3 === 2 ? 1 : -1, t0 = -0.85 + (1.65 * (c + d() * 0.6)) / clusters, s0 = 0.1 + d() * 0.22, n = low ? 4 : 5 + Math.floor(d() * 4);
    for (let k = 0; k < n; k++) {
      const t = t0 + (d() - 0.5) * 0.14, s = Math.max(0.04, s0 + (d() - 0.5) * 0.12);
      if (hole(Math.floor(((t + 1) / 2) * N), Math.floor(s * K), sg)) continue;
      barnacle(t, s, sg, 0.025 + 0.03 * d());
    }
  }
  const WEEDS = [lin(0x3f5a34), lin(0x5a7a44), lin(0x4a6a3a)];
  for (let k = 0, n = low ? 7 : 18; k < n; k++) {
    const sg = k % 4 === 3 ? 1 : -1, t = -0.92 + (1.8 * (k + d() * 0.7)) / n, w0 = wl(t, sg) + 0.04, len = 0.16 + d() * 0.16, pts = [], outs = [];
    for (let q = 0; q <= 4; q++) { const f = H.at(t + Math.sin(q * 1.3 + k) * 0.012, w0 - (len * q) / 4, sg); pts.push(f.p.addScaledVector(f.n, 0.04)); outs.push(f.n); }
    strapTris(sea, pts, outs, 0.035 + 0.025 * d(), 0.012, () => WEEDS[k % 3]);
  }
  bits.push([triGeo(sea), 0xffffff, new THREE.Matrix4()]);
  const fx = mergeColored(bits);
  for (const x of [body, fx]) x.userData.shared = true;
  return (_wrecks[key] = { body, fx });
}

// ---------- second pass helpers: Frostwood, the reef and the blocks ----------

// the material of the batch's 'glow' kind (toon in vertex colours, lit from within by its own colour), for a glowing
// thing that moves on its own (a campfire's flames): glows() it too, for the soft glow round it
export function glowToon() {
  const m = toon(0xffffff, { vertexColors: true });
  m.onBeforeCompile = glowPatch;
  m.customProgramCacheKey = () => 'vx-glow';
  return m;
}

// A segment between two points as one matrix for a unit shape standing on y in [-0.5, 0.5] (a cylinder, a taper):
// its middle half way, its axis along b - a, `r` thick (rz: thickness across, default r)
const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sq = new THREE.Quaternion(), _sy = new THREE.Vector3(0, 1, 0);
function segM(a, b, r, rz = r) {
  _sb.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _sb.length();
  _sq.setFromUnitVectors(_sy, _sb.normalize());
  return new THREE.Matrix4().compose(_sa.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), _sq, new THREE.Vector3(r, len, rz));
}
const partM = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// One valve of a clam's shell: a fan of `ribs` rounded ribs from its hinge (at the origin) out to a scalloped rim,
// reaching L along +z and about 0.58 L to either side, cupped `depth` deep (sign 1: a bowl, its outside down; -1: a
// lid, its outside up), `thick` thick with a rounded lip all round. Ribs and grooves run on both faces, the rim waves
// up and down with them; smooth all over. col(face, t, rib) gives a point's colour: face 0 outside, 1 lip, 2 inside;
// t from the hinge (0) to the rim (1); rib from a groove (0) to a crest (1).
function valveGeo({ L, depth, thick, ribs, sign = 1, low = false, col }) {
  const TH = 1.32, nTh = ribs * (low ? 3 : 4), nT = low ? 4 : 6, o = triSet();
  const P = [], R = [], C = [];
  for (let i = 0; i <= nTh; i++) {
    const u = i / nTh, th = (u * 2 - 1) * TH, rib = Math.pow(0.5 - 0.5 * Math.cos(u * ribs * Math.PI * 2), 0.6);
    const side = Math.pow(Math.max(0, Math.cos((th / TH) * Math.PI / 2)), 0.42), reach = L * side;
    const sx = Math.sin(th), sz = Math.cos(th);
    const at = (t, out, lift, dr = 0) => {
      const rp = reach * t * (1 + 0.06 * rib * t * t * t) * (1 + dr);
      const bump = Math.pow(Math.sin(Math.PI * Math.min(1, t)), 0.62) * Math.pow(side, 0.5);
      const y = -depth * bump - 0.032 * L * rib * Math.pow(t, 0.8);
      return new THREE.Vector3(rp * sx, sign * (y + lift), rp * sz).add(out);
    };
    const pr = [], rr = [], cr = [], down = new THREE.Vector3(0, -sign, 0), up = new THREE.Vector3(0, sign, 0), zero = new THREE.Vector3();
    for (let k = 0; k <= nT; k++) {
      const t = Math.sin((k / nT) * Math.PI / 2);
      pr.push(at(t, zero, 0)); rr.push(down); cr.push(col(0, t, rib));
    }
    // the lip: out a little and up half the shell's thickness, then in to the inside's rim
    const outv = new THREE.Vector3(sx, 0, sz);
    pr.push(at(1, zero, thick * 0.5, thick * 0.35 / Math.max(0.05, reach))); rr.push(outv); cr.push(col(1, 1, rib));
    for (let k = nT; k >= 0; k--) {
      const t = Math.sin((k / nT) * Math.PI / 2);
      pr.push(at(t, zero, thick, -(thick * 0.5 * t * t) / Math.max(0.05, reach))); rr.push(up); cr.push(col(2, t, rib));
    }
    P.push(pr); R.push(rr); C.push(cr);
  }
  gridTris(o, P, R, C);
  return triGeo(o);
}

// A giant clam lying open, its hinge at z = -0.7 and its lower valve's foot on y = 0, opening towards +z: a deep
// lower valve and a flatter lid stood open on the hinge, both ribbed fans with a scalloped, wavy rim, in a soft
// pastel gradient (deeper `shell` at the hinge, peach towards the rim, each rib's crest a shade lighter than its
// grooves, the insides pale and pearly fading to `lip` at the rim), and a soft coral cushion in the bowl for the
// pearl. In its own colours (put it in white). Cached by colours and quality.
const _clams = {};
export function clamGeo(shell, lip, low = false) {
  const key = `${shell}:${lip}:${low}`;
  if (_clams[key]) return _clams[key];
  const cs = new THREE.Color(shell), cl = new THREE.Color(lip), peach = new THREE.Color(0xffd6bc), tmp = new THREE.Color();
  const pale = cs.clone().lerp(peach, 0.5), edge = cl.clone().lerp(new THREE.Color(0xffffff), 0.25);
  const col = (face, t, rib) => {
    if (face === 0) tmp.copy(cs).multiplyScalar(0.84).lerp(peach, 0.5 * Math.pow(t, 1.4)).multiplyScalar(0.9 + 0.16 * rib);
    else if (face === 1) tmp.copy(edge);
    else tmp.copy(cl).lerp(pale, 0.85 * (1 - t * t)).multiplyScalar(0.96 + 0.05 * rib);
    return [tmp.r, tmp.g, tmp.b];
  };
  const lower = valveGeo({ L: 1.6, depth: 0.24, thick: 0.07, ribs: 9, sign: 1, low, col });
  const upper = valveGeo({ L: 1.32, depth: 0.12, thick: 0.06, ribs: 9, sign: -1, low, col });
  // the cushion: a soft pillow, lighter on top
  const cush = smoothNormals(new THREE.SphereGeometry(1, low ? 8 : 11, low ? 5 : 6), 80);
  {
    const pa = cush.attributes.position, na = cush.attributes.normal, c = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) { const f = 0.88 + 0.16 * Math.max(0, na.getY(i)); c[i * 3] = f; c[i * 3 + 1] = f; c[i * 3 + 2] = f; }
    cush.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const g = mergeColored([
    [lower, 0xffffff, partM(0, 0.25, -0.7, 1, 1, 1)],
    // the lid, a little behind the lower valve's hinge, stood wide open (leaning a touch back, clear of the pad)
    [upper, 0xffffff, partM(0, 0.3, -0.78, 1, 1, 1, -1.66)],
    [cush, 0xff9cb6, partM(0, 0.12, 0.02, 0.4, 0.11, 0.34)],
  ]);
  lower.dispose(); upper.dispose(); cush.dispose();
  g.userData.shared = true;
  return (_clams[key] = g);
}
// The clam's pearl, a unit ball: creamy, a blush of pink and peach towards its foot, and (not on phones) a bright
// glint up on its front left. In its own colours. Cached.
const _pearls = {};
export function pearlGeo(low = false) {
  if (_pearls[low]) return _pearls[low];
  const ball = smoothNormals(new THREE.IcosahedronGeometry(1, low ? 1 : 2), 90);
  const pa = ball.attributes.position, c = new Float32Array(pa.count * 3);
  for (let i = 0; i < pa.count; i++) {
    const y = pa.getY(i), k = Math.max(0, -y) * 0.6 + Math.max(0, 0.3 - y) * 0.15;
    c[i * 3] = 1 - 0.02 * k; c[i * 3 + 1] = 0.94 - 0.2 * k; c[i * 3 + 2] = 0.9 - 0.14 * k;
  }
  ball.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const parts = [[ball, 0xffffff, new THREE.Matrix4()]];
  if (!low) parts.push([GEO.bead(), 0xffffff, partM(-0.41, 0.58, 0.66, 0.17, 0.17, 0.08, -0.64, -0.55)]);
  const g = mergeColored(parts);
  ball.dispose();
  g.userData.shared = true;
  return (_pearls[low] = g);
}

// A little crab facing +z on y = 0 (about 0.5 across its legs), in `color`: a smooth, rounded shell, wider than it
// is long, its front a little squarer, lighter on top and pale underneath; eyes on stalks, each a dark ball with a
// white glint; two chunky claws held up in front, one bigger than the other (on +x), each a swollen palm with a
// fixed and a moving finger open in a V, their tips darker; four pairs of chunky legs, each bent at a round knee,
// splayed out and down to blunt feet. One shape in its own colours (put it in white). Phones get a coarser one
// without glints. Cached.
const _crabs = {};
const stubGeo = n => geo('stub' + n, () => smoothNormals(new THREE.CylinderGeometry(0.5, 1, 1, n), 60));
export function crabGeo(color, low = false) {
  const key = `${color}:${low}`;
  if (_crabs[key]) return _crabs[key];
  const base = new THREE.Color(color), cream = new THREE.Color(0xffe2c4), dark = 0x2a1f3d;
  const hex = c => c.getHex();
  const tone = k => hex(base.clone().multiplyScalar(k));
  const parts = [];
  // the shell
  const shell = new THREE.SphereGeometry(1, low ? 12 : 16, low ? 7 : 9);
  {
    const pa = shell.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      let x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
      if (z > 0) z *= 1 - 0.18 * Math.max(0, y + 0.2);   // a squarer front
      y *= y < 0 ? 0.42 : 1 - 0.12 * x * x;              // a flat belly, the sides lower than the crown
      pa.setXYZ(i, x * 0.15, y * 0.085 + 0.08, z * 0.11);
    }
  }
  const sh = smoothNormals(shell, 80);
  shell.dispose();
  {
    const pa = sh.attributes.position, na = sh.attributes.normal, c = new Float32Array(pa.count * 3), tc = new THREE.Color();
    for (let i = 0; i < pa.count; i++) {
      const ny = na.getY(i);
      tc.set(1, 1, 1).multiplyScalar(0.92 + 0.22 * Math.max(0, ny));
      if (ny < -0.2) tc.lerp(new THREE.Color(cream.r / base.r, cream.g / base.g, cream.b / base.b).multiplyScalar(0.92), Math.min(1, (-ny - 0.2) * 1.6) * 0.75);
      c[i * 3] = tc.r; c[i * 3 + 1] = tc.g; c[i * 3 + 2] = tc.b;
    }
    sh.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  parts.push([sh, color, new THREE.Matrix4()]);
  const ball = low ? GEO.bead() : pompomGeo(), eye = GEO.ball(1), limb = GEO.softTaper(low ? 5 : 6, 0.8), tip = GEO.softCone(low ? 5 : 6), shin = stubGeo(low ? 5 : 6);
  const legC = tone(0.88), clawC = tone(1.06), tipC = tone(0.62);
  for (const e of [-1, 1]) {
    // eyes on stalks
    parts.push([limb, tone(0.95), segM([e * 0.04, 0.13, 0.075], [e * 0.052, 0.205, 0.088], 0.013)]);
    parts.push([eye, dark, partM(e * 0.054, 0.215, 0.09, 0.028, 0.031, 0.028)]);
    if (!low) parts.push([GEO.bead(), 0xffffff, partM(e * 0.054 - 0.008, 0.229, 0.113, 0.009, 0.009, 0.006)]);
    // a claw: an arm out and forwards to a round wrist, a swollen palm turned in, two fingers open in a V
    const k = e > 0 ? 1.3 : 1;
    const sh0 = [e * 0.12, 0.075, 0.065], el = [e * 0.19, 0.1, 0.12], pc = [e * (0.17 - 0.005 * k), 0.12, 0.12 + 0.07 * k];
    parts.push([limb, clawC, segM(sh0, el, 0.022)]);
    parts.push([ball, clawC, partM(...el, 0.027, 0.027, 0.027)]);
    const ry = -e * 0.55;
    parts.push([ball, clawC, partM(pc[0], pc[1], pc[2], 0.038 * k, 0.034 * k, 0.05 * k, 0, ry)]);
    const fx = Math.sin(ry), fz = Math.cos(ry);
    for (const [up, len, th] of [[1, 0.06, 0.016], [-1, 0.05, 0.015]]) {
      const a = [pc[0] + fx * 0.035 * k, pc[1] + up * 0.012 * k, pc[2] + fz * 0.035 * k];
      const b = [a[0] + fx * len * k, a[1] + up * 0.026 * k, a[2] + fz * len * k];
      const m = [(a[0] * 0.45 + b[0] * 0.55), (a[1] * 0.45 + b[1] * 0.55), (a[2] * 0.45 + b[2] * 0.55)];
      parts.push([limb, clawC, segM(a, m, th * k)]);
      parts.push([tip, tipC, segM(m, b, th * 0.8 * k)]);
    }
    // the legs, front to back, each a thigh up and out to a knee, a shin out and down to a pointed foot
    for (let i = 0; i < 4; i++) {
      const zz = 0.035 - i * 0.033, sp = (1.4 - i) * 0.32;
      const hip = [e * 0.12, 0.065, zz], knee = [e * 0.18, 0.11, zz + Math.sin(sp) * 0.05], foot = [e * 0.225, 0.006, zz + Math.sin(sp) * 0.1];
      parts.push([limb, legC, segM(hip, knee, 0.019)]);
      parts.push([GEO.bead(), legC, partM(...knee, 0.021, 0.021, 0.021)]);
      parts.push([shin, tone(0.8), segM(knee, foot, 0.018)]);
    }
  }
  const g = mergeColored(parts);
  sh.dispose();
  g.userData.shared = true;
  return (_crabs[key] = g);
}

// ---------- second pass helpers: the cliffs, the storm and the sea ----------

// A small round ball, smooth all over, 36 triangles (a dodecahedron's corners: rounder than GEO.bead's twenty faces,
// for flower heads and the like that you walk right up to). Cached.
let _pompom = null;
export const pompomGeo = () => _pompom || (_pompom = Object.assign(smoothNormals(new THREE.DodecahedronGeometry(1, 0), 90), { userData: { shared: true } }));

// A low cushion of a plant (sea pinks' tussock), 1 across and 1 high on y = 0, to be squashed to its place: a smooth
// dome a little lumpy round its rim, flaring out at its foot so it melts into the turf, a shade lighter towards its
// top (its own shades). 90 triangles. Cached.
let _cushion = null;
export function cushionGeo() {
  if (_cushion) return _cushion;
  const n = 10, prof = [[1.14, 0, 0.84], [1.0, 0.16, 0.88], [0.9, 0.46, 0.96], [0.66, 0.78, 1.04], [0.34, 0.96, 1.1]], pos = [], col = [], idx = [];
  for (const [r, y, c] of prof) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, w = 1 + 0.07 * Math.sin(a * 3 + 0.7) + 0.05 * Math.sin(a * 5 + 2.1) * (1 - y);
    pos.push(Math.cos(a) * r * w, y, Math.sin(a) * r * w); col.push(c, c, c);
  }
  pos.push(0, 1, 0); col.push(1.12, 1.12, 1.12);
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + (i + 1) % n;
    idx.push(a, a + n, b, b, a + n, b + n);
  }
  const top = prof.length * n;
  for (let i = 0; i < n; i++) idx.push((prof.length - 1) * n + i, top, (prof.length - 1) * n + (i + 1) % n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // (the flaring foot lies nearly flat: let its light be the turf's)
  const na = g.attributes.normal;
  for (let i = 0; i < n; i++) { const v = new THREE.Vector3().fromBufferAttribute(na, i).lerp(new THREE.Vector3(0, 1, 0), 0.6).normalize(); na.setXYZ(i, v.x, v.y, v.z); }
  g.userData.shared = true;
  return (_cushion = g);
}

// A block of bedded rock for a ledge's face (the Gale Cliffs' chalk), in metres: 0.8 long (x), 0.36 high (y, standing
// on y = 0) and 0.3 deep (z, its face towards +z), to be scaled to its place. Its face leans back a little; the edge
// where face meets top is worn back furthest, its front corners and the ends of its top worn round, its foot tucked
// in; every other edge is rounded off (bevelled planes whose shade and light turn from one face's to the next), so
// it reads by its light without an ink line inside it. Each face a shade of its own. k picks one of four; low: no
// rounding (about a third of the triangles). Cached; carries its own shades.
const _clints = {};
export function clintGeo(k = 0, low = false) {
  const key = `${k % 4}:${low}`;
  if (_clints[key]) return _clints[key];
  const r = seeded(6151 + (k % 4) * 3301), L = 0.8, H = 0.36, D = 0.3, P = [], sh = [];
  const plane = (nx, ny, nz, px, py, pz, s) => {
    const l = Math.hypot(nx, ny, nz), q = [nx / l, ny / l, nz / l];
    P.push([...q, q[0] * px + q[1] * py + q[2] * pz]); sh.push(s * (0.95 + r() * 0.1));
  };
  plane(0, -1, 0, 0, 0, 0, 0.8); // foot
  plane(0, 0, -1, 0, 0, -D / 2, 0.85); // back
  plane((r() - 0.5) * 0.16, 1, (r() - 0.5) * 0.1, 0, H - r() * 0.02, 0, 1.08); // top
  plane((r() - 0.5) * 0.12, 0.14 + r() * 0.1, 1, 0, H / 2, D / 2 - r() * 0.015, 1); // face, leaning back
  plane((r() - 0.5) * 0.2, 1, 0.8 + r() * 0.6, 0, H - 0.05 - r() * 0.03, D / 2, 1.05); // the worn edge
  plane(0, -0.8, 1, 0, 0.035, D / 2 - 0.02, 0.84); // tucked in at its foot
  for (const s of [-1, 1]) {
    plane(s, (r() - 0.5) * 0.2, (r() - 0.5) * 0.3, s * L / 2, H / 2, 0, 0.9); // ends
    plane(s, 0, 1.1 + r() * 0.4, s * (L / 2 - 0.035 - r() * 0.03), H / 2, D / 2, 0.95); // front corners, worn round
    plane(s, 1.2 + r() * 0.5, 0, s * (L / 2 - 0.025), H, 0, 1.02); // the top's ends rounded down
  }
  // (only the edges that show are rounded: none round the foot or the back, which lie in the earth)
  const nP = P.length, bv = low ? { planes: P, parent: [] } : bevelPlanes(P, 0.022), planes = P.slice(), parent = [];
  const shows = i => P[i][2] > -0.3 && P[i][1] > -0.3;
  bv.parent.forEach((pp, j) => { if (shows(pp[0]) && shows(pp[1])) { parent[planes.length] = pp; planes.push(bv.planes[nP + j]); } });
  return (_clints[key] = Object.assign(bevelledGeo(planes, i => (i < nP ? 'face' : 'bevel'), i => sh[i], parent), { userData: { shared: true } }));
}

// ---------- second pass helpers: shared models ----------

// How far lump k's skin lies from its middle towards the unit direction (x, y, z): the few fixed waves lumpGeo
// pushes an icosphere in and out by.
export function lumpR(k, x, y, z, wave = 1) {
  const a = 1.3 + k * 2.1, b = 0.7 + k * 1.3, c = 2.9 + k * 0.8;
  return 1 + wave * (0.13 * Math.sin(x * 3.1 + a) * Math.cos(z * 2.7 + b) + 0.1 * Math.sin(y * 4.3 + c) + 0.07 * Math.sin((x + z) * 5.2 + a * 2));
}

// Smooth-shaded versions of the shared shapes, cached like the rest of GEO.
Object.assign(GEO, {
  // a lump (see GEO.lump) with soft normals, its waves scaled by `wave` (leafy crowns, bushes: rounder puffs)
  softLump: (k = 0, detail = 2, wave = 1) => geo(`softLump${k % 4}:${detail}:${wave}`, () => smoothNormals(lumpGeo(k % 4, detail, wave), 80)),
  // a tapering tube without ends (trunks, limbs, roots: their ends are hidden in the ground or the leaves)
  softTaper: (n = 12, top = 0.6) => geo(`softTaper${n}:${top}`, () => smoothNormals(new THREE.CylinderGeometry(top, 1, 1, n, 1, true), 60)),
  // an open cone with soft sides (root flares)
  softCone: (n = 7) => geo(`softCone${n}`, () => smoothNormals(new THREE.ConeGeometry(1, 1, n, 1, true), 60)),
  // a small smooth pebble of a ball, 20 triangles (fruit, berries)
  bead: () => geo('bead', () => smoothNormals(new THREE.IcosahedronGeometry(1, 0), 90)),
  // a leaf: a pointed diamond a unit long, lying in the xy plane facing +z, a little cupped along its midrib
  leaf: () => geo('leaf', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.5, 0, 0.5, -0.12, -0.08, 0, 0.5, 0, 0, -0.5, 0, 0, 0.5, 0, -0.5, -0.12, -0.08], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0.12, 0, 0.99, 0, 0, 1, 0, 0, 1, 0, 0, 1, -0.12, 0, 0.99], 3));
    return g;
  }),
});

const _lv = new THREE.Vector3(), _lw = new THREE.Vector3();
// a non-indexed shape's distinct corners (cached on it): idx maps each vertex to its corner, first is a vertex of each
function corners(g) {
  if (g.userData.corners) return g.userData.corners;
  const pa = g.attributes.position, idx = new Int32Array(pa.count), first = [], seen = new Map();
  for (let i = 0; i < pa.count; i++) {
    const k = `${Math.round(pa.getX(i) * 1e4)},${Math.round(pa.getY(i) * 1e4)},${Math.round(pa.getZ(i) * 1e4)}`;
    let c = seen.get(k);
    if (c === undefined) { seen.set(k, (c = first.length)); first.push(i); }
    idx[i] = c;
  }
  return (g.userData.corners = { idx, first });
}
// A crown of leaves (or a bush) as one shape of overlapping smooth lumps, each lump's skin that lies hidden inside
// another left out: a dozen lumps cost about half their triangles, in the shadow and outline passes too. add()
// places a unit lump (GEO.softLump k) by a matrix, in a colour of its own; geometry() returns the whole as one
// non-indexed shape in place (positions, normals, each lump's colour as its own shade, darker in the folds where
// lumps meet), for Batch.own with no matrix and a base colour of white.
export class Lumps {
  // wave: how lumpy each lump is (1: a boulder's waves; less for rounder puffs)
  constructor(wave = 1) { this.parts = []; this.wave = wave; }
  add(k, m, color, detail = 2) {
    const sc = new THREE.Vector3().setFromMatrixScale(m);
    this.parts.push({ k: k % 4, m: m.clone(), inv: m.clone().invert(), c: new THREE.Vector3().setFromMatrixPosition(m),
      reach: Math.max(sc.x, sc.y, sc.z) * (1 + 0.32 * this.wave), color: new THREE.Color(color), detail });
    return this;
  }
  // how far p lies from lump j's middle, as a share of the way out to its skin (9 if well clear of it)
  depth(j, p) {
    const q = this.parts[j];
    if (p.distanceToSquared(q.c) > q.reach * q.reach * 1.7) return 9;
    _lv.copy(p).applyMatrix4(q.inv);
    const l = _lv.length();
    return l < 1e-6 ? 0 : l / lumpR(q.k, _lv.x / l, _lv.y / l, _lv.z / l, this.wave);
  }
  // whether p lies inside lump j by `margin` of its radius (a faceted lump's skin sags a little between its corners)
  within(j, p, margin = 1) { return this.depth(j, p) < margin; }
  inside(p, margin = 1) {
    for (let j = 0; j < this.parts.length; j++) if (this.within(j, p, margin)) return true;
    return false;
  }
  // the first point outside every lump, going from `from` along the unit direction `dir`
  surface(from, dir, step = 0.04) {
    const p = from.clone();
    for (let i = 0; i < 400 && this.inside(p); i++) p.addScaledVector(dir, step);
    return p;
  }
  // fold: how much darker the skin goes in the folds where lumps meet
  geometry(fold = 0.18) {
    const P = this.parts, nm = new THREE.Matrix3(), pos = [], nor = [], col = [];
    P.forEach((q, i) => {
      const g = GEO.softLump(q.k, q.detail, this.wave), pa = g.attributes.position.array, na = g.attributes.normal.array, n = pa.length / 3;
      const { idx, first } = corners(g), m = first.length;
      // only the lumps that can reach this one
      const near = [];
      for (let j = 0; j < P.length && j < 32; j++) if (j !== i && q.c.distanceTo(P[j].c) < q.reach + P[j].reach * 1.3) near.push(j);
      // each corner once: where it lands, which lumps it lies inside, how deep in a fold it sits
      const wp = new Float32Array(m * 3), mask = new Int32Array(m), dim = new Float32Array(m);
      for (let c = 0; c < m; c++) {
        _lw.fromArray(pa, first[c] * 3).applyMatrix4(q.m).toArray(wp, c * 3);
        let bits = 0, o = 9;
        for (const j of near) {
          const dj = this.depth(j, _lw);
          if (dj < (P[j].detail > 1 ? 0.965 : 0.93)) bits |= 1 << j;
          o = Math.min(o, dj);
        }
        mask[c] = bits;
        dim[c] = 1 - fold * Math.max(0, Math.min(1, (1.35 - o) / 0.35));
      }
      nm.getNormalMatrix(q.m);
      for (let v = 0; v < n; v += 3) {
        const a = idx[v], b = idx[v + 1], c = idx[v + 2];
        if (mask[a] & mask[b] & mask[c]) continue; // all three corners inside the same other lump
        for (const u of [v, v + 1, v + 2]) {
          const w = idx[u];
          pos.push(wp[w * 3], wp[w * 3 + 1], wp[w * 3 + 2]);
          _lw.fromArray(na, u * 3).applyMatrix3(nm).normalize();
          nor.push(_lw.x, _lw.y, _lw.z);
          col.push(q.color.r * dim[w], q.color.g * dim[w], q.color.b * dim[w]);
        }
      }
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return out;
  }
}

// A round-ish solid's flat faces with their normals leant halfway towards its corners' (taken from the centre): the
// faces still read by their light, but the turn from one to the next is too small for an ink line between them.
export function softFacets(g, k = 1) {
  const pa = g.attributes.position, na = g.attributes.normal, v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pa.count; i++) {
    n.fromBufferAttribute(na, i).add(v.fromBufferAttribute(pa, i).normalize().multiplyScalar(k)).normalize();
    na.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

// The convex solid the planes [nx, ny, nz, d] cut out (it keeps n·p ≤ d, n of unit length): its corners, the planes
// each corner lies on, and a face for every plane that touches it, its corners in order round the plane's normal.
export function hull(planes) {
  const P = planes, pts = [], on = [];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const ij = cross(P[i], P[j]);
    if (dot(ij, ij) < 1e-10) continue;
    for (let k = j + 1; k < P.length; k++) {
      const a = P[i], b = P[j], c = P[k], bc = cross(b, c), det = dot(a, bc);
      if (Math.abs(det) < 1e-9) continue;
      const ca = cross(c, a);
      const p = [0, 1, 2].map(e => (a[3] * bc[e] + b[3] * ca[e] + c[3] * ij[e]) / det);
      if (P.some(q => dot(q, p) > q[3] + 1e-6)) continue;
      if (pts.some(q => (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2 < 1e-10)) continue;
      pts.push(p);
    }
  }
  for (const p of pts) on.push(P.map((q, i) => Math.abs(dot(q, p) - q[3]) < 1e-5 ? i : -1).filter(i => i >= 0));
  const faces = [];
  P.forEach((q, i) => {
    const idx = pts.map((_, c) => c).filter(c => on[c].includes(i));
    if (idx.length < 3) return;
    const ctr = [0, 1, 2].map(e => idx.reduce((s, c) => s + pts[c][e], 0) / idx.length);
    const u0 = Math.abs(q[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], v = cross(q, u0), u = cross(v, q);
    const ang = c => { const d = [0, 1, 2].map(e => pts[c][e] - ctr[e]); return Math.atan2(dot(d, v), dot(d, u)); };
    faces.push({ plane: i, idx: idx.sort((a, b) => ang(a) - ang(b)) });
  });
  return { pts, on, faces };
}

// A stone (k picks one of a few): a squat solid of a dozen big flat faces, each turned a little out of true and a
// shade of its own, standing on a flat foot at y = foot (none: rounded all round), within about a unit of the
// origin. bevel rounds every edge off, that far into both faces: a band whose normals turn from one face's to the
// next, so the faces read by their light alone, without an ink line between them. Cached; carries its own colour.
const _stones = {};
function stonePlanes(k, foot) {
  const key = `${k}:${foot}`;
  if (_stones[key]) return _stones[key];
  const r = seeded(4099 + k * 7919), seen = [], planes = [], shades = [];
  const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  for (let i = 0; i < ico.count; i++) {
    const v = [ico.getX(i), ico.getY(i), ico.getZ(i)];
    if (seen.some(s => Math.abs(s[0] - v[0]) + Math.abs(s[1] - v[1]) + Math.abs(s[2] - v[2]) < 1e-4)) continue;
    seen.push(v);
    // turned a little, every face its own; the ones facing sideways stand a little further out (a squat stone)
    const n = new THREE.Vector3(v[0] + (r() - 0.5) * 0.5, v[1] + (r() - 0.5) * 0.4, v[2] + (r() - 0.5) * 0.5).normalize();
    planes.push([n.x, n.y, n.z, 0.92 + (r() - 0.5) * 0.18 + (1 - Math.abs(n.y)) * 0.03]);
    shades.push(0.88 + r() * 0.24);
  }
  if (foot != null) { planes.push([0, -1, 0, -foot]); shades.push(0.9); }
  return (_stones[key] = { planes, shades });
}
function bevelPlanes(planes, b) {
  const H = hull(planes), out = planes.slice(), parent = [];
  for (let i = 0; i < planes.length; i++) for (let j = i + 1; j < planes.length; j++) {
    const shared = H.pts.filter((_, c) => H.on[c].includes(i) && H.on[c].includes(j));
    if (shared.length < 2) continue;
    // cut in by the same width b on both faces however sharp the edge (a shallow one barely needs it)
    const m = new THREE.Vector3(planes[i][0] + planes[j][0], planes[i][1] + planes[j][1], planes[i][2] + planes[j][2]);
    const half = Math.acos(Math.min(1, m.length() / 2));
    if (half < 0.12) continue;
    m.normalize();
    out.push([m.x, m.y, m.z, Math.max(...shared.map(p => m.x * p[0] + m.y * p[1] + m.z * p[2])) - b * Math.sin(half)]);
    parent.push([i, j]);
  }
  return { planes: out, parent };
}
// a solid's faces as triangles. role(i) of each plane: 'face' (flat: its own normal and shade(i)), 'cut' (flat too) or
// 'bevel' (between faces: each corner takes the normal and shade of the face it lies on, or else the mean of its
// bevels'; parent[i] gives the two faces a bevel rounds off between)
function bevelledGeo(planes, role, shade, parent = []) {
  const H = hull(planes), pos = [], nor = [], col = [];
  const corner = c => {
    let src = H.on[c].filter(i => role(i) === 'face');
    if (src.length === 1) return [planes[src[0]], shade(src[0])];
    if (!src.length) src = H.on[c].filter(i => role(i) === 'bevel');
    const n = new THREE.Vector3();
    let s = 0;
    for (const i of src) {
      n.x += planes[i][0]; n.y += planes[i][1]; n.z += planes[i][2];
      s += role(i) === 'face' ? shade(i) : (shade(parent[i][0]) + shade(parent[i][1])) / 2;
    }
    n.normalize();
    return [[n.x, n.y, n.z], s / Math.max(1, src.length)];
  };
  for (const f of H.faces) {
    const q = planes[f.plane], flat = role(f.plane) !== 'bevel';
    const vs = f.idx.map(c => flat ? [q, shade(f.plane)] : corner(c));
    for (let t = 1; t < f.idx.length - 1; t++) for (const u of [0, t, t + 1]) {
      pos.push(...H.pts[f.idx[u]]);
      nor.push(vs[u][0][0], vs[u][0][1], vs[u][0][2]);
      col.push(vs[u][1], vs[u][1], vs[u][1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
// a stone's planes with its edges bevelled by b (or not), with each plane's role and parents
function stoneSolid(k, foot, b) {
  const { planes, shades } = stonePlanes(k, foot), nP = planes.length;
  const bv = b ? bevelPlanes(planes, b) : { planes: planes.slice(), parent: [] }, parent = [];
  bv.parent.forEach((pp, j) => { parent[nP + j] = pp; });
  return { planes: bv.planes, nP, shades, parent };
}
// what lies on a stone's top (moss, snow): the same faces stood out by `thick`, down to a hem that dips lower
// between n points where it rides higher (lo: how low it reaches, from -1 to 1); soft and rounded over the stone's
// edges, each face a shade of its own, the hem's underside a shade darker
function capGeo(k, foot, b, thick, lo, n) {
  const { planes, nP, parent } = stoneSolid(k, foot, b), r = seeded(77 + k * 131);
  const out = planes.map(q => [q[0], q[1], q[2], q[3] + thick]), nS = out.length, a0 = r() * 6.283;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.283 + (r() - 0.5) * 0.5, t = 1 + r() * 0.6;
    const m = new THREE.Vector3(-Math.cos(a) * t, 1, -Math.sin(a) * t).normalize();
    // keeps m·p ≥ c: above a plane that rises towards direction a, so the hem rides high there and the planes'
    // meetings in between hang down in points, to about lo at the stone's side
    out.push([-m.x, -m.y, -m.z, -(lo - 0.8 * t + (r() - 0.5) * 0.2) * m.y]);
  }
  const sh = out.map((_, i) => i < nS ? 0.95 + r() * 0.1 : 0.8);
  return smoothNormals(bevelledGeo(out, i => i < nP ? 'face' : i < nS ? 'bevel' : 'cut', i => sh[i], parent), 50);
}
Object.assign(GEO, {
  stone: (k = 0, bevel = 0.13, foot = -0.5) => geo(`stone${k % 4}:${bevel}:${foot}`, () => {
    const { planes, nP, shades, parent } = stoneSolid(k % 4, foot, bevel);
    return bevelledGeo(planes, i => i < nP ? 'face' : 'bevel', i => shades[i], parent);
  }),
  stoneCap: (k = 0, bevel = 0.13, foot = -0.5, thick = 0.05, lo = 0.3, n = 5) =>
    geo(`stoneCap${k % 4}:${bevel}:${foot}:${thick}:${lo}:${n}`, () => capGeo(k % 4, foot, bevel, thick, lo, n)),
  // a crystal (ice): a six-sided prism standing on its base (apothem 1 there), narrowing to 0.45 at y = 1 and
  // coming to a point a little off its axis at about 1.45; its faces flat and each a shade of its own, the point's
  // lighter. Cached; carries its own colour.
  crystal: (k = 0) => geo(`crystal${k % 3}`, () => {
    const r = seeded(613 + k * 389), planes = [[0, -1, 0, 0]], sh = [0.8];
    const apex = [(r() - 0.5) * 0.16, 1.4 + r() * 0.1, (r() - 0.5) * 0.16], a0 = r() * 6.283;
    for (let i = 0; i < 6; i++) {
      const a = a0 + (i / 6) * 6.283 + (r() - 0.5) * 0.25, n = new THREE.Vector3(Math.cos(a), 0.55, Math.sin(a)).normalize();
      planes.push([n.x, n.y, n.z, n.x * Math.cos(a) * (0.94 + r() * 0.12) + n.z * Math.sin(a) * (0.94 + r() * 0.12)]);
      sh.push([1.16, 0.84, 1, 0.9, 1.1, 0.95][i]);
    }
    for (let i = 0; i < 6; i++) {
      const a = a0 + (i / 6) * 6.283 + (r() - 0.5) * 0.4, n = new THREE.Vector3(Math.cos(a), 1, Math.sin(a)).normalize();
      planes.push([n.x, n.y, n.z, n.x * apex[0] + n.y * apex[1] + n.z * apex[2]]);
      sh.push(1.22 - (i % 2) * 0.1);
    }
    return bevelledGeo(planes, () => 'face', i => sh[i]);
  }),
  // a field stone for walls, 1 across, 1 deep and 1 tall (scaled to its place): a squarish slab with its four corners
  // cut round and its top edge rounded off, tucked in a little at its foot, each corner pulled about a little so no
  // two stones are square alike; its faces lean their light a little towards its corners (softFacets), so its edges
  // read rounded without an ink line inside it. Four of them, 44 triangles each (as a bevelled block)
  wallStone: (k = 0) => geo(`wallStone${k % 4}`, () => slabGeo(seeded(331 + (k % 4) * 977), 0.17, 0.93, 0.76, 0.06)),
  // a dressed stone, 1 each way (a lintel's blocks): squarer than a wall stone, its corners and its top edge only
  // eased, a little uneven. Four of them, 44 triangles each
  ashlar: (k = 0) => geo(`ashlar${k % 4}`, () => slabGeo(seeded(719 + (k % 4) * 353), 0.08, 0.97, 0.9, 0.03)),
  // a column drum, 1 across and 1 tall, standing on its middle: round, its rims eased in so that two drums stacked
  // meet in a soft groove; no ends (it stands between others)
  drum: (seg = 16) => geo(`drum${seg}`, () => lathe([[0.45, -0.5], [0.5, -0.38], [0.5, 0.38], [0.45, 0.5]], seg)),
  // the top drum of a broken column: as a drum, but its rim bitten into all round, deeper in a chip or two, over a
  // flat top at 0.5 (what stands or lies on it sits flat)
  drumWorn: (k = 0, seg = 16) => geo(`drumWorn${k % 4}:${seg}`, () => {
    const r = seeded(97 + (k % 4) * 541), raw = [];
    for (let i = 0; i < seg; i++) raw.push(r());
    const b = raw.map((v, i) => (v * 2 + raw[(i + 1) % seg] + raw[(i + seg - 1) % seg]) / 4);
    for (let c = 0; c < 2; c++) { const i0 = Math.floor(r() * seg), dd = 0.5 + r() * 0.4; for (let o = -2; o <= 2; o++) b[(i0 + o + seg) % seg] += dd * (1 - Math.abs(o) / 3); }
    const rings = [i => [0.45, -0.5], i => [0.5, -0.38], i => [0.5 - 0.03 * b[i], 0.44 - 0.16 * b[i]], i => [0.46 - 0.09 * b[i], 0.5]];
    const pos = [], idx = [];
    for (const f of rings) for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, [rr, y] = f(i); pos.push(Math.sin(a) * rr, y, Math.cos(a) * rr); }
    for (let q = 0; q < 3; q++) for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg, A = q * seg + i, B = q * seg + j, C = (q + 1) * seg + j, D = (q + 1) * seg + i;
      idx.push(A, B, C, A, C, D);
    }
    const side = new THREE.BufferGeometry();
    side.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    side.setIndex(idx);
    side.computeVertexNormals();
    const top = [];
    for (let i = 0; i < seg; i++) { const P = 3 * seg + i, Q = 3 * seg + (i + 1) % seg; top.push(0, 0.5, 0, pos[P * 3], 0.5, pos[P * 3 + 2], pos[Q * 3], 0.5, pos[Q * 3 + 2]); }
    const cap = new THREE.BufferGeometry();
    cap.setAttribute('position', new THREE.Float32BufferAttribute(top, 3));
    cap.computeVertexNormals();
    return outward(mergeGeos([side.toNonIndexed(), cap]));
  }),
  // a slab w × h × d standing on 0 with its middle on the axis: its corners rounded (radius rc), its top edge rolled
  // over (b), its foot tucked in a little; smooth, no bottom. Cached by its size (to 0.02)
  slab: (w, h, d, rc = 0.12, b = 0.05, tuck = 0.025, seg = 3) => {
    const q = v => Math.round(v * 50) / 50;
    w = q(w); h = q(h); d = q(d);
    return geo(`slab${w}:${h}:${d}:${rc}:${b}:${tuck}:${seg}`, () => {
      const ring = (y, s) => {
        const out = [];
        for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 0.5], [-1, -1, 1], [1, -1, 1.5]]) for (let i = 0; i <= seg; i++) {
          const a = (a0 + (i / seg) * 0.5) * Math.PI, rr = Math.max(0.004, rc - s);
          out.push([sx * (w / 2 - rc) + Math.cos(a) * rr, y, sz * (d / 2 - rc) + Math.sin(a) * rr]);
        }
        return out;
      };
      const rings = [ring(0, tuck), ring(Math.max(h * 0.4, h - b), 0), ring(h - b * 0.32, b * 0.3), ring(h, b)], m = rings[0].length;
      const pos = [], idx = [];
      for (const R of rings) for (const p of R) pos.push(...p);
      for (let k = 0; k < 3; k++) for (let i = 0; i < m; i++) {
        const j = (i + 1) % m, A = k * m + i, B = k * m + j, C = (k + 1) * m + j, D = (k + 1) * m + i;
        idx.push(A, C, B, A, D, C);
      }
      const side = new THREE.BufferGeometry();
      side.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      side.setIndex(idx);
      side.computeVertexNormals();
      const top = [], T = rings[3];
      for (let i = 0; i < m; i++) { const P = T[i], Q = T[(i + 1) % m]; top.push(0, h, 0, ...Q, ...P); }
      const cap = new THREE.BufferGeometry();
      cap.setAttribute('position', new THREE.Float32BufferAttribute(top, 3));
      cap.computeVertexNormals();
      return mergeGeos([side, cap]);
    });
  },
  // a round bale, radius 1 and 1 long, lying along y (turn it into place): smooth, its shoulders rolled over onto
  // ends that bulge a little, the cut straw on its ends a touch paler (its own colours)
  bale: (seg = 20) => geo(`bale${seg}`, () => {
    const g = lathe(BALE, seg), n = BALE.length, col = [];
    for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) { const k = j < 4 || j >= n - 4 ? 1.07 : 1; col.push(k, k, k * 0.98); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }),
  // the spiral the straw was rolled in, on both ends of a bale (as GEO.bale): a flat ribbon winding out from the
  // middle two and a half turns, lying just proud of the end
  baleSpiral: (n = 48) => geo(`baleSpiral${n}`, () => {
    const endY = rho => { for (let j = 1; j < 6; j++) { const [r0, y0] = BALE[j - 1], [r1, y1] = BALE[j]; if (rho <= r1) return y0 + (y1 - y0) * (rho - r0) / (r1 - r0); } return -0.47; };
    const pos = [], turns = 2.5;
    for (const sg of [-1, 1]) for (let i = 0; i < n; i++) {
      const P = t => { const a = t * turns * Math.PI * 2, rho = 0.12 + 0.72 * t, y = sg * (-endY(rho) + 0.01); return [rho, a, y]; };
      const quad = [];
      for (const t of [i / n, (i + 1) / n]) { const [rho, a, y] = P(t); for (const o of [-0.045, 0.045]) quad.push([Math.cos(a) * (rho + o), y, Math.sin(a) * (rho + o)]); }
      const [A, B, C, D] = quad, tri = sg > 0 ? [A, C, B, B, C, D] : [A, B, C, B, D, C];
      for (const p of tri) pos.push(...p);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }),
  // a band of twine round a bale (as GEO.bale), 1 wide along its axis, a little proud and rounded
  baleBand: (seg = 20) => geo(`baleBand${seg}`, () => lathe([[1, -0.5], [1.03, 0], [1, 0.5]], seg)),
  // a lamp post's parts, in metres: its foot (a disc flaring up into the post), the post turned with a collar at
  // 0.62 of its height and another under its lantern (h tall), and the lantern's roof (a four-sided cap whose sides
  // curve in to the top, its eave flared out)
  lampFoot: (seg = 12) => geo(`lampFoot${seg}`, () => lathe([[0.18, 0], [0.18, 0.05], [0.15, 0.075], [0.105, 0.12], [0.075, 0.2], [0.058, 0.32]], seg)),
  lampShaft: (h, seg = 10) => geo(`lampShaft${h}:${seg}`, () => lathe([[0.058, 0.3], [0.046, h * 0.5], [0.044, h * 0.59], [0.068, h * 0.6], [0.072, h * 0.63], [0.046, h * 0.645],
    [0.04, h - 0.14], [0.06, h - 0.11], [0.072, h - 0.05], [0.06, h]], seg)),
  lampRoof: () => geo('lampRoof', () => { const g = lathe([[0.215, 0], [0.22, 0.03], [0.16, 0.065], [0.1, 0.12], [0.056, 0.2], [0.04, 0.25], [0, 0.26]], 4).toNonIndexed(); g.computeVertexNormals(); return g; }),
  // a barrel's body, 1 across at its belly and 1 tall, standing on 0: staves bulging out to the middle, each its own
  // shade and a little darker at its edges (so they read apart without ink); smooth all round, open at its ends.
  // Its own colours
  barrel: (n = 14) => geo(`barrel${n}`, () => {
    const ts = [0, 0.15, 0.32, 0.5, 0.68, 0.85, 1], r = seeded(4111 + n), pos = [], nor = [], col = [];
    for (let j = 0; j < n; j++) {
      const sh = 0.87 + r() * 0.24, as = [0, 0.5, 1].map(u => ((j + u) / n) * Math.PI * 2), edge = [0.76, 1, 0.76];
      const V = (t, q) => [Math.cos(as[q]) * barrelR(t), t, Math.sin(as[q]) * barrelR(t)];
      const N = (t, q) => { const v = new THREE.Vector3(Math.cos(as[q]), -barrelD(t), Math.sin(as[q])).normalize(); return [v.x, v.y, v.z]; };
      for (let i = 0; i < ts.length - 1; i++) for (let q = 0; q < 2; q++)
        for (const [t, qq] of [[ts[i], q], [ts[i + 1], q + 1], [ts[i], q + 1], [ts[i], q], [ts[i + 1], q], [ts[i + 1], q + 1]]) {
          pos.push(...V(t, qq)); nor.push(...N(t, qq)); const k = sh * edge[qq]; col.push(k, k, k);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }),
  // a barrel's chime (in GEO.barrel's frame): the staves' ends round its top and down inside to the lid
  barrelChime: (n = 14) => geo(`barrelChime${n}`, () => lathe([[barrelR(1), 1], [barrelR(1) - 0.045, 1], [barrelR(1) - 0.045, 0.955]], n)),
  // an iron hoop round a barrel (in GEO.barrel's frame) from t - w/2 to t + w/2 of its height, following the
  // staves' bulge and standing proud of them by `out`
  barrelHoop: (t, w = 0.07, out = 0.03, n = 14) => geo(`barrelHoop${t}:${w}:${out}:${n}`, () => {
    const y0 = t - w / 2, y1 = t + w / 2, at = (y, o) => [barrelR(y) + o, y];
    return lathe([at(y0, 0.002), at(y0 + w * 0.2, out), at(y1 - w * 0.2, out), at(y1, 0.002)], n);
  }),
  // half a ring of rope (a crate's handle): radius 1, tube 0.2, the arc over +y in the xy plane; its normals lean
  // towards +z, so against a surface facing +z it shades softly and draws no ink
  ropeLoop: (low = false) => geo(`ropeLoop${low}`, () => leanTo(new THREE.TorusGeometry(1, 0.2, low ? 4 : 5, low ? 6 : 9, Math.PI), [0, 0, 1], 3)),
  // painted-on and nailed-on things that shade as the surface they lie on (so they draw no ink against it, though
  // they are in the outlined kind): a unit box with all its normals along +z (or +y), a unit square and a disc of
  // radius 1 facing +z
  flatBox: (axis = 'z') => geo(`flatBox${axis}`, () => leanTo(new THREE.BoxGeometry(1, 1, 1), axis === 'y' ? [0, 1, 0] : [0, 0, 1], 1e6)),
  decal: () => geo('decal', () => new THREE.PlaneGeometry(1, 1)),
  dot: (n = 8) => geo(`dot${n}`, () => new THREE.CircleGeometry(1, n)),
  // a column's base moulding (a torus round its foot, standing on 0) and its capital's flare (widening up to 1),
  // for a shaft of radius 0.5
  colBase: (seg = 16) => geo(`colBase${seg}`, () => lathe([[0.62, 0], [0.64, 0.35], [0.56, 0.8], [0.5, 1]], seg)),
  colFlare: (seg = 16) => geo(`colFlare${seg}`, () => lathe([[0.46, 0], [0.5, 0.35], [0.58, 0.72], [0.66, 1]], seg)),
});

// ---------- island edges (W.ground): a rounded turf roll and cliffs in layers of rock ----------
// a closed loop's outward normals (interior on the left, as contours() gives them), its length along each point
// and in all
function loopFrame(l) {
  const n = l.length, nrm = [], s = [0];
  for (let i = 0; i < n; i++) {
    const a = l[(i - 1 + n) % n], b = l[(i + 1) % n];
    const nx = -(b.y - a.y), nz = b.x - a.x, len = Math.hypot(nx, nz) || 1;
    nrm.push([nx / len, nz / len]);
    if (i) s.push(s[i - 1] + l[i].distanceTo(l[i - 1]));
  }
  return { n, nrm, s, P: s[n - 1] + l[n - 1].distanceTo(l[0]) };
}
// sweep a profile round a loop: prof(i) gives point i's rows top down, each [out, dy, shade] (out: along its
// outward normal); normals come from each point's own profile, smooth down a run of rows, and a row marked 'break'
// ends one run and starts the next, a crisp edge between them (every point's rows must pair up with its neighbours')
function sweep(l, y, nrm, prof, pos, nor, col) {
  const n = l.length, P = l.map((_, i) => prof(i));
  const vert = (i, r) => [l[i].x + nrm[i][0] * r[0], y + r[1], l[i].y + nrm[i][1] * r[0]];
  // a profile normal for row k, from the segments either side of it within the run lo..hi
  const pn = (rows, k, lo, hi, i) => {
    let o = 0, u = 0;
    for (const [a, b] of [[k - 1, k], [k, k + 1]]) {
      if (a < lo || b > hi) continue;
      const dO = rows[b][0] - rows[a][0], dY = rows[b][1] - rows[a][1], len = Math.hypot(dO, dY) || 1;
      o += -dY / len; u += dO / len;
    }
    return norm3(nrm[i][0] * o, u, nrm[i][1] * o);
  };
  const rows = P[0].length, cut = [0];
  for (let k = 1; k < rows - 1; k++) if (P[0][k][3] === 'break') cut.push(k);
  cut.push(rows - 1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, A = P[i], B = P[j];
    for (let c = 0; c < cut.length - 1; c++) {
      const lo = cut[c], hi = cut[c + 1];
      for (let k = lo; k < hi; k++) {
        const a = vert(i, A[k]), b = vert(j, B[k]), cc = vert(j, B[k + 1]), d = vert(i, A[k + 1]);
        const na = pn(A, k, lo, hi, i), nb = pn(B, k, lo, hi, j), nc = pn(B, k + 1, lo, hi, j), nd = pn(A, k + 1, lo, hi, i);
        pos.push(...a, ...d, ...b, ...b, ...d, ...cc);
        nor.push(...na, ...nd, ...nb, ...nb, ...nd, ...nc);
        for (const r of [A[k], A[k + 1], B[k], B[k], A[k + 1], B[k + 1]]) col.push(r[2], r[2], r[2]);
      }
    }
  }
}
const geoOf = (pos, nor, col) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
};
// The turf's edge as a soft roll instead of a plain band: from the flat top (whose edge is the loop) it rounds out
// by `out` and down, then tucks back under to the cliff `lip + 0.15` inside; its foot hangs `depth` below the top,
// and further (`drip`) in rounded tongues along the shore, like icing over the edge of a cake, their spacing and
// phase from a seeded source of their own. Its colour darkens a little as it turns under.
export function turfRoll(loops, y, { lip = 0.25, depth = 0.35, out = 0.08, drip = 0, low = false, seed = 1 } = {}) {
  const pos = [], nor = [], col = [], R = Math.min(0.16, depth * 0.5);
  for (const l of loops) {
    const { nrm, s, P } = loopFrame(l), r = seeded(seed + l.length * 31), T = 6.283 / P;
    const m1 = Math.max(3, Math.round(P / 2.3)), m2 = Math.max(1, Math.round(P / 6.1)), p1 = r() * 6.283, p2 = r() * 6.283;
    sweep(l, y, nrm, i => {
      const t = s[i] * T;
      const f = drip ? Math.pow(0.5 + 0.5 * Math.sin(t * m1 + p1), 1.6) * (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * m2 + p2))) : 0;
      const D = depth + drip * f;
      // (a shallow lip, as on drifts, terraces and crater rims, rounds over in one bend, as on phones)
      return low || depth < 0.2
        ? [[0, 0, 1], [out * 0.8, -R * 0.7, 1], [-(lip + 0.15), -D, 0.8]]
        : [[0, 0, 1], [out, -R * 0.55, 1], [out * 0.75, -D + R * 0.4, 0.93], [-(lip + 0.15), -D, 0.8]];
    }, pos, nor, col);
  }
  return geoOf(pos, nor, col);
}
// A cliff wall in layers of rock, in place of wallGeometry's flat bands: each layer is a slab whose top edge rounds
// out from the seam above it and whose face leans back in as it goes down, to where the next one rounds out from
// under it, so every seam is a crisp shadowed line; the whole wall wanders in and out along the shore and the seams
// rise and fall as wallGeometry's did. Thin layers near the top, thicker lower down. Darker just under the turf
// (`under`) and where it is wet at the waterline (seaY); below the sea it is one plain face. Phones get the layers as
// plain faces without seams. rng is asked for the jag exactly as wallGeometry asks it, and drng as often and in the
// same order (the layers themselves draw from a seeded source of their own).
export function layerWall(loops, y0, y1, { taper = 0, jag = 0, rng = Math.random, strata = null, drng = rng, seaY = null, under = false, low = false, seed = 1 } = {}) {
  const pos = [], nor = [], col = [], H = y0 - y1, wave = strata?.wave ?? 0;
  if (strata && H > strata.h * 1.4) {
    const n = Math.max(2, Math.round(H / strata.h));
    for (let k = 1; k < n; k++) { drng(); drng(); }
    for (let k = 0; k < n; k++) drng();
  }
  const r = seeded(seed), ledge = strata ? strata.ledge / 0.14 : 0;
  // the layers, top down: [depth of its top, how far out it stands, shade]
  const bands = [];
  if (strata) {
    let d = 0, t = Math.max(0.6, strata.h * 0.6), k = 0;
    while (d < H) {
      bands.push([d, (r() - 0.5) * 0.08 * ledge, strata.shades[k % strata.shades.length] * (0.97 + r() * 0.06)]);
      // (a layer wholly under the sea runs down to the foot)
      if (seaY !== null && k > 0 && y0 - d + wave < seaY - 0.6) break;
      d += t * (0.8 + r() * 0.4); t = Math.min(t * 1.4, strata.h * 1.8); k++;
      if (H - d < t * 0.5) break;
    }
  } else bands.push([0, 0, 1]);
  for (const l of loops) {
    const jags = l.map(() => (jag ? (rng() - 0.5) * jag : 0));
    const ph = drng() * 6.283;
    const { n, nrm, s, P } = loopFrame(l), T = 6.283 / P, mw = Math.max(2, Math.round(n / 14));
    const m3 = Math.max(2, Math.round(P / 5.3)), m4 = Math.max(3, Math.round(P / 2.1)), m5 = Math.max(3, Math.round(P / 3.3));
    const q = [r() * 6.283, r() * 6.283], qk = bands.map(() => r() * 6.283), q5 = r() * 6.283;
    sweep(l, y0, nrm, i => {
      const t = s[i] * T;
      // inwards at depth dd (taper and jag, all of it at the foot)
      const inw = dd => (dd >= H ? taper + jags[i] : (taper + jags[i] * 0.6) * (dd / H));
      const seam = k => (k === 0 ? 0 : k >= bands.length ? H : Math.min(H * 0.97, bands[k][0] + Math.sin(t * mw + ph + k * 1.7) * wave));
      const tone = 1 + Math.sin(t * m5 + q5) * 0.03;
      // the whole wall wanders in and out together (each layer a little on its own), so a seam never turns over
      const wob = (Math.sin(t * m3 + q[0]) * 0.05 + Math.sin(t * m4 + q[1]) * 0.025) * (strata ? 1 : 0.4);
      const shade = (sh, dd) => {
        let c = sh * tone;
        if (under) c *= 1 - 0.2 * (1 - smooth01(dd / 0.45));
        if (seaY !== null) c *= 1 - 0.18 * (1 - smooth01((y0 - dd - seaY + 0.1) / 0.45));
        return c;
      };
      const rows = [];
      for (let k = 0; k < bands.length; k++) {
        const d0 = seam(k), d1 = seam(k + 1), th = d1 - d0, [, f0, sh] = bands[k], last = k === bands.length - 1;
        const f = f0 + wob + (strata ? Math.sin(t * m4 * 0.5 + qk[k]) * 0.015 : 0);
        // (with no turf over it, the wall's top edge meets the flat top's edge exactly)
        const open = k === 0 && !under, ch = Math.min(0.12, th * 0.2);
        const row = (dd, o, mark) => { const v = [o - inw(dd), -dd, shade(sh, dd)]; if (mark) v.push(mark); return v; };
        const sunk = seaY !== null && k > 0 && y0 - bands[k][0] + wave < seaY - 0.6; // (the same for every point)
        if (low || sunk || !strata) rows.push(row(d0, open ? 0 : f, k && !low ? 'break' : 0));
        else {
          rows.push(row(d0, open ? 0 : f - ch, k ? 'break' : 0));
          rows.push(row(d0 + ch * 1.6, f + 0.1));
        }
        if (last) rows.push(row(H, f));
      }
      return rows;
    }, pos, nor, col);
  }
  return geoOf(pos, nor, col);
}
// a stone slab, 1 each way, standing on its middle: a squarish plan with its corners cut c in (each point pulled about
// by up to jit), lo times as wide at its foot, its top edge rounded in to hi times as wide; its faces lean their
// light a little towards its corners (softFacets). 44 triangles. r: its random source
function slabGeo(r, c, lo, hi, jit) {
  const plan = [], pos = [];
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const j = () => (r() - 0.5) * jit;
    // round each corner: two points either side of it
    const a = [sx * (0.5 + j()), sz * (0.5 - c + j())], b = [sx * (0.5 - c + j()), sz * (0.5 + j())];
    plan.push(...(sx * sz > 0 ? [a, b] : [b, a]));
  }
  const mid = 0.1 + (r() - 0.5) * 0.1, top = 0.5 - r() * jit, tilt = (r() - 0.5) * jit;
  const ring = (y, sc, dy = 0) => plan.map(([x, z]) => [x * sc, y + dy * x, z * sc]);
  const L = ring(-0.5, lo), M = ring(mid, 1), H = ring(top, hi, tilt);
  const tri = (A, B, C) => pos.push(...A, ...B, ...C);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    for (const [P, Q] of [[L, M], [M, H]]) { tri(P[i], Q[i], Q[j]); tri(P[i], Q[j], P[j]); }
    if (i > 0 && i < 7) { tri(H[0], H[i + 1], H[i]); tri(L[0], L[i], L[i + 1]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return softFacets(outward(g), 0.45);
}
// a convex shape built one way round or the other: every face turned to look outwards (away from its middle)
function outward(g) {
  const pa = g.attributes.position, na = g.attributes.normal, cc = new THREE.Vector3(), nn = new THREE.Vector3();
  let flip = 0;
  for (let i = 0; i < pa.count; i += 3) {
    cc.set(0, 0, 0); for (let q = 0; q < 3; q++) cc.x += pa.getX(i + q) / 3, cc.y += pa.getY(i + q) / 3, cc.z += pa.getZ(i + q) / 3;
    flip += nn.fromBufferAttribute(na, i).dot(cc) < 0 ? 1 : -1;
  }
  if (flip > 0) {
    for (let i = 0; i < pa.count; i += 3) { const x = pa.getX(i + 1), y = pa.getY(i + 1), z = pa.getZ(i + 1); pa.setXYZ(i + 1, pa.getX(i + 2), pa.getY(i + 2), pa.getZ(i + 2)); pa.setXYZ(i + 2, x, y, z); }
    g.computeVertexNormals();
  }
  return g;
}
// a shape's normals leaned towards n (k: how strongly; a large k sets them all to n)
function leanTo(g, n, k) {
  const na = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < na.count; i++) { v.fromBufferAttribute(na, i).addScaledVector(new THREE.Vector3(...n), k).normalize(); na.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
// a barrel's radius at t of its height (GEO.barrel: 0.5 at its belly, 0.43 at its ends) and its slope
const barrelR = t => 0.43 + 0.07 * Math.sin(Math.PI * t), barrelD = t => 0.07 * Math.PI * Math.cos(Math.PI * t);
// a round bale's profile (GEO.bale): radius 1, 1 long
const BALE = [[0, -0.5], [0.35, -0.494], [0.7, -0.483], [0.88, -0.468], [0.97, -0.43], [1, -0.36], [1, 0.36], [0.97, 0.43], [0.88, 0.468], [0.7, 0.483], [0.35, 0.494], [0, 0.5]];
// a round shape turned from a profile [[radius, y], ...] (bottom to top), smooth all round
const lathe = (prof, seg) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);
// a sheet of moss in rounded tongues of the lengths ls, side by side (a fringe hanging from an edge, or a patch
// creeping up from a foot): place(f, v) is the point v along the tongues from the sheet's edge at f across (0 to 1),
// out(f) a direction its face looks. m columns across, two rows down; smooth. A one-off shape (for own)
export function mossTongues(place, out, ls, { m = 12, base = 0.05 } = {}) {
  const n = ls.length, pos = [], idx = [];
  const len = f => {
    let best = base;
    ls.forEach((l, j) => { const t = (f - (j + 0.5) / n) / (0.44 / n); if (Math.abs(t) < 1) best = Math.max(best, base + (l - base) * Math.sqrt(1 - t * t)); });
    return best;
  };
  for (let i = 0; i <= m; i++) { const f = i / m, L = len(f); for (const v of [0, L * 0.6, L]) pos.push(...place(f, v)); }
  for (let i = 0; i < m; i++) for (let q = 0; q < 2; q++) { const A = i * 3 + q, B = (i + 1) * 3 + q; idx.push(A, B, B + 1, A, B + 1, A + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, Math.round(m / 2) * 3);
  if (n0.dot(new THREE.Vector3(...out(0.5))) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
const smooth01 = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

// ---------- second pass helpers: worlds and landmarks ----------

// gentle waves over space, between -1 and 1, a set of their own for each s: broad bumps in a stone's skin, patches
// of lichen and moss
export function wave3(x, y, z, s = 0) {
  const a = s * 1.7 + 0.3, b = s * 2.3 + 1.1, c = s * 0.9 + 2.2;
  return 0.45 * Math.sin(x * 1.9 + a + Math.sin(z * 1.3 + b)) * Math.cos(y * 1.6 + c)
    + 0.35 * Math.sin((y + z) * 2.7 + b * 1.4 + Math.sin(x * 2.1 + c))
    + 0.2 * Math.sin((x - y) * 4.3 + c * 2.1 + z * 3.1);
}

// an ivy leaf: three pointed lobes, its stalk at the origin and its tip a unit up (+y), facing +z, a little cupped;
// seen from both sides. Cached.
let ivy = null;
export function ivyLeaf() {
  if (ivy) return ivy;
  const sh = new THREE.Shape(), pts = [[0, 0.1], [-0.26, 0], [-0.52, 0.2], [-0.36, 0.44], [-0.18, 0.5], [0, 0.98], [0.18, 0.5], [0.36, 0.44], [0.52, 0.2], [0.26, 0]];
  sh.moveTo(...pts[0]);
  for (const q of pts.slice(1)) sh.lineTo(...q);
  const g = new THREE.ShapeGeometry(sh).toNonIndexed(), pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) pa.setZ(i, -0.18 * pa.getX(i) ** 2);
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const n = pa.count, P = new Float32Array(n * 6), N = new Float32Array(n * 6), na = g.attributes.normal;
  for (let i = 0; i < n; i++) {
    P.set([pa.getX(i), pa.getY(i), pa.getZ(i)], i * 3); N.set([na.getX(i), na.getY(i), na.getZ(i)], i * 3);
    // (the back: each triangle turned round)
    const j = i - (i % 3) + [0, 2, 1][i % 3];
    P.set([pa.getX(j), pa.getY(j), pa.getZ(j) - 0.004], (n + i) * 3); N.set([-na.getX(j), -na.getY(j), -na.getZ(j)], (n + i) * 3);
  }
  g.dispose();
  ivy = new THREE.BufferGeometry();
  ivy.setAttribute('position', new THREE.BufferAttribute(P, 3));
  ivy.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  ivy.userData.shared = true;
  return ivy;
}

// a lily pad: a round leaf a unit across in radius, lying flat (facing +y) with a notch cut to its middle along +x,
// a little domed at the middle and turned up at its rim, veins running out from the middle a shade darker, the rim
// a shade lighter (in its own shades, which multiply its colour). Cached.
let pad = null;
export function padGeo() {
  if (pad) return pad;
  const n = 18, gap = 0.32, pos = [], col = [], rings = [0, 0.35, 0.75, 1];
  const at = (a, r) => [Math.cos(a) * r, 0.04 * (1 - r) ** 2 + 0.9 * Math.max(0, r - 0.8) ** 2, Math.sin(a) * r];
  const shadeAt = (j, r) => (j % 2 ? 0.92 : 1) * (0.92 + 0.14 * r);
  for (let j = 0; j < n; j++) {
    const a0 = gap / 2 + ((Math.PI * 2 - gap) * j) / n, a1 = gap / 2 + ((Math.PI * 2 - gap) * (j + 1)) / n;
    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1], k0 = shadeAt(j, r0), k1 = shadeAt(j, r1);
      const A = at(a0, r0), B = at(a1, r0), C = at(a1, r1), D = at(a0, r1);
      pos.push(...A, ...B, ...C, ...A, ...C, ...D);
      col.push(k0, k0, k0, k0, k0, k0, k1, k1, k1, k0, k0, k0, k1, k1, k1, k1, k1, k1);
    }
  }
  pad = new THREE.BufferGeometry();
  pad.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  pad.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  smoothNormals(pad, 60);
  pad.userData.shared = true;
  return pad;
}
// a blade of a reed or a rush: a unit long up +y, 0.1 wide at its foot and pointed, bending over towards +z as it
// rises; seen from both sides. Cached.
let blade = null;
export function bladeGeo() {
  if (blade) return blade;
  const m = 5, pos = [];
  const at = (t, s) => [s * 0.05 * (1 - t), t * (1 - 0.15 * t * t), 0.38 * t * t];
  for (let i = 0; i < m; i++) {
    const t0 = i / m, t1 = (i + 1) / m, A = at(t0, -1), B = at(t0, 1), C = at(t1, 1), D = at(t1, -1);
    pos.push(...A, ...B, ...C, ...A, ...C, ...D, ...A, ...C, ...B, ...A, ...D, ...C);
  }
  blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  blade.computeVertexNormals();
  blade.userData.shared = true;
  return blade;
}

// A dressed stone for walling: a unit box whose face (+z) is chamfered all round, so its edges catch the light and
// the joints between stones read; no back (it lies against earth). 18 triangles, flat-shaded. Cached.
let wallStone = null;
export function stoneGeo() {
  if (wallStone) return wallStone;
  const b = 0.16, pos = [];
  const quad = (a, c, d, e) => pos.push(...a, ...c, ...d, ...a, ...d, ...e);
  // the face, pulled in by b; the outer rim a step back; the back edge
  const F = (x, y) => [x * (0.5 - b), y * (0.5 - b), 0.5], O = (x, y) => [x * 0.5, y * 0.5, 0.5 - b], K = (x, y) => [x * 0.5, y * 0.5, -0.5];
  quad(F(-1, -1), F(1, -1), F(1, 1), F(-1, 1));
  const rim = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = rim[i], [cx, cy] = rim[(i + 1) % 4];
    quad(O(ax, ay), O(cx, cy), F(cx, cy), F(ax, ay));
    quad(K(ax, ay), K(cx, cy), O(cx, cy), O(ax, ay));
  }
  wallStone = new THREE.BufferGeometry();
  wallStone.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wallStone.computeVertexNormals();
  wallStone.userData.shared = true;
  return wallStone;
}

// An ear of wheat: a plump spindle a unit high on y = 0, five-sided, its grains stepping a little out and in up its
// length, flat-shaded. Cached.
let ear = null;
export function earGeo() {
  if (ear) return ear;
  const pts = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6, r = 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.04)), 0.45) * (i % 2 ? 1 : 0.86) + 0.001; pts.push(new THREE.Vector2(r, t)); }
  ear = new THREE.LatheGeometry(pts, 5).toNonIndexed();
  ear.deleteAttribute('uv');
  ear.computeVertexNormals();
  ear.userData.shared = true;
  return ear;
}

// A cabbage's outer leaves: five broad leaves round a middle left open for its head, a unit out, cupped up towards
// their wavy edges, each paler down its midrib; seen from both sides. Its shades multiply its colour. Cached.
let cabbage = null;
export function cabbageGeo() {
  if (cabbage) return cabbage;
  const pos = [], col = [];
  for (let k = 0; k < 5; k++) {
    const a0 = (k / 5) * Math.PI * 2 + (k % 2) * 0.2, n = 6, span = 0.62;
    const P = (r, f) => { const a = a0 + f * span; return [Math.cos(a) * r, 0.55 * r * r - 0.1 * r, Math.sin(a) * r]; };
    const base = P(0.22, 0);
    const edge = i => { const f = i / n * 2 - 1; return P((1 - 0.28 * f * f) * (1 + 0.06 * Math.sin(i * 2.7 + k)), f); };
    const shadeAt = i => { const f = Math.abs(i / n * 2 - 1); return 1.15 - 0.3 * f - (i % 2) * 0.06; };
    for (let i = 0; i < n; i++) {
      const A = edge(i), B = edge(i + 1), kp = 0.7, kq = shadeAt(i), kr = shadeAt(i + 1);
      pos.push(...base, ...A, ...B, ...base, ...B, ...A);
      col.push(kp, kp, kp, kq, kq, kq, kr, kr, kr, kp, kp, kp, kr, kr, kr, kq, kq, kq);
    }
  }
  cabbage = new THREE.BufferGeometry();
  cabbage.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cabbage.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  cabbage.computeVertexNormals();
  cabbage.userData.shared = true;
  return cabbage;
}

// A pumpkin: eight ribs bulging between deep grooves, a unit round and `H` high on y = 0, squat, its top and foot
// dimpled; smooth-shaded, its grooves and foot darker (shades multiply its colour). Phones: half the columns. Cached.
const pumpkins = {};
export function pumpkinGeo(low = false) {
  const key = low ? 'low' : 'hi';
  if (pumpkins[key]) return pumpkins[key];
  const NC = low ? 16 : 32, NR = low ? 6 : 9, H = 1.1, pos = [], col = [], idx = [];
  for (let i = 0; i <= NR; i++) {
    const th = (i / NR) * Math.PI, c = Math.cos(th), sn = Math.sin(th);
    const y = (H / 2) * (1 - c) + (c > 0 ? 0.05 * Math.pow(c, 8) : -0.13 * Math.pow(-c, 8));
    for (let j = 0; j <= NC; j++) {
      const ph = (j / NC) * Math.PI * 2, u = ((j / NC) * 8) % 1, b = Math.pow(Math.sin(Math.PI * u), 0.6);
      const r = Math.pow(sn, 0.75) * (1 - 0.13 * (1 - b));
      pos.push(Math.sin(ph) * r, y, Math.cos(ph) * r);
      const k = (0.8 + 0.2 * b) * (0.86 + 0.18 * y / H);
      col.push(k, k, k);
    }
  }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NC; j++) {
    const a = i * (NC + 1) + j, b2 = a + NC + 1;
    idx.push(a, a + 1, b2, a + 1, b2 + 1, b2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // (the seam's two columns share one normal, so it doesn't show)
  const n = g.attributes.normal;
  for (let i = 0; i <= NR; i++) {
    const a = i * (NC + 1), e = a + NC, x = n.getX(a) + n.getX(e), y = n.getY(a) + n.getY(e), z = n.getZ(a) + n.getZ(e), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(e, x / l, y / l, z / l);
  }
  g.userData.shared = true;
  return (pumpkins[key] = g);
}

// A pumpkin leaf: broad and round with five shallow lobes, its stalk at the origin and the leaf reaching out along +z
// about a unit, lying flat with its edges cupped up and rippled; paler at its middle and down five veins, darker at
// its edge; seen from both sides. Shades multiply its colour. Cached.
let pleaf = null;
export function pumpkinLeafGeo() {
  if (pleaf) return pleaf;
  const pos = [], col = [], n = 20, mid = [0, 0.06, 0.5];
  const edge = i => {
    const a = (i / n) * Math.PI * 2, lobe = 1 - 0.16 * Math.pow(Math.abs(Math.sin(a * 2.5)), 0.7), r = 0.5 * lobe * (Math.abs(Math.sin(a / 2)) < 0.12 ? 0.6 : 1);
    return [Math.sin(a) * r, 0.1 + 0.05 * Math.sin(a * 9), 0.5 - Math.cos(a) * r];
  };
  const shadeAt = i => 0.82 + (i % 4 === 0 ? 0.16 : 0);
  for (let i = 0; i < n; i++) {
    const A = edge(i), B = edge(i + 1), km = 1.16, ka = shadeAt(i), kb = shadeAt(i + 1);
    pos.push(...mid, ...A, ...B, ...mid, ...B, ...A);
    col.push(km, km, km, ka, ka, ka, kb, kb, kb, km, km, km, kb, kb, kb, ka, ka, ka);
  }
  pleaf = new THREE.BufferGeometry();
  pleaf.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  pleaf.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  pleaf.computeVertexNormals();
  pleaf.userData.shared = true;
  return pleaf;
}

// A heap of snow: a smooth, low dome a unit round on y = 0, a little fuller at its shoulders than a half ball, its
// foot flaring out softly into the ground; smooth-shaded. Phones: fewer segments. Cached.
const mounds = {};
export function snowMoundGeo(low = false) {
  const key = low ? 'low' : 'hi';
  if (mounds[key]) return mounds[key];
  const pts = [];
  for (let i = 0; i <= 7; i++) { const t = i / 7, a = t * Math.PI / 2; pts.push(new THREE.Vector2(i === 7 ? 0 : Math.cos(a) * (1 + 0.12 * Math.pow(1 - t, 3)), Math.pow(Math.sin(a), 0.85))); }
  const g = new THREE.LatheGeometry(pts, low ? 9 : 18);
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  g.userData.shared = true;
  return (mounds[key] = g);
}

// A snow drift shaped by the wind, which blows along +x: a heap with a long, full, rounded slope up from the windward
// toe (-x) to a low crest set back from its lee edge, the crest rolling over into a soft, rounded lip that overhangs
// a little; under it a short lee face, gently tucked in, drops to the lee toe. Oval in plan, its ends bent a touch
// downwind and rounding down to nothing. About 1.9 long, 2 across and 0.9 high, on y = 0, open underneath.
// Smooth-shaded all over (the lip is rounded, not a crease); the lip's underside and the lee face a faint blue
// (shades multiply its colour). Phones: fewer stations and section points. Cached.
const drifts = {};
export function driftGeo(low = false) {
  const key = low ? 'low' : 'hi';
  if (drifts[key]) return drifts[key];
  // the section along the wind, windward toe to lee toe: [x, y, shade]
  const P0 = [[-1.0, 0, 0.96], [-0.78, 0.1, 0.98], [-0.55, 0.27, 1], [-0.32, 0.46, 1], [-0.1, 0.63, 1], [0.1, 0.76, 1],
    [0.28, 0.85, 1], [0.42, 0.89, 1], [0.52, 0.885, 1], [0.59, 0.86, 1], [0.63, 0.82, 0.97], [0.645, 0.77, 0.94],
    [0.635, 0.72, 0.92], [0.64, 0.6, 0.9], [0.68, 0.4, 0.91], [0.74, 0.2, 0.94], [0.82, 0.05, 0.96], [0.86, 0, 0.97]];
  const sec = low ? P0.filter((_, i) => [0, 2, 4, 6, 8, 10, 11, 13, 15, 17].includes(i)) : P0, n = sec.length, M = low ? 7 : 15;
  const pos = [], col = [], idx = [];
  for (let j = 0; j < M; j++) {
    const v = (j / (M - 1)) * 2 - 1, k = Math.sqrt(Math.max(0, 1 - v * v));
    for (const [px, py, sh] of sec) {
      pos.push(Math.pow(k, 0.5) * px + 0.3 * v * v, Math.pow(k, 0.7) * py, v);
      // (the lee's shade is bluer: less red and green than blue)
      col.push(sh * (sh < 1 ? 0.9 : 1), sh * (sh < 1 ? 0.95 : 1), 1);
    }
  }
  for (let j = 0; j < M - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.shared = true;
  return (drifts[key] = g);
}

// A cattail's head: a velvety sausage, 1 across and 2 long round its middle, rounded at both ends. Cached.
let cattail = null;
export function cattailGeo() {
  if (cattail) return cattail;
  cattail = new THREE.CapsuleGeometry(0.5, 1, 2, 6);
  cattail.deleteAttribute('uv');
  cattail.userData.shared = true;
  return cattail;
}

// A standing stone, worn by the weather: a block w × h × d standing on y = 0, its edges rounded (radius r), narrowing
// to `top` of its width at the top and leaning `lean` (sideways, as a share of h), its top domed by `dome` and
// tilted by `tilt` (metres from side to side), its sides wavering in and out by up to `waver` of its width (each
// side its own way), its faces gently uneven by `bump`, a corner or two of its top
// chipped off in flat cuts (`chips`), each stone its own by `seed`. Smooth-shaded. at(x, y, s) gives where the
// plain block's point (x, y) on its +z face (s = 1) or -z face (s = -1) lands on the stone and the way out of it
// there (carvings and ivy follow the stone's skin). low: fewer rows, the edges chamfered rather than rounded.
// Returns { geo, at }; geo is the caller's to free (Batch.own does).
export function menhirGeo(w, h, d, seed = 0, { top = 0.75, lean = 0, r = 0.08, bump = 0.02, dome = 0.08, tilt = 0, waver = 0.07, chips = 2, low = false, bottom = false, rows = 0.26 } = {}) {
  r = Math.min(r, w * 0.3, d * 0.3, h * 0.45);
  const hx = w / 2, hz = d / 2, rnd = seeded(seed * 977 + 13), step = low ? rows * 2 : rows, s0 = seed % 7;
  const lines = (lo, hi, rl, rh) => {
    const a = rl ? lo + r : lo, b = rh ? hi - r : hi, out = [];
    if (rl) { out.push(lo); if (!low) out.push(lo + r * 0.5); }
    const n = Math.max(1, Math.round((b - a) / step));
    for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n);
    if (rh) { if (!low) out.push(hi - r * 0.5); out.push(hi); }
    return out;
  };
  const X = lines(-hx, hx, true, true), Y = lines(0, h, false, true), Z = lines(-hz, hz, true, true);
  const sides = [0, 1, 2, 3].map(() => [(rnd() - 0.3) * waver, 1.6 + rnd() * 1.6, rnd() * 6.283]);
  const side = ([a, f, ph], t) => 1 + a * Math.sin(t * f + ph) * Math.min(1, t * 4);
  // the chips: flat cuts across corners of the top, each a little way in from the corner's furthest reach
  const cuts = [];
  for (let i = 0; i < chips; i++) {
    const sx = rnd() < 0.5 ? -1 : 1, sz = rnd() < 0.5 ? -1 : 1;
    const n = new THREE.Vector3(sx * (0.45 + rnd() * 0.3), 0.55 + rnd() * 0.3, sz * (0.3 + rnd() * 0.4)).normalize();
    cuts.push({ n, k: 0, depth: Math.min(w, d) * (0.1 + rnd() * 0.12) });
  }
  const v = new THREE.Vector3();
  const place = (px, py, pz, out, cut = true) => {
    const ix = Math.max(-hx + r, Math.min(hx - r, px)), iy = Math.min(py, h - r), iz = Math.max(-hz + r, Math.min(hz - r, pz));
    let dx = px - ix, dy = py - iy, dz = pz - iz;
    const l = Math.hypot(dx, dy, dz);
    if (l > 1e-6) { dx /= l; dy /= l; dz /= l; } else { dx = 0; dy = -1; dz = 0; }
    const b = py > 1e-4 ? bump * wave3(px * 2.4, py * 2.4, pz * 2.4, s0) : 0;
    let x = ix + dx * (l > 1e-6 ? r : 0) + dx * b, y = iy + dy * (l > 1e-6 ? r : 0) + dy * b, z = iz + dz * (l > 1e-6 ? r : 0) + dz * b;
    const kt = Math.max(0, Math.min(1, (py - h * 0.5) / (h * 0.5))), ks = kt * kt * (3 - 2 * kt);
    y += ks * (dome * (1 - 0.8 * (px / hx) ** 2) * (1 - 0.6 * (pz / hz) ** 2) + (tilt * px) / w);
    const f = py / h;
    x = x * (1 + (top - 1) * f) * side(sides[x < 0 ? 0 : 1], f) + lean * f * h;
    z = z * (1 + (top - 1) * 0.6 * f) * side(sides[z < 0 ? 2 : 3], f);
    out.set(x, y, z);
    if (cut) for (const c of cuts) { const t = out.dot(c.n) - c.k; if (t > 0) out.addScaledVector(c.n, -t); }
    return out;
  };
  // each cut sits `depth` in from the furthest its corner reaches
  for (const c of cuts) {
    let m = -Infinity;
    for (const x of X) for (const z of Z) m = Math.max(m, place(x, h, z, v, false).dot(c.n));
    c.k = m - c.depth;
  }
  const pos = [], A = [];
  // one face: a grid over axes u, v (their lines U, V) at fixed w = at; `out` the way out of it
  const face = (U, V, map, out) => {
    const grid = U.map((uu) => V.map((vv) => place(...map(uu, vv), new THREE.Vector3())));
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
      const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], e = grid[i][j + 1];
      const [ua, va, wa] = map(U[i], V[j]), [ub, vb, wb] = map(U[i + 1], V[j]), [uc, vc, wc] = map(U[i], V[j + 1]);
      // (the winding that faces out)
      const n = new THREE.Vector3(ub - ua, vb - va, wb - wa).cross(new THREE.Vector3(uc - ua, vc - va, wc - wa));
      if (n.dot(out) > 0) A.push(a, b, c, a, c, e); else A.push(a, c, b, a, e, c);
    }
  };
  face(X, Y, (x, y) => [x, y, hz], new THREE.Vector3(0, 0, 1));
  face(X, Y, (x, y) => [x, y, -hz], new THREE.Vector3(0, 0, -1));
  face(Z, Y, (z, y) => [hx, y, z], new THREE.Vector3(1, 0, 0));
  face(Z, Y, (z, y) => [-hx, y, z], new THREE.Vector3(-1, 0, 0));
  face(X, Z, (x, z) => [x, h, z], new THREE.Vector3(0, 1, 0));
  if (bottom) face(X, Z, (x, z) => [x, 0, z], new THREE.Vector3(0, -1, 0));
  for (const q of A) pos.push(q.x, q.y, q.z);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  smoothNormals(g, 42);
  const q1 = new THREE.Vector3(), q2 = new THREE.Vector3();
  const at = (x, y, s = 1) => {
    const p = place(x, y, s * hz, new THREE.Vector3());
    place(x + 0.01, y, s * hz, q1).sub(p); place(x, y + 0.01, s * hz, q2).sub(p);
    const n = q1.cross(q2).normalize().multiplyScalar(s);
    return { p, n: n.clone() };
  };
  return { geo: g, at };
}


// A tree stump, radius about 1 at its foot and 1 high (scale it by r and h): `body` is its bark, squat and flared,
// with five thick, rounded roots running out over the ground and diving into it, and bark ridges running up it (their
// crests lighter, the grooves and the foot darker: shades that multiply the bark's colour); `top` is the cut face
// at y = 1, in its own colours: pale wood with darker growth rings round a dark heart set a little off the middle,
// pale sapwood and a rim of bark, cracks running out from the heart and one in from the rim (use it in white).
// `at(a, y)`: the radius of the bark at angle a and height y (without its ridges). Phones: fewer sides, rings and no
// cracks. Cached.
const stumps = {};
export function stumpGeo(low = false) {
  const key = low ? 'low' : 'hi';
  if (stumps[key]) return stumps[key];
  const N = low ? 12 : 20, RF = low ? 3 : 5;
  const Y = low ? [-0.12, 0, 0.25, 0.92, 1] : [-0.12, 0, 0.08, 0.25, 0.55, 0.92, 1];
  const base = y => (y < 0 ? 1.12 : 0.9 + 0.22 * Math.pow(1 - y, 3)) * (y >= 1 ? 0.985 : 1);
  const at = (a, y) => base(y);
  const pos = [], col = [], idx = [];
  for (const y of Y) for (let i = 0; i <= N; i++) {
    const a = (i / N) * 6.2832, q = 0.5 + 0.5 * Math.cos(RF * a + 0.7 * Math.sin(3 * a + 1) + y * 0.8);
    const r = at(a, y) * (1 + 0.06 * (q - 0.5));
    pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    const fs = y < 0 ? 0.7 : 0.74 + 0.3 * Math.min(1, y / 0.6) ** 1.5, sh = fs * (0.82 + 0.22 * q);
    col.push(sh, sh, sh);
  }
  for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // the roots: each a thick, rounded ridge that leaves the trunk at about knee height (of the stump), tapers as it
  // runs out over the ground, bending a little, and dives into it, with bare ground between them
  // [angle, length, thickness, bend]
  const roots = low ? [[0.3, 0.8, 0.27, 0.1], [1.9, 0.7, 0.24, -0.1], [3.4, 0.85, 0.27, 0.12], [4.9, 0.7, 0.24, -0.08]]
    : [[0.3, 0.8, 0.27, 0.12], [1.55, 0.62, 0.22, -0.1], [2.55, 0.85, 0.28, 0.08], [3.8, 0.6, 0.21, -0.14], [4.95, 0.75, 0.25, 0.1]];
  const SS = low ? [0, 0.4, 0.75, 1] : [0, 0.28, 0.55, 0.8, 1], PH = low ? [-0.25, 0.9, 2.24, Math.PI + 0.25] : [-0.25, 0.75, 1.57, 2.39, Math.PI + 0.25];
  for (const [ra, L, t, bend] of roots) {
    const k0 = pos.length / 3;
    for (const sv of SS) {
      const a = ra + bend * sv, rho = 0.72 + (0.25 + L) * sv, yc = 0.2 * (1 - sv) - 0.08 * sv ** 3;
      const w = 1.25 * t * (1.3 - Math.pow(sv, 1.1)), v = w * 0.72, ca = Math.cos(a), sa = Math.sin(a);
      for (const ph of PH) {
        const lat = w * Math.cos(ph), y = yc + v * Math.sin(ph);
        pos.push(ca * rho - sa * lat, y, sa * rho + ca * lat);
        const sh = (0.8 + 0.24 * Math.min(1, Math.max(0, y) / 0.6) ** 1.5) * (0.84 + 0.18 * Math.max(0, Math.sin(ph)));
        col.push(sh, sh, sh);
      }
    }
    const n = PH.length;
    for (let j = 0; j < SS.length - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = k0 + j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  body.setIndex(idx);
  body.computeVertexNormals();
  body.userData.shared = true;
  // the cut face: rings of colour from the heart (u = 0) out to the bark's edge (u = 1)
  const C = (h) => new THREE.Color(h);
  // (the growth rings are soft dark lines between the stops: one stop each)
  const stops = low
    ? [[0, 0x6e4628], [0.12, 0x7e5331], [0.2, 0xdcb17b], [0.5, 0xc0905a], [0.8, 0xeed3a0], [0.88, 0x7a4e30], [1, 0x6a4329]]
    : [[0, 0x6e4628], [0.11, 0x7e5331], [0.17, 0xdcb17b], [0.32, 0xb88550], [0.45, 0xe2ba84], [0.58, 0xbb8a55], [0.7, 0xe6c28e],
      [0.79, 0xc0905a], [0.86, 0xf0d6a4], [0.89, 0x7a4e30], [1, 0x6a4329]];
  const cx = 0.12, cz = -0.08, tp = [], tc = [], ti = [];
  const rim = i => { const a = (i / N) * 6.2832, q = 0.5 + 0.5 * Math.cos(RF * a + 0.7 * Math.sin(3 * a + 1) + 0.8), r = at(a, 1) * (1 + 0.06 * (q - 0.5)); return [Math.cos(a) * r, Math.sin(a) * r]; };
  const pt = (u, i) => { const [ex, ez] = rim(i); return [cx + (ex - cx) * u, cz + (ez - cz) * u]; };
  for (const [u, h] of stops) { const c = C(h); for (let i = 0; i <= N; i++) { const [px, pz] = pt(u, i); tp.push(px, 1, pz); tc.push(c.r, c.g, c.b); } }
  for (let j = 0; j < stops.length - 1; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    ti.push(a, b, c, b, d, c);
  }
  if (!low) {
    // cracks: dark slivers a hair over the face, three out from the heart and one in from the rim
    const dark = C(0x4a2e1a);
    const sliver = (u0, u1, i, w0, w1) => {
      const [ax, az] = pt(u0, i), [bx, bz] = pt(u1, i), dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l, k = tp.length / 3;
      tp.push(ax + nx * w0, 1.006, az + nz * w0, ax - nx * w0, 1.006, az - nz * w0, bx + nx * w1, 1.006, bz + nz * w1, bx - nx * w1, 1.006, bz - nz * w1);
      for (let m = 0; m < 4; m++) tc.push(dark.r, dark.g, dark.b);
      ti.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    };
    sliver(0.02, 0.42, 2, 0.03, 0.004); sliver(0.02, 0.36, 9, 0.028, 0.004); sliver(0.02, 0.3, 14, 0.025, 0.003); sliver(1.0, 0.68, 6, 0.04, 0.003);
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
  top.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  top.setAttribute('normal', new THREE.Float32BufferAttribute(tp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  top.setIndex(ti);
  top.userData.shared = true;
  return (stumps[key] = { body, top, at });
}

// A beach parasol's canopy, apex at (0, 1, 0), its rim of radius 1 at y = 0 (scale it): eight panels of fabric, the
// two returned geometries the even and the odd ones (put them in two colours). Each panel bellies over a gentle dome
// between its two ribs and sags a little between them, most towards the rim, so its edge is scalloped; a valance
// hangs from the rim, deeper in the middle of each panel and in the other panel's colour (so it's in the other
// geometry); the underside is the same fabric, darker. Seams at the ribs stay crisp. Phones: fewer steps. Cached.
const parasols = {};
export function parasolGeo(low = false) {
  const key = low ? 'low' : 'hi';
  if (parasols[key]) return parasols[key];
  const N = 8, M = low ? 2 : 4, K = low ? 3 : 5, out = [[[], [], []], [[], [], []]];
  const add = (g, pts, rows, cols, sh, flip) => {
    const [pos, col, idx] = out[g], k0 = pos.length / 3;
    for (const p of pts) { pos.push(...p); col.push(sh, sh, sh); }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = k0 + j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  };
  for (let p = 0; p < N; p++) {
    const a0 = (p / N) * 6.2832, da = 6.2832 / N, top = [], val = [];
    const at = (u, t) => {
      const a = a0 + t * da, sag = Math.sin(Math.PI * t), r = u * (Math.cos(da / 2) / Math.cos(a - a0 - da / 2)) * (1 - 0.05 * sag * u);
      return [Math.cos(a) * r, 1 - Math.pow(u, 1.4) - 0.09 * sag * u * u, Math.sin(a) * r];
    };
    for (let j = 0; j < K; j++) for (let i = 0; i <= M; i++) top.push(at(j / (K - 1), i / M));
    for (let j = 0; j < 2; j++) for (let i = 0; i <= M; i++) {
      const t = i / M, [x, y, z] = at(1, t);
      val.push([x * (1 + 0.012 * j), y - j * 0.3 * (0.55 + 0.45 * Math.sin(Math.PI * t)), z * (1 + 0.012 * j)]);
    }
    add(p % 2, top, K, M + 1, 1, false);
    add(p % 2, top, K, M + 1, 0.78, true);
    add((p + 1) % 2, val, 2, M + 1, 1, true);
    add((p + 1) % 2, val, 2, M + 1, 0.8, false);
  }
  return (parasols[key] = out.map(([pos, col, idx]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.userData.shared = true;
    return g;
  }));
}

// A starfish lying on y = 0, its arms' tips at radius 1 (scale it): one smooth, puffy body, its five arms rounding
// off at the tips, highest (y = 1) in the middle and along each arm's ridge; the tips and ridges a touch lighter, the
// hollows between the arms darker (shades that multiply its colour). Open underneath. Phones: fewer steps. Cached.
const stars = {};
export function starfishGeo(low = false) {
  const key = low ? 'low' : 'hi';
  if (stars[key]) return stars[key];
  const N = low ? 15 : 25, U = [0, 0.55, 1], pos = [], col = [], idx = [];
  for (const u of U) for (let i = 0; i <= N; i++) {
    const a = (i / N) * 6.2832, arm = Math.pow(0.5 + 0.5 * Math.cos(5 * a), 1.6), r = (0.4 + 0.6 * arm) * u;
    pos.push(Math.cos(a) * r, Math.pow(Math.max(0, 1 - u * u), 0.7) * (0.7 + 0.3 * arm), Math.sin(a) * r);
    const sh = 0.86 + 0.18 * arm * (0.4 + 0.6 * u);
    col.push(sh, sh, sh);
  }
  for (let j = 0; j < U.length - 1; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.shared = true;
  return (stars[key] = g);
}

// ---------- second pass helpers: places, Kubo and the sky ----------

// one stone of an arch (a voussoir): it fills the ring between radii ri and ro across `span` radians (less `gap`
// metres at each joint), d deep along z, every edge chamfered by b; its middle points up (+y) from the ring's centre
// at the origin, its sides run along the ring's radii. Flat-shaded, cached by its sizes.
export function wedgeGeo(ri, ro, span, d, b = 0.05, gap = 0.03) {
  return geo(`wedge${ri}:${ro}:${span.toFixed(4)}:${d}:${b}:${gap}`, () => {
    const rm = (ri + ro) / 2, hw = r => r * Math.tan(span / 2) - gap / 2, hw0 = hw(rm);
    const g = bevelBox(hw0 * 2, ro - ri, d, b), p = g.attributes.position;
    // each corner keeps its distance in from the stone's side, the sides now following the radii
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), r = p.getY(i) + rm;
      p.setXY(i, Math.sign(x) * (hw(r) - (hw0 - Math.abs(x))), r);
    }
    g.computeVertexNormals();
    return g;
  });
}
// a smooth ring (torus) about z: radius r, tube t; cached
export const torusGeo = (r, t, rs = 8, ts = 48) => geo(`torus${r}:${t}:${rs}:${ts}`, () => new THREE.TorusGeometry(r, t, rs, ts));
// a convex solid from its triangles (flat [x,y,z, x,y,z, x,y,z, ...], any winding): each turned to face away from the
// origin (which must lie inside), flat-shaded
function convexGeo(pos) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 9) {
    a.fromArray(pos, i); b.fromArray(pos, i + 3); c.fromArray(pos, i + 6);
    const n = b.clone().sub(a).cross(c.clone().sub(a)), m = a.add(b).add(c);
    if (n.dot(m) < 0) for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
// a prism of a closed convex outline (points [x, y] round it) from z = -0.5 to 0.5, with its ends (caps: which)
function prismOf(outline, caps = [-0.5, 0.5]) {
  const pos = [], n = outline.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = outline[i], [x1, y1] = outline[(i + 1) % n];
    pos.push(x0, y0, -0.5, x1, y1, -0.5, x1, y1, 0.5, x0, y0, -0.5, x1, y1, 0.5, x0, y0, 0.5);
  }
  for (const z of caps) for (let i = 1; i < n - 1; i++) pos.push(...outline[0], z, ...outline[i], z, ...outline[i + 1], z);
  return convexGeo(pos);
}
// a beam (or post) one unit square across with its long edges cut off by c of its width, one long along z (a post:
// axis 'y', along y; 'post': the same with no bottom, which is never seen): scaled to any size, its chamfers catch
// the light like a planed or dressed edge
export const prismGeo = (c = 0.2, axis = 'z') => geo(`prism${c}${axis}`, () => {
  const h = 0.5, g = prismOf([[-h + c, -h], [h - c, -h], [h, -h + c], [h, h - c], [h - c, h], [-h + c, h], [-h, h - c], [-h, -h + c]], axis === 'post' ? [-0.5] : undefined);
  return axis === 'z' ? g : g.rotateX(Math.PI / 2);
});
// a plank one long (along x), 0.44 wide and 0.06 thick, its top edges cut off and its ends weathered darker
// (shades in its own colours, which multiply the colour it's put in); v picks one of three ways the wear lies
export const plankGeo = (v = 0) => geo(`plank${v % 3}`, () => {
  const W = 0.22, H = 0.03, c = 0.016, prof = [[-W, -H], [-W, H - c], [-W + c, H], [W - c, H], [W, H - c], [W, -H]];
  const xs = [-0.5, 0, 0.5], pos = [];
  // (the top and its cut edges in two lengths, for the shading along it; the sides, mostly hidden, in one)
  for (let s = 0; s < 2; s++) for (let i = 1; i < prof.length - 2; i++) {
    const [z0, y0] = prof[i], [z1, y1] = prof[i + 1], xa = xs[s], xb = xs[s + 1];
    pos.push(xa, y0, z0, xb, y0, z0, xb, y1, z1, xa, y0, z0, xb, y1, z1, xa, y1, z1);
  }
  for (const i of [0, prof.length - 2]) {
    const [z0, y0] = prof[i], [z1, y1] = prof[i + 1];
    pos.push(-0.5, y0, z0, 0.5, y0, z0, 0.5, y1, z1, -0.5, y0, z0, 0.5, y1, z1, -0.5, y1, z1);
  }
  for (const x of [-0.5, 0.5]) for (let i = 1; i < prof.length - 1; i++) pos.push(x, prof[0][1], prof[0][0], x, prof[i][1], prof[i][0], x, prof[i + 1][1], prof[i + 1][0]);
  const g = convexGeo(pos), p = g.attributes.position, col = new Float32Array(p.count * 3);
  const [e0, m, e1] = [[0.84, 1, 0.86], [0.8, 1.02, 0.93], [0.9, 0.97, 0.82]][v % 3];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), k = x < 0 ? m + (e0 - m) * -2 * x : m + (e1 - m) * 2 * x;
    col.fill(k, i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
});
// shapes merged into one vertex-coloured geometry, for small things that move as one (gates, doors): parts are
// [geo, color, matrix]; the geometries given are left alone
export function mergeColored(parts) {
  const list = parts.map(([g0, color, m]) => {
    const g = (g0.index ? g0.toNonIndexed() : g0.clone()).applyMatrix4(m), n = g.attributes.position.count, c = new THREE.Color(color), own = g.attributes.color;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r * (own ? own.getX(i) : 1); col[i * 3 + 1] = c.g * (own ? own.getY(i) : 1); col[i * 3 + 2] = c.b * (own ? own.getZ(i) : 1); }
    return { g, col };
  });
  let n = 0;
  for (const { g } of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const { g, col: c } of list) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(c, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
// a cylinder with no bottom (posts standing in something, the bottom never seen; open: no top either: ropes, bands),
// n sides, smooth round, one tall and one in radius, centred
export const tubeGeo = (n = 8, open = false) => geo(`tube${n}${open}`, () => {
  const g = new THREE.CylinderGeometry(1, 1, 1, n, 1, open);
  if (!open) { const [side, top] = g.groups; g.setIndex(Array.from(g.index.array).slice(side.start, top.start + top.count)); g.clearGroups(); }
  return g;
});
// a flower cut out in one piece: n round petals about z, reaching a unit out from its middle, its face (+z) cupped
// up towards the petals' tips and smooth across, its edge 0.12 deep and crisp; no back (it lies on something). Its
// own shades go darker towards the middle (they multiply its colour). m: corners per petal. Cached.
export const flowerGeo = (n = 5, m = 6) => geo(`flower${n}:${m}`, () => {
  const K = n * m, cup = 0.3, t = 0.06, pos = [], nor = [], col = [];
  const pt = i => { const a = (i / K) * Math.PI * 2, r = 0.5 + 0.5 * Math.pow(0.5 + 0.5 * Math.cos(n * a), 0.6); return [Math.cos(a) * r, Math.sin(a) * r, cup * r * r]; };
  const face = (x, y) => { const l = Math.hypot(2 * cup * x, 2 * cup * y, 1); return [(-2 * cup * x) / l, (-2 * cup * y) / l, 1 / l]; };
  for (let i = 0; i < K; i++) {
    const [x0, y0, z0] = pt(i), [x1, y1, z1] = pt(i + 1), k0 = 0.82 + 0.2 * Math.hypot(x0, y0), k1 = 0.82 + 0.2 * Math.hypot(x1, y1);
    pos.push(0, 0, t, x0, y0, z0 + t, x1, y1, z1 + t);
    nor.push(0, 0, 1, ...face(x0, y0), ...face(x1, y1));
    col.push(0.78, 0.78, 0.78, k0, k0, k0, k1, k1, k1);
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, ex = dy / l, ey = -dx / l;
    pos.push(x0, y0, z0 + t, x0, y0, z0 - t, x1, y1, z1 - t, x0, y0, z0 + t, x1, y1, z1 - t, x1, y1, z1 + t);
    for (let v = 0; v < 6; v++) nor.push(ex, ey, 0);
    col.push(k0 * 0.9, k0 * 0.9, k0 * 0.9, k0 * 0.8, k0 * 0.8, k0 * 0.8, k1 * 0.8, k1 * 0.8, k1 * 0.8, k0 * 0.9, k0 * 0.9, k0 * 0.9, k1 * 0.8, k1 * 0.8, k1 * 0.8, k1 * 0.9, k1 * 0.9, k1 * 0.9);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
});

// The moon rover's chassis: a rounded tub w wide (x), d long (z) and h tall from y 0, its corners rounded (rc) and
// its foot and top edge rolled in; a seam round it a little below its middle and two down each side (its own
// shades, darker in the seams and towards its foot: they multiply its colour; phones: the seam round it only). No
// bottom. Cached.
export const roverPodGeo = (w = 0.6, d = 1.0, h = 0.27, rc = 0.13, low = false) => geo(`roverPod${w}:${d}:${h}:${rc}:${low}`, () => {
  const cs = low ? 2 : 3, pts = [], hx = w / 2 - rc, hz = d / 2 - rc;
  // the footprint, round from the right side (+x) forwards: [x, z, outward x, outward z, seam shade]
  const zs = [[-hz, 1]];
  if (!low) for (const z0 of [-0.17, 0.17]) zs.push([z0 - 0.009, 1], [z0, 0.68], [z0 + 0.009, 1]);
  zs.push([hz, 1]);
  const arc = (cx, cz, a0) => { for (let i = 1; i < cs; i++) { const a = a0 + (i / cs) * Math.PI / 2; pts.push([cx + Math.cos(a) * rc, cz + Math.sin(a) * rc, Math.cos(a), Math.sin(a), 1]); } };
  for (const [z, k] of zs) pts.push([w / 2, z, 1, 0, k]);
  arc(hx, hz, 0);
  pts.push([hx, d / 2, 0, 1, 1], [-hx, d / 2, 0, 1, 1]);
  arc(-hx, hz, Math.PI / 2);
  for (const [z, k] of [...zs].reverse()) pts.push([-w / 2, z, -1, 0, k]);
  arc(-hx, -hz, Math.PI);
  pts.push([-hx, -d / 2, 0, -1, 1], [hx, -d / 2, 0, -1, 1]);
  arc(hx, -hz, Math.PI * 1.5);
  // the profile up its side: [inset, y, shade, seams show]
  const prof = low
    ? [[0.05, 0, 0.76], [0.005, 0.05, 0.9], [0, 0.126, 1, 1], [0, 0.134, 0.68, 1], [0, 0.142, 1, 1], [0, 0.22, 1, 1], [0.05, h, 1]]
    : [[0.055, 0, 0.74], [0.012, 0.04, 0.86], [0, 0.1, 0.97, 1], [0, 0.126, 1, 1], [0, 0.134, 0.68, 1], [0, 0.142, 1, 1],
      [0, 0.215, 1, 1], [0.01, 0.248, 1], [0.05, h, 1]];
  const P = [], C = [], I = [], n = pts.length;
  for (const [ins, y, sh, seams] of prof) for (const [px, pz, nx, nz, ss] of pts) {
    P.push(px - nx * ins, y, pz - nz * ins);
    const k = sh * (seams ? ss : 1);
    C.push(k, k, k);
  }
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + ((i + 1) % n);
    I.push(a, a + n, b, b, a + n, b + n);
  }
  const top = (prof.length - 1) * n;
  P.push(0, h, 0); C.push(1, 1, 1);
  for (let i = 0; i < n; i++) I.push(top + i, P.length / 3 - 1, top + ((i + 1) % n));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
});
// A rover's wheel, its axle along x and its hub on the +x face, radius about 0.16: a chunky tyre (its own dark
// colours) with rounded shoulders and blocky treads in two rows, staggered; on its face a rim round a dark well, five
// spokes and a yellow cap (phones: one row of treads, four spokes). Cached.
export const roverWheelGeo = (low = false) => geo(`roverWheel${low}`, () => {
  const n = low ? 5 : 7, lo = 0.15, hi = 0.166, cols = [];
  for (let k = 0; k < n; k++) {
    const t = (k / n) * Math.PI * 2, p = Math.PI / n;
    cols.push([t, lo, hi], [t, hi, lo], [t + p, hi, lo], [t + p, lo, hi]);
  }
  // rows across the tread: [x, radius: a number, or 'L' / 'R' for the left or right row of treads]
  const rows = low ? [[-0.055, 0.09], [-0.03, 'L'], [0.046, 'L'], [0.056, 0.128], [0.056, 0.09]]
    : [[-0.055, 0.09], [-0.03, 'L'], [0, 'L'], [0, 'R'], [0.046, 'R'], [0.056, 0.128], [0.056, 0.09]];
  const pos = [], m = cols.length;
  const vert = (r, c) => { const [t, L, R] = cols[c % m], rr = r[1] === 'L' ? L : r[1] === 'R' ? R : r[1], a = c === m ? t + Math.PI * 2 : t; return [r[0], Math.cos(a) * rr, Math.sin(a) * rr]; };
  // (the grid wound so every face looks out; quads with no area, where a row of fixed radius meets a tread's step,
  // left out)
  for (let j = 0; j < rows.length - 1; j++) for (let c = 0; c < m; c++) {
    const a = vert(rows[j], c), b = vert(rows[j], c + 1), e = vert(rows[j + 1], c + 1), f = vert(rows[j + 1], c);
    const same = (u, v) => Math.abs(u[0] - v[0]) + Math.abs(u[1] - v[1]) + Math.abs(u[2] - v[2]) < 1e-6;
    if (!same(a, b) && !same(a, e) && !same(b, e)) pos.push(...a, ...b, ...e);
    if (!same(a, e) && !same(a, f) && !same(e, f)) pos.push(...a, ...e, ...f);
  }
  const tyre = new THREE.BufferGeometry();
  tyre.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tyre.computeVertexNormals();
  const ax = new THREE.Matrix4().makeRotationZ(-Math.PI / 2), T = (x, m0 = ax) => new THREE.Matrix4().makeTranslation(x, 0, 0).multiply(m0);
  const parts = [[tyre, 0x3a3850, new THREE.Matrix4()]];
  const m0 = () => new THREE.Matrix4(), k = low ? 7 : 12;
  parts.push([new THREE.CircleGeometry(0.092, k).rotateY(Math.PI / 2), 0x2a2438, T(0.05, m0())]);
  parts.push([new THREE.CircleGeometry(0.092, k).rotateY(-Math.PI / 2), 0x2a2438, T(-0.05, m0())]);
  parts.push([new THREE.RingGeometry(0.078, 0.104, k).rotateY(Math.PI / 2), 0xd9dce6, T(0.064, m0())]);
  for (let q = 0, ns = low ? 4 : 5; q < ns; q++) {
    const a = (q / ns) * Math.PI * 2, b = new THREE.BoxGeometry(0.014, 0.07, 0.022).translate(0, 0.045, 0).rotateX(a);
    parts.push([b, 0xd9dce6, T(0.058, m0())]);
  }
  parts.push([new THREE.SphereGeometry(0.032, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2), 0xffd23f, T(0.058)]);
  return mergeColored(parts);
});
// a small dish (unit radius), facing +y: a shallow bowl with a rolled rim, lighter inside. Cached.
export const dishGeo = (seg = 14) => geo(`dish${seg}`, () =>
  new THREE.LatheGeometry([[0.001, -0.09], [0.5, -0.06], [0.85, 0.06], [1, 0.2], [0.96, 0.25], [0.8, 0.15], [0.45, 0.02], [0.001, -0.02]].map(([r, y]) => new THREE.Vector2(r, y)), seg));

// A clinker-built rowing boat's hull, bow towards +x, keel on y = 0, L long, B in the beam, D deep (the same lines as
// hullGeo's): `skin`, the outside in overlapping planks (strakes), each lapped over the one below it a little proud of
// it, with a narrow face under each lap, every strake a shade apart, the top one (the sheer strake) in `trim` for a
// painted stripe, the rest in `paint` (meant for a kind with no ink, the planks' edges drawn by their shades); `body`,
// what the ink and the shadows see: a plain shell just inside the planks, the inside in planks of `inside`, the rail
// across the top in `wood` and the transom at the stern. frame: the hull's lines, for fitting things to it.
export function clinkerHull({ L = 2.8, B = 1.18, D = 0.48, stations = 14, strakes = 5, sheer = 0.3, paint = 0xb07a50, trim = 0xfff1dc, wood = 0xb07a50, inside = wood, lap = 0.02 } = {}) {
  const half = t => (t > 0 ? Math.pow(Math.max(0, 1 - Math.pow(t, 2.1)), 0.55) : 0.62 + 0.38 * (1 - t * t)) * B / 2;
  const top = t => D * (1 + sheer * t * t + (t > 0.4 ? 0.5 * sheer * (t - 0.4) : 0));
  const keel = t => (t > 0.55 ? D * 0.75 * Math.pow((t - 0.55) / 0.45, 1.6) : 0);
  // a point on the hull at t (-1 stern … 1 bow), s (0 keel … 1 sheer), side sg; out: metres out from the planking's
  // face along its normal; k < 1: the inside skin
  const at = (t, s, sg, k = 1) => {
    const a = (s * Math.PI) / 2, y0 = keel(t), y1 = top(t);
    return new THREE.Vector3(t * L / 2 * (k < 1 ? 0.985 : 1), y0 + (y1 - y0) * (1 - Math.cos(a)) + (k < 1 ? 0.05 * (1 - s) : 0), sg * half(t) * Math.pow(Math.sin(a), 0.75) * k);
  };
  const nrm = (t, s, sg) => {
    const e = 0.02, p = at(t, Math.min(1, s + e), sg).sub(at(t, Math.max(0, s - e), sg));
    return new THREE.Vector3(0, -p.z * sg, p.y * sg).normalize();
  };
  const P = (t, s, sg, out = 0) => at(t, s, sg).addScaledVector(nrm(t, Math.min(0.995, Math.max(0.005, s)), sg), out);
  // (faces flat-shaded, each with its own normal, but the plain shell smooth, so no ink is drawn along its folds)
  const C = new THREE.Color(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const skP = [], skC = [], skN = [], bdP = [], bdC = [], bdN = [];
  const tri = (G, a, b, c, na) => {
    const n = na ? null : e1.subVectors(b, a).cross(e2.subVectors(c, a)).normalize();
    [a, b, c].forEach((p, k) => { G[0].push(p.x, p.y, p.z); G[1].push(C.r, C.g, C.b); const m = na ? na[k] : n; G[2].push(m.x, m.y, m.z); });
  };
  const SK = [skP, skC, skN], BD = [bdP, bdC, bdN];
  const quad = (G, a, b, c, d, flip, ns = null) => {
    const N = ns && (flip ? [ns[0], ns[3], ns[2], ns[0], ns[2], ns[1]] : [ns[0], ns[1], ns[2], ns[0], ns[2], ns[3]]);
    if (flip) { tri(G, a, d, c, N && N.slice(0, 3)); tri(G, a, c, b, N && N.slice(3)); } else { tri(G, a, b, c, N && N.slice(0, 3)); tri(G, a, c, d, N && N.slice(3)); }
  };
  const shades = [0.86, 1.0, 0.91, 1.05, 0.95, 1.02];
  const T = i => -1 + (2 * i) / stations;
  for (const sg of [-1, 1]) for (let i = 0; i < stations; i++) {
    const t0 = T(i), t1 = T(i + 1);
    for (let j = 0; j < strakes; j++) {
      const s0 = j / strakes, s1 = (j + 1) / strakes, top1 = j === strakes - 1;
      C.set(top1 ? trim : paint).multiplyScalar(shades[j % shades.length]);
      // (the strake: its lower edge lapped out over the one below, its upper edge tucked under the next)
      quad(SK, P(t0, s0, sg, 0.005 + lap), P(t1, s0, sg, 0.005 + lap), P(t1, s1, sg, 0.005), P(t0, s1, sg, 0.005), sg < 0);
      // (the narrow face under its lap, in shadow)
      if (j > 0) { C.multiplyScalar(0.62); quad(SK, P(t0, s0, sg, 0.005), P(t1, s0, sg, 0.005), P(t1, s0, sg, 0.005 + lap), P(t0, s0, sg, 0.005 + lap), sg < 0); }
      // the inside, in planks
      C.set(inside).multiplyScalar(j % 2 ? 0.9 : 0.82);
      quad(BD, at(t0, s0, sg, 0.9), at(t1, s0, sg, 0.9), at(t1, s1, sg, 0.9), at(t0, s1, sg, 0.9), sg > 0);
    }
    // the plain shell inside the planks, in three bands
    C.set(paint);
    for (const [s0, s1] of [[0, 0.4], [0.4, 0.75], [0.75, 1]]) quad(BD, at(t0, s0, sg), at(t1, s0, sg), at(t1, s1, sg), at(t0, s1, sg), sg < 0, [nrm(t0, Math.max(s0, 0.02), sg), nrm(t1, Math.max(s0, 0.02), sg), nrm(t1, s1 - 0.01, sg), nrm(t0, s1 - 0.01, sg)]);
    // the rail across the top of the planks
    C.set(wood).multiplyScalar(1.08);
    quad(BD, P(t0, 1, sg, 0.005 + 0.002), P(t1, 1, sg, 0.007), at(t1, 1, sg, 0.9), at(t0, 1, sg, 0.9), sg < 0);
  }
  // the transom: painted outside with the stripe along its top, wood inside
  for (let j = 0; j < strakes; j++) {
    const s0 = j / strakes, s1 = (j + 1) / strakes;
    C.set(j === strakes - 1 ? trim : paint).multiplyScalar(0.86);
    const X = p => p.setX(-L / 2 - 0.006);
    quad(BD, X(P(-1, s0, -1, 0.006)), X(P(-1, s0, 1, 0.006)), X(P(-1, s1, 1, 0.006)), X(P(-1, s1, -1, 0.006)), false);
    C.set(inside).multiplyScalar(0.78);
    quad(BD, at(-1, s0, -1, 0.9), at(-1, s0, 1, 0.9), at(-1, s1, 1, 0.9), at(-1, s1, -1, 0.9), true);
  }
  C.set(wood).multiplyScalar(1.08);
  quad(BD, at(-1, 1, -1).setX(-L / 2 - 0.006), at(-1, 1, 1).setX(-L / 2 - 0.006), at(-1, 1, 1, 0.9), at(-1, 1, -1, 0.9), false);
  const mk = ([pp, cc, nn]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    return g;
  };
  return { skin: mk(SK), body: mk(BD), frame: { half, top, keel, at, P } };
}
