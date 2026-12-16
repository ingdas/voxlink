// Star rewards: Kubo wears a hat for every star milestone you reach (the newest one he's earned), and tells you
// the first time he gets one. Each hat is a small model in vertex colours, hung off the companion's hat slot
// (ctx.dressKubo is called by companion.js every frame he's shown): a seedling with a curved stem and two cupped
// leaves, a party hat with spiral stripes, a ruffled brim and a fluffy pompom, and a gold crown that follows his
// rounded-square head, with beaded rims, pointed fleurons tipped with pearls, set gems and a velvet cushion (the
// star crown has a gold star rocking above it). The slot sits just under the top of his head, so the brims rest on
// it; the hats move a little with him (the seedling sways, the party hat nods, the star rocks).
import { t } from '../i18n.js';
import { toon } from '../render.js';
import { smoothNormals } from '../world-kit.js';
import { glows } from '../looks.js';
import { paint } from './companion.js';

export const MILESTONES = [
  { n: 25, id: 'sprout' },
  { n: 60, id: 'party' },
  { n: 100, id: 'crown' },
  { n: 150, id: 'star' },
];

let ctx, THREE;
const built = new Map();

export function init(c) {
  ctx = c; THREE = c.THREE;
  const stars = () => ctx.LEVELS.reduce((k, l) => { const s = ctx.save.stars[l.id] || {}; return k + !!s.done + !!s.fast + !!s.clean; }, 0);
  ctx.kuboHat = () => [...MILESTONES].reverse().find(m => stars() >= m.n) || null;
  // the same hat for Kubo in the Garden (scaled to his size there; userData.own: its geometries, to dispose of)
  ctx.makeKuboHat = (id, size = 0.56) => { const h = make(id, !!ctx.renderer?.mobile); h.scale.multiplyScalar(size / 0.56); return h; };
  let checkT = 0, current = null;
  ctx.dressKubo = kubo => {
    // once a second is plenty: stars only change on the results panel
    const now = performance.now();
    if (now - checkT > 1000) {
      checkT = now;
      current = ctx.kuboHat();
      const seen = ctx.save.seen.hat || 0;
      if (current && current.n > seen) {
        ctx.save.seen.hat = current.n; ctx.persist();
        const n = current.n;
        setTimeout(() => ctx.audio?.newHat?.(), 1050); // (its ta-daa just before he says so)
        setTimeout(() => ctx.kuboSays(t('kubo.newHat', { n })), 1200);
      }
    }
    const id = current?.id || null;
    if (kubo.hat !== id) {
      kubo.hat = id;
      for (const h of built.values()) h.visible = false;
      if (id) {
        if (!built.has(id)) { const h = make(id, !!ctx.renderer?.mobile); built.set(id, h); kubo.hats.add(h); }
        built.get(id).visible = true;
      }
    }
    // (held still with reduced motion)
    if (id) built.get(id).userData.move?.(document.body.classList.contains('reduce-motion') ? 0 : kubo.t);
  };
}

let MATS = null;
const mats = () => {
  if (MATS) return MATS;
  // (the seedling's leaves are seen from both sides); glow: lit from within by its own colours, as the islands' glowing things
  MATS = { hat: toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), glow: toon(0xffffff, { vertexColors: true }) };
  MATS.glow.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.55;'); };
  MATS.glow.customProgramCacheKey = () => 'vx-glow';
  return MATS;
};
const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; return m; };
const M = (x = 0, y = 0, z = 0, q = null, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q || new THREE.Quaternion(), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
// turned: yaw about y of a pitch about z of a roll about x (a leaf along +x: tipped up by pitch, then swung round)
const turn = (yaw, pitch = 0, roll = 0) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
  .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch))
  .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), roll));
