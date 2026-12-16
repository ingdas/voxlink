// Island moods: the five islands of a world share its look but each has a character of its own — a colour
// shift (blossom, autumn, golden…), more or fewer trees and rocks, and one landmark (a stone circle, giant
// mushrooms, an ancient oak, a wreck…). A world's islands get its moods in campaign order, so no two match.
// The layout calls W.landmark() before its trees and rocks, so they grow around the landmark.
import * as THREE from 'three';
import { GEO, bevelBox, wedgeGeo, torusGeo, menhirGeo, ivyLeaf, wave3, seeded, smoothNormals, Lumps, pumpkinGeo, pumpkinLeafGeo } from './world-kit.js';
import { shade, mix, footTint, capTint, leafTint, crownTint, capOf, igloo as buildIgloo, shipwreck, barrel } from './world-props.js';
import { mergeColored, glowToon } from './world-kit.js';
import { LAYER_OVERLAY } from './render.js';
import { glows } from './looks.js';

// tint: theme colour overrides; trees / rocks: multipliers on the layout's counts; fruit: colour of fruit in
// round trees; o: options for the landmark
export const MOODS = {
  meadow: [
    { landmark: 'well' },
    { tint: { leaves: [0xffb3d1, 0xff9ec7, 0xffd6e8, 0x9fe07a], flowers: [0xff5d8f, 0xffffff, 0xff8fc7, 0xc77dff] }, trees: 0.8, landmark: 'stones' },
    { tint: { grass: 0x7fd06a, leaves: [0x3fae5a, 0x4fbf5a, 0x2f9a5a, 0x5fc068] }, trees: 1.7, rocks: 0.6, landmark: 'mushrooms' },
    { tint: { grass: 0xb5dc6a, cap: 0xc8e57a, tuft: 0xa8c957, leaves: [0xf2a541, 0xe8743b, 0xffd23f, 0x9fd05a] }, landmark: 'oak' },
    { tint: { leaves: [0x5fd068, 0x6cc357, 0x4fbf5a] }, fruit: 0xe8413b, trees: 1.4, landmark: 'ruin' },
  ],
  farm: [
    { landmark: 'well' },
    { tint: { grass: 0x8fd86a, leaves: [0x4fbf5a, 0x5fd068, 0x3fae63] }, trees: 1.5, landmark: 'oak' },
    { tint: { grass: 0xbcd46a, cap: 0xcfe07a, leaves: [0xe8743b, 0xf2a541, 0xd6c24a, 0xc0392b], tuft: 0xb0b45a }, landmark: 'pumpkins' },
    { tint: { leaves: [0xffb3d1, 0xff9ec7, 0x9fe07a], flowers: [0xff8fc7, 0xffffff, 0xc77dff] }, fruit: 0xffd23f, landmark: 'campfire' },
    { tint: { grass: 0xc7d86a, cap: 0xd9e07a, tuft: 0xd9c45a }, trees: 0.6, landmark: 'stones' },
  ],
  frost: [
    { landmark: 'crystal', o: { glow: 0x9ad8ff } },
    { tint: { cap: 0xfff6ee, leaves: [0x2a7f66, 0x24705a] }, trees: 1.4, landmark: 'campfire' },
    { tint: { rock: 0x9ad8ff }, rocks: 1.8, trees: 0.7, landmark: 'stones', o: { stone: 0xbfe8ff } },
    { landmark: 'igloo' },
    { tint: { grass: 0xf2eeff, rock: 0xd6c8ff, leaves: [0x3a7f8a, 0x2f6f7a] }, landmark: 'oak', o: { bare: true } },
  ],
  frostwood: [
    { landmark: 'campfire' },
    { tint: { leaves: [0x1f5f48, 0x255f4a, 0x1a5040] }, trees: 1.3, landmark: 'oak', o: { bare: true } },
    { tint: { leaves: [0xd9a441, 0xc98a3a, 0x2f7a5a] }, landmark: 'stones' },
    { trees: 0.7, landmark: 'igloo' },
    { tint: { leaves: [0x3d8a64, 0x2f7a5a], flowers: [0xff6b8a, 0xffffff] }, landmark: 'mushrooms' },
  ],
  reef: [
    { landmark: 'totems' },
    { tint: { flowers: [0xff6b6b, 0xffd23f, 0xff9f43] }, landmark: 'wreck' },
    { tint: { grass: 0xf6c8a8, rock: 0xc98bff }, rocks: 1.5, landmark: 'ruin', o: { stone: 0xf3d9a4 } },
    { tint: { cap: 0x7fd05a, leaves: [0x3fae63, 0x2f9a5a, 0x4fbf5a] }, trees: 1.8, landmark: 'campfire' },
    { tint: { grass: 0xfbeed0 }, trees: 0.7, landmark: 'crystal', o: { glow: 0xff9eb8 } },
  ],
  cove: [
    { landmark: 'wreck' },
    { tint: { flowers: [0x6ee7ff, 0xff9ee8] }, landmark: 'crystal', o: { glow: 0x6ee7ff } },
    { tint: { grass: 0xd9c49a }, rocks: 1.6, trees: 0.6, landmark: 'ruin', o: { stone: 0xc9b79a } },
    { tint: { cap: 0x7fc85a, leaves: [0x3fae63, 0x2f9a5a] }, trees: 1.6, landmark: 'totems' },
    { tint: { grass: 0xf2e2b4 }, landmark: 'campfire' },
  ],
  starfall: [
    { landmark: 'crystal', o: { glow: 0x6ee7ff } },
    { tint: { leaves: [0xff9ee8, 0xffb3d1, 0xc77dff] }, landmark: 'stones', o: { glow: 0xff9ee8 } },
    { tint: { grass: 0x8a9fd8, cap: 0xa3b4e6, tuft: 0x7a8fc8 }, landmark: 'mushrooms', o: { glow: true } },
    { tint: { leaves: [0xffe066, 0xffc94a, 0x6ee7ff] }, trees: 1.4, landmark: 'ruin', o: { stone: 0xbdb1e6 } },
    { tint: { grass: 0x5fae9a, leaves: [0x6ee7ff, 0x9ef0ff] }, landmark: 'oak', o: { glowLeaves: true } },
  ],
  moon: [
    { landmark: 'lander' },
    { tint: { grass: 0xd8cfc4, cap: 0xe8e0d4, rock: 0xb8aa9a }, landmark: 'dish' },
    { tint: { grass: 0xc4cce0, cap: 0xd8def0 }, rocks: 1.5, landmark: 'crystal', o: { glow: 0xb693f5 } },
    { tint: { grass: 0xbab6c8 }, landmark: 'ruin', o: { stone: 0x8f8aa3, glow: 0x6ee7ff } },
    { tint: { grass: 0xdcd6e8, rock: 0x8f8aa3 }, rocks: 0.6, landmark: 'stones', o: { glow: 0xffd23f } },
  ],
  cliffs: [
    { landmark: 'stones' },
    { tint: { flowers: [0xb07ad8, 0xc77dff, 0xffffff], tuft: 0x7a9a58 }, landmark: 'ruin' },
    { tint: { flowers: [0xffd23f, 0xffc94a, 0xffffff], leaves: [0x6dbb58, 0x7cc45a] }, landmark: 'campfire' },
    { tint: { grass: 0x6fc85a, leaves: [0x4e9a48, 0x3f8a40] }, trees: 1.6, landmark: 'oak' },
    { tint: { grass: 0x8fd06a }, rocks: 1.4, landmark: 'well', o: { stone: 0xeee8da } },
  ],
  storm: [
    { landmark: 'ruin' },
    { tint: { grass: 0x5f7d58 }, landmark: 'rod' },
    { tint: { grass: 0x7a8a5c, cap: 0x8f9a6a }, trees: 0.6, landmark: 'wreck' },
    { tint: { grass: 0x6a8c72, leaves: [0x4a7346, 0x3f6a4a] }, trees: 1.5, landmark: 'stones', o: { glow: 0x6fa58a } },
    { tint: { grass: 0x8a8a62, cap: 0x9a9a72, tuft: 0x7a7a52 }, rocks: 1.5, landmark: 'oak', o: { bare: true } },
  ],
};

export const islandMood = (themeId, index) => { const m = MOODS[themeId]; return m ? m[index % m.length] : null; };

// ---------- placing the landmark ----------
// a flat, free spot well away from the pedestal and the path in, preferably out towards the shore
const SIZE = { well: 1.8, stones: 3.4, mushrooms: 2.8, oak: 3.0, ruin: 3.0, crystal: 2.2, igloo: 2.6, pumpkins: 2.8, campfire: 2.8, wreck: 3.2, totems: 2.4, lander: 2.6, dish: 2.2, rod: 1.8 };
export function placeLandmark(W) {
  const mood = W.mood;
  if (!mood?.landmark || W.landmarkPlaced) return;
  W.landmarkPlaced = true;
  // full size where it fits, else a smaller one (crowded islands)
  for (const k of [1, 0.8, 0.65]) {
    const spot = findSpot(W, SIZE[mood.landmark] * k);
    if (!spot) continue;
    const { x, z, y, r } = spot;
    const L = local(W, x, y, z, Math.atan2(-x, -z), k); // local +z faces the pedestal
    BUILD[mood.landmark](W, L, mood.o || {});
    W.obstacles.push({ x, z, r });
    W.landmarkAt = { kind: mood.landmark, x, z, scale: k };
    return;
  }
}
const RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
function findSpot(W, r) {
  let best = null;
  for (let i = 0; i < 500 && !(best && i >= 160); i++) {
    const th = W.rng() * Math.PI * 2, d = Math.sqrt(W.rng()) * W.bound;
    const x = Math.cos(th) * d, z = Math.sin(th) * d;
    if (W.nearCentre(x, z, r + 1.2) || W.spawnPath(x, z, r + 0.6) || W.walkSd(x, z) > -(r + 0.6)) continue;
    const y = W.flatAt(x, z, r, 0.03);
    if (y === null || y < -0.05) continue;
    if (W.blocked(x, z, r, y, 4) || W.crowded(x, z, r)) continue;
    // keep off fields, beds, ice, drifts, lagoons and crater rims (where the layout keeps grass away too)
    if (W.noTuft && [[0, 0], ...RING.map(([a, b]) => [a * r, b * r])].some(([a, b]) => W.noTuft(x + a, z + b))) continue;
    if (W.surfaceAt && RING.some(([a, b]) => W.surfaceAt(x + a * r, z + b * r, y))) continue;
    const score = d + W.rng() * 3;
    if (!best || score > best.score) best = { x, z, y, r, score };
  }
  return best;
}

// a frame at the landmark: p() puts a shape at local coordinates, box() adds an axis-aligned collider around a
// local point (rotations are ignored, so keep colliders roughly square); k scales the whole landmark
function local(W, x, y, z, ry, k = 1) {
  const c = Math.cos(ry) * k, s = Math.sin(ry) * k;
  const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  return {
    W, x, y, z, ry, at, k,
    p(geo, color, lx, ly, lz, { sx = 1, sy = 1, sz = 1, rx = 0, ry: r2 = 0, rz = 0, kind = 'solid', tint = null } = {}) {
      const [wx, wz] = at(lx, lz);
      Q.setFromEuler(E.set(rx, ry + r2, rz, 'YXZ'));
      W.B.add(geo, color, M.compose(P.set(wx, y + ly * k, wz), Q, S.set(sx * k, sy * k, sz * k)), kind, tint);
    },
    // a one-off shape (freed once merged), and a bevelled block of real size
    own(geo, color, lx, ly, lz, { rx = 0, ry: r2 = 0, rz = 0, kind = 'solid', tint = null } = {}) {
      const [wx, wz] = at(lx, lz);
      Q.setFromEuler(E.set(rx, ry + r2, rz, 'YXZ'));
      W.B.own(geo, color, M.compose(P.set(wx, y + ly * k, wz), Q, S.set(k, k, k)), kind, tint);
    },
    block(color, lx, ly, lz, w, h, d, { b = 0.05, ...o } = {}) { this.own(bevelBox(w, h, d, Math.min(b, w * 0.3, h * 0.3, d * 0.3)), color, lx, ly, lz, o); },
    // grass gathers round its foot here
    skirt(lx, lz, r) { const [wx, wz] = at(lx, lz); W.skirts.push({ x: wx, z: wz, y, r: r * k }); },
    box(lx, lz, hx, hz, y0, y1, o = {}) {
      const [wx, wz] = at(lx, lz);
      return W.box(wx - hx * k, y + y0 * k, wz - hz * k, wx + hx * k, y + y1 * k, wz + hz * k, o);
    },
  };
}

const pick = (W, list) => list[Math.floor(W.rng() * list.length)];