// shades painted into a shape's own colours: f(x, y, z) gives a multiplier (or [r, g, b])
function shade(g, f) {
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = f(p.getX(i), p.getY(i), p.getZ(i)); col.set(typeof v === 'number' ? [v, v, v] : v, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
// a grid of (nu + 1) × (nv + 1) points as triangles (a sheet, or a tube closed by its own seam)
function grid(pos, nu, nv, extra = {}) {
  const idx = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  for (const [k, v] of Object.entries(extra)) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(idx);
  return g;
}
const ball = (r, n) => new THREE.SphereGeometry(r, n, Math.max(3, Math.round(n * 0.6)));

function make(id, low = false) {
  const g = new THREE.Group();
  const parts = id === 'sprout' ? sprout(g, low) : id === 'party' ? party(g, low) : crown(g, low, id === 'star');
  g.userData.own = parts;
  return g;
}

// ---------- the seedling ----------
// a leaf along +x from its stalk: round, pointed at the tip, cupped along its vein, the tip drooping a little;
// darker towards the stalk and down the vein
function leafGeo(len, wid, low) {
  const nu = low ? 6 : 10, nv = low ? 2 : 4, pos = [], col = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu, w = wid * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.6);
    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * 2 - 1;
      pos.push(u * len, v * v * w * 0.3 - 0.2 * len * u * u, v * w);
      const c = (0.8 + 0.2 * u) * (1 - 0.12 * (1 - Math.min(1, Math.abs(v) * nv / 2)));
      col.push(c, c, c);
    }
  }
  const g = grid(pos, nu, nv, { color: col });
  g.computeVertexNormals();
  return g;
}

function sprout(group, low) {
  const pts = [[0, -0.012, 0], [0.004, 0.06, 0.003], [0.018, 0.13, 0.002], [0.013, 0.19, 0]].map(p => new THREE.Vector3(...p));
  const stem = shade(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), low ? 6 : 10, 0.013, low ? 5 : 8), (x, y) => 0.8 + Math.min(1, y / 0.19) * 0.2);
  const top = pts[3];
  const m = mesh(paint([
    [stem, 0x4caf50],
    // a little collar where it comes out of his head
    [smoothNormals(new THREE.SphereGeometry(0.026, low ? 8 : 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1), 80), 0x3f9a45],
    // two leaves of a size and a half (cupped, swung a little out of line), the bud of the next one between them
    [leafGeo(0.165, 0.068, low), 0x6fdc6a, M(top.x, top.y - 0.004, top.z, turn(-0.25, 0.5, 0.55))],
    [leafGeo(0.145, 0.06, low), 0x6fdc6a, M(top.x, top.y - 0.008, top.z, turn(Math.PI + 0.3, 0.6, -0.6))],
    [smoothNormals(ball(1, low ? 6 : 10).scale(0.014, 0.03, 0.014), 80), 0x9be36b, M(top.x + 0.003, top.y + 0.02, top.z, turn(0, -0.2))],
  ]), mats().hat);
  group.add(m);
  group.scale.setScalar(1.3); // (it reads better a size up)
  // it sways on its stem
  group.userData.move = t => { m.rotation.z = Math.sin(t * 2.1) * 0.08; m.rotation.x = Math.sin(t * 1.5 + 1) * 0.05; };
  return [m.geometry];
}