// a shape seen from inside (an open shaft's wall): its triangles turned round, its normals reversed
function insideOut(g) {
  const q = g.index ? g.toNonIndexed() : g;
  if (q !== g) g.dispose();
  const p = q.attributes.position, n = q.attributes.normal;
  for (const a of [p, n]) for (let i = 0; i < a.count; i += 3) {
    const x = a.getX(i + 1), y = a.getY(i + 1), z = a.getZ(i + 1);
    a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, x, y, z);
  }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return q;
}
// a roof shingle with a rounded foot, 0.28 m wide and 0.3 m long, lying flat with its foot towards +z (cached)
let shingle = null;
function shingleGeo() {
  if (shingle) return shingle;
  const sh = new THREE.Shape();
  sh.moveTo(-0.14, 0.3); sh.lineTo(-0.14, 0.08); sh.absellipse(0, 0.08, 0.14, 0.08, Math.PI, Math.PI * 2, false); sh.lineTo(0.14, 0.3); sh.lineTo(-0.14, 0.3);
  shingle = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: false, curveSegments: 3 })
    .rotateX(-Math.PI / 2).translate(0, -0.0125, 0.15);
  shingle.userData.shared = true;
  return shingle;
}
// ----- toadstool parts -----
// a shape whose triangles face inwards turned round (so its skin faces out), then smooth-shaded
function outward(geo, crease = 60) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  const p = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let vol = 0;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a);
    vol += a.dot(b.cross(c));
  }
  if (vol < 0) for (const k of Object.keys(g.attributes)) {
    const t = g.attributes[k], s = t.itemSize;
    for (let i = 0; i < t.count; i += 3) for (let j = 0; j < s; j++) {
      const v = t.array[(i + 1) * s + j]; t.array[(i + 1) * s + j] = t.array[(i + 2) * s + j]; t.array[(i + 2) * s + j] = v;
    }
  }
  return smoothNormals(g, crease);
}
// how a cap's rim waves (round its edge, in and out and up and down), for a point at (x, z) on a cap of radius cr
function capWave(v, cr, ph) {
  const rr = Math.hypot(v.x, v.z) / cr, k = Math.max(0, Math.min(1, (rr - 0.6) / 0.4)), s = k * k * (3 - 2 * k), th = Math.atan2(v.x, v.z);
  const f = 1 + s * (0.035 * Math.sin(5 * th + ph) + 0.015 * Math.sin(9 * th + ph * 2));
  v.x *= f; v.z *= f; v.y += cr * s * 0.025 * Math.sin(3 * th + ph);
  return v;
}
// a cap's top (height and outward slope) at a share rr of its radius, in units of its radius
const capAt = (rr) => {
  const u = Math.min(0.999, rr ** 2.2);
  return [0.06 + 0.56 * (1 - u) ** 0.55, 0.56 * 0.55 * (1 - u) ** -0.45 * 2.2 * Math.max(rr, 1e-3) ** 1.2];
};
// its underside, from the rim in to the stem (r and y in units of its radius)
const UNDER = [[0.88, -0.005], [0.7, 0.04], [0.45, 0.08], [0.2, 0.11], [0, 0.115]];
const underAt = (rr) => {
  for (let i = 0; i < UNDER.length - 1; i++) {
    const [r0, y0] = UNDER[i], [r1, y1] = UNDER[i + 1];
    if (rr >= r1) return y0 + ((y1 - y0) * (r0 - rr)) / (r0 - r1);
  }
  return UNDER[UNDER.length - 1][1];
};
// a toadstool's cap of radius cr, its base at y = 0: full and round on top (deeper in colour in the middle, warmer
// towards the rim), its rim rolled under and gently wavy, a pale underside; in its own colours
function capGeo(cr, rs, c, gill, seg, ph, glow) {
  const prof = [], cols = [];
  const deep = new THREE.Color(shade(c, 0.86)), warm = new THREE.Color(glow ? mix(c, 0xffffff, 0.25) : mix(c, 0xff8a4a, 0.14));
  const lip = new THREE.Color(shade(c, 0.78)), under = new THREE.Color(glow ? 0xe8f6ff : 0xf3e2c4), inner = new THREE.Color(shade(gill, 0.9));
  for (const u of [0, 0.15, 0.3, 0.45, 0.58, 0.7, 0.8, 0.88, 0.94, 0.98]) { prof.push([u, capAt(u)[0]]); cols.push(deep.clone().lerp(warm, u ** 1.5)); }
  for (const [r, y] of [[1.0, 0.045], [0.995, 0.0], [0.965, -0.03], [0.92, -0.03]]) { prof.push([r, y]); cols.push(lip); }
  for (const [r, y] of UNDER) { prof.push([r, y]); cols.push(r > 0.3 ? under : inner); }
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r * cr, y * cr)), seg);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const j = i % prof.length;
    capWave(v.fromBufferAttribute(p, i), cr, ph); p.setXYZ(i, v.x, v.y, v.z);
    col.set([cols[j].r, cols[j].g, cols[j].b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  return outward(g, 55);
}
// fine gills fanning out under a cap of radius cr: n thin fins from the stem to near the rim, seen from both sides
function gillGeo(cr, rs, n, ph) {
  const pos = [], r1 = rs * 1.15, r2 = cr * 0.9, m = 3, v = new THREE.Vector3();
  const at = (th, r, dy) => { capWave(v.set(Math.sin(th) * r, (underAt(r / cr) + 0.004) * cr + dy, Math.cos(th) * r), cr, ph); return [v.x, v.y, v.z]; };
  for (let k = 0; k < n; k++) {
    const th = (k / n) * Math.PI * 2;
    for (let i = 0; i < m; i++) {
      const ra = r1 + ((r2 - r1) * i) / m, rb = r1 + ((r2 - r1) * (i + 1)) / m;
      const da = 0.05 * cr * Math.sin((Math.PI * i) / m) ** 0.6 + 0.005, db = 0.05 * cr * Math.sin((Math.PI * (i + 1)) / m) ** 0.6 + 0.005;
      const A = at(th, ra, 0), B = at(th, rb, 0), C = at(th, rb, -db), D = at(th, ra, -da);
      pos.push(...A, ...B, ...C, ...A, ...C, ...D, ...A, ...C, ...B, ...A, ...D, ...C);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
// a toadstool's stem h high: a bulb at its foot (radius rb there), narrowing to rt and flaring a little under the
// cap, bowing out by (bx, bz) half way up
function stemGeo(h, rb, rt, bx, bz, nr, nt) {
  const pos = [], ring = [];
  for (let i = 0; i <= nt; i++) {
    const t = (i / nt) ** 1.25, s = Math.sin(Math.PI * t);
    const r = rb + (rt - rb) * t + rb * 0.32 * Math.exp(-t * 9) + rt * 0.22 * Math.max(0, (t - 0.86) / 0.14) ** 2;
    const row = [];
    for (let j = 0; j <= nr; j++) {
      const a = (j / nr) * Math.PI * 2;
      row.push([bx * s + Math.sin(a) * r, t * h - (i === 0 ? 0.03 : 0), bz * s + Math.cos(a) * r]);
    }
    ring.push(row);
  }
  for (let i = 0; i < nt; i++) for (let j = 0; j < nr; j++) {
    const a = ring[i][j], b = ring[i][j + 1], c = ring[i + 1][j + 1], d = ring[i + 1][j];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return outward(g, 70);
}
// the ring round a stem (its inside r0 across), drooping, its edge frilled
function skirtGeo(r0, cr, seg, ph) {
  const prof = [[0, 0], [0.07, -0.03], [0.14, -0.1], [0.19, -0.19], [0.2, -0.215], [0.18, -0.2], [0.12, -0.11], [0.05, -0.05], [-0.005, -0.035]];
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r0 + r * cr, y * cr)), seg);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), th = Math.atan2(x, z), k = Math.max(0, (r - r0) / (0.2 * cr)) ** 2;
    const f = 1 + 0.07 * k * Math.sin(9 * th + ph + 1);
    p.setXYZ(i, x * f, p.getY(i) + 0.045 * cr * k * Math.sin(9 * th + ph), z * f);
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  return outward(g, 60);
}
// ----- the ancient oak's parts -----
// a tube along the points that narrows from r0 to r1 (a root, a bough, a twig), smooth-shaded
function limbGeo(pts, r0, r1, nr = 7, nt = 10) {
  const curve = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(curve, nt, 1, nr, false), p = g.attributes.position;
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= nt; i++) {
    curve.getPointAt(i / nt, c);
    const r = r0 + (r1 - r0) * (i / nt) ** 0.85;
    for (let j = 0; j <= nr; j++) { const q = i * (nr + 1) + j; v.fromBufferAttribute(p, q).sub(c).multiplyScalar(r).add(c); p.setXYZ(q, v.x, v.y, v.z); }
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  return outward(g, 70);
}
// the oak's trunk, H high: buttresses swelling out at its foot towards each root (angles `roots`), a little
// gnarled and twisting on its way up, rounding off at the top where the boughs leave it
function trunkGeo(s, H, roots, nr, nt) {
  const pos = [], rows = [];
  for (let i = 0; i <= nt; i++) {
    const t = (i / nt) ** 1.3, y = t * H - (i === 0 ? 0.05 : 0);
    const R = s * (0.6 - 0.2 * t) * (t > 0.86 ? Math.sqrt(Math.max(0.02, 1 - ((t - 0.86) / 0.14) ** 2)) : 1);
    const B = t < 0.3 ? s * 0.62 * (1 - t / 0.3) ** 2.2 : 0, tw = t * 0.5;
    const row = [];
    for (let j = 0; j <= nr; j++) {
      const a = (j / nr) * Math.PI * 2;
      let r = R * (1 + 0.06 * Math.sin(3 * a + t * 5) + 0.04 * Math.sin(7 * a - t * 3));
      for (const ra of roots) r += B * Math.max(0, Math.cos(a - ra - tw)) ** 6;
      row.push([Math.sin(a) * r + s * 0.1 * t * t, y, Math.cos(a) * r]);
    }
    rows.push(row);
  }
  for (let i = 0; i < nt; i++) for (let j = 0; j < nr; j++) {
    const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j + 1], d = rows[i + 1][j];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const top = [s * 0.1, H + 0.02, 0];
  for (let j = 0; j < nr; j++) pos.push(...rows[nt][j], ...rows[nt][j + 1], ...top);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return outward(g, 65);
}
// ----- the ruin's parts -----
// one drum of a fluted column, its foot at y = 0: `flutes` hollow grooves round it between sharp arrises, its radius
// r0 at its foot and r1 at its top, its ends eased in so a dark joint shows between drums; broken: its top a jagged
// break, higher on one side (by up to `broken` metres)
function drumGeo(r0, r1, h, { flutes = 12, broken = 0, ph = 0, low = false } = {}) {
  const per = low ? 2 : 3, nr = flutes * per, pos = [], e = Math.min(0.025, h * 0.1);
  const flute = (a) => 1 - 0.075 * Math.abs(Math.sin((flutes * a) / 2)) ** 0.8;
  const jag = (a) => broken * (0.5 + 0.5 * Math.sin(a + ph)) * (0.75 + 0.25 * Math.sin(a * 5 + ph * 2)) + broken * 0.15 * Math.sin(a * 11 + ph);
  const rows = [[0, 0.94], [e, 1], [h - (broken ? 0 : e), 1], ...(broken ? [] : [[h, 0.94]])];
  const ring = (y, k) => {
    const out = [];
    for (let j = 0; j <= nr; j++) {
      const a = (j / nr) * Math.PI * 2, r = (r0 + ((r1 - r0) * y) / h) * k * flute(a);
      out.push([Math.sin(a) * r, y + (broken && y >= h - 1e-6 ? jag(a) : 0), Math.cos(a) * r]);
    }
    return out;
  };
  const R = rows.map(([y, k]) => ring(y, k));
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < nr; j++) {
    const a = R[i][j], b = R[i][j + 1], c = R[i + 1][j + 1], d = R[i + 1][j];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  // the ends: flat, or a rough break that dips towards the middle
  const top = R[R.length - 1], bot = R[0];
  const mid = broken ? top.map(([x, y, z]) => [x * 0.55, h + (y - h) * 0.6 + broken * 0.12, z * 0.55]) : null;
  for (let j = 0; j < nr; j++) {
    pos.push(...bot[j], [0, 0, 0], ...bot[j + 1]);
    if (!mid) pos.push(...top[j], ...top[j + 1], 0, h, 0);
    else {
      pos.push(...top[j], ...top[j + 1], ...mid[j + 1], ...top[j], ...mid[j + 1], ...mid[j]);
      pos.push(...mid[j], ...mid[j + 1], 0, h + broken * 0.25, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos.flat(), 3));
  return outward(g, 40);
}
// a turned stone (a column's base or capital) from its profile [r, y], smooth-shaded except at its sharper turns
function turnedGeo(prof, seg) {
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  return outward(g, 50);
}
// an attic base (a torus, a hollow, a smaller torus) and a Doric capital (rings under a swelling echinus)
const BASE = [[0, 0], [0.385, 0], [0.405, 0.022], [0.385, 0.045], [0.345, 0.055], [0.335, 0.07], [0.35, 0.085], [0.355, 0.1], [0.335, 0.12], [0.315, 0.13], [0, 0.13]];
const ECHINUS = [[0, 0], [0.27, 0], [0.285, 0.012], [0.272, 0.022], [0.285, 0.032], [0.3, 0.045], [0.34, 0.075], [0.38, 0.105], [0.41, 0.135], [0.415, 0.15], [0, 0.15]];
const stoneOf = (W, o) => o.stone ?? W.T.rock;
// a standing stone's weathering: its stone a shade lighter and darker in broad patches, darker at the foot, moss
// creeping up from the grass (or snow banked against it), lichen in pale and rusty patches on its sides where
// things grow, moss (or snow, or the ice's frost) lying on what faces up in an uneven edge
function weathered(W, o, y0, moss = 1) {
  const cap = capOf(W.T), step = W.T.step, ice = !!o.stone;
  const top = new THREE.Color(ice ? shade(o.stone, 1.08) : cap.color);
  const foot = new THREE.Color(step === 'snow' ? cap.color : mix(W.T.moss ?? W.T.tuft ?? cap.color, cap.color, 0.4));
  const pale = new THREE.Color(0xdcdfba), rust = new THREE.Color(0xc9a77e);
  const creep = step === 'grass' || step === 'snow', lichen = !ice && (step === 'grass' || step === 'stone');
  return (p, n, c, box) => {
    const up = p.y - y0;
    c.multiplyScalar((1 + 0.07 * wave3(p.x * 1.7, p.y * 1.7, p.z * 1.7, 1)) * (0.8 + 0.2 * Math.min(1, Math.max(0, up) * 1.2)));
    if (lichen && Math.abs(n.y) < 0.8) {
      const l = wave3(p.x * 3.4, p.y * 3.4, p.z * 3.4, 2);
      if (l > 0.45) c.lerp(wave3(p.x * 0.8, p.y * 0.8, p.z * 0.8, 3) > -0.45 ? pale : rust, Math.min(0.28, (l - 0.45) * 2));
    }
    if (creep) {
      const m = 0.15 + 0.1 * wave3(p.x * 3.7, 0, p.z * 3.7, 4) - up;
      if (m > 0) c.lerp(foot, Math.min(0.6, m / 0.08));
    }
    const from = cap.from + 0.12 + 0.16 * wave3(p.x * 4.1, p.y * 4.1, p.z * 4.1, 5);
    if (n.y > from) c.lerp(top, Math.min(1, (n.y - from) / 0.1) * moss);
  };
}

// ---------- landmarks ----------
const BUILD = {
  // a stone well: three courses of dressed stones fitted round the ring (their sides follow its radii, each a shade
  // of its own, every course laid over the joints of the one below, dark mortar in the joints) under a capping of
  // mossy wedge-shaped slabs; you look down the dark shaft to water with a pale rim and rings on it. Two bevelled
  // posts carry a beam and a windlass: a log drum with iron bands and rope wound round it, a crank with a wooden
  // grip, the rope down to a bucket of staves with two hoops and a handle. Over it a gable of rounded shingles in
  // staggered rows (a few gone mossy), bargeboards, a ridge cap with a knob at each end; a spare bucket, a few
  // stones and moss at its foot
  well(W, L, o) {
    const st = o.stone ?? 0xcfc8b8, dark = shade(st, 0.84), wood = W.T.trunk, cap = capOf(W.T), d = W.drng, lo = W.quality === 'low';
    const iron = 0x55555f, rope = 0xd9c49a, roof = 0xe0604f, moss = cap.color;
    // the ring: three courses, stones of uneven length
    const R0 = 0.69, R1 = 0.99, H = [0.27, 0.25, 0.24];
    let y0 = 0;
    H.forEach((h, c) => {
      // (spans in steps of 0.05 rad, so the shapes are shared; the last one closes the ring)
      const n = 9 + (c % 2), raw = [];
      for (let k = 0; k < n; k++) raw.push(0.8 + d() * 0.4);
      const sum = raw.reduce((x, y) => x + y, 0), spans = raw.map(sp => Math.round((sp / sum) * Math.PI * 40) / 20);
      spans[n - 1] = Math.PI * 2 - spans.slice(0, -1).reduce((x, y) => x + y, 0);
      let a = d() * 6.283;
      for (const span of spans) {
        const mid = a + span / 2, out = (d() - 0.5) * 0.025;
        a += span;
        L.p(wedgeGeo(R0, R1, span, h - 0.022, 0.04, 0.028), shade(st, 0.86 + d() * 0.16), Math.sin(mid) * out, y0 + h / 2, Math.cos(mid) * out,
          { rx: Math.PI / 2, ry: mid + (d() - 0.5) * 0.02, tint: footTint(c ? 0.94 : 0.8, 1.03) });
      }
      y0 += h;
    });
    // mortar showing in the joints, the shaft's dark wall, the water far down
    L.own(new THREE.CylinderGeometry(0.86, 0.86, y0, 20, 1, true), shade(st, 0.55), 0, y0 / 2, 0);
    L.own(insideOut(new THREE.CylinderGeometry(0.68, 0.68, 0.9, 20, 1, true)), shade(st, 0.36), 0, 0.42, 0, { tint: footTint(0.4, 1) });
    L.own(new THREE.CircleGeometry(0.68, 24), 0x2b6f9e, 0, 0.56, 0, { rx: -Math.PI / 2, kind: 'fx' });
    for (const [r0, r1, c] of [[0.6, 0.68, 0x6fb6dc], [0.36, 0.39, 0x4a8fbd], [0.17, 0.19, 0x4a8fbd]]) L.own(new THREE.RingGeometry(r0, r1, 24), c, 0, 0.562, 0, { rx: -Math.PI / 2, kind: 'fx' });
    // the capping: wedge-shaped slabs, moss in patches on top, cushions of it here and there
    const mossC = new THREE.Color(moss);
    const capT = (p, n, c, box) => {
      if (n.y > 0.8) { c.lerp(mossC, 0.3 + 0.45 * (0.5 + 0.5 * Math.sin(p.x * 5.3 + p.z * 3.1) * Math.cos(p.z * 4.7 - p.x * 2.3))); return; }
      c.multiplyScalar(0.9 + 0.1 * Math.min(1, (p.y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y)));
    };
    for (let k = 0; k < 9; k++) {
      const a = ((k + 0.25) / 9) * Math.PI * 2;
      L.p(wedgeGeo(0.62, 1.05, (Math.PI * 2) / 9, 0.11, 0.035, 0.022), shade(dark, 0.94 + d() * 0.1), 0, y0 + 0.055, 0, { rx: Math.PI / 2, ry: a, tint: capT });
      if (d() < 0.45) L.p(GEO.bead(), shade(moss, 0.82), Math.sin(a + 0.2) * 0.86, y0 + 0.105, Math.cos(a + 0.2) * 0.86, { sx: 0.11, sy: 0.03, sz: 0.08, ry: a });
    }
    // the posts (a darker foot, a cap on top), the plates and beam they carry, knee braces
    for (const s of [-1, 1]) {
      L.block(wood, s * 1.0, 0.97, 0, 0.15, 1.94, 0.15, { b: 0.025, tint: footTint(0.74, 1.04) });
      L.block(shade(wood, 0.9), s * 1.0, 1.93, 0, 0.13, 0.1, 1.5, { b: 0.02 });
      L.block(shade(wood, 0.86), s * 0.8, 1.73, 0, 0.07, 0.07, 0.5, { b: 0.012, ry: Math.PI / 2, rx: s * 0.8 });
      for (const z of [-1, 1]) L.block(shade(wood, 0.86), s * 1.0, 1.7, z * 0.25, 0.065, 0.065, 0.48, { b: 0.012, rx: -z * 0.8 });
      // the axle's iron bearing on the post
      L.p(GEO.cyl(10), iron, s * 0.93, 1.45, 0, { sx: 0.05, sy: 0.03, sz: 0.05, rz: Math.PI / 2 });
    }
    L.block(shade(wood, 0.9), 0, 1.94, 0, 2.2, 0.1, 0.12, { b: 0.02 });
    // the windlass: the axle, the drum, its iron bands, the rope wound round it, the crank
    L.p(GEO.cyl(8), iron, 0, 1.45, 0, { sx: 0.03, sy: 2.14, sz: 0.03, rz: Math.PI / 2 });
    L.p(GEO.cyl(lo ? 10 : 16), shade(wood, 1.12), 0, 1.45, 0, { sx: 0.13, sy: 0.8, sz: 0.13, rz: Math.PI / 2, tint: footTint(0.88, 1.06) });
    for (const x of [-0.37, 0.37]) L.p(GEO.cyl(lo ? 10 : 16), iron, x, 1.45, 0, { sx: 0.138, sy: 0.04, sz: 0.138, rz: Math.PI / 2 });
    if (!lo) for (let k = 0; k < 6; k++) L.p(torusGeo(0.133, 0.017, 4, 16), shade(rope, 0.94 + (k % 2) * 0.08), -0.18 + k * 0.042, 1.45, 0, { ry: Math.PI / 2, rx: 0.08 });
    L.block(iron, 1.13, 1.37, 0, 0.035, 0.22, 0.04, { b: 0.008 });
    L.p(GEO.cyl(8), shade(wood, 1.05), 1.2, 1.27, 0, { sx: 0.03, sy: 0.17, sz: 0.03, rz: Math.PI / 2 });
    L.p(GEO.ball(1), shade(wood, 1.05), 1.29, 1.27, 0, { sx: 0.035, sy: 0.035, sz: 0.035 });
    // the rope down to the bucket: staves, two hoops, a handle
    L.p(GEO.cyl(6), rope, 0.12, 1.22, 0, { sx: 0.014, sy: 0.2, sz: 0.014 });
    L.own(new THREE.TorusGeometry(0.15, 0.008, 4, 12, Math.PI), iron, 0.12, 0.98, 0, { ry: Math.PI / 2 });
    L.p(GEO.taper(lo ? 8 : 14, 1.3), 0x8a5a3c, 0.12, 0.86, 0, { sx: 0.12, sy: 0.24, sz: 0.12, tint: footTint(0.82, 1.06) });
    for (const [y, r] of [[0.79, 0.131], [0.93, 0.152]]) L.p(GEO.cyl(lo ? 8 : 14), iron, 0.12, y, 0, { sx: r, sy: 0.025, sz: r });
    L.p(GEO.cyl(lo ? 8 : 14), 0x2b6f9e, 0.12, 0.975, 0, { sx: 0.148, sy: 0.01, sz: 0.148 });
    // the roof: a wooden gable under rounded shingles in staggered rows, bargeboards, the ridge cap
    const slope = Math.atan2(0.78, 0.85), cs = Math.cos(slope), sn = Math.sin(slope), top = 2.74, len = 1.25;
    for (const s of [-1, 1]) {
      // the boards under the shingles (seen from below), the shingles on them
      L.block(shade(wood, 0.8), 0, top - (len / 2) * sn - 0.03 * cs, s * (len / 2) * cs - s * 0.03 * sn, 2.6, 0.04, len, { b: 0.012, rx: s * slope });
      if (lo) {
        for (const t of [0.3, 0.62, 0.94]) L.block(shade(roof, 0.9 - t * 0.08), 0, top - t * sn + 0.01, s * t * cs, 2.64, 0.05, 0.36, { b: 0.015, rx: s * slope });
      } else {
        const rows = 6, step = len / rows;
        for (let r = 0; r < rows; r++) {
          const t = step * (r + 0.7), off = r % 2 ? 0.145 : 0;
          // (each row a little prouder than the one below it, which it overlaps)
          const lift = 0.016 + (rows - r) * 0.006;
          for (let x = -1.3 + off; x < 1.31; x += 0.29) {
            const w = Math.min(0.28, 1.32 - x + 0.14, x + 1.32 + 0.14);
            if (w < 0.1) continue;
            const mossy = r >= rows - 2 && d() < 0.18;
            L.p(shingleGeo(), mossy ? mix(roof, moss, 0.45) : shade(roof, 0.88 + d() * 0.16), x, top - t * sn + lift * cs, s * (t * cs + lift * sn),
              { sx: w / 0.28, rx: slope + (d() - 0.5) * 0.05, ry: s < 0 ? Math.PI : 0, rz: (d() - 0.5) * 0.04, tint: footTint(0.84, 1.04) });
          }
        }
      }
      for (const e of [-1, 1]) L.block(shade(wood, 0.92), e * 1.33, top - 0.62 * sn + 0.02, s * 0.62 * cs, 0.05, 0.11, 1.34, { b: 0.012, rx: s * slope });
    }
    // the gable ends' boards, closing the triangle under the roof
    const gable = new THREE.Shape([new THREE.Vector2(-0.82, 0), new THREE.Vector2(0.82, 0), new THREE.Vector2(0, 0.74)]);
    for (const e of [-1, 1]) L.own(new THREE.ExtrudeGeometry(gable, { depth: 0.04, bevelEnabled: false }), shade(wood, 0.86), e * 1.2 - 0.02, 1.97, 0, { ry: Math.PI / 2 });
    L.p(GEO.cyl(lo ? 8 : 12), shade(roof, 0.78), 0, top + 0.03, 0, { sx: 0.07, sy: 2.74, sz: 0.07, rz: Math.PI / 2 });
    for (const e of [-1, 1]) L.p(GEO.ball(1), shade(roof, 0.72), e * 1.39, top + 0.04, 0, { sx: 0.06, sy: 0.06, sz: 0.06 });
    // a spare bucket, a few stones and moss at its foot
    L.p(GEO.taper(lo ? 8 : 14, 1.3), 0x8a5a3c, -1.25, 0.13, 0.75, { sx: 0.14, sy: 0.26, sz: 0.14, tint: footTint(0.82, 1.06) });
    for (const [y, r] of [[0.05, 0.151], [0.21, 0.177]]) L.p(GEO.cyl(lo ? 8 : 14), iron, -1.25, y, 0.75, { sx: r, sy: 0.026, sz: r });
    L.p(GEO.cyl(lo ? 8 : 14), 0x2b6f9e, -1.25, 0.24, 0.75, { sx: 0.172, sy: 0.01, sz: 0.172 });
    for (let k = 0; k < 3; k++) { const a = d() * 6.283; L.p(GEO.rock(), dark, Math.sin(a) * 1.3, 0.07, Math.cos(a) * 1.3, { sx: 0.18, sy: 0.12, sz: 0.15, ry: d() * 6, tint: capTint(moss, 0.7, 0.85) }); }
    for (let k = 0; k < 5; k++) { const a = d() * 6.283; L.p(GEO.bead(), shade(moss, 0.75 + d() * 0.15), Math.sin(a) * 1.0, 0.0, Math.cos(a) * 1.0, { sx: 0.16 + d() * 0.1, sy: 0.05, sz: 0.12, ry: a }); }
    L.skirt(0, 0, 1.2);
    L.box(0, 0, 1, 1, 0, 0.9, { sound: 'stone' });
  },

  // a ring of standing stones, open towards the pedestal, with a trilithon at the back and an altar. Each stone is
  // worn smooth at its edges and a little uneven on its faces, narrows towards its top and leans its own way, a
  // corner of its top chipped off; its stone goes a shade lighter and darker in broad patches, darker at the foot,
  // lichen in pale and rusty patches on its sides, moss (or snow) lying on what faces up in an uneven edge and
  // creeping up from the grass. Spirals are carved into the inner faces of a few (glowing on every one in the
  // worlds of light); ivy climbs one upright and hangs from the lintel where grass grows. The altar is a chipped
  // slab on two worn feet with a stone bowl on it (water, snow or a glowing orb) and, where flowers grow, a posy
  stones(W, L, o) {
    const st = stoneOf(W, o), dark = new THREE.Color(st).multiplyScalar(0.85).getHex(), cap = capOf(W.T), d = W.drng;
    const low = W.quality === 'low', step = W.T.step, green = step === 'grass', snow = step === 'snow';
    const e = seeded(((W.seed | 0) * 7919) ^ (Math.round(L.x * 97) * 131) ^ Math.round(L.z * 89) ^ 0x5717);
    const tint = weathered(W, o, L.y), rockTint = capTint(o.stone ? shade(st, 1.08) : cap.color, cap.from + 0.12, 0.82);
    const groove = (c) => shade(c, 0.6);
    // a spiral cut into a face of stone M (placed like it), centre (cx, cy) on the plain face, s: which face
    const spiral = (M, c, s, cx, cy, R, turns, dir, at) => {
      const n = low ? 24 : 56, pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, th = t * turns * Math.PI * 2, rr = R * (0.1 + 0.9 * t);
        const { p, n: out } = M.at(cx + dir * rr * Math.cos(th), cy + rr * Math.sin(th), s);
        pts.push(p.addScaledVector(out, 0.004));
      }
      L.own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), low ? 30 : 52, low ? 0.024 : 0.021, 3, false),
        o.glow ?? groove(c), at[0], at[1], at[2], { ...at[3], kind: o.glow ? 'glow' : 'solid' });
    };
    const keep = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (k === 0) continue; // the gap faces the pedestal (+z)
      const lx = Math.sin(a) * 2.6, lz = Math.cos(a) * 2.6;
      if (k === 4) continue; // the trilithon stands there
      const h = 1.5 + W.rng() * 0.8, rz = (W.rng() - 0.5) * 0.12;
      const c = k % 2 ? st : dark;
      const M = menhirGeo(0.76, h, 0.5, k * 31 + (W.seed | 0), { top: 0.64 + d() * 0.2, lean: (d() - 0.5) * 0.1, tilt: (d() - 0.5) * 0.27, dome: 0.05 + e() * 0.06, chips: 1 + Math.floor(e() * 2), low });
      const at = [lx, -0.04, lz, { ry: a, rz }];
      L.own(M.geo, c, lx, -0.04, lz, { ry: a, rz, tint });
      // a spiral down its inner face (glowing, in the worlds of light, on every stone)
      if (o.glow || ((k === 3 || k === 5) && !o.stone)) spiral(M, c, -1, (e() - 0.5) * 0.08, h * (0.48 + e() * 0.12), 0.12 + e() * 0.05, 1.8 + e() * 0.9, k < 4 ? 1 : -1, at);
      if (d() < 0.7) { const ra = d() * 6.283; L.p(GEO.rock(), dark, lx + Math.sin(ra) * 0.6, 0.08, lz + Math.cos(ra) * 0.6, { sx: 0.22, sy: 0.14, sz: 0.18, ry: d() * 6, tint: rockTint }); }
      keep.push([lx, lz, a]);
      L.skirt(lx, lz, 0.55);
      L.box(lx, lz, 0.4, 0.4, 0, h, { sound: 'stone' });
    }
    // moss in cushions round their feet
    if (!low && green) for (const [lx, lz, a] of keep) for (let i = 0; i < 2; i++) {
      const b = a + (e() - 0.5) * 2.4, r = 0.42 + e() * 0.14;
      L.p(GEO.bead(), shade(cap.color, 0.8 + e() * 0.12), lx + Math.sin(b) * r, 0.0, lz + Math.cos(b) * r, { sx: 0.13 + e() * 0.08, sy: 0.05 + e() * 0.03, sz: 0.1 + e() * 0.05, ry: b });
    }
    // the trilithon: two uprights and a lintel
    const ups = [];
    for (const s of [-1, 1]) {
      const M = menhirGeo(0.64, 2.64, 0.54, 211 + s * 7 + (W.seed | 0), { top: 0.86, lean: -s * 0.02, dome: 0.02, chips: 1, low });
      ups.push(M);
      L.own(M.geo, st, s * 0.75, -0.04, -2.6, { tint });
      if (o.glow || !o.stone) spiral(M, st, 1, 0, 1.2 + e() * 0.15, 0.15, 2.1 + e() * 0.5, s, [s * 0.75, -0.04, -2.6, {}]);
      L.skirt(s * 0.75, -2.6, 0.5);
      L.box(s * 0.75, -2.6, 0.32, 0.3, 0, 2.6, { sound: 'stone' });
    }
    const lin = menhirGeo(2.5, 0.42, 0.66, 223 + (W.seed | 0), { top: 0.95, tilt: 0.04, dome: 0.03, r: 0.07, chips: 2, low, bottom: true });
    L.own(lin.geo, dark, 0, 2.58, -2.6, { tint });
    // ivy: up the left upright and hanging from the lintel, where grass grows (not in the worlds of light)
    if (green && !low && !o.glow) {
      const ivy = mix(W.T.tuft ?? 0x5a9a4a, 0x1c4a30, 0.6);
      const leaf = (p, n, rz, sc) => {
        const ry = Math.atan2(n.x, n.z);
        L.p(ivyLeaf(), shade(ivy, 0.82 + e() * 0.36), p.x, p.y, p.z, { sx: sc, sy: sc, sz: sc, ry, rx: -0.2 + (e() - 0.5) * 0.6, rz });
      };
      const M = ups[0];
      const vine = [];
      for (let y = 0.05; y < 2.5; y += 0.11) {
        const x = 0.06 * Math.sin(y * 3.3 + 0.6) - 0.06;
        const { p, n } = M.at(x, y, 1);
        p.addScaledVector(n, 0.012).add(new THREE.Vector3(-0.75, -0.04, -2.6));
        vine.push(p.clone());
        if (y < 0.25) continue;
        const side = Math.round(y / 0.11) % 2 ? 1 : -1;
        leaf(p.clone().add(new THREE.Vector3(side * 0.05, 0, 0.01)), n, side * (1.9 + e() * 0.6), 0.1 + e() * 0.05);
      }
      L.own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vine), 40, 0.012, 3, false), shade(ivy, 0.7), 0, 0, 0, { kind: 'fx' });
      for (const [x, len] of [[-1.02, 0.55], [-0.7, 0.22], [0.9, 0.38]]) {
        const pts = [];
        for (let t = 0; t <= len + 0.42; t += 0.07) {
          const y = 0.42 - t, { p, n } = lin.at(x + 0.03 * Math.sin(t * 6), Math.max(y, 0), 1);
          if (y < 0) p.y += y;
          p.addScaledVector(n, 0.015 + Math.max(0, -y) * 0.08).add(new THREE.Vector3(0, 2.58, -2.6));
          pts.push(p.clone());
          if (t > 0.05) { const sd = Math.round(t / 0.07) % 2 ? 1 : -1; leaf(p.clone().add(new THREE.Vector3(sd * 0.035, 0, 0)), n, Math.PI + sd * (0.8 + e() * 0.5), 0.1 + e() * 0.04); }
        }
        L.own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.01, 3, false), shade(ivy, 0.7), 0, 0, 0, { kind: 'fx' });
      }
    }
    // the altar: a chipped slab on two worn feet, a stone bowl on it
    for (const s of [-1, 1]) {
      const M = menhirGeo(0.3, 0.3, 0.62, 241 + s + (W.seed | 0), { top: 0.94, r: 0.05, dome: 0, bump: 0.01, chips: 0, low });
      L.own(M.geo, st, s * 0.42, 0, 0, { tint });
    }
    const slabTint = weathered(W, o, L.y, 0.4);
    const slab = menhirGeo(1.36, 0.16, 0.84, 251 + (W.seed | 0), { top: 0.98, r: 0.05, dome: 0, bump: 0.008, chips: 2, low, bottom: true, rows: 0.3 });
    L.own(slab.geo, dark, 0, 0.28, 0, { tint: slabTint });
    const bowl = new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.135, 0.025], [0.15, 0.08], [0.128, 0.085], [0.11, 0.045], [0, 0.035]].map(([x, y]) => new THREE.Vector2(x, y)), low ? 8 : 14);
    L.own(smoothNormals(bowl, 50), shade(st, 0.92), -0.3, 0.435, 0.08, { tint: footTint(0.8, 1.05) });
    if (o.glow) L.p(GEO.ball(1), o.glow, -0.3, 0.57, 0.08, { sx: 0.12, sy: 0.12, sz: 0.12, kind: 'glow' });
    else if (snow) L.p(GEO.bead(), cap.color, -0.3, 0.5, 0.08, { sx: 0.12, sy: 0.05, sz: 0.12 });
    else L.own(new THREE.CircleGeometry(0.115, 12).rotateX(-Math.PI / 2), 0x3f86b0, -0.3, 0.505, 0.08, { kind: 'fx' });
    // a posy of flowers laid on it, tied with a ribbon of grass
    if (green && !low && W.T.flowers?.length) {
      const tx = 0.1, tz = 0.02;
      for (let i = 0; i < 3; i++) {
        const fa = -0.25 + (i - 1) * 0.42, fc = W.T.flowers[i % W.T.flowers.length], len = 0.26 + (i === 1 ? 0.04 : 0);
        const ex = tx + Math.cos(fa) * len, ez = tz - Math.sin(fa) * len;
        L.p(GEO.cyl(4), 0x4f8a3a, tx + Math.cos(fa) * len * 0.42, 0.458, tz - Math.sin(fa) * len * 0.42, { sx: 0.011, sy: len, sz: 0.011, rz: Math.PI / 2, ry: fa });
        const r0 = e() * 6.283;
        for (let j = 0; j < 5; j++) { const b = r0 + (j / 5) * Math.PI * 2; L.p(GEO.bead(), shade(fc, 0.94 + e() * 0.12), ex + Math.sin(b) * 0.032, 0.47, ez + Math.cos(b) * 0.032, { sx: 0.02, sy: 0.009, sz: 0.032, ry: b }); }
        L.p(GEO.bead(), 0xffe066, ex, 0.478, ez, { sx: 0.018, sy: 0.012, sz: 0.018 });
        L.p(ivyLeaf(), 0x4f8a3a, tx + Math.cos(fa) * len * 0.6, 0.462, tz - Math.sin(fa) * len * 0.6, { sx: 0.06, sy: 0.06, sz: 0.06, rx: -Math.PI / 2, rz: fa - Math.PI / 2 + (i - 1) * 0.6 });
      }
      L.p(GEO.cyl(6), 0xd9c49a, tx + 0.05, 0.458, tz, { sx: 0.022, sy: 0.035, sz: 0.022, rz: Math.PI / 2, ry: -0.25 });
    }
    L.box(0, 0, 0.6, 0.6, 0, 0.44, { top: true, sound: 'stone' });
  },

  // giant toadstools of rising heights: hop from cap to cap. Each stem swells to a bulb at its foot, bows a little
  // on its way up and wears a drooping ring with a frilled edge; the cap is full and round with its rim rolled under
  // and gently wavy, deeper in colour on top and warmer towards the rim, raised round warts on it (snow lying on it
  // in the snow), fine gills fanning out underneath; small toadstools come up in clusters at their feet
  mushrooms(W, L, o) {
    const caps = o.glow ? [0x6ee7ff, 0xff9ee8, 0xb693f5] : [0xe8413b, 0xff6b4a, 0xd9443b], d = W.drng;
    const list = [[0.4, -0.2, 2.5, 1.3], [1.6, 0.9, 1.7, 0.95], [-1.4, 1.0, 0.9, 0.75], [-0.9, -1.4, 1.5, 0.8], [1.3, -1.5, 0.5, 0.5]];
    const kind = o.glow ? 'glow' : 'solid', stem = 0xf5ecd8, gill = o.glow ? 0xc9e4f5 : 0xdcc49c, low = W.quality === 'low';
    const e = seeded(((W.seed | 0) * 7919) ^ (Math.round(L.x * 97) * 131) ^ Math.round(L.z * 89) ^ 0x3c3c);
    const snow = W.T.step === 'snow' ? new THREE.Color(capOf(W.T).color) : null, wart = o.glow ? 0xf4fbff : 0xfff6e6;
    const snowy = snow && ((p, n, c) => { const k = n.y - 0.62 - 0.2 * wave3(p.x * 2.6, p.y * 2.6, p.z * 2.6, 6); if (k > 0) c.lerp(snow, Math.min(1, k / 0.1)); });
    for (const [lx, lz, h, cr] of list) {
      const c = pick(W, caps);
      const ba = e() * 6.283, bow = cr * (0.05 + e() * 0.06), bx = Math.sin(ba) * bow, bz = Math.cos(ba) * bow;
      const rs = cr * 0.24, ph = e() * 6;
      // the stem: a bulb at its foot, bowing a little, flaring under the cap
      L.own(stemGeo(h + 0.06, cr * 0.36, rs, bx, bz, low ? 8 : 14, low ? 6 : 12), stem, lx, 0, lz, { tint: footTint(0.8, 1.03) });
      // a drooping ring with a frilled edge
      if (h > 0.8) {
        const t = 0.7, rr = cr * 0.36 + (rs - cr * 0.36) * t + 0.01;
        L.own(skirtGeo(rr, cr, low ? 12 : 22, e() * 6), shade(stem, 0.94), lx + bx * Math.sin(Math.PI * t), h * t, lz + bz * Math.sin(Math.PI * t), { tint: footTint(0.86, 1.04) });
      }
      // the cap, its gills under it
      const top = h - 0.06;
      L.own(capGeo(cr, rs, c, gill, low ? 12 : 24, ph, o.glow), 0xffffff, lx, top, lz, { kind, tint: snowy });
      if (!low) L.own(gillGeo(cr, rs, 36, ph), o.glow ? 0xd8eefc : 0xeedcb8, lx, top, lz);
      // raised round warts
      const warts = [];
      for (let k = 0; k < 5; k++) {
        const a = k * 1.26 + W.rng(), rr = (0.35 + W.rng() * 0.35), ss = cr * (0.09 + d() * 0.07);
        warts.push([Math.PI / 2 - a, rr, ss * 0.8]);
      }
      if (!low) for (let k = 0; k < 7; k++) warts.push([e() * 6.283, 0.15 + e() * 0.7, cr * (0.035 + e() * 0.05)]);
      warts.push([0, 0, cr * 0.13]);
      for (const [th, rr, ss] of warts) {
        const [y, sl] = capAt(rr), v = capWave(new THREE.Vector3(Math.sin(th) * rr * cr, y * cr - ss * 0.12, Math.cos(th) * rr * cr), cr, ph);
        L.p(GEO.bead(), shade(wart, 0.94 + e() * 0.08), lx + v.x, top + v.y, lz + v.z, { sx: ss, sy: ss * 0.45, sz: ss, ry: th, rx: Math.atan(sl) });
      }
      // little ones at its foot, in a cluster
      const n = low ? 2 : 3;
      for (let k = 0; k < n; k++) {
        const a = k < 2 ? d() * 6.283 : e() * 6.283, rr = cr * 0.5 + 0.15 + (k === 2 ? 0.08 : 0), bh = k < 2 ? 0.12 + d() * 0.14 : 0.08 + e() * 0.06;
        const mx = lx + Math.cos(a) * rr, mz = lz + Math.sin(a) * rr, mc = 0.07 + bh * 0.25;
        L.own(stemGeo(bh, 0.035, 0.026, Math.cos(a) * 0.01, Math.sin(a) * 0.01, 6, 3), stem, mx, 0, mz, { tint: footTint(0.82, 1.03) });
        const rx = Math.sin(a) * 0.25, rz = -Math.cos(a) * 0.25, Y = mc * 0.62;
        L.own(capGeo(mc, 0.026, c, gill, low ? 7 : 10, e() * 6, o.glow), 0xffffff, mx, bh - 0.02, mz, { rx, rz, kind, tint: snowy });
        if (!low) L.p(GEO.bead(), wart, mx - Math.sin(rz) * Y, bh - 0.02 + Math.cos(rz) * Math.cos(rx) * Y, mz + Math.cos(rz) * Math.sin(rx) * Y, { sx: mc * 0.25, sy: mc * 0.1, sz: mc * 0.25, rx, rz });
      }
      L.skirt(lx, lz, cr * 0.45);
      L.box(lx, lz, cr * 0.3, cr * 0.3, 0, h);
      L.box(lx, lz, cr * 0.7, cr * 0.7, h, h + cr * 0.45, { top: true, sound: 'grass' });
    }
  },

  // an ancient tree: a thick, gnarled trunk swelling into buttresses at its foot, roots snaking off into the grass,
  // a hollow with a lip of bark and a few burls; boughs curving up and out into a huge round crown of leafy puffs,
  // one shape darker in its folds, sprays of leaves lying on it (bare: boughs forking into twigs, snow lying along
  // them where it snows; fruit from the mood, hanging on stalks); on a green island a swing hangs from a low bough
  // on knotted ropes, fallen leaves in the grass
  oak(W, L, o) {
    const T = W.T, s = 1.35, d = W.drng, low = W.quality === 'low', H = 4.7 * s;
    const e = seeded(((W.seed | 0) * 7919) ^ (Math.round(L.x * 97) * 131) ^ Math.round(L.z * 89) ^ 0x0a4c);
    const [cx, cz] = L.at(0, 0), up = new THREE.Vector3(), snowy = T.step === 'snow', moss = new THREE.Color(capOf(T).color), white = new THREE.Color(0xffffff);
    const green = T.step === 'grass';
    // bark: darker towards the foot, in furrows that twist up the trunk, moss on its shady side near the ground, snow
    // on what faces up where it snows
    const bark = (p, n, c) => {
      const y = (p.y - L.y) / L.k, ph = Math.atan2(p.x - cx, p.z - cz);
      c.multiplyScalar((0.7 + 0.34 * Math.min(1, Math.max(0, y) / 4)) * (0.9 + 0.1 * Math.sin(ph * 5 + y * 0.9)));
      if (green && y < 1.6) { const m = (1.6 - y) / 1.6 * Math.max(0, -Math.cos(ph - 0.6)) - 0.25; if (m > 0) c.lerp(moss, Math.min(0.55, m * 1.4)); }
      if (snowy && n.y > 0.42) c.lerp(white, Math.min(1, (n.y - 0.42) / 0.15));
    };
    const roots = [];
    for (let k = 0; k < 5; k++) roots.push(k * 1.256 + W.rng() * 0.4);
    L.own(trunkGeo(s, H, roots, low ? 12 : 22, low ? 8 : 16), T.trunk, 0, 0, 0, { tint: bark });
    // roots snaking off from each buttress, down into the ground
    for (const a of roots) {
      const sx = Math.sin(a), sz = Math.cos(a), len = (1.25 + e() * 0.5) * s, wob = (e() - 0.5) * 0.5;
      const pts = [0.45, 0.75, 1.05, 1.4].map((f, i) => {
        const r = s * 0.55 + (len - s * 0.55) * (i / 3), aa = a + wob * (i / 3) ** 2;
        return new THREE.Vector3(Math.sin(aa) * r, [0.55, 0.32, 0.16, -0.06][i] * s, Math.cos(aa) * r);
      });
      L.own(limbGeo(pts, 0.3 * s, 0.06 * s, low ? 5 : 8, low ? 5 : 9), shade(T.trunk, 0.92), 0, 0, 0, { tint: bark });
    }
    // a hollow facing the pedestal, with a lip of bark round it, and a few burls
    L.p(GEO.ball(1), 0x2a1d18, 0, 1.5 * s, 0.5 * s, { sx: 0.2 * s, sy: 0.32 * s, sz: 0.1 * s });
    L.p(torusGeo(1, 0.22, low ? 4 : 6, low ? 10 : 16), shade(T.trunk, 1.08), 0, 1.5 * s, 0.54 * s, { sx: 0.23 * s, sy: 0.35 * s, sz: 0.3 * s, rx: -0.12, tint: bark });
    for (const [ba, by, bs] of [[0.85, 2.3, 0.1], [-1.9, 1.1, 0.13], [2.6, 3.0, 0.09]]) {
      const r = s * (0.6 - 0.2 * (by * s) / H) * 0.98;
      L.p(GEO.bead(), shade(T.trunk, 0.9), Math.sin(ba) * r, by * s, Math.cos(ba) * r, { sx: bs * s, sy: bs * 1.2 * s, sz: bs * 0.6 * s, ry: ba, tint: bark });
      if (!low) L.p(torusGeo(1, 0.3, 4, 10), shade(T.trunk, 0.75), Math.sin(ba) * (r + bs * 0.35 * s), by * s, Math.cos(ba) * (r + bs * 0.35 * s), { sx: bs * 0.55 * s, sy: bs * 0.7 * s, sz: bs * 0.6 * s, ry: ba });
    }
    // boughs, curving up and out, each forking once (twice more, into twigs, when bare)
    const tips = [];
    const fork = (from, dir, len, r0, depth) => {
      const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar((e() - 0.5) * 0.5);
      const a = from.clone().addScaledVector(dir, len * 0.5).add(side).add(up.set(0, len * 0.08, 0));
      const b = from.clone().addScaledVector(dir, len).add(side.multiplyScalar(0.6)).add(up.set(0, len * 0.18, 0));
      L.own(limbGeo([from, a, b], r0, r0 * 0.55, low ? 5 : depth ? 5 : 8, low ? 4 : depth ? 5 : 9), shade(T.trunk, 0.96), 0, 0, 0, { tint: bark });
      tips.push(b);
      if (depth >= (o.bare ? (low ? 2 : 3) : 0)) return;
      const nd = b.clone().sub(a).normalize();
      for (const turn of [-0.55, 0.5]) {
        const dd = nd.clone().applyAxisAngle(up.set(0, 1, 0), turn + (e() - 0.5) * 0.3); dd.y += 0.25; dd.normalize();
        fork(b, dd, len * (0.6 + e() * 0.12), r0 * 0.5, depth + 1);
      }
    };
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + 0.4, dir = new THREE.Vector3(Math.sin(a) * 0.72, 0.7, Math.cos(a) * 0.72).normalize();
      fork(new THREE.Vector3(Math.sin(a) * 0.25 * s, (3.55 + k * 0.12) * s, Math.cos(a) * 0.25 * s), dir, 2.2 * s, 0.24 * s, 0);
    }
    if (o.bare) {
      if (snowy) for (const [i, p] of tips.entries()) if (i % 3 === 1 && !low) L.p(GEO.bead(), 0xffffff, p.x, p.y + 0.03, p.z, { sx: 0.12, sy: 0.05, sz: 0.1, ry: e() * 6 });
      if (snowy) L.p(GEO.dome(), 0xffffff, s * 0.1, H - 0.08, 0, { sx: 0.34 * s, sy: 0.1, sz: 0.34 * s });
    } else {
      // the crown: puffs where the old lumps were, smooth and round, each its own shade, darker in the folds
      const leaf = () => pick(W, T.leaves), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
      const kind = o.glowLeaves ? 'glow' : 'solid', crown = new Lumps(0.45), puffs = [];
      const puff = (k, c, x, y, z, rx, ry, rr, yaw, detail) => {
        crown.add(k, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, yaw, 0)), S.set(rx, ry, rr)), c, low ? 1 : detail);
        puffs.push([new THREE.Vector3(x, y, z), Math.min(rx, ry, rr), c]);
      };
      const c0 = leaf();
      puff(0, c0, 0, 5.4 * s, 0, 2.45 * s, 1.7 * s, 2.45 * s, W.rng() * 3, 3);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.256 + W.rng() * 0.5;
        const c = leaf();
        puff(k + 1, c, Math.sin(a) * 1.9 * s, (4.4 + W.rng() * 0.8) * s, Math.cos(a) * 1.9 * s, 1.45 * s, 1.1 * s, 1.45 * s, W.rng() * 3, 3);
        if (W.mood.fruit) for (let f = 0; f < 3; f++) {
          const fx = Math.sin(a + f) * 2.6 * s, fy = (3.9 + W.rng()) * s, fz = Math.cos(a + f) * 2.6 * s;
          L.p(GEO.cyl(4), 0x6b4a2a, fx, fy + 0.13, fz, { sx: 0.012, sy: 0.16, sz: 0.012 });
          L.p(GEO.bead(), W.mood.fruit, fx, fy, fz, { sx: 0.16, sy: 0.15, sz: 0.16, tint: leafTint() });
        }
        // smaller puffs between the big ones, and tufts on top
        const b = a + 0.63, cc = new THREE.Color(c).offsetHSL(0, 0, k % 2 ? 0.04 : -0.04).getHex();
        puff(k + 2, cc, Math.sin(b) * 2.35 * s, (4.9 + d() * 0.7) * s, Math.cos(b) * 2.35 * s, 0.9 * s, 0.72 * s, 0.9 * s, d() * 6, 2);
        if (k < 3) puff(k, cc, Math.sin(b * 2) * 1.1 * s, (6.55 + d() * 0.3) * s, Math.cos(b * 2) * 1.1 * s, 0.95 * s, 0.7 * s, 0.95 * s, d() * 6, 2);
      }
      // the underside billows in two more
      for (let k = 0; k < 2; k++) { const a = e() * 6.283; puff(k + 3, c0, Math.sin(a) * 1.0 * s, 4.15 * s, Math.cos(a) * 1.0 * s, 1.2 * s, 0.75 * s, 1.2 * s, e() * 6, 2); }
      // and fills out round its shoulders, so the whole reads as one great round crown
      for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.8 + (e() - 0.5) * 0.4; puff(k, puffs[1 + (k % 5)][2], Math.sin(a) * 1.75 * s, (5.95 + e() * 0.3) * s, Math.cos(a) * 1.75 * s, 1.15 * s, 0.85 * s, 1.15 * s, e() * 6, 2); }
      const R = 2.9 * s * L.k, C = new THREE.Vector3(cx, L.y + 5.3 * s * L.k, cz);
      L.own(crown.geometry(), 0xffffff, 0, 0, 0, { kind, tint: o.glowLeaves ? null : crownTint(C, R) });
      // sprays of leaves lying on the big puffs, lighter the higher they sit (no ink round them)
      if (!low && !o.glowLeaves) for (const [pc, pr, pcol] of puffs) for (let k = 0; k < 3; k++) {
        const la = e() * 6.283, el = 0.2 + e() * 1.2, hex = new THREE.Color(pcol).offsetHSL(-0.02, 0.06, 0.06 + el * 0.05).getHex();
        const dir = new THREE.Vector3(Math.cos(la) * Math.cos(el), Math.sin(el), Math.sin(la) * Math.cos(el));
        const p = crown.surface(pc, dir, 0.03);
        if (p.distanceTo(pc) > pr * 1.5) continue;
        for (let f = 0; f < 3; f++) {
          const q = p.clone().addScaledVector(dir, 0.02);
          L.p(GEO.leaf(), hex, q.x + (f - 1) * 0.12 * Math.sin(la), q.y + (f === 1 ? 0.05 : 0), q.z - (f - 1) * 0.12 * Math.cos(la),
            { sx: 0.14 * s, sy: 0.26 * s, sz: 0.14 * s, ry: Math.atan2(dir.x, dir.z), rx: -el, rz: (f - 1) * 0.6 + e() * 0.4, kind: 'fx' });
        }
      }
      // a swing from a low bough that reaches out over it, on ropes knotted round the bough and under the seat
      if (green && !o.glowLeaves) {
        const by = 4.25, rope = 0xd9c49a, wood = 0xb07a50;
        L.own(limbGeo([new THREE.Vector3(0.2, 3.7, 0.3), new THREE.Vector3(0.8, 4.05, 1.05), new THREE.Vector3(1.3, by + 0.1, 1.78), new THREE.Vector3(1.75, by + 0.4, 2.35)], 0.2, 0.07, low ? 5 : 8, low ? 5 : 10),
          shade(T.trunk, 0.96), 0, 0, 0, { tint: bark });
        // (the seat lies along the bough, the ropes at its ends)
        const ux = 0.55, uz = 0.83, yaw = Math.atan2(ux, uz);
        for (const sd of [-1, 1]) {
          const x = 1.25 + sd * 0.28 * ux, z = 1.75 + sd * 0.28 * uz, top = by + sd * 0.1;
          L.p(GEO.cyl(5), rope, x, (0.98 + top) / 2, z, { sx: 0.02, sy: top - 0.98, sz: 0.02 });
          if (!low) {
            L.p(torusGeo(1, 0.3, 4, 10), rope, x, top + 0.1, z, { sx: 0.13, sy: 0.13, sz: 0.13, ry: yaw, rx: -0.35 });
            L.p(GEO.bead(), shade(rope, 0.92), x, 1.06, z, { sx: 0.04, sy: 0.05, sz: 0.04 });
          }
        }
        L.block(wood, 1.25, 0.95, 1.75, 0.74, 0.06, 0.26, { b: 0.02, ry: yaw - Math.PI / 2, tint: footTint(0.85, 1.05) });
      }
    }
    // fallen leaves in the grass round its foot
    if (!low && green && !o.bare && !o.glowLeaves) for (let k = 0; k < 18; k++) {
      const a = e() * 6.283, r = (0.9 + e() * 2.2) * s;
      L.p(GEO.leaf(), shade(pick({ rng: e }, T.leaves), 0.85 + e() * 0.25), Math.sin(a) * r, 0.03, Math.cos(a) * r, { sx: 0.14, sy: 0.22, sz: 0.14, rx: -Math.PI / 2 + (e() - 0.5) * 0.3, rz: e() * 6, kind: 'fx' });
    }
    L.skirt(0, 0, 0.95 * s);
    L.box(0, 0, 0.6 * s, 0.6 * s, 0, 4.5 * s, { sound: 'wood' });
  },

  // an old colonnade on a stepped plinth: fluted columns of stacked drums (each drum turned a little out of true)
  // on turned bases, those still whole with Doric capitals carrying an entablature (an architrave with a fascia, a
  // frieze of triglyphs, a cornice over a row of dentils), the others broken off in a jagged break; one lies fallen
  // in three drums; grass in the plinth's joints, ivy up a column, moss on what faces up, fragments in the grass
  ruin(W, L, o) {
    const st = o.stone ?? 0xe8e2d4, dark = new THREE.Color(st).multiplyScalar(0.86).getHex(), d = W.drng, low = W.quality === 'low';
    const cap = capOf(W.T), moss = o.stone ? shade(st, 1.06) : cap.color, mt = capTint(moss, 0.7, 0.9), green = W.T.step === 'grass' && !o.glow;
    const e = seeded(((W.seed | 0) * 7919) ^ (Math.round(L.x * 97) * 131) ^ Math.round(L.z * 89) ^ 0x7e11);
    const fl = low ? 8 : 12, seg = low ? 10 : 16;
    L.block(dark, 0, 0.07, 0, 4.7, 0.16, 3.5, { b: 0.04 });
    L.block(shade(st, 0.93), 0, 0.2, 0, 4.4, 0.2, 3.2, { b: 0.04, tint: footTint(0.9, 1.02) });
    // joints in the plinth's top, grass coming up in them
    for (const t of [-1.1, 0, 1.1]) L.p(GEO.box(), dark, t, 0.301, 0, { sx: 0.03, sy: 0.006, sz: 3.1, kind: 'ground' });
    L.p(GEO.box(), dark, 0, 0.301, 0, { sx: 4.3, sy: 0.006, sz: 0.03, kind: 'ground' });
    if (green && !low) for (let k = 0; k < 9; k++) {
      const along = e() < 0.5, x = along ? (e() - 0.5) * 4 : [-1.1, 0, 1.1][Math.floor(e() * 3)], z = along ? 0 : (e() - 0.5) * 2.8;
      for (let b = 0; b < 3; b++) L.p(GEO.leaf(), shade(W.T.tuft ?? 0x6fbf4a, 0.85 + e() * 0.25), x + (e() - 0.5) * 0.06, 0.36, z + (e() - 0.5) * 0.06, { sx: 0.05, sy: 0.14, sz: 0.05, ry: e() * 6, rx: (e() - 0.5) * 0.6 });
    }
    L.box(0, 0, 2.2, 1.6, 0, 0.3, { top: true, sound: 'stone' });
    // a column's shaft from y0, h tall: drums of a fluted column narrowing a little as it rises (swelling at its
    // middle), each turned a little out of true; broken: the top drum ends in a jagged break
    const shaft = (lx, lz, y0, h, H, broken) => {
      const n = Math.max(1, Math.round(h / 0.62)), dh = h / n, rAt = (y) => 0.31 * (1 - 0.12 * (y / H) + 0.03 * Math.sin((Math.PI * y) / H));
      for (let k = 0; k < n; k++) {
        const ya = dh * k, yb = dh * (k + 1), last = k === n - 1;
        L.own(drumGeo(rAt(ya), rAt(yb), dh - 0.004, { flutes: fl, broken: last && broken ? 0.16 : 0, ph: e() * 6, low }), k % 2 ? st : shade(st, 0.95),
          lx + (d() - 0.5) * 0.03, y0 + ya, lz + (d() - 0.5) * 0.03, { ry: d() * 3, tint: last ? mt : footTint(0.93, 1.02) });
      }
      return rAt(h);
    };
    const cols = [[-1.6, -1.1, 2.7], [1.6, -1.1, 2.7], [-1.6, 1.1, 1.3], [1.6, 1.1, 0.6], [0, -1.1, 2.7]];
    for (const [lx, lz, h] of cols) {
      L.block(dark, lx, 0.38, lz, 0.82, 0.16, 0.82, { b: 0.035 });
      L.own(turnedGeo(BASE, seg), st, lx, 0.46, lz, { tint: mt });
      shaft(lx, lz, 0.5, h - 0.2 - (h > 2 ? 0.14 : 0), h - 0.34, h < 2);
      if (h > 2) {
        L.own(turnedGeo(ECHINUS, seg), st, lx, 0.3 + h - 0.155, lz, { tint: footTint(0.9, 1.04) });
        L.block(dark, lx, 0.3 + h + 0.08, lz, 0.84, 0.16, 0.84, { b: 0.035, tint: mt });
      } else {
        // what broke off lies at its foot
        const a = Math.atan2(-lx, -lz) + (e() - 0.5) * 0.8, fx = lx + Math.sin(a) * 0.62, fz = lz + Math.cos(a) * 0.62;
        L.own(drumGeo(0.2, 0.19, 0.2, { flutes: fl, broken: 0.08, ph: e() * 6, low }).translate(0, -0.1, 0), shade(st, 0.97), fx, 0.3 + 0.19, fz,
          { rz: Math.PI / 2, ry: a + Math.PI / 2 + (e() - 0.5), tint: mt });
      }
      L.box(lx, lz, 0.34, 0.34, 0.3, 0.3 + h, { top: h < 2, sound: 'stone' });
    }
    // the entablature: an architrave of three long stones with a fascia along it, a frieze of triglyphs, a cornice
    // over a row of dentils, moss lying on top
    for (const [t, w] of [[-1.38, 1.34], [0, 1.4], [1.38, 1.34]]) {
      L.block(t ? st : shade(st, 0.94), t, 3.2, -1.1, w, 0.2, 0.68, { b: 0.03 });
      L.block(t ? shade(st, 0.97) : shade(st, 0.92), t, 3.4, -1.1, w, 0.2, 0.62, { b: 0.025, tint: mt });
    }
    L.block(shade(st, 0.96), 0, 3.285, -1.1, 4.12, 0.03, 0.72, { b: 0.01 });
    for (const sz of [-1, 1]) for (let i = 0; i <= 5; i++) {
      const x = -2.0 + i * 0.8;
      L.block(shade(st, 1.02), x, 3.4, -1.1 + sz * 0.325, 0.16, 0.19, 0.04, { b: 0.008 });
      if (!low) for (const gx of [-0.027, 0.027]) L.p(GEO.box(), dark, x + gx, 3.4, -1.1 + sz * 0.347, { sx: 0.018, sy: 0.17, sz: 0.008 });
      // (in the worlds of light, a glowing tablet in each metope)
      if (o.glow && i < 5) L.p(GEO.box(), o.glow, x + 0.4, 3.4, -1.1 + sz * 0.315, { sx: 0.24, sy: 0.12, sz: 0.02, kind: 'glow' });
    }
    if (!low) for (const sz of [-1, 1]) for (let i = 0; i < 29; i++) L.p(GEO.box(), shade(st, 0.97), -2.02 + i * 0.1445, 3.525, -1.1 + sz * 0.37, { sx: 0.06, sy: 0.05, sz: 0.06 });
    L.block(dark, 0, 3.6, -1.1, 4.4, 0.1, 0.88, { b: 0.03, tint: mt });
    // ivy winding up a column where grass grows
    if (green && !low) {
      const ivy = mix(W.T.tuft ?? 0x5a9a4a, 0x1c4a30, 0.6), vine = [];
      for (let y = 0.62, i = 0; y < 2.7; y += 0.1, i++) {
        const a = -0.9 + y * 1.1, r = 0.31 * (1 - 0.12 * ((y - 0.5) / 2.36)) + 0.025, p = new THREE.Vector3(1.6 + Math.sin(a) * r, y, -1.1 + Math.cos(a) * r);
        vine.push(p);
        if (y < 0.7) continue;
        for (const sd of [-1, 1]) {
          const la = a + sd * (0.22 + e() * 0.1);
          L.p(ivyLeaf(), shade(ivy, 0.82 + e() * 0.36), 1.6 + Math.sin(la) * (r + 0.01), y + 0.03 * sd, -1.1 + Math.cos(la) * (r + 0.01), { sx: 0.14, sy: 0.14, sz: 0.14, ry: la, rx: -0.2, rz: sd * (1.8 + e() * 0.7) });
        }
      }
      L.own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vine), 30, 0.012, 3, false), shade(ivy, 0.7), 0, 0, 0, { kind: 'fx' });
    }
    // the fallen column, in three drums, the far one broken; and rubble
    for (let k = 0; k < 3; k++) {
      const t = (k - 1) * 0.8, len = 0.74 - (k === 2 ? 0.14 : 0);
      const g = drumGeo(0.3, 0.3, len, { flutes: fl, broken: k === 2 ? 0.14 : 0, ph: e() * 6, low }).translate(0, -len / 2, 0).rotateY(e() * 3);
      L.own(g, k % 2 ? st : shade(st, 0.95), 0.3 + Math.cos(0.3) * t, 0.6, 1.9 - Math.sin(0.3) * t, { rz: Math.PI / 2, ry: 0.3, tint: mt });
    }
    for (let k = 0; k < 5; k++) { const a = d() * 6.283, r = 2.2 + d() * 0.9; L.p(GEO.rock(), k % 2 ? st : dark, Math.sin(a) * r * 1.1, 0.08, Math.cos(a) * r * 0.8, { sx: 0.2 + d() * 0.14, sy: 0.13, sz: 0.18, ry: d() * 6, tint: mt }); }
    // squared blocks fallen from the entablature
    if (!low) for (let k = 0; k < 3; k++) {
      const a = 2.4 + k * 0.7 + e() * 0.4, r = 2.6 + e() * 0.5;
      L.block(shade(st, 0.9 + e() * 0.1), Math.sin(a) * r * 1.1, 0.1, Math.cos(a) * r * 0.8, 0.36 + e() * 0.2, 0.2, 0.3, { b: 0.03, ry: e() * 3, rz: (e() - 0.5) * 0.2, tint: mt });
    }
    L.skirt(0, 0, 2.9);
    L.box(0.3, 1.9, 1.1, 0.35, 0, 0.9, { top: true, sound: 'stone' });
  },

  // a tall glowing crystal: a great shard with a bright heart, a ring of smaller ones leaning out round it, slivers
  // between them, all standing in a nest of stones
  crystal(W, L, o) {
    const c = o.glow ?? pick(W, W.T.leaves), d = W.drng, pale = new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.55).getHex();
    const turn = W.rng() * 3;
    L.p(GEO.shard(), c, 0, -0.1, 0, { sx: 0.82, sy: 3.75, sz: 0.82, ry: turn, kind: 'glow', tint: footTint(0.7, 1.2) });
    L.p(GEO.shard(), pale, 0, 0.4, 0, { sx: 0.3, sy: 3.0, sz: 0.3, ry: turn + 0.6, kind: 'glow' });
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + W.rng() * 0.4, dd = 1 + W.rng() * 0.6, h = 0.6 + W.rng() * 1.2;
      L.p(GEO.shard(), k % 2 ? c : 0xffffff, Math.sin(a) * dd, -0.05, Math.cos(a) * dd, { sx: 0.28, sy: h * 1.05, sz: 0.28, ry: a, rx: 0.35, kind: 'glow', tint: footTint(0.75, 1.15) });
      // a sliver beside it
      const b = a + 0.5, bd = dd * (0.7 + d() * 0.5);
      L.p(GEO.shard(), k % 2 ? pale : c, Math.sin(b) * bd, -0.03, Math.cos(b) * bd, { sx: 0.12, sy: 0.35 + d() * 0.4, sz: 0.12, ry: b, rx: 0.5 + d() * 0.3, kind: 'glow' });
    }
    const cap = capOf(W.T), st = stoneOf(W, {});
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + d() * 0.4, r = 0.75 + d() * 0.7;
      L.p(GEO.rock(), shade(st, 0.88 + d() * 0.14), Math.sin(a) * r, 0.13, Math.cos(a) * r, { sx: 0.34 + d() * 0.2, sy: 0.26, sz: 0.3, ry: d() * 6, tint: capTint(cap.color, cap.from, 0.85) });
    }
    L.skirt(0, 0, 1.7);
    L.box(0, 0, 0.7, 0.7, 0, 6, { sound: 'crystal' });
  },

  // a snow-block igloo with its tunnel facing the pedestal, a pair of snowshoes stuck in the snow beside it
  igloo(W, L) {
    buildIgloo(W, L.x, L.z, L.ry, { R: 1.7 * L.k, H: 1.5 * L.k, y: L.y, k: L.k, tunnel: 2.26 * L.k });
    for (const e of [0, 1]) L.p(GEO.cyl(8), 0xb07a50, 2.0 + e * 0.3, 0.42, 0.9, { sx: 0.13, sy: 0.03, sz: 0.4, rx: Math.PI / 2 - 0.25, rz: 0.1 + e * 0.2 });
    L.box(0, 0, 1.3, 1.3, 0, 1.4, { sound: 'snow' });
    L.box(0, 1.75, 0.55, 0.5, 0, 1.0, { sound: 'snow' });
  },

  // a pumpkin patch with a scarecrow: ribbed pumpkins (deep grooves, a curved stem, one of them pale), the biggest at
  // the front carved with a grinning face, on curling vines with broad lobed leaves; the scarecrow has a sack head with
  // button eyes under a floppy hat, straw at its cuffs, and a crow on its arm
  pumpkins(W, L) {
    const d = W.drng, vine = 0x5a7a3a, low = W.quality === 'low', pk = pumpkinGeo(low), leaf = pumpkinLeafGeo();
    const e = seeded(((Math.round(L.x * 97) * 131) ^ (Math.round(L.z * 89) * 7919)) + 0x9b7);
    // (sizes from the layout source, turns from the decoration source, drawn in the order they always were)
    const pks = [];
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4, dd = 0.9 + (k % 3) * 0.6, s = 0.3 + W.rng() * 0.25;
      pks.push({ k, s, lx: Math.sin(a) * dd, lz: Math.cos(a) * dd + 0.3, turn: d() * 3 });
    }
    const face = pks.reduce((m, p) => (p.s + 0.08 * p.lz > m.s + 0.08 * m.lz ? p : m), pks[0]);
    for (const { k, s, lx, lz, turn } of pks) {
      const c = k === 4 && face.k !== 4 ? 0xf1e4c8 : k % 4 ? 0xf28c28 : 0xe8a33b, R = s * 1.05, Hh = s * 1.15;
      // (the carved one turns a rib's bulge to the front for its face)
      L.p(pk, c, lx, -0.04, lz, k === face.k ? { sx: R, sy: Hh, sz: R, ry: -Math.PI / 8 } : { sx: R, sy: Hh, sz: R * 0.96, ry: turn });
      // a curved stem
      const top = Hh * 1.03 - 0.04;
      L.p(GEO.taper(6, 0.7), 0x6b6a35, lx, top + 0.06, lz, { sx: 0.07 * (0.8 + s), sy: 0.16, sz: 0.07 * (0.8 + s), rz: 0.25, ry: turn, tint: footTint(0.8, 1.1) });
      L.p(GEO.taper(5, 0.5), 0x7d7a40, lx + Math.cos(turn) * 0.04, top + 0.15, lz - Math.sin(turn) * 0.04, { sx: 0.045 * (0.8 + s), sy: 0.1, sz: 0.045 * (0.8 + s), rz: 0.9, ry: turn });
      // broad leaves round it, and its vine curling in from the patch's middle, a tendril on it
      for (let j = 0; j < (low ? 2 : 3); j++) {
        const la = turn + j * 2.2 + 0.4, lr = R * 0.75, ls = 0.55 + e() * 0.25;
        L.p(leaf, j % 2 ? 0x5fae4f : 0x4f9a44, lx + Math.sin(la) * lr, 0.02, lz + Math.cos(la) * lr, { sx: ls, sy: ls, sz: ls, ry: la, rx: -0.12 - e() * 0.15 });
      }
      const len = Math.hypot(lx, lz - 0.3), ux = lx / len, uz = (lz - 0.3) / len, w = (k % 2 ? 1 : -1) * 0.18, pts = [];
      for (let i = 0; i <= 4; i++) {
        const t = 0.1 + (i / 4) * 0.8, sw = Math.sin(t * Math.PI * 1.5) * w;
        pts.push(new THREE.Vector3(ux * len * t * 0.9 - uz * sw, 0.05 + 0.03 * Math.sin(t * 7), 0.3 + uz * len * t * 0.9 + ux * sw));
      }
      L.own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), low ? 5 : 10, 0.03, 4), vine, 0, 0, 0);
      if (!low) { const q = pts[2]; L.p(torusGeo(0.07, 0.01, 4, 10), 0x6e9a48, q.x + uz * 0.1, 0.12, q.z - ux * 0.1, { rx: 0.4, ry: Math.atan2(ux, uz) }); }
    }
    // the carved face, grinning at the pedestal: two triangle eyes and a nose, a wide grin with two teeth
    {
      const { lx, lz, s } = face, R = s * 1.05, Hh = s * 1.15, hole = 0x3a1d10;
      // (a point on its skin: c from its foot (1) to its top (-1), round from the front by ang)
      const skin = (c, ang) => { const sn = Math.sqrt(1 - c * c), r = R * Math.pow(sn, 0.75) + 0.012; return [lx + Math.sin(ang) * r, -0.04 + Hh * 0.55 * (1 - c), lz + Math.cos(ang) * r]; };
      for (const sg of [-1, 1]) { const [ex, ey, ez] = skin(-0.42, sg * 0.38); L.p(GEO.cyl(3), hole, ex, ey, ez, { sx: R * 0.25, sy: 0.05, sz: R * 0.25, rx: -Math.PI / 2 - 0.42, ry: sg * 0.38 }); }
      { const [nx, ny, nz] = skin(-0.12, 0); L.p(GEO.cyl(3), hole, nx, ny, nz, { sx: R * 0.12, sy: 0.05, sz: R * 0.12, rx: -Math.PI / 2 - 0.12 }); }
      for (let i = 0; i < 7; i++) {
        const t = (i - 3) / 3, ang = t * 0.66, [mx, my, mz] = skin(0.2 - 0.16 * t * t, ang);
        L.p(GEO.box(), hole, mx, my, mz, { sx: R * 0.2, sy: R * 0.14, sz: 0.05, ry: ang, rx: 0.15 });
      }
      for (const t of [-0.3, 0.3]) { const [mx, my, mz] = skin(0.2 - 0.16 * t * t - 0.06, t * 0.66); L.p(GEO.box(), 0xf28c28, mx, my, mz, { sx: R * 0.1, sy: R * 0.07, sz: 0.06, ry: t * 0.66, rx: 0.15 }); }
    }
    // the scarecrow
    const wood = W.T.trunk, z0 = -1.8;
    L.p(GEO.cyl(6), wood, 0, 1.0, z0, { sx: 0.08, sy: 2.0, sz: 0.08, tint: footTint(0.8, 1.02) });
    L.p(GEO.cyl(6), wood, 0, 1.47, z0, { sx: 0.055, sy: 1.7, sz: 0.055, rz: Math.PI / 2 });
    L.block(0x4a7ab8, 0, 1.28, z0, 0.62, 0.62, 0.32, { b: 0.06, tint: footTint(0.86, 1.03) });
    for (const s of [-1, 1]) {
      L.p(GEO.taper(6, 0.8), 0x4a7ab8, s * 0.52, 1.47, z0, { sx: 0.11, sy: 0.5, sz: 0.11, rz: s * Math.PI / 2 });
      for (let j = 0; j < 3; j++) L.p(GEO.cone(4), 0xf2cf6b, s * 0.84, 1.47 + (j - 1) * 0.05, z0, { sx: 0.035, sy: 0.24, sz: 0.035, rz: -s * (Math.PI / 2 + (j - 1) * 0.35) });
    }
    L.p(GEO.box(), 0xd9443b, 0.16, 1.2, z0 + 0.165, { sx: 0.16, sy: 0.16, sz: 0.02, rz: 0.2 });
    L.p(GEO.box(), 0x8a5a3c, 0, 0.99, z0, { sx: 0.66, sy: 0.07, sz: 0.35 });
    for (let j = 0; j < 5; j++) L.p(GEO.cone(4), 0xf2cf6b, -0.24 + j * 0.12, 0.86, z0 + 0.1, { sx: 0.04, sy: 0.22, sz: 0.04, rx: Math.PI });
    L.p(GEO.lump(1), 0xe9d3a0, 0, 1.94, z0, { sx: 0.27, sy: 0.29, sz: 0.27, tint: footTint(0.88, 1.04) });
    for (const s of [-1, 1]) L.p(GEO.ico(), 0x3a2a24, s * 0.1, 1.98, z0 + 0.255, { sx: 0.04, sy: 0.04, sz: 0.02 });
    L.p(GEO.box(), 0x3a2a24, 0, 1.86, z0 + 0.262, { sx: 0.16, sy: 0.02, sz: 0.02 });
    L.p(GEO.cone(4), 0xff8a3d, 0, 1.93, z0 + 0.3, { sx: 0.04, sy: 0.1, sz: 0.04, rx: Math.PI / 2 });
    L.p(GEO.cyl(10), 0x6b4a36, 0, 2.13, z0, { sx: 0.5, sy: 0.04, sz: 0.5, rz: 0.08 });
    L.p(GEO.taper(8, 0.35), 0x6b4a36, 0, 2.33, z0, { sx: 0.27, sy: 0.4, sz: 0.27, rz: 0.12 });
    L.p(GEO.cyl(8), 0xd9443b, 0, 2.18, z0, { sx: 0.275, sy: 0.06, sz: 0.275, rz: 0.08 });
    // the crow
    L.p(GEO.lump(2), 0x2a2438, -0.62, 1.6, z0, { sx: 0.11, sy: 0.1, sz: 0.16 });
    L.p(GEO.ico(), 0x2a2438, -0.62, 1.7, z0 + 0.12, { sx: 0.07, sy: 0.07, sz: 0.07 });
    L.p(GEO.cone(4), 0xffa94d, -0.62, 1.69, z0 + 0.2, { sx: 0.025, sy: 0.07, sz: 0.025, rx: Math.PI / 2 });
    L.skirt(0, z0, 0.3);
    L.box(0, -1.8, 0.3, 0.3, 0, 2.4, { sound: 'wood' });
  },

  // a campfire: a ring of honey and grey stones sooted on their inner faces round a bed of ash and embers, split
  // logs stood in a cone and charred towards their tips, tongues of flame that flicker (with embers rising off them),
  // two log seats with their rings showing, a woodpile and a chopping block with an axe in it, and a ridge tent of
  // sagging canvas, its door flaps tied back on a dark inside with a bedroll in it, a lantern hung in the door
  campfire(W, L) {
    const d = W.drng, low = W.quality === 'low', snow = W.T.step === 'snow', r = seeded(((W.seed | 0) * 131 + 17) ^ 0x6a3c);
    const bark = 0x8a5a3c, wood = 0xe2c08c, zt = -1.9;
    // trodden earth round the fire (where it snows, the snow melted back from it)
    L.own(patchGeo(1.2, 7 + (r() * 1e4 | 0), snow ? 0x8a705a : mix(W.T.dirt, W.T.grass, 0.45), W.T.grass, low ? 14 : 24), 0xffffff, 0, 0.02, 0, { kind: 'fx' });
    // the ring: stones of honey and grey, each a shade of its own, the faces turned to the fire black with soot
    const [fx, fz] = L.at(0, 0), SOOT = new THREE.Color(0x2e2624), SC = [0xc4b49a, 0xa9a297, 0xcdb994, 0x9f9b93, 0xb8a68a];
    const soot = (p, n, c, box) => {
      const dx = fx - p.x, dz = fz - p.z, l = Math.hypot(dx, dz) || 1, to = (n.x * dx + n.z * dz) / l;
      c.multiplyScalar(0.84 + 0.2 * Math.min(1, (p.y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y)));
      c.lerp(SOOT, Math.max(0, Math.min(0.8, to * 0.9 + (0.6 * L.k - l) * 1.5)));
    };
    const nS = low ? 10 : 12;
    for (let k = 0; k < nS; k++) {
      const a = (k / nS) * 6.283 + (r() - 0.5) * 0.2, rr = 0.68 + (r() - 0.5) * 0.05, w = k < 9 ? d() : r(), sy = 0.15 + r() * 0.04;
      L.p(GEO.stone(k, 0.13), shade(SC[k % 5], 0.94 + r() * 0.1), Math.sin(a) * rr, sy * 0.5 - 0.02, Math.cos(a) * rr, { sx: 0.17 + w * 0.05, sy, sz: 0.15, ry: a + (r() - 0.5) * 0.3, tint: soot });
    }
    // ash, charcoal and glowing embers
    L.p(GEO.cyl(16), 0x3d3431, 0, 0.022, 0, { sx: 0.58, sy: 0.03, sz: 0.58, kind: 'fx' });
    for (let k = 0; k < (low ? 2 : 5); k++) { const a = r() * 6.283, rr = 0.2 + r() * 0.3; L.p(GEO.cyl(8), 0x8f8781, Math.sin(a) * rr, 0.03, Math.cos(a) * rr, { sx: 0.1 + r() * 0.08, sy: 0.02, sz: 0.07 + r() * 0.05, ry: r() * 3, kind: 'fx' }); }
    // (what glows, as one shape: it lies in one tile of the batch)
    const G = [], lm = (x, y, z, { sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0 } = {}) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
    for (let k = 0; k < (low ? 3 : 7); k++) {
      const a = r() * 6.283, rr = 0.12 + r() * 0.34, o = { sx: 0.06, sy: 0.04, sz: 0.05, ry: r() * 3 };
      if (k % 3) L.p(GEO.rock(), 0x2e2624, Math.sin(a) * rr, 0.04, Math.cos(a) * rr, o);
      else G.push([GEO.bead(), k % 2 ? 0xff8a30 : 0xff5a24, lm(Math.sin(a) * rr, 0.04, Math.cos(a) * rr, o)]);
    }
    // split logs stood in a cone, their sawn feet out on the ash, charred black up into the flames
    const stick = logGeo(1, 1, { nr: low ? 6 : 8, nt: 3, seed: 5, bark: 0x6b4a36, wood, ends: [true, false], char: 0.55, rings: 1 });
    const nL = low ? 4 : 5;
    for (let k = 0; k < nL; k++) {
      const a = (k / nL) * 6.283 + 0.4 + (r() - 0.5) * 0.3, f0 = 0.46 + r() * 0.05, top = 0.5 + r() * 0.08, rad = 0.042 + r() * 0.01;
      const h = f0 - 0.05, len = Math.hypot(h, top + 0.03), th = Math.atan2(h, top + 0.03), m = (f0 + 0.05) / 2;
      L.p(stick, 0xffffff, Math.sin(a) * m, (top - 0.03) / 2, Math.cos(a) * m, { sx: rad, sy: len, sz: rad, rx: -th, ry: a });
    }
    stick.dispose();
    // the flames: one shape that flickers (its tongues rise from pale gold at their feet to red at their tips)
    const nr = low ? 7 : 11, nt = low ? 6 : 10;
    const CORE = [[0, 0xfff8dc], [0.6, 0xffeaa0], [1, 0xffcf5a]], MAIN = [[0, 0xffe48a], [0.3, 0xffb43c], [0.68, 0xff7a2a], [1, 0xe8452c]];
    const SIDE = [[0, 0xffd66a], [0.35, 0xffa03a], [0.75, 0xff6a2a], [1, 0xe0402a]];
    const tongues = [[flameGeo(0.5, 0.25, { cols: CORE, nr, nt }), 0, 0], [flameGeo(1.12, 0.26, { dir: [0.6, 0.8], lean: 0.07, curl: 0.08, ph: 1, cols: MAIN, nr, nt }), 0, 0]];
    for (let k = 0; k < (low ? 3 : 5); k++) {
      const a = k * (6.283 / (low ? 3 : 5)) + 0.3, h = 0.58 + r() * 0.28;
      tongues.push([flameGeo(h, 0.15 + r() * 0.03, { dir: [Math.sin(a), Math.cos(a)], lean: 0.12 + r() * 0.08, curl: (r() - 0.5) * 0.14, ph: r() * 6, cols: SIDE, nr, nt }), Math.sin(a) * 0.13, Math.cos(a) * 0.13]);
    }
    const flame = new THREE.Mesh(mergeColored(tongues.map(([g, x, z]) => [g, 0xffffff, new THREE.Matrix4().makeTranslation(x, 0, z)])), glowToon());
    tongues.forEach(([g]) => g.dispose());
    flame.position.set(fx, L.y + 0.04 * L.k, fz);
    flame.rotation.y = L.ry;
    flame.scale.setScalar(L.k);
    W.group.add(glows(flame));
    // embers that drift up off it and wink out
    const NE = low ? 4 : 7, em = new THREE.InstancedMesh(GEO.octa(), new THREE.MeshBasicMaterial({ color: 0xffb04a }), NE);
    em.layers.set(LAYER_OVERLAY);
    em.boundingSphere = new THREE.Sphere(new THREE.Vector3(fx, L.y + 1.3 * L.k, fz), 1.8 * L.k);
    W.group.add(glows(em));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), k0 = L.k, ry0 = L.ry;
    const tick = (t, calm) => {
      if (calm) t = 0;
      const s = 1 + 0.05 * Math.sin(t * 6.1) + 0.035 * Math.sin(t * 13.7 + 1.3);
      flame.scale.set(k0 * (1 + 0.03 * Math.sin(t * 8.3)), k0 * s, k0 * (1 + 0.03 * Math.cos(t * 7.7)));
      flame.rotation.set(0, ry0 + 0.12 * Math.sin(t * 1.3), 0.035 * Math.sin(t * 3.1));
      const wx = W.wind ? W.wind.x : 0, wz = W.wind ? W.wind.z : 0;
      for (let i = 0; i < NE; i++) {
        const f = (t * 0.36 + i / NE + 0.11 * Math.sin(i * 7.1)) % 1, sz = 0.026 * k0 * Math.sin(Math.PI * f) ** 0.7 * (calm ? 0 : 1);
        P.set(fx + (Math.sin(i * 2.4) * 0.12 + Math.sin(t * 1.3 + i) * 0.16 * f + wx * f * f * 1.5) * k0, L.y + (0.55 + f * 1.5) * k0, fz + (Math.cos(i * 2.4) * 0.12 + Math.cos(t * 1.1 + i * 2) * 0.16 * f + wz * f * f * 1.5) * k0);
        em.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(t * 3 + i, t * 2 + i * 2, 0)), S.set(sz, sz * 1.4, sz)));
      }
      em.instanceMatrix.needsUpdate = true;
    };
    tick(0, false);
    W.updaters.push((dt, t) => tick(t, document.body.classList.contains('reduce-motion')));
    // two log seats, sawn at both ends; a stub of a branch on one, a knot on the other
    const seat = logGeo(1.3, 0.22, { nr: low ? 9 : 14, nt: 4, seed: 11, bark, wood, rings: low ? 1 : 3 });
    for (const s of [-1, 1]) {
      L.p(seat, 0xffffff, s * 1.5, 0.22, 0.3, { rx: Math.PI / 2, ry: s > 0 ? Math.PI : 0 });
      L.box(s * 1.5, 0.3, 0.25, 0.65, 0, 0.44, { top: true, sound: 'wood' });
    }
    seat.dispose();
    const stub = logGeo(0.2, 0.055, { nr: 7, nt: 1, seed: 13, bark, wood, ends: [false, true], rings: 1 });
    L.own(stub, 0xffffff, 1.71, 0.36, 0.62, { rz: -0.9, rx: 0.2 });
    L.p(GEO.bead(), 0x5a3a28, -1.29, 0.3, 0.08, { sx: 0.025, sy: 0.05, sz: 0.04 });
    // a woodpile by the tent, and a chopping block with an axe sunk in it, chips of wood about it
    const fw = logGeo(0.56, 0.085, { nr: low ? 7 : 10, nt: 2, seed: 23, bark: 0x7a5038, wood: 0xe8c99a, rings: 1 });
    for (const [ox, row] of [[-0.17, 0], [0, 0], [0.17, 0], [-0.085, 1], [0.085, 1], [0, 2]]) {
      if (low && row === 2) continue;
      L.p(fw, 0xffffff, -1.72 + ox, 0.083 + row * 0.147, -1.45 + (r() - 0.5) * 0.08, { rx: Math.PI / 2, ry: (r() - 0.5) * 0.12 });
    }
    fw.dispose();
    if (snow) L.p(GEO.softLump(1, 2, 0.5), 0xfafcff, -1.72, 0.4, -1.45, { sx: 0.24, sy: 0.07, sz: 0.3, tint: footTint(0.86, 1.02) });
    const bx = 1.86, bz = -1.32;
    L.own(logGeo(0.36, 0.2, { nr: low ? 9 : 14, nt: 2, seed: 31, bark, wood, ends: [false, true], rings: low ? 1 : 3 }), 0xffffff, bx, 0.16, bz);
    L.own(axeGeo(low), 0xffffff, bx + 0.03, 0.29, bz - 0.02, { rz: -2.09, ry: Math.PI - 0.5 });
    if (!low) for (let k = 0; k < 5; k++) { const a = r() * 6.283, rr = 0.28 + r() * 0.25; L.p(GEO.box(), 0xe8cfa0, bx + Math.sin(a) * rr, 0.012, bz + Math.cos(a) * rr, { sx: 0.07, sy: 0.014, sz: 0.035, ry: r() * 3, kind: 'fx' }); }
    // the tent: its ridge runs away from the fire, its door towards it
    L.own(tentGeo(0xe0604f, low), 0xffffff, 0, 0, zt);
    // a lantern hung in the door from the front pole
    const zf = zt + TENT.Lz / 2, iron = 0x4a4650, lz = zf + 0.11;
    L.p(GEO.box(), iron, 0, 1.1, zf + 0.04, { sx: 0.022, sy: 0.022, sz: 0.14 });
    L.p(torusGeo(0.045, 0.009, 4, 10), iron, 0, 1.04, lz, {});
    L.p(GEO.cone(8), iron, 0, 0.985, lz, { sx: 0.085, sy: 0.07, sz: 0.085 });
    G.push([GEO.cyl(8), 0xffe08a, lm(0, 0.885, lz, { sx: 0.062, sy: 0.13, sz: 0.062 })]);
    L.p(GEO.cyl(8), iron, 0, 0.81, lz, { sx: 0.078, sy: 0.03, sz: 0.078 });
    if (!low) for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.785; L.p(GEO.box(), iron, Math.sin(a) * 0.064, 0.885, lz + Math.cos(a) * 0.064, { sx: 0.014, sy: 0.14, sz: 0.014, ry: a }); }
    L.own(mergeColored(G), 0xffffff, 0, 0, 0, { kind: 'glow' });
    L.skirt(0, zt, 1.2);
    L.box(0, -1.9, 0.85, 0.85, 0, 1.4, { sound: 'wood' });
  },

  // a sailing boat washed up on its side: a planked hull stove in amidships with its ribs showing, a snapped mast
  // with a rag of sail on its yard, planks, an oar and a barrel lying about it in the sand
  wreck(W, L) {
    const d = W.drng, k = L.k, head = 0.5;
    const M0 = new THREE.Matrix4().compose(new THREE.Vector3(L.x, L.y + 0.22 * k, L.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.66, L.ry + head, 0.05, 'YXZ')), new THREE.Vector3(k, k, k));
    // (it lies with its open side towards the pedestal: you look into it)
    shipwreck(W, M0, { L: 5.2 });
    // sand banked up along the low side, and what fell out
    for (let i = 0; i < 5; i++) L.p(GEO.mound(), W.T.grass, Math.cos(head) * (i - 2) * 0.9 + Math.sin(head) * 0.75, -0.03, -Math.sin(head) * (i - 2) * 0.9 + Math.cos(head) * 0.75, { sx: 0.7, sy: 0.22, sz: 0.5, ry: head, kind: 'ground' });
    for (let i = 0; i < 4; i++) { const a = d() * 6.283, r = 2.4 + d() * 0.8; L.p(GEO.box(), i % 2 ? 0x9a6b4f : 0xb07a50, Math.sin(a) * r, 0.03, Math.cos(a) * r, { sx: 0.2, sy: 0.05, sz: 0.9 + d() * 0.6, ry: d() * 3, kind: 'fx' }); }
    L.p(GEO.cyl(6), 0xd9c49a, -1.9, 0.05, 2.0, { sx: 0.035, sy: 1.9, sz: 0.035, rx: Math.PI / 2, ry: -0.6 });
    L.p(GEO.box(), 0xb07a50, -2.42, 0.05, 2.75, { sx: 0.2, sy: 0.03, sz: 0.5, ry: -0.6 });
    const [bx, bz] = L.at(1.75, -1.35);
    barrel(W, bx, L.y, bz, 0.3 * k, 0.72 * k);
    L.skirt(0, 0, 2.3);
    L.box(0, 0, 1.3, 1.3, 0, 1.2, { sound: 'wood' });
  },

  // carved tiki totems: each block a face with a heavy brow, round eyes, a nose and a mouth of teeth, painted bands
  // between them, the top one crowned with feathers
  totems(W, L) {
    const cols = [0xb07a50, 0xd08a58, 0x8a5a3c, 0xe7a46a], paint = [0xff6b6b, 0x4cc9f0, 0xffd23f, 0x3ddc97], d = W.drng;
    [[-1.2, 0, 3], [0, -0.8, 4], [1.2, 0, 2]].forEach(([lx, lz, n], ti) => {
      L.block(0x6b4a36, lx, 0.04, lz, 0.9, 0.1, 0.8, { b: 0.03 });
      for (let k = 0; k < n; k++) {
        const y = 0.45 + k * 0.85, c = cols[(k + n) % 4], wide = (k + ti) % 2;
        L.block(c, lx, y, lz, 0.7 + wide * 0.08, 0.78, 0.6, { b: 0.07, tint: footTint(0.86, 1.04) });
        L.p(GEO.box(), paint[(k + ti) % 4], lx, y - 0.4, lz, { sx: 0.74, sy: 0.07, sz: 0.64 });
        // brow, eyes, nose, mouth
        L.p(GEO.box(), shade(c, 0.72), lx, y + 0.24, lz + 0.31, { sx: 0.62, sy: 0.1, sz: 0.1, rz: (k % 2 ? 1 : -1) * 0.04 });
        for (const s of [-1, 1]) {
          L.p(GEO.cyl(8), 0xfff6e8, lx + s * 0.17, y + 0.11, lz + 0.305, { sx: 0.09, sy: 0.04, sz: 0.09, rx: Math.PI / 2 });
          L.p(GEO.cyl(6), 0x3a2a24, lx + s * 0.17, y + 0.1, lz + 0.33, { sx: 0.04, sy: 0.02, sz: 0.04, rx: Math.PI / 2 });
        }
        L.p(GEO.taper(4, 0.5), shade(c, 0.88), lx, y + 0.0, lz + 0.35, { sx: 0.1, sy: 0.26, sz: 0.1, ry: Math.PI / 4 });
        L.p(GEO.box(), 0x3a2a24, lx, y - 0.2, lz + 0.305, { sx: 0.42, sy: 0.13, sz: 0.04 });
        for (let j = 0; j < 4; j++) L.p(GEO.box(), 0xfff6e8, lx - 0.15 + j * 0.1, y - 0.17, lz + 0.325, { sx: 0.07, sy: 0.07, sz: 0.02 });
        if (wide) for (const s of [-1, 1]) L.p(GEO.box(), shade(c, 0.8), lx + s * 0.45, y + 0.05, lz, { sx: 0.12, sy: 0.4, sz: 0.3, rz: -s * 0.25 });
      }
      // feathers
      for (let f = 0; f < 7; f++) {
        const a = (f - 3) * 0.32;
        L.p(GEO.cone(4), f % 2 ? 0x4fbf5a : paint[(f + ti) % 4], lx + Math.sin(a) * 0.3, 0.15 + n * 0.85 + 0.3 * Math.cos(a), lz - 0.05, { sx: 0.1, sy: 0.62, sz: 0.03, rz: -a });
      }
      L.skirt(lx, lz, 0.5);
      L.box(lx, lz, 0.38, 0.33, 0, n * 0.85 + 0.1, { sound: 'wood' });
    });
  },

  // a moon lander: a foil-wrapped descent stage on four legs with footpads and a ladder, the engine bell under it,
  // a cabin on top with a window, a hatch, thrusters and a dish; a flag planted beside it
  lander(W, L) {
    const gold = 0xffd23f, foil = 0xe8b62c, white = 0xf4f4f8, grey = 0xa9a5ba, d = W.drng;
    L.p(GEO.cyl(8), gold, 0, 1.15, 0, { sx: 0.92, sy: 0.8, sz: 0.92, ry: Math.PI / 8, tint: footTint(0.86, 1.05) });
    // foil panels: every other side a shade darker, a rib between them
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.283;
      if (k % 2) L.p(GEO.box(), foil, Math.sin(a) * 0.852, 1.15, Math.cos(a) * 0.852, { sx: 0.6, sy: 0.7, sz: 0.02, ry: a });
      L.p(GEO.box(), grey, Math.sin(a + 0.393) * 0.925, 1.15, Math.cos(a + 0.393) * 0.925, { sx: 0.04, sy: 0.8, sz: 0.04, ry: a + 0.393 });
    }
    L.p(GEO.cyl(8), grey, 0, 1.57, 0, { sx: 0.96, sy: 0.06, sz: 0.96, ry: Math.PI / 8 });
    L.p(GEO.taper(10, 0.55), 0x5a5670, 0, 0.56, 0, { sx: 0.42, sy: 0.4, sz: 0.42 });
    // the cabin
    L.block(white, 0, 1.94, 0, 1.0, 0.68, 1.0, { b: 0.12, ry: Math.PI / 8, tint: footTint(0.9, 1.03) });
    L.p(GEO.box(), 0x2a3a5a, Math.sin(Math.PI / 8) * 0.51, 1.98, Math.cos(Math.PI / 8) * 0.51, { sx: 0.42, sy: 0.3, sz: 0.03, ry: Math.PI / 8 });
    L.p(GEO.box(), 0x9fe0ff, Math.sin(Math.PI / 8) * 0.515 + 0.06, 2.03, Math.cos(Math.PI / 8) * 0.515, { sx: 0.12, sy: 0.08, sz: 0.03, ry: Math.PI / 8 });
    L.p(GEO.cyl(8), grey, 0, 2.31, 0, { sx: 0.3, sy: 0.08, sz: 0.3 });
    for (const [lx, lz] of [[0.52, 0.52], [-0.52, 0.52], [0.52, -0.52], [-0.52, -0.52]]) {
      L.p(GEO.box(), grey, lx, 2.1, lz, { sx: 0.1, sy: 0.1, sz: 0.1 });
      L.p(GEO.cone(5), 0x5a5670, lx * 1.16, 2.1, lz * 1.16, { sx: 0.05, sy: 0.1, sz: 0.05, rz: lx > 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
    L.p(GEO.cyl(5), 0xcfcbe0, 0.3, 2.62, 0, { sx: 0.025, sy: 0.6, sz: 0.025 });
    L.p(GEO.dome(), 0xcfcbe0, 0.3, 2.92, 0, { sx: 0.27, sy: 0.1, sz: 0.27, rx: Math.PI - 0.3 });
    L.p(GEO.ico(), 0xff6b6b, -0.32, 2.4, -0.2, { sx: 0.05, sy: 0.05, sz: 0.05, kind: 'glow' });
    // legs: a strut down to a round pad, a brace to the body
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4, lx = Math.sin(a), lz = Math.cos(a);
      L.p(GEO.cyl(5), grey, lx * 1.0, 0.6, lz * 1.0, { sx: 0.05, sy: 1.25, sz: 0.05, ry: a, rx: 0.5 });
      L.p(GEO.cyl(5), grey, lx * 0.92, 0.95, lz * 0.92, { sx: 0.03, sy: 0.7, sz: 0.03, ry: a, rx: 1.25 });
      L.p(GEO.cyl(10), foil, lx * 1.3, 0.04, lz * 1.3, { sx: 0.24, sy: 0.08, sz: 0.24 });
      L.p(GEO.cyl(8), grey, lx * 1.3, 0.1, lz * 1.3, { sx: 0.1, sy: 0.08, sz: 0.1 });
    }
    // the ladder down the leg that faces the pedestal
    const la = Math.PI / 4, lx = Math.sin(la), lz = Math.cos(la);
    for (const e of [-1, 1]) L.p(GEO.box(), white, lx * 1.06 + lz * e * 0.11, 0.72, lz * 1.06 - lx * e * 0.11, { sx: 0.025, sy: 1.25, sz: 0.025, ry: la, rx: 0.5 });
    for (let k = 0; k < 5; k++) L.p(GEO.box(), white, lx * (0.78 + k * 0.13), 1.2 - k * 0.24, lz * (0.78 + k * 0.13), { sx: 0.24, sy: 0.025, sz: 0.025, ry: la });
    L.box(0, 0, 0.9, 0.9, 0.7, 2.25, { sound: 'stone' });
    // the flag, held out on a rod, and bootprints from the ladder to it
    L.p(GEO.cyl(5), white, 1.7, 0.9, 1.2, { sx: 0.025, sy: 1.8, sz: 0.025 });
    L.p(GEO.cyl(5), white, 2.05, 1.78, 1.2, { sx: 0.014, sy: 0.72, sz: 0.014, rz: Math.PI / 2 });
    for (let k = 0; k < 3; k++) L.p(GEO.box(), k === 1 ? 0xff8080 : 0xff6b6b, 1.83 + k * 0.23, 1.55, 1.2 + (k === 1 ? 0.025 : 0), { sx: 0.24, sy: 0.45, sz: 0.02, ry: k === 1 ? 0 : (k ? -0.2 : 0.2) });
    L.p(GEO.box(), 0xffffff, 1.9, 1.63, 1.215, { sx: 0.2, sy: 0.16, sz: 0.02 });
    for (let k = 0; k < 5; k++) L.p(GEO.cyl(6), W.T.dirt, 1.0 + k * 0.16, 0.011, 1.05 + k * 0.03 + (k % 2) * 0.2, { sx: 0.08, sy: 0.02, sz: 0.14, ry: 1.3, kind: 'fx' });
    for (let k = 0; k < 3; k++) { const a = d() * 6.283; L.p(GEO.rock(), W.T.rock, 1.7 + Math.sin(a) * 0.2, 0.05, 1.2 + Math.cos(a) * 0.2, { sx: 0.12, sy: 0.08, sz: 0.1, ry: a }); }
  },

  // a radio dish turned to the sky on a braced mount, its feed on three struts with a blinking tip, a cabinet with
  // lights at its foot and a cable to it
  dish(W, L) {
    const grey = 0xa9a5ba, dark = 0x8f8aa3, white = 0xf4f4f8;
    L.block(dark, 0, 0.15, 0, 1.25, 0.3, 1.25, { b: 0.05, tint: footTint(0.86, 1.03) });
    for (const [lx, lz] of [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) L.p(GEO.cyl(6), grey, lx, 0.32, lz, { sx: 0.06, sy: 0.05, sz: 0.06 });
    L.p(GEO.taper(8, 0.7), grey, 0, 0.75, 0, { sx: 0.27, sy: 0.9, sz: 0.27, tint: footTint(0.86, 1.03) });
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; L.p(GEO.box(), dark, Math.sin(a) * 0.36, 0.62, Math.cos(a) * 0.36, { sx: 0.05, sy: 0.75, sz: 0.05, ry: a, rx: -0.55 }); }
    L.p(GEO.cyl(8), dark, 0, 1.28, 0, { sx: 0.2, sy: 0.3, sz: 0.2, rz: Math.PI / 2 });
    // the dish: a bowl with a paler inside, tipped back
    const tilt = Math.PI + 0.6;
    L.p(GEO.dome(), white, 0, 1.6, 0, { sx: 1.5, sy: 0.5, sz: 1.5, rx: tilt, tint: footTint(0.9, 1.04) });
    L.p(GEO.dome(), 0xd9dce6, 0, 1.62, 0.012, { sx: 1.44, sy: 0.46, sz: 1.44, rx: tilt });
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * 6.283 + 0.5, ex = Math.cos(a) * 0.9, ey = Math.sin(a) * 0.9;
      L.p(GEO.cyl(4), 0xcfcbe0, ex * 0.5, 1.6 + ey * 0.5 * Math.cos(0.6) + 0.45, 0.42 - ey * 0.5 * Math.sin(0.6), { sx: 0.02, sy: 1.25, sz: 0.02, rx: -0.6 - ey * 0.4, rz: ex * 0.42 });
    }
    L.p(GEO.cyl(6), dark, 0, 2.38, 0.6, { sx: 0.09, sy: 0.16, sz: 0.09, rx: -0.6 });
    L.p(GEO.ico(), 0xff6b6b, 0, 2.47, 0.67, { sx: 0.1, sy: 0.1, sz: 0.1, kind: 'glow' });
    // the cabinet
    L.block(white, 1.25, 0.35, 0.6, 0.6, 0.7, 0.45, { b: 0.05, tint: footTint(0.88, 1.03) });
    for (let k = 0; k < 3; k++) L.p(GEO.ico(), [0x3ddc97, 0xffd23f, 0xff6b6b][k], 1.1 + k * 0.15, 0.52, 0.83, { sx: 0.035, sy: 0.035, sz: 0.02, kind: 'glow' });
    L.p(GEO.box(), 0x2a3a5a, 1.25, 0.28, 0.83, { sx: 0.4, sy: 0.22, sz: 0.02 });
    L.p(GEO.cyl(5), 0x3a3850, 0.75, 0.03, 0.4, { sx: 0.03, sy: 0.8, sz: 0.03, rz: Math.PI / 2, ry: -0.35 });
    L.box(0, 0, 0.6, 0.6, 0, 1.4, { sound: 'stone' });
  },

  // an iron lightning rod on a plinth of dressed stones: a tapering mast with discs up it, braced by three stays, a
  // coil at its foot, a cable run to a stake in the ground, its tip glowing with a crown of sparks; scorched ground
  rod(W, L) {
    const st = 0x77728f, dark = 0x5c5878, iron = 0x4a4660, moss = 0x6fa58a, d = W.drng;
    for (const [lx, lz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) L.block((lx * lz > 0) ? st : shade(st, 0.92), lx, 0.2, lz, 0.72, 0.4, 0.72, { b: 0.05, tint: footTint(0.84, 1.02) });
    L.block(dark, 0, 0.55, 0, 1.3, 0.3, 1.3, { b: 0.05, tint: capTint(moss, 0.7, 0.95) });
    L.p(GEO.cyl(12), 0x4a4350, 0, 0.012, 0, { sx: 1.7, sy: 0.02, sz: 1.5, kind: 'fx' });
    for (let k = 0; k < 4; k++) { const a = d() * 6.283; L.block(moss, Math.sin(a) * 0.66, 0.2 + d() * 0.3, Math.cos(a) * 0.66, 0.22, 0.3, 0.04, { b: 0.015, ry: a }); }
    L.p(GEO.taper(8, 0.45), iron, 0, 3.7, 0, { sx: 0.13, sy: 6.0, sz: 0.13, tint: footTint(0.8, 1.15) });
    for (const [h, r] of [[1.2, 0.34], [2.0, 0.3], [3.6, 0.26], [5.2, 0.2]]) {
      L.p(GEO.cyl(10), dark, 0, h, 0, { sx: r, sy: 0.1, sz: r });
      L.p(GEO.cyl(10), 0x9fb4ff, 0, h + 0.07, 0, { sx: r * 0.7, sy: 0.05, sz: r * 0.7 });
    }
    // the coil, the stays, the cable
    for (let k = 0; k < 4; k++) L.p(GEO.cyl(10), 0xc98a5e, 0, 0.82 + k * 0.08, 0, { sx: 0.2, sy: 0.05, sz: 0.2 });
    for (let k = 0; k < 3; k++) L.p(GEO.box(), iron, Math.sin(k * 2.1) * 0.8, 1.3, Math.cos(k * 2.1) * 0.8, { sx: 0.05, sy: 2.4, sz: 0.05, rx: Math.cos(k * 2.1) * 0.35, rz: -Math.sin(k * 2.1) * 0.35 });
    L.p(GEO.cyl(5), 0xc98a5e, 1.05, 0.5, 0.5, { sx: 0.03, sy: 1.3, sz: 0.03, rz: -1.05, ry: -0.44 });
    L.p(GEO.cone(4), iron, 1.62, 0.16, 0.77, { sx: 0.06, sy: 0.34, sz: 0.06 });
    L.p(GEO.octa(), 0x9fe8ff, 0, 6.9, 0, { sx: 0.22, sy: 0.5, sz: 0.22, kind: 'glow' });
    for (let k = 0; k < 5; k++) { const a = k * 1.257; L.p(GEO.octa(), 0xdff6ff, Math.sin(a) * 0.3, 6.95, Math.cos(a) * 0.3, { sx: 0.05, sy: 0.22, sz: 0.05, rx: Math.cos(a) * 0.9, rz: -Math.sin(a) * 0.9, kind: 'glow' }); }
    L.skirt(0, 0, 1.0);
    L.box(0, 0, 0.7, 0.7, 0, 0.7, { top: true, sound: 'stone' });
    L.box(0, 0, 0.15, 0.15, 0.7, 7, { sound: 'stone' });
  },
};

// ---------- the campfire's parts ----------
const clamp01 = x => Math.max(0, Math.min(1, x));
// a flat patch of ground r across at y = 0, its edge wandering: `inner` over its middle, fading out to `outer` at
// its rim (n corners round it). Own colours.
function patchGeo(r, seed, inner, outer, n = 20) {
  const q = seeded(seed), a0 = q() * 6.283, ci = new THREE.Color(inner), co = new THREE.Color(outer), pos = [], col = [];
  const edge = j => { const a = (j / n) * 6.283, k = 1 + 0.1 * Math.sin(3 * a + a0) + 0.06 * Math.sin(5 * a + a0 * 2); return [Math.sin(a) * r * k, 0, Math.cos(a) * r * k]; };
  const tri = (a, ca, b, cb, c, cc) => { pos.push(...a, ...b, ...c); col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b); };
  for (let j = 0; j < n; j++) {
    const e0 = edge(j), e1 = edge(j + 1), m0 = e0.map(v => v * 0.5), m1 = e1.map(v => v * 0.5);
    tri(m0, ci, m1, ci, [0, 0, 0], ci);
    tri(e0, co, e1, co, m1, ci);
    tri(e0, co, m1, ci, m0, ci);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
// a log len long and r round, standing on y about its middle: its bark in soft ridges, every other one a shade
// lighter, its girth wandering a little; a sawn end (ends: [foot, top]) shows pale wood in `rings` rings round a dark
// pith, the bark a dark rim round it; an end not sawn is closed in bark. char: the share of its length towards the
// top that is charred black. Own colours.
function logGeo(len, r, { nr = 12, nt = 4, seed = 1, bark = 0x8a5a3c, wood = 0xe2c08c, ends = [true, true], char = 0, rings = 3 } = {}) {
  const q = seeded(seed), ph = q() * 6.283, ph2 = q() * 6.283, B = new THREE.Color(bark), Wc = new THREE.Color(wood), CH = new THREE.Color(0x2b2220);
  const pos = [], col = [];
  const R = (j, t) => r * (1 + 0.04 * Math.sin((j / nr) * 12.566 + ph) + 0.035 * Math.sin(t * 5 + ph2)) * (j % 2 ? 1.03 : 0.97);
  const P = (j, t, f = 1) => { const a = (j / nr) * 6.283, rr = R(j % nr, t) * f; return [Math.sin(a) * rr, (t - 0.5) * len, Math.cos(a) * rr]; };
  const barkAt = (j, t) => {
    const c = B.clone().multiplyScalar((j % 2 ? 1.1 : 0.88) * (0.94 + 0.08 * Math.sin(t * 7 + ph + j)));
    return char ? c.lerp(CH, 0.95 * clamp01((t - (1 - char)) / char) ** 0.8) : c;
  };
  const tri = (a, ca, b, cb, c, cc) => { pos.push(...a, ...b, ...c); col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b); };
  for (let i = 0; i < nt; i++) for (let j = 0; j < nr; j++) {
    const t0 = i / nt, t1 = (i + 1) / nt, a = P(j, t0), b = P(j + 1, t0), c = P(j + 1, t1), e = P(j, t1);
    const ca = barkAt(j, t0), cb = barkAt(j + 1, t0), cc = barkAt(j + 1, t1), ce = barkAt(j, t1);
    tri(a, ca, b, cb, c, cc); tri(a, ca, c, cc, e, ce);
  }
  // the ends: rings in from the bark (fraction of the radius, colour)
  const rim = B.clone().multiplyScalar(0.72), wd = k => Wc.clone().multiplyScalar(k);
  const SAWN = rings >= 3 ? [[1, rim], [0.9, rim], [0.88, wd(1.05)], [0.68, wd(1)], [0.63, wd(0.84)], [0.58, wd(1)], [0.42, wd(0.98)], [0.37, wd(0.84)], [0.32, wd(1)], [0.15, wd(0.95)], [0.09, wd(0.66)], [0, wd(0.62)]]
    : rings === 2 ? [[1, rim], [0.86, rim], [0.84, wd(1.04)], [0.58, wd(1)], [0.5, wd(0.84)], [0.42, wd(1)], [0.14, wd(0.92)], [0, wd(0.66)]]
    : [[1, rim], [0.84, rim], [0.8, wd(1.02)], [0.3, wd(0.92)], [0, wd(0.7)]];
  for (const [e, t] of [[0, 0], [1, 1]]) {
    const stops = ends[e] ? SAWN : [[1, barkAt(0, t)], [0, barkAt(1, t).multiplyScalar(0.85)]];
    for (let k = 0; k < stops.length - 1; k++) for (let j = 0; j < nr; j++) {
      const [f0, c0] = stops[k], [f1, c1] = stops[k + 1], o0 = P(j, t, f0), o1 = P(j + 1, t, f0), i0 = P(j, t, f1), i1 = P(j + 1, t, f1);
      // (the top faces up, the foot down)
      if (t) { tri(o0, c0, o1, c0, i1, c1); if (f1 > 0) tri(o0, c0, i1, c1, i0, c1); }
      else { tri(o0, c0, i1, c1, o1, c0); if (f1 > 0) tri(o0, c0, i0, c1, i1, c1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return smoothNormals(g, 55);
}
// a tongue of flame h tall and r round at its widest (low down), its foot at the origin: a teardrop drawn up into a
// point, leaning out along dir ([x, z], of unit length) by `lean` at its tip and curling sideways by `curl`, its
// section a little oval and turning as it rises; smooth, in its own colours rising through cols ([height share, colour] …)
function flameGeo(h, r, { dir = [1, 0], lean = 0, curl = 0, ph = 0, nr = 10, nt = 10, cols }) {
  const C = cols.map(([t, c]) => [t, new THREE.Color(c)]);
  const colAt = t => { let i = 0; while (i < C.length - 2 && t > C[i + 1][0]) i++; return C[i][1].clone().lerp(C[i + 1][1], clamp01((t - C[i][0]) / (C[i + 1][0] - C[i][0]))); };
  const [dx, dz] = dir, px = -dz, pz = dx;
  const ctr = t => { const l = lean * t ** 1.6, c = curl * Math.sin(Math.PI * t) * t; return [dx * l + px * c, t * h, dz * l + pz * c]; };
  const rad = t => r * (t < 0.24 ? Math.sin((0.12 + (0.88 * t) / 0.24) * Math.PI / 2) ** 0.8 : ((1 - t) / 0.76) ** 1.35);
  const rows = [];
  for (let i = 1; i < nt; i++) {
    const t = i / nt, [cx, cy, cz] = ctr(t), rr = rad(t), row = [];
    for (let j = 0; j < nr; j++) {
      const a = (j / nr) * 6.283, k = 1 + 0.16 * t * Math.sin(2 * a + ph + t * 3);
      row.push([cx + Math.sin(a) * rr * k, cy, cz + Math.cos(a) * rr * k]);
    }
    rows.push({ row, c: colAt(t) });
  }
  const pos = [], col = [], bot = [0, -r * 0.1, 0], top = ctr(1), cb = colAt(0), ct = colAt(1);
  const tri = (a, ca, b, cbb, c, cc) => { pos.push(...a, ...b, ...c); col.push(ca.r, ca.g, ca.b, cbb.r, cbb.g, cbb.b, cc.r, cc.g, cc.b); };
  const F = rows[0], Lr = rows[rows.length - 1];
  for (let j = 0; j < nr; j++) {
    const j1 = (j + 1) % nr;
    tri(F.row[j], F.c, bot, cb, F.row[j1], F.c);
    tri(Lr.row[j], Lr.c, Lr.row[j1], Lr.c, top, ct);
    for (let i = 0; i < rows.length - 1; i++) {
      const A = rows[i], Bq = rows[i + 1];
      tri(A.row[j], A.c, A.row[j1], A.c, Bq.row[j1], Bq.c);
      tri(A.row[j], A.c, Bq.row[j1], Bq.c, Bq.row[j], Bq.c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return smoothNormals(g, 85);
}
// an axe, its blade's edge at the origin pointing along +x, the handle rising along y from behind the head: a
// steel head with a bright edge, a turned ash handle with a knob at its end. Own colours.
function axeGeo(low) {
  const at = (x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x - 0.17, y - 0.53, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
  const parts = [
    [GEO.cyl(low ? 6 : 8), 0xc9a06a, at(0, 0.26, 0, 0.022, 0.6, 0.022)],
    [GEO.bead(), 0xb08a58, at(0, -0.04, 0, 0.032, 0.03, 0.032)],
    [bevelBox(0.17, 0.085, 0.045, 0.012), 0x8e959e, at(0.045, 0.53, 0)],
    [bevelBox(0.035, 0.13, 0.03, 0.01), 0xdfe5ea, at(0.15, 0.53, 0)],
  ];
  const g = mergeColored(parts);
  parts.forEach(([p], i) => { if (i > 1) p.dispose(); });
  return g;
}
// A ridge tent of canvas, its door towards +z, centred on the origin: Wd half as wide at its hem as it is, its ridge H
// high and Lz long. The two sides sag a little between the poles under a pale band along the ridge, darker towards
// a hem of a darker red, faint seams down them; the back is the same canvas; inside, all of it is dark. The door's
// flaps are tied back with a strap, showing their pale lining; a groundsheet and a rolled bedroll lie inside; the
// poles stand a little proud at either end, knobbed, a pennant on the front one; guy ropes and pegs. Own colours.
const TENT = { Wd: 1.08, H: 1.42, Lz: 1.9 };
function tentGeo(red, low) {
  const { Wd, H, Lz } = TENT, nl = Math.hypot(H, Wd), nx = H / nl, ny = Wd / nl;
  const canvas = new THREE.Color(red), Cv = k => canvas.clone().multiplyScalar(k), band = new THREE.Color(0xfff1dc);
  const inside = u => Cv(0.4 + 0.12 * u), lining = canvas.clone().lerp(band, 0.6);
  // a side's point at u (along the ridge, 0 at the back) and v (down from the ridge to the hem), `off` in from it
  const P = (s, u, v, off = 0) => {
    const sag = Math.sin(Math.PI * u), dIn = 0.065 * Math.sin(Math.PI * v) * sag + off, drop = 0.035 * (1 - v) * sag;
    return [s * (Wd * v + 0.05 * v ** 4) - s * nx * dIn, H * (1 - v) - ny * dIn - drop, (u - 0.5) * Lz];
  };
  const V = [[0, band], [0.075, band], [0.075, Cv(1.06)], [0.4, Cv(1)], [0.7, Cv(0.94)], [0.9, Cv(0.88)], [0.9, Cv(0.76)], [1, Cv(0.72)]];
  const U = low ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.1, 0.2, 1 / 3 - 0.022, 1 / 3, 1 / 3 + 0.022, 0.45, 0.55, 2 / 3 - 0.022, 2 / 3, 2 / 3 + 0.022, 0.8, 0.9, 1];
  const seam = u => (Math.abs(u - 1 / 3) < 1e-6 || Math.abs(u - 2 / 3) < 1e-6 ? 0.84 : 1);
  const pos = [], col = [];
  const tri = (a, ca, b, cb, c, cc) => { pos.push(...a, ...b, ...c); col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b); };
  // quad a b c d (as seen from the side it faces), or turned round
  const quad = (a, ca, b, cb, c, cc, d, cd, flip) => {
    if (flip) { tri(a, ca, c, cc, b, cb); tri(a, ca, d, cd, c, cc); } else { tri(a, ca, b, cb, c, cc); tri(a, ca, c, cc, d, cd); }
  };
  for (const s of [-1, 1]) for (let i = 0; i < U.length - 1; i++) for (let k = 0; k < V.length - 1; k++) {
    const [u0, u1] = [U[i], U[i + 1]], [[v0, c0], [v1, c1]] = [V[k], V[k + 1]];
    if (v1 === v0) continue;
    quad(P(s, u0, v0), c0.clone().multiplyScalar(seam(u0)), P(s, u1, v0), c0.clone().multiplyScalar(seam(u1)), P(s, u1, v1), c1.clone().multiplyScalar(seam(u1)), P(s, u0, v1), c1.clone().multiplyScalar(seam(u0)), s < 0);
    quad(P(s, u0, v0, 0.014), inside(u0), P(s, u1, v0, 0.014), inside(u1), P(s, u1, v1, 0.014), inside(u1), P(s, u0, v1, 0.014), inside(u0), s > 0);
  }
  // the back, and its inside
  for (let k = 0; k < V.length - 1; k++) {
    const [[v0, c0], [v1, c1]] = [V[k], V[k + 1]];
    if (v1 === v0) continue;
    const a = P(-1, 0, v0), b = P(1, 0, v0), c = P(1, 0, v1), e = P(-1, 0, v1), k0 = c0.clone().multiplyScalar(0.94), k1 = c1.clone().multiplyScalar(0.94);
    if (v0 === 0) tri(a, k0, c, k1, e, k1); else quad(a, k0, b, k0, c, k1, e, k1, false);
    const z = q => [q[0] * 0.985, q[1] - 0.01, q[2] + 0.014];
    if (v0 === 0) tri(z(a), inside(0), z(e), inside(0), z(c), inside(0)); else quad(z(a), inside(0), z(b), inside(0), z(c), inside(0), z(e), inside(0), true);
  }
  // the door's flaps, tied back: from the front edge (t: 0 at the ridge, 1 at the hem) in across the door (w)
  const bump = t => Math.exp(-(((t - 0.6) / 0.13) ** 2));
  const Fp = (s, t, w, off = 0) => {
    const e = P(s, 1, t), b = bump(t), wid = Wd * t * 0.52 * (1 - 0.85 * b);
    const z = (0.025 + 0.07 * Math.sin(Math.PI * w) + 0.018 * Math.sin(3 * Math.PI * w)) * (1 - 0.7 * b) + 0.03 * b;
    return [e[0] - s * wid * w, e[1], e[2] + z + off];
  };
  const TT = low ? [0, 0.3, 0.6, 0.8, 1] : [0, 0.12, 0.25, 0.38, 0.48, 0.55, 0.6, 0.65, 0.72, 0.82, 0.92, 1], WW = low ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
  const fold = (w, t) => lining.clone().multiplyScalar((0.86 + 0.14 * Math.sin(Math.PI * w)) * (1 - 0.12 * bump(t)) * (t > 0.92 ? 0.9 : 1));
  for (const s of [-1, 1]) for (let i = 0; i < TT.length - 1; i++) for (let j = 0; j < WW.length - 1; j++) {
    const [t0, t1, w0, w1] = [TT[i], TT[i + 1], WW[j], WW[j + 1]];
    quad(Fp(s, t0, w0), fold(w0, t0), Fp(s, t0, w1), fold(w1, t0), Fp(s, t1, w1), fold(w1, t1), Fp(s, t1, w0), fold(w0, t1), s < 0);
    quad(Fp(s, t0, w0, -0.012), Cv(0.9), Fp(s, t0, w1, -0.012), Cv(0.9), Fp(s, t1, w1, -0.012), Cv(0.9), Fp(s, t1, w0, -0.012), Cv(0.9), s > 0);
  }
  // a pennant on the front pole, its tail waving back over the ridge
  const zf = Lz / 2 - 0.03, gold = new THREE.Color(0xffd23f), gd = gold.clone().multiplyScalar(0.86);
  if (!low) {
    const a = [0, H + 0.19, zf], b = [0, H + 0.04, zf], m1 = [0.04, H + 0.14, zf - 0.2], m2 = [0.04, H + 0.07, zf - 0.18], tip = [-0.01, H + 0.11, zf - 0.44];
    tri(a, gold, b, gold, m2, gd); tri(a, gold, m2, gd, m1, gd); tri(m1, gd, m2, gd, tip, gold);
    tri(a, gold, m2, gd, b, gold); tri(a, gold, m1, gd, m2, gd); tri(m1, gd, tip, gold, m2, gd);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  smoothNormals(g, 50);
  // the solid parts: poles and knobs, the strap round each flap, ropes and pegs, the groundsheet, the bedroll
  const wood = 0x8a5a3c, rope = 0xf4efe6, peg = 0x9a6b4f, I = (x, y, z, sx, sy, sz, q = new THREE.Quaternion()) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  const span = (a, b, rr) => {
    const A = new THREE.Vector3(...a), dd = new THREE.Vector3(...b).sub(A), l = dd.length();
    return new THREE.Matrix4().compose(A.addScaledVector(dd, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dd.divideScalar(l)), new THREE.Vector3(rr, l, rr));
  };
  const parts = [[g, 0xffffff, new THREE.Matrix4()]];
  for (const z of [zf, -zf]) {
    parts.push([GEO.cyl(low ? 6 : 8), wood, span([0, -0.02, z], [0, H + 0.17, z], 0.03)]);
    parts.push([GEO.bead(), wood, I(0, H + 0.19, z, 0.05, 0.05, 0.05)]);
  }
  const stake = (x, z, s) => {
    parts.push([GEO.cyl(5), peg, span([x, -0.04, z], [x + s * 0.05, 0.15, z], 0.022)]);
    parts.push([GEO.box(), peg, I(x + s * 0.045, 0.14, z, 0.07, 0.03, 0.03)]);
  };
  for (const s of [-1, 1]) {
    // the strap round the gathered flap
    const c = Fp(s, 0.6, 0.5), e0 = P(s, 1, 0.56), e1 = P(s, 1, 0.64);
    const ax = new THREE.Vector3(e1[0] - e0[0], e1[1] - e0[1], 0).normalize();
    parts.push([torusGeo(0.05, 0.016, 5, 12), 0x6b4a36, I(c[0], c[1], c[2], 1, 1, 1, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), ax))]);
    // a guy rope from high on each side, and a peg at each corner of the hem
    const hi = P(s, 0.5, 0.3, -0.012), pg = [s * 1.66, 0.06, 0];
    parts.push([GEO.cyl(4), rope, span(hi, pg, 0.011)]);
    stake(pg[0], 0, s);
    for (const z of [-Lz / 2, Lz / 2]) stake(s * (Wd + 0.1), z + (z > 0 ? 0.04 : -0.04), s);
  }
  parts.push([GEO.cyl(4), rope, span([0, H + 0.12, -zf], [0, 0.06, -Lz / 2 - 0.62], 0.011)]);
  stake(0, -Lz / 2 - 0.62, 0);
  parts.push([bevelBox(2 * Wd - 0.16, 0.02, Lz + 0.04, 0.008), 0x55604a, I(0, 0.012, 0.03, 1, 1, 1)]);
  if (!low) {
    const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    parts.push([GEO.cyl(12), 0x3f78b5, I(-0.12, 0.135, zf - 0.36, 0.125, 0.72, 0.125, roll)]);
    for (const x of [-0.48, 0.24]) parts.push([GEO.cyl(12), 0x8fb8e0, I(x, 0.135, zf - 0.36, 0.1, 0.012, 0.1, roll)]);
    for (const x of [-0.32, 0.08]) parts.push([GEO.cyl(12), 0x6b4a36, I(x, 0.135, zf - 0.36, 0.13, 0.04, 0.13, roll)]);
  }
  const out = mergeColored(parts);
  g.dispose();
  return out;
}