// ---------- the party hat ----------
// a cone whose sides are cut into panels that wind round it (spiral stripes, crisp at their edges), a shade darker
// towards the brim
function spiralCone(rb, h, n, rings, panels, twist, ca, cb) {
  const A = new THREE.Color(ca), B = new THREE.Color(cb);
  const P = (i, j) => { const a = (i / n) * Math.PI * 2 + twist * (j / rings), r = rb * (1 - j / rings); return [r * Math.cos(a), h * (j / rings), r * Math.sin(a), a]; };
  const pos = [], nor = [], col = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < rings; j++) {
    const c = Math.floor(i / (n / panels)) % 2 ? B : A;
    for (const [ii, jj] of [[i, j], [i, j + 1], [i + 1, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]]) {
      const [x, y, z, a] = P(ii, jj), l = Math.hypot(h, rb), k = 0.86 + 0.14 * (jj / rings);
      pos.push(x, y, z); nor.push((h * Math.cos(a)) / l, rb / l, (h * Math.sin(a)) / l); col.push(c.r * k, c.g * k, c.b * k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// a ring round the y axis whose tube swells and narrows `bumps` times (a ruffle)
function ruffle(R, r, bumps, nu, nv) {
  const pos = [];
  for (let i = 0; i <= nu; i++) {
    const u = (i / nu) * Math.PI * 2, rr = r * (0.72 + 0.42 * Math.abs(Math.sin((bumps * u) / 2)));
    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * Math.PI * 2;
      pos.push((R + rr * Math.cos(v)) * Math.cos(u), rr * Math.sin(v) * 0.8, (R + rr * Math.cos(v)) * Math.sin(u));
    }
  }
  return smoothNormals(grid(pos, nu, nv), 70);
}

function party(group, low) {
  const rb = 0.165, h = 0.38;
  const fluff = [[0, 0, 0, 0.04], [0.033, 0.004, 0, 0.027], [-0.033, 0.004, 0, 0.027], [0, 0.004, 0.033, 0.027], [0, 0.004, -0.033, 0.027], [0, 0.033, 0, 0.029], [0, -0.024, 0, 0.024]];
  const m = mesh(paint([
    [spiralCone(rb, h, low ? 16 : 24, low ? 6 : 10, 8, Math.PI * 0.85, 0xff6b6b, 0x4cc9f0), 0xffffff],
    [ruffle(rb + 0.004, 0.022, 14, low ? 28 : 42, low ? 5 : 6), 0xfff4e0, M(0, 0.014, 0)],
    // the pompom: a fluffy cluster of little balls
    ...fluff.map(([x, y, z, r]) => [smoothNormals(new THREE.IcosahedronGeometry(r, low ? 0 : 1), 80), 0xfff4e0, M(x, h + 0.03 + y, z)]),
  ]), mats().hat);
  m.position.x = 0.05; m.rotation.z = -0.18;
  group.add(m);
  group.scale.setScalar(1.1);
  // it nods along with him
  group.userData.move = t => { m.rotation.z = -0.18 + Math.sin(t * 2.4 + 0.6) * 0.035; m.rotation.x = Math.sin(t * 1.2) * 0.02; };
  return [m.geometry];
}

// ---------- the crown ----------
const GOLD = { face: 0xf4ac23, light: 0xffe07a, dark: 0xc4841a, pearl: 0xfff3d6 };
// the band: a profile (beaded rims top and bottom, the face flaring a little, a darker inside) swept round a
// rounded square of half-size a (the shape of his head), corners rounded by rc
function bandGeo(a, rc, m) {
  const T = 0.011, D = new THREE.Color(GOLD.dark), F = new THREE.Color(GOLD.face), L = new THREE.Color(GOLD.light);
  const prof = [[-T, 0, D], [T, 0, D], [T + 0.006, 0.004, L], [T + 0.008, 0.011, L], [T + 0.006, 0.018, L], [T + 0.001, 0.022, F],
    [T + 0.004, 0.06, F], [T + 0.01, 0.064, L], [T + 0.012, 0.071, L], [T + 0.01, 0.078, L], [T + 0.005, 0.082, L], [-T, 0.082, D]];
  const path = [];
  for (let k = 0; k < 4; k++) {
    const cx = (k === 0 || k === 3 ? 1 : -1) * (a - rc), cz = (k < 2 ? 1 : -1) * (a - rc);
    for (let s = 0; s <= m; s++) { const th = (k + s / m) * Math.PI / 2; path.push([cx + rc * Math.cos(th), cz + rc * Math.sin(th), Math.cos(th), Math.sin(th)]); }
  }
  const pos = [], col = [];
  const V = (i, j) => { const [px, pz, nx, nz] = path[i % path.length], [d, y] = prof[j % prof.length]; return [px + nx * d, y, pz + nz * d]; };
  for (let i = 0; i < path.length; i++) for (let j = 0; j < prof.length; j++) {
    for (const [ii, jj] of [[i, j], [i, j + 1], [i + 1, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) {
      pos.push(...V(ii, jj));
      const c = prof[jj % prof.length][2];
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return smoothNormals(g, 50);
}

function crown(group, low, star) {
  const a = 0.2, rc = 0.075, top = 0.08;
  const parts = [[bandGeo(a, rc, low ? 3 : 4), 0xffffff]];
  // fleurons: pointed plates on the rim, the corner ones taller, each tipped with a pearl
  const tooth = new THREE.Shape(), bw = 0.074, th = 0.068;
  tooth.moveTo(-bw / 2, 0); tooth.quadraticCurveTo(-bw * 0.1, th * 0.32, 0, th); tooth.quadraticCurveTo(bw * 0.1, th * 0.32, bw / 2, 0); tooth.lineTo(-bw / 2, 0);
  const spots = [];
  for (let k = 0; k < 4; k++) {
    const e = (k * Math.PI) / 2, c = e + Math.PI / 4;
    spots.push([Math.sin(e) * a, Math.cos(e) * a, e, 1]); // the middle of each side (front first)
    const co = a - rc * (1 - Math.SQRT1_2); // (the middle of a corner's rounding)
    spots.push([Math.sign(Math.sin(c)) * co, Math.sign(Math.cos(c)) * co, c, 1.2]); // each corner
  }
  for (const [x, z, yaw, tall] of spots) {
    const tg = shade(new THREE.ExtrudeGeometry(tooth, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: low ? 2 : 4 }).translate(0, 0, -0.005), (px, py) => 0.92 + (py / th) * 0.3);
    parts.push([tg, GOLD.face, M(x, top - 0.006, z, turn(yaw), [1, tall, 1])]);
    parts.push([ball(0.014, low ? 5 : 7), GOLD.pearl, M(x, top - 0.006 + th * tall + 0.009, z)]);
  }
  // gems in settings on the band's face: red at the front and back, blue at the sides
  for (let k = 0; k < 4; k++) {
    const e = (k * Math.PI) / 2, x = Math.sin(e) * (a + 0.018), z = Math.cos(e) * (a + 0.018), q = turn(e);
    parts.push([ball(1, low ? 6 : 9).scale(0.019, 0.019, 0.009), k % 2 ? 0x4cc9f0 : 0xff4d6d, M(x, 0.041, z, q)]);
    parts.push([new THREE.TorusGeometry(0.021, 0.0045, 3, low ? 8 : 12), GOLD.light, M(x - Math.sin(e) * 0.002, 0.041, z - Math.cos(e) * 0.002, q)]);
  }
  // the velvet cushion inside: a dome squared off to the band's shape, darker where it sinks into the band
  const dome = new THREE.SphereGeometry(1, low ? 12 : 20, low ? 4 : 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = dome.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    const f = r < 1e-6 ? 1 : 1 / Math.pow(Math.pow(Math.abs(x / r), 4) + Math.pow(Math.abs(z / r), 4), 0.25);
    p.setXYZ(i, x * f * 0.19, p.getY(i) * 0.105, z * f * 0.19);
  }
  parts.push([shade(smoothNormals(dome, 80), (x, y) => 0.72 + Math.min(1, y / 0.105) * 0.28), 0xd23c4e, M(0, 0.008, 0)]);
  if (!star) parts.push([ball(0.022, low ? 8 : 12), GOLD.face, M(0, 0.118, 0)], [new THREE.TorusGeometry(0.018, 0.005, 4, low ? 8 : 12), GOLD.light, M(0, 0.106, 0, turn(0, 0, Math.PI / 2))]);
  else parts.push([new THREE.CylinderGeometry(0.008, 0.011, 0.05, 6), GOLD.face, M(0, 0.13, 0)], [ball(0.016, low ? 8 : 10), GOLD.light, M(0, 0.157, 0)]);
  const m = mesh(paint(parts), mats().hat);
  group.add(m);
  const own = [m.geometry];
  if (star) {
    // the star: five rounded points, glowing a little, rocking slowly to and fro above the crown
    const st = new THREE.Shape();
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 0.03 : 0.068, an = Math.PI / 2 + (k * Math.PI) / 5; if (k) st.lineTo(r * Math.cos(an), r * Math.sin(an)); else st.moveTo(r * Math.cos(an), r * Math.sin(an)); }
    const sg = new THREE.ExtrudeGeometry(st, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: low ? 1 : 2 }).translate(0, 0, -0.007);
    const sm = mesh(paint([[shade(smoothNormals(sg, 40), (x, y) => 1 - Math.hypot(x, y) * 1.6), 0xffe066]]), mats().glow);
    sm.position.y = 0.232;
    group.add(glows(sm));
    own.push(sm.geometry);
    group.userData.move = t => { sm.rotation.y = Math.sin(t * 0.9) * 0.55; sm.position.y = 0.232 + Math.sin(t * 2) * 0.004; };
  }
  return own;
}
