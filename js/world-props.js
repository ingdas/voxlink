// The models every world shares: the figure's pedestal, trees (round, wind-bent, pine, palm, crystal), rocks, the
// climbable box towers, little houses and fences. Each is built from a handful of simple shapes merged into the
// island's batch (W.B), with painted gradients (a dark foot, a light top, moss or snow on what faces up).
//
// A layout places these with its own random source (W.rng); every draw from it is made here in the order it always
// was, and all added detail draws from W.drng instead, so richer models never move what a layout places.
import * as THREE from 'three';
import { GEO, bevelBox, mergeGeos, seeded, Lumps, smoothNormals, mossTongues, iglooGeo, penguinGeo, snowmanGeo, stumpGeo, snowMoundGeo, roverPodGeo, roverWheelGeo, dishGeo, parasolGeo, starfishGeo, clinkerHull, torusGeo } from './world-kit.js';
import { toon, LAYER_FX } from './render.js';

const Q = new THREE.Quaternion(), V = new THREE.Vector3(), M = new THREE.Matrix4(), E = new THREE.Euler();
const C1 = new THREE.Color(), C2 = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

export function put(W, geo, color, x, y, z, o = {}) { W.B.put(geo, color, x, y, z, o); }
export function putQ(W, geo, color, pos, q, scale, kind = 'solid', tint = null) { M.compose(pos, q, scale); W.B.add(geo, color, M, kind, tint); }
// like put, but turned about its own axes: the heading (ry) first, then pitch (rx) and roll (rz) in the turned frame
export function putL(W, geo, color, x, y, z, { sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, kind = 'solid', tint = null } = {}) {
  M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
  W.B.add(geo, color, M, kind, tint);
}
// a one-off shape at a place (freed once merged)
export function own(W, geo, color, x, y, z, { ry = 0, rx = 0, rz = 0, kind = 'solid', tint = null } = {}) {
  M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
  W.B.own(geo, color, M, kind, tint);
}
// a bevelled box of real size (the bevel stays b wide however long the box is)
export function block(W, color, x, y, z, w, h, d, { b = 0.05, ry = 0, rx = 0, rz = 0, kind = 'solid', tint = null } = {}) {
  own(W, bevelBox(w, h, d, Math.min(b, w * 0.3, h * 0.3, d * 0.3)), color, x, y, z, { ry, rx, rz, kind, tint });
}

// ---------- painted gradients (see Batch.add) ----------
export const shade = (hex, k) => C1.set(hex).multiplyScalar(k).getHex();
export const mix = (a, b, k) => C1.set(a).lerp(C2.set(b), k).getHex();
// darker at the foot, lighter at the top of the shape
export const footTint = (lo = 0.8, hi = 1.05) => (p, n, c, box) => {
  const k = (p.y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y);
  c.multiplyScalar(lo + (hi - lo) * k);
};
// leaves: what faces the sky a little lighter and warmer, what faces down darker and cooler
export const leafTint = (amount = 1) => (p, n, c, box) => {
  const k = (p.y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y);
  const t = n.y * 0.6 + (k - 0.5) * 0.8;
  if (t > 0) c.offsetHSL(-0.012 * t * amount, 0, 0.07 * t * amount);
  else c.offsetHSL(0.02 * -t * amount, 0.03 * -t * amount, -0.1 * -t * amount);
};
// what faces up takes another colour (moss, snow, sun-bleached), the foot goes darker
export const capTint = (cap, from = 0.5, foot = 0.82) => {
  const cc = new THREE.Color(cap);
  return (p, n, c, box) => {
    if (n.y > from) { c.lerp(cc, Math.min(1, (n.y - from) / 0.25)); return; }
    const k = (p.y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y);
    c.multiplyScalar(foot + (1 - foot) * Math.min(1, k * 1.6));
  };
};
// a leafy crown round its middle C (radius R): what faces the sky lighter and warmer, the underside darker and
// cooler, and darker still deep in the folds between its lumps
export const crownTint = (C, R) => (p, n, c) => {
  const hy = (p.y - C.y) / R, deep = Math.max(0, Math.min(1, (1.02 - p.distanceTo(C) / R) / 0.5));
  const lift = Math.max(-1, Math.min(1, n.y * 0.6 + hy * 0.45));
  if (lift > 0) c.offsetHSL(-0.018 * lift, 0.03 * lift, 0.1 * lift);
  else c.offsetHSL(0.018 * -lift, 0, -0.07 * -lift);
  c.multiplyScalar(1 - 0.1 * deep);
};
// bark: darker towards the foot (y0, over h metres), and with `sides` (a trunk's corners round) in soft ridges up
// it, every other corner a shade lighter
export const barkTint = (y0, h, sides = 0) => (p, n, c) => {
  let f = 0.72 + 0.34 * Math.max(0, Math.min(1, (p.y - y0) / h));
  if (sides) f *= 1 + 0.12 * Math.cos((Math.PI / 2 - Math.atan2(n.z, n.x)) * sides / 2);
  c.multiplyScalar(f);
};
// a pine's needles: darker towards the foot of each tier, what faces the sky a little lighter and warmer
export const needleTint = (p, n, c, box) => {
  const k = (p.y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y);
  c.multiplyScalar(0.86 + 0.22 * k);
  if (n.y > 0.3) c.offsetHSL(-0.01 * (n.y - 0.3), 0.02 * (n.y - 0.3), 0.05 * (n.y - 0.3));
};
// snow: white where it faces the sky, cool blue where it turns away
const SNOW_SHADE = new THREE.Color(0xc6d8f0);
export const snowTint = (p, n, c) => { if (n.y < 0.8) c.lerp(SNOW_SHADE, Math.min(1, (0.8 - n.y) * 1.1)); };
// what grows or lies on top of things in this world: moss on grass and stone, snow, bleached sand
export function capOf(T) {
  if (T.step === 'snow') return { color: T.cap ?? 0xffffff, from: 0.3 };
  if (T.step === 'sand') return { color: mix(T.rock, 0xffffff, 0.22), from: 0.55 };
  return { color: mix(T.rock, T.moss ?? T.tuft, 0.6), from: 0.55 };
}

// ---------- the pedestal ----------
// Two low steps of dressed stone (5.2 m and 4.2 m square, the top at 0.5 m) with a slim post at each corner. Each step
// is a course of stones laid round it, every stone a shade of its own with its edges cut, over a dark core that shows
// in the joints; the upper step's course is a border of coping round four big flagstones where the figure stands. The
// colliders are the plain boxes they always were.
export function pedestal(W, [c1, c2, c3]) {
  const low = W.quality === 'low', dark = shade(c1, 0.8), trim = shade(c2, 0.86), mortar = shade(c1, 0.6);
  const t = seeded(((W.seed | 0) * 7919) ^ 0x2f1d), gap = 0.022;
  const stone = (col, x, y0, z, w, h, d, b = 0.035) => block(W, shade(col, 0.93 + t() * 0.12), x, y0 + h / 2, z, w, h, d, { b, tint: footTint(0.88, 1.04) });
  // a course of stones round a step: square ones at the corners, n of uneven lengths along each side between them
  const course = (col, half, y0, h, deep, n) => {
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) stone(col, sx * (half - deep / 2), y0, sz * (half - deep / 2), deep - gap, h, deep - gap);
    for (let side = 0; side < 4; side++) {
      const ax = side < 2, sg = side % 2 ? 1 : -1, L = 2 * (half - deep), cuts = [0];
      for (let k = 1; k < n; k++) cuts.push((k + (t() - 0.5) * 0.4) / n);
      cuts.push(1);
      for (let k = 0; k < n; k++) {
        const a = -half + deep + cuts[k] * L, len = (cuts[k + 1] - cuts[k]) * L, m = a + len / 2, o = sg * (half - deep / 2 - gap / 4);
        stone(col, ax ? m : o, y0, ax ? o : m, ax ? len - gap : deep - gap / 2, h, ax ? deep - gap / 2 : len - gap);
      }
    }
  };
  // a footing under it all, then each step's dark core and its course of stones
  block(W, dark, 0, 0.03, 0, 5.36, 0.1, 5.36, { b: 0.03 });
  block(W, mortar, 0, 0.13, 0, 5.16, 0.2, 5.16, { b: 0.02 });
  course(c1, 2.6, 0.03, 0.22, 0.5, 4);
  block(W, mortar, 0, 0.37, 0, 4.16, 0.24, 4.16, { b: 0.02 });
  course(c2, 2.1, 0.25, 0.25, 0.42, 4);
  // four big flagstones inside the border, a shade apart
  const f = 2.1 - 0.42;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) stone(shade(c2, 0.97), sx * f / 2, 0.44, sz * f / 2, f - gap, 0.06, f - gap, 0.02);
  // in the middle of each side a little plaque of trim with a gem of the world's accent set in it
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    block(W, trim, ax * 2.112, 0.375, az * 2.112, az ? 0.3 : 0.03, 0.15, ax ? 0.3 : 0.03, { b: 0.012 });
    put(W, GEO.octa(), c3, ax * 2.13, 0.375, az * 2.13, { sx: az ? 0.1 : 0.035, sy: 0.07, sz: ax ? 0.1 : 0.035 });
  }
  // slim turned posts with a ball on top: squat cubes in the accent colour read as loose blocks to grab
  const shaft = low ? GEO.taper(8, 0.72) : GEO.softTaper(14, 0.72), ball = low ? GEO.blob() : GEO.ball(2), ring = low ? GEO.cyl(8) : GEO.softTaper(14, 1);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const px = sx * 2.35, pz = sz * 2.35;
    block(W, c2, px, 0.31, pz, 0.3, 0.14, 0.3, { b: 0.03, tint: footTint(0.9, 1.04) });
    block(W, trim, px, 0.395, pz, 0.24, 0.03, 0.24, { b: 0.012 });
    put(W, shaft, c2, px, 0.54, pz, { sx: 0.1, sy: 0.27, sz: 0.1, tint: footTint(0.86, 1.06) });
    put(W, ring, trim, px, 0.425, pz, { sx: 0.115, sy: 0.03, sz: 0.115 });
    block(W, trim, px, 0.69, pz, 0.24, 0.05, 0.24, { b: 0.015 });
    put(W, ring, trim, px, 0.73, pz, { sx: 0.08, sy: 0.04, sz: 0.08 });
    put(W, ball, c3, px, 0.8, pz, { sx: 0.15, sy: 0.15, sz: 0.15, tint: leafTint(0.8) });
    W.box(px - 0.17, 0, pz - 0.17, px + 0.17, 0.9, pz + 0.17);
  }
  W.box(-2.6, 0, -2.6, 2.6, 0.25, 2.6, { sound: 'stone' });
  W.box(-2.1, 0, -2.1, 2.1, 0.5, 2.1, { sound: 'stone' });
}

// ---------- trees ----------
const _tiers = {};
// One tier of a pine, unit size: B boughs round a cone, each a ridge rounded across its back with a crisp valley
// between it and the next, sloping out from the tip, then drooping to a pointed hem; closed underneath. Snow lies on
// the shoulder of each bough, further out along its ridge than in the valleys (on the top tier it covers the tip
// too). Returns { leaf, snow }, two shapes that meet seamlessly, each carrying its own shades (ridges lighter,
// valleys and the underside darker) for Batch to multiply.
function pineTier(B, top, lip = true) {
  const key = `${B}:${top}:${lip}`;
  if (_tiers[key]) return _tiers[key];
  // rings from the tip down: [radius, height] at a valley and at a ridge
  const rings = [[[0, 0.5], [0, 0.5]], [[0.36, 0.08], [0.45, 0.05]], [[0.5, -0.04], [0.84, -0.2]], [[0.68, -0.28], [1, -0.5]]];
  // (the snow's edge runs out along each ridge by its own amount)
  const N = B * 2, reach = j => (j % 2 ? 0.88 + 0.12 * Math.sin(j * 2.3 + B) : 1), at = (k, j) => {
    const [r0, y0] = rings[k][j % 2], a = ((((j % N) + N) % N) / N) * Math.PI * 2;
    let r = r0, y = y0;
    if (k === 2) { const f = reach(j); r = rings[1][j % 2][0] + (r0 - rings[1][j % 2][0]) * f; y = rings[1][j % 2][1] + (y0 - rings[1][j % 2][1]) * f; }
    return [Math.cos(a) * r, y, Math.sin(a) * r, j % 2];
  };
  // the snow lies a little thick: its edge stands proud of the needles, with a lip down to them
  const proud = p => (lip ? [p[0] * 1.04, p[1] + 0.045, p[2] * 1.04, p[3]] : p);
  const out = { leaf: [[], [], []], snow: [[], [], []] }; // positions, normals, shades
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  for (let b = 0; b < B; b++) {
    // the bough's faces: [a, b, c, ring band, part (top, under, lip)]
    const faces = [];
    for (let j = 2 * b; j < 2 * b + 2; j++) {
      for (let k = 0; k < 3; k++) {
        const p00 = at(k, j), p01 = at(k, j + 1);
        let p10 = at(k + 1, j), p11 = at(k + 1, j + 1);
        if (k === 1) { p10 = proud(p10); p11 = proud(p11); }
        if (k === 0) faces.push([p00, p10, p11, k, 'top']);
        else { faces.push([p00, p10, p11, k, 'top']); faces.push([p00, p11, p01, k, 'top']); }
      }
      if (lip) {
        const s0 = at(2, j), s1 = at(2, j + 1), t0 = proud(s0), t1 = proud(s1);
        faces.push([t0, s0, s1, 1, 'lip']); faces.push([t0, s1, t1, 1, 'lip']);
      }
      faces.push([[0, -0.3, 0, 0], at(3, j), at(3, j + 1), 3, 'under']);
    }
    // each face turned to face out (or down, underneath)
    for (const f of faces) {
      va.fromArray(f[0]); vb.fromArray(f[1]).sub(va); vc.fromArray(f[2]).sub(va); vb.cross(vc);
      const cx = (f[0][0] + f[1][0] + f[2][0]) / 3, cz = (f[0][2] + f[1][2] + f[2][2]) / 3;
      if (f[4] === 'under' ? vb.y > 0 : vb.x * cx + vb.z * cz < 0) [f[1], f[2]] = [f[2], f[1]];
    }
    // smooth across the bough's back, crisp at its valleys and its hem (each bough, and each part of it, apart)
    for (const part of ['top', 'under', 'lip']) {
      const list = faces.filter(f => f[4] === part);
      if (!list.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(f => [0, 1, 2].flatMap(v => f[v].slice(0, 3))), 3));
      const nrm = smoothNormals(g, part === 'top' ? 80 : part === 'lip' ? 60 : 30).attributes.normal.array;
      list.forEach((f, i) => {
        const snow = part === 'lip' || (part === 'top' && (f[3] === 1 || (top && f[3] === 0))), o = out[snow ? 'snow' : 'leaf'];
        for (let v = 0; v < 3; v++) {
          const p = f[v], ridge = p[3] === 1, r = Math.hypot(p[0], p[2]);
          // (snow's top leans its normals to the sky: it lies flat and catches the light)
          const q = (i * 3 + v) * 3, up = snow && part === 'top' ? 0.6 : 0;
          va.set(nrm[q], nrm[q + 1] + up, nrm[q + 2]).normalize();
          o[0].push(p[0], p[1], p[2]); o[1].push(va.x, va.y, va.z);
          const k = part === 'under' ? 0.62 : part === 'lip' ? 0.92 : snow ? (r < 0.05 ? 1 : ridge ? 1 : 0.9) : r < 0.05 ? 0.9 : ridge ? 1.06 : 0.74;
          o[2].push(k, k, k);
        }
      });
    }
  }
  const mk = ([pos, nor, col]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.userData.shared = true;
    return g;
  };
  return (_tiers[key] = { leaf: mk(out.leaf), snow: mk(out.snow) });
}
// A palm frond along +x that rises from the crown and droops at its tip: n slender leaflets a side, each springing
// from the stem and sweeping out towards the tip, hanging below the stem (the frond is folded along it), a comb of
// them with gaps between their tips. Each leaflet is a single blade with an upper and an under side, its normals
// turning from the stem to its tip so it shades as if curved; its own shades darker at the stem and at the frond's
// foot, lighter out at the tips.
const _fronds = {};
function frondGeo(n = 10) {
  if (_fronds[n]) return _fronds[n];
  const L = 2.7, at = t => [t * L, Math.sin(t * Math.PI * 0.62) * 0.42 - t * t * 0.95];
  const pos = [], nor = [], col = [];
  const vtx = (p, nm, k) => { pos.push(...p); nor.push(...nm); col.push(k, k, k); };
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
  for (let i = 0; i < n; i++) {
    const t0 = (i + 0.12) / n, t1 = (i + 1.0) / n, tm = (i + 0.6) / n;
    const [x0, y0] = at(t0), [x1, y1] = at(t1), [xm, ym] = at(tm);
    // a leaflet's length: short at the frond's foot and tip, longest in the middle
    const len = 0.9 * Math.pow(Math.sin(Math.PI * (0.08 + 0.9 * tm)), 0.6), sweep = 0.5 * len;
    for (const sd of [-1, 1]) {
      const tip = [xm + sweep, ym - (0.5 + 0.2 * tm) * len - 0.04, sd * len * 0.92];
      const kB = 0.84 + 0.1 * tm, kT = 1.1 + 0.06 * tm;
      const nB = unit([0, 1, -sd * 0.35]), nT = unit([0.1, 0.75, sd * 0.65]);
      const a = [x0, y0, 0], b = [x1, y1, 0];
      // upper side (facing up and out), then the under side a hair below, facing down
      if (sd > 0) { vtx(a, nB, kB); vtx(tip, nT, kT); vtx(b, nB, kB); }
      else { vtx(a, nB, kB); vtx(b, nB, kB); vtx(tip, nT, kT); }
      const dn = p => [p[0], p[1] - 0.035, p[2]], neg = v => v.map(c => -c);
      if (sd > 0) { vtx(dn(a), neg(nB), kB * 0.76); vtx(dn(b), neg(nB), kB * 0.76); vtx(dn(tip), neg(nT), kT * 0.76); }
      else { vtx(dn(a), neg(nB), kB * 0.76); vtx(dn(tip), neg(nT), kT * 0.76); vtx(dn(b), neg(nB), kB * 0.76); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.userData.shared = true;
  return (_fronds[n] = g);
}
// A palm's trunk along a curve, as a one-off shape: K stacked lengths, each flaring out to a lip where an old frond
// fell away and stepping in again under the next, a little thinner towards the top and swelling at the foot; every
// length a shade apart, the ledges under the lips dark.
function palmTrunk(curve, r0, K, sides) {
  const pos = [], col = [], T = new THREE.Vector3(), U = new THREE.Vector3(), Vv = new THREE.Vector3(), P = new THREE.Vector3();
  const ring = (t, r) => {
    curve.getPoint(t, P); curve.getTangent(t, T);
    U.set(1, 0, 0).cross(T).normalize(); Vv.crossVectors(T, U);
    const out = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      out.push([P.x + (U.x * Math.cos(a) + Vv.x * Math.sin(a)) * r, P.y + (U.y * Math.cos(a) + Vv.y * Math.sin(a)) * r, P.z + (U.z * Math.cos(a) + Vv.z * Math.sin(a)) * r]);
    }
    return out;
  };
  const R = t => r0 * (1 - 0.38 * t) * (1 + 0.55 * Math.max(0, 1 - t * 7) ** 2);
  const band = (A, Br, k) => {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      pos.push(...A[i], ...A[j], ...Br[j], ...A[i], ...Br[j], ...Br[i]);
      for (let v = 0; v < 6; v++) col.push(k, k, k);
    }
  };
  const parts = [];
  for (let k = 0; k < K; k++) {
    const t0 = k / K, t1 = (k + 1) / K, start = pos.length;
    const lo = ring(t0, R(t0) * 0.9), hi = ring(t1 - 0.012, R(t1) * 1.1), next = ring(t1, R(t1) * 0.9);
    band(lo, hi, k % 2 ? 0.94 : 1.04);
    if (k < K - 1) band(hi, next, 0.62);
    parts.push([start, pos.length]);
  }
  // each length smooth round, crisp at its lip
  const nor = new Float32Array(pos.length);
  for (const [a, b] of parts) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos.slice(a, b), 3));
    nor.set(smoothNormals(g, 55).attributes.normal.array, a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export function tree(W, kind, x, z, s, y = W.floorAt(x, z) ?? 0) {
  const { T, rng } = W, d = W.drng;
  const leaf = () => T.leaves[Math.floor(rng() * T.leaves.length)];
  const base = new THREE.Vector3(x, y, z);
  if (kind === 'round' || kind === 'bent') {
    // bent: storm trees lean away from the prevailing wind
    const bent = kind === 'bent';
    const a = bent ? (W.windDir ?? 0) + (rng() - 0.5) * 0.6 : 0;
    const tilt = bent ? 0.22 + rng() * 0.12 : 0;
    const lc = leaf();
    const blobs = bent ? 2 : 2 + Math.floor(rng() * 2);
    const draws = [];
    for (let i = 0; i < blobs; i++) {
      const dr = [rng(), rng(), rng(), rng(), rng()];
      if (W.mood?.fruit && !bent) dr.push(rng(), rng(), rng());
      draws.push(dr);
    }
    const dx = Math.cos(a), dz = Math.sin(a);
    const q = new THREE.Quaternion().setFromAxisAngle(V.set(dz, 0, -dx).normalize(), tilt);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const at = h => base.clone().addScaledVector(up, h * s);
    // (d is drawn just as it always was, so what comes after the tree keeps its looks; the tree's newer detail draws
    // from a source of its own, t)
    const t = seeded(((W.seed | 0) * 7919) ^ (Math.round(x * 97) * 131) ^ Math.round(z * 89)), low = W.quality === 'low';
    const sides = low ? 7 : 10, bark = barkTint(y, 2.9 * s, low ? 0 : sides);
    // the trunk: a foot flaring into roots, then two tapering lengths, the upper one bending a little further (with
    // the wind on a bent tree), and limbs parting from it up into the crown
    putQ(W, GEO.softTaper(sides, 0.7), T.trunk, at(0.72), q, new THREE.Vector3(0.33 * s, 1.5 * s, 0.33 * s), 'solid', bark);
    putQ(W, GEO.softTaper(sides, 0.66), T.trunk, at(0.2), q, new THREE.Vector3(0.44 * s, 0.5 * s, 0.44 * s), 'solid', bark);
    const la = bent ? a : t() * 6.283, lean2 = bent ? 0.16 : 0.04 + t() * 0.06;
    const q2 = new THREE.Quaternion().setFromAxisAngle(V.set(Math.sin(la), 0, -Math.cos(la)).normalize(), lean2).multiply(q);
    const up2 = new THREE.Vector3(0, 1, 0).applyQuaternion(q2), P1 = at(1.4);
    putQ(W, GEO.softTaper(sides, 0.62), T.trunk, P1.clone().addScaledVector(up2, 0.72 * s), q2, new THREE.Vector3(0.235 * s, 1.45 * s, 0.235 * s), 'solid', bark);
    const roots = 3 + Math.floor(d() * 2), r0 = d() * 6;
    for (let k = 0; k < roots; k++) {
      const ra = r0 + (k / roots) * Math.PI * 2 + (d() - 0.5) * 0.5;
      E.set(0, -ra, -2.0 - d() * 0.15, 'YXZ');
      putQ(W, GEO.softCone(low ? 5 : 7), T.trunk, V.set(x + Math.cos(ra) * 0.36 * s, y + 0.1 * s, z + Math.sin(ra) * 0.36 * s), Q.setFromEuler(E), new THREE.Vector3(0.22 * s, 0.8 * s, 0.17 * s), 'solid', bark);
    }
    // a knot in the bark, on some
    if (!low && t() < 0.5) {
      const ka = t() * 6.283, kh = 0.8 + t() * 0.35, out = new THREE.Vector3(Math.cos(ka), 0, Math.sin(ka));
      const kp = at(kh).addScaledVector(out, 0.33 * s * (1 - (0.3 * kh) / 1.5) * 0.9);
      Q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out);
      putQ(W, GEO.bead(), shade(T.trunk, 1.12), kp, Q, new THREE.Vector3(0.1 * s, 0.14 * s, 0.05 * s));
      putQ(W, GEO.bead(), shade(T.trunk, 0.45), kp.addScaledVector(out, 0.03 * s), Q, new THREE.Vector3(0.055 * s, 0.085 * s, 0.035 * s));
    }
    const limbs = [];
    for (let k = 0; k < (bent ? 1 : 2); k++) limbs.push(d() * 6.283);
    while (limbs.length < 3) limbs.push(limbs[limbs.length - 1] + 2.1 + (t() - 0.5) * 0.6);
    limbs.forEach((ba, k) => {
      if (bent) ba = a + (k - 1) * 0.9 + (t() - 0.5) * 0.3; // a bent tree's limbs reach downwind
      const from = P1.clone().addScaledVector(up2, (0.18 + k * 0.14 + t() * 0.1) * s), ang = 0.6 + t() * 0.3, len = (1.1 + t() * 0.3) * s;
      const dir = V.set(Math.cos(ba) * Math.sin(ang), Math.cos(ang), Math.sin(ba) * Math.sin(ang)).add(up2).normalize();
      putQ(W, GEO.softTaper(low ? 5 : 7, 0.45), T.trunk, from.addScaledVector(dir, len * 0.5), Q.setFromUnitVectors(UP, dir), new THREE.Vector3(0.1 * s, len, 0.1 * s), 'solid', bark);
    });
    // the crown: one big leafy lump with others round it and one on top, smooth and round, each its own shade, all
    // one shape that goes darker in the folds between them (see Lumps)
    const R = (bent ? 1.08 : 1.26) * s, C = at(bent ? 2.95 : 3.1);
    if (bent) { C.x += dx * 0.35 * s; C.z += dz * 0.35 * s; }
    const L = new Lumps(0.45), hue = (t() - 0.5) * 0.02;
    const tone = k => C1.set(lc).offsetHSL(hue + (t() - 0.5) * 0.014, 0, ((k % 3) - 1) * 0.035).getHex();
    // (as many corners as a lump's size wants: the big ones that make the outline are the roundest)
    const lump = (c, r, k, flat = 0.86, wide = 1, detail = low ? 1 : r > 0.78 ? 3 : 2) => {
      M.compose(c, Q.setFromEuler(E.set(0, bent ? -a : draws[k % blobs][3] * 6 + k, 0)), V.set(r * 1.05 * wide, r * flat, r));
      L.add(k, M, tone(k), detail);
    };
    lump(C, R, 0, 0.84, bent ? 1.25 : 1, 1);
    const sats = (bent ? 2 : 3) + (blobs - 2) + (d() < 0.5 ? 1 : 0), a0 = d() * 6.283, puffs = [];
    for (let k = 0; k < sats; k++) {
      const sa = a0 + (k / sats) * Math.PI * 2 + (draws[k % blobs][0] - 0.5) * 0.7, sr = R * (0.52 + d() * 0.2);
      const c = C.clone().add(V.set(Math.cos(sa) * R * 0.72, (d() - 0.6) * R * 0.5, Math.sin(sa) * R * 0.72));
      if (bent) { c.x += dx * R * 0.3; c.z += dz * R * 0.3; }
      lump(c, sr, k + 1);
      puffs.push([c, sr]);
    }
    const top = C.clone().add(V.set((draws[0][1] - 0.5) * 0.3 * s + dx * (bent ? 0.5 : 0) * s, R * 0.62, (draws[0][2] - 0.5) * 0.3 * s + dz * (bent ? 0.5 : 0) * s));
    lump(top, R * 0.62, 2);
    puffs.push([top, R * 0.62]);
    // a round tree's underside billows with two smaller lumps tucked in between the others; a bent tree's crown
    // trails off downwind in smaller ones
    for (let k = 0; k < 2; k++) {
      if (bent) {
        const c = C.clone().add(V.set(dx * R * (0.92 + k * 0.38), R * (-0.1 + k * 0.08 + (t() - 0.5) * 0.1), dz * R * (0.92 + k * 0.38)));
        lump(c, R * (0.5 - k * 0.12), k + 3, 0.78, 1.1, low ? 1 : 2);
        continue;
      }
      const sa = a0 + ((k + 0.5) / 2) * Math.PI * 2 + (t() - 0.5) * 0.5, sr = R * (0.4 + t() * 0.08);
      const c = C.clone().add(V.set(Math.cos(sa) * R * 0.62, -R * (0.42 + t() * 0.08), Math.sin(sa) * R * 0.62));
      lump(c, sr, k + 3, 0.8, 1, 1);
    }
    W.B.own(L.geometry(), 0xffffff, null, 'solid', crownTint(C, R));
    // sprays of leaves lying on each big puff, lighter the higher they sit: highlights painted on (no ink round them)
    if (!low) for (const [pc, pr] of puffs) for (let k = 0; k < 3; k++) {
      const la2 = t() * 6.283, el = 0.15 + t() * 1.25, spin = t() * 6.283;
      const hex = C1.set(lc).offsetHSL(-0.025, 0.05, 0.03 + el * 0.05 + t() * 0.03).getHex();
      for (let f = 0; f < 3; f++) {
        const fa = la2 + (f - 1) * 0.16 / Math.max(0.3, Math.cos(el)), fe = el + (f === 1 ? 0.12 : -0.04);
        const dir = new THREE.Vector3(Math.cos(fa) * Math.cos(fe), Math.sin(fe), Math.sin(fa) * Math.cos(fe));
        const p = L.surface(pc, dir, 0.02);
        if (p.distanceTo(pc) > pr * 1.3) continue;
        Q.setFromUnitVectors(V.set(0, 0, 1), dir).multiply(new THREE.Quaternion().setFromAxisAngle(V.set(0, 0, 1), spin + (f - 1) * 0.7));
        putQ(W, GEO.leaf(), hex, p.addScaledVector(dir, 0.015), Q, V.set(0.11 * s, 0.2 * s, 0.11 * s), 'fx');
      }
    }
    // an orchard island's trees carry fruit, hanging where the leaves end
    if (W.mood?.fruit && !bent) {
      for (let i = 0; i < blobs; i++) for (let f = 0; f < 3; f++) {
        const fa = draws[i][5 + f] * 6.3, fy = -0.15 - d() * 0.5, h = Math.sqrt(1 - fy * fy);
        const dir = new THREE.Vector3(Math.cos(fa) * h, fy, Math.sin(fa) * h);
        const p = L.surface(C, dir).addScaledVector(dir, -0.05);
        put(W, low ? GEO.bead() : GEO.ball(1), W.mood.fruit, p.x, p.y, p.z, { sx: 0.14, sy: 0.13, sz: 0.14, tint: leafTint(1.4) });
        put(W, GEO.cone(4), 0x5a3d26, p.x, p.y + 0.15, p.z, { sx: 0.02, sy: 0.08, sz: 0.02 });
      }
    }
  } else if (kind === 'pine') {
    const lc = leaf(), turns = [rng(), rng(), rng(), d()];
    const t = seeded(((W.seed | 0) * 7919) ^ (Math.round(x * 97) * 131) ^ Math.round(z * 89)), low = W.quality === 'low';
    const sides = low ? 6 : 8, B = low ? 6 : 8, bark = barkTint(y, 2.3 * s, low ? 0 : sides);
    // the trunk, flaring at the foot
    put(W, GEO.softTaper(sides, 0.5), T.trunk, x, y + 0.95 * s, z, { sx: 0.27 * s, sy: 2.0 * s, sz: 0.27 * s, tint: bark });
    put(W, GEO.softTaper(sides, 0.62), T.trunk, x, y + 0.16 * s, z, { sx: 0.4 * s, sy: 0.4 * s, sz: 0.4 * s, tint: bark });
    // four tiers of boughs, each smaller and lighter than the one below and turned from it, snow lying along the
    // shoulder of every bough, the top tier's tip under a cap of it
    const tiers = [[1.56, 1.5, 1.55], [1.26, 1.4, 2.35], [0.96, 1.25, 3.05], [0.64, 1.15, 3.7]];
    tiers.forEach(([r, h, cy], i) => {
      const ry = turns[i] * 3, g = pineTier(B, i === 3, !low), Y = y + cy * s;
      put(W, g.leaf, C1.set(lc).offsetHSL(0, 0, (i - 1.5) * 0.022).getHex(), x, Y, z, { sx: r * s, sy: h * s, sz: r * s, ry, tint: needleTint });
      put(W, g.snow, 0xffffff, x, Y, z, { sx: r * s, sy: h * s, sz: r * s, ry, tint: snowTint });
      d(); d(); // (where the dollops of snow used to go: drawn still, so what comes after keeps its looks)
    });
  } else if (kind === 'palm') {
    const dir = rng() * Math.PI * 2, lean = (0.9 + rng() * 0.6) * s, h = 3.6 * s;
    const top = new THREE.Vector3(x + Math.cos(dir) * lean, y + h, z + Math.sin(dir) * lean);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + h * 0.6, z), top);
    const low = W.quality === 'low';
    // the trunk: stacked lengths, each flaring to a lip where an old frond fell away, swelling at the foot
    W.B.own(palmTrunk(curve, 0.19 * s, low ? 6 : 9, low ? 6 : 8), T.trunk, null, 'solid', footTint(0.78, 1.06));
    const lc = leaf(), n = low ? 8 : 13;
    // where the fronds spring from: a knob of old frond bases
    const tg = curve.getTangent(0.999);
    putQ(W, GEO.softTaper(low ? 6 : 8, 1.5), shade(T.trunk, 0.82), top.clone().addScaledVector(tg, -0.12 * s), Q.setFromUnitVectors(UP, tg), new THREE.Vector3(0.11 * s, 0.3 * s, 0.11 * s), 'solid', footTint(0.8, 1.1));
    for (let i = 0; i < 6; i++) {
      E.set(0, (i / 6) * Math.PI * 2 + rng() * 0.3, 0.05 - rng() * 0.25, 'YZX');
      putQ(W, frondGeo(n), i % 2 ? lc : C1.set(lc).offsetHSL(0, 0, -0.04).getHex(), top, Q.setFromEuler(E), V.set(s, s, s), 'solid', footTint(0.86, 1.06));
    }
    // younger fronds standing up between them
    for (let i = 0; i < 4; i++) {
      E.set(0, (i / 4) * Math.PI * 2 + 0.5 + d() * 0.4, 0.55 + d() * 0.3, 'YZX');
      putQ(W, frondGeo(n), C1.set(lc).offsetHSL(-0.01, 0.02, 0.06).getHex(), top, Q.setFromEuler(E), V.set(s * 0.7, s * 0.7, s * 0.7), 'solid', footTint(0.9, 1.08));
    }
    // a bunch of coconuts under the fronds
    for (let i = 0; i < 3; i++) put(W, low ? GEO.bead() : GEO.ball(1), 0x6b4a36, top.x + Math.cos(i * 2.1) * 0.17 * s, top.y - 0.2 * s, top.z + Math.sin(i * 2.1) * 0.17 * s, { sx: 0.15 * s, sy: 0.14 * s, sz: 0.15 * s, tint: leafTint(1.2) });
  } else {
    // crystal cluster: pointed shards leaning out of a nest of stones
    const n = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const c = T.leaves[Math.floor(rng() * T.leaves.length)];
      const h = (1.2 + rng() * 1.6) * s;
      const a = rng() * Math.PI * 2, r = i === 0 ? 0 : 0.35 * s;
      put(W, GEO.shard(), c, x + Math.cos(a) * r, y - 0.05, z + Math.sin(a) * r, { sx: 0.3 * s, sy: h * 1.02, sz: 0.3 * s, rx: (rng() - 0.5) * 0.5, ry: rng() * 3, rz: (rng() - 0.5) * 0.5, kind: 'glow', tint: footTint(0.72, 1.18) });
    }
    for (let k = 0; k < 4; k++) {
      const ra = k * 1.6 + d(), rr = (0.42 + d() * 0.2) * s;
      put(W, GEO.rock(), shade(T.rock, 0.9), x + Math.cos(ra) * rr, y + 0.07 * s, z + Math.sin(ra) * rr, { sx: 0.2 * s, sy: 0.13 * s, sz: 0.17 * s, ry: d() * 6 });
    }
  }
  W.box(x - 0.3 * s, y, z - 0.3 * s, x + 0.3 * s, y + 3.5 * s, z + 0.3 * s, { sound: 'wood' });
  W.obstacles.push({ x, z, r: 0.5 });
  W.skirts.push({ x, z, y, r: 0.5 * s });
}

// ---------- rocks ----------
// a stone's body: darker towards its foot; in the sandy worlds what faces the sky is bleached by the sun
const stoneTint = (bleach = null, foot = 0.8) => {
  const bc = bleach == null ? null : new THREE.Color(bleach);
  return (p, n, c, box) => {
    const k = (p.y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y);
    c.multiplyScalar(foot + (1 - foot) * Math.min(1, k * 1.5));
    if (bc && n.y > 0.45) c.lerp(bc, Math.min(1, (n.y - 0.45) / 0.3));
  };
};
export function rock(W, x, z, s, y = W.floorAt(x, z) ?? 0, shape = W.T.rockShape, collide = true) {
  const { T, rng } = W, d = W.drng, low = W.quality === 'low';
  if (shape === 'ice') {
    // a cluster of ice crystals, each face a shade of its own and pale towards the point, in a drift of snow
    for (let i = 0; i < 3; i++) {
      const h = (1 + rng() * 1.2) * s * 1.6;
      put(W, GEO.crystal(i), T.rock, x + (rng() - 0.5) * s, y - 0.04, z + (rng() - 0.5) * s, { sx: s * 0.36, sy: h * 0.7, sz: s * 0.36, rx: (rng() - 0.5) * 0.4, ry: rng() * 3, rz: (rng() - 0.5) * 0.4, tint: footTint(0.8, 1.12) });
    }
    put(W, low ? GEO.mound() : GEO.softLump(Math.floor(s * 10), 1, 0.6), 0xffffff, x, y - 0.03, z, { sx: s * 0.95, sy: s * 0.24, sz: s * 0.85, ry: d() * 3, tint: snowTint });
  } else if (shape === 'coral') {
    const cc = [0xff9eb8, 0xff7a6b, 0xffb86b, 0xc98bff][Math.floor(rng() * 4)], tipC = mix(cc, 0xffffff, 0.25);
    // branching coral: smooth stems that fork, each ending in a round knob, darker towards the foot
    const stem = low ? GEO.taper(6, 0.7) : GEO.softTaper(8, 0.7), knob = low ? GEO.blob() : GEO.ball(1);
    for (let i = 0; i < 4; i++) {
      const h = (0.6 + rng() * 0.9) * s * 1.5;
      const px = x + (rng() - 0.5) * s, pz = z + (rng() - 0.5) * s, rx = (rng() - 0.5) * 0.7, rz = (rng() - 0.5) * 0.7;
      put(W, stem, cc, px, y + h / 2, pz, { sx: s * 0.22, sy: h, sz: s * 0.22, rx, rz, tint: footTint(0.72, 1.08) });
      // (the stem turns about its middle, so its top is half its length from there)
      const tip = V.set(0, h / 2, 0).applyEuler(E.set(rx, 0, rz)).add(new THREE.Vector3(px, y + h / 2, pz));
      put(W, knob, tipC, tip.x, tip.y, tip.z, { sx: s * 0.2, sy: s * 0.2, sz: s * 0.2, tint: leafTint(1) });
      // a branch forking off two thirds of the way up, with a smaller knob of its own
      const fa = d() * 6.283, fl = h * 0.45, frx = Math.sin(fa) * 0.7 + rx, frz = -Math.cos(fa) * 0.7 + rz;
      const fx = px + Math.cos(fa) * fl * 0.3, fy = y + h * 0.62, fz = pz + Math.sin(fa) * fl * 0.3;
      put(W, stem, cc, fx, fy, fz, { sx: s * 0.14, sy: fl, sz: s * 0.14, rx: frx, rz: frz, tint: footTint(0.86, 1.06) });
      const ft = V.set(0, fl / 2, 0).applyEuler(E.set(frx, 0, frz));
      put(W, knob, tipC, fx + ft.x, fy + ft.y, fz + ft.z, { sx: s * 0.13, sy: s * 0.13, sz: s * 0.13, tint: leafTint(1) });
    }
  } else {
    // a boulder of a dozen big faces with rounded edges, a couple of smaller stones against it; moss or snow lies
    // on its top with a hem that dips between a few points; in the sandy worlds the sun bleaches what faces up
    const cap = capOf(T), sand = T.step === 'sand', bev = low ? 0 : 0.13;
    const rx = rng(), ry = rng() * 6, rz = rng(), k = Math.floor((rx * 3 + rz * 5) * 4) % 4;
    const at = { sx: s * 1.0, sy: s * 0.92, sz: s * 0.9, rx: (rx - 0.5) * 0.14, ry, rz: (rz - 0.5) * 0.14 };
    put(W, GEO.stone(k, bev), T.rock, x, y + s * 0.42, z, { ...at, tint: stoneTint(sand ? cap.color : null) });
    if (!sand) {
      const snow = T.step === 'snow';
      put(W, GEO.stoneCap(k, bev, -0.5, snow ? 0.08 : 0.03, snow ? 0.2 : 0.5, snow ? 5 : 9), cap.color, x, y + s * 0.42, z, { ...at, tint: snow ? snowTint : leafTint(0.8) });
    }
    const n = s > 0.45 ? 2 : 1, a0 = d() * 6.283, tint = capTint(cap.color, cap.from + 0.1);
    for (let j = 0; j < n; j++) {
      const a = a0 + j * (2 + d()), ss = s * (0.3 + d() * 0.22), rr = s * (0.95 + d() * 0.25);
      put(W, GEO.stone(k + 1 + j, bev, null), shade(T.rock, 0.93 + d() * 0.1), x + Math.cos(a) * rr, y + ss * 0.3, z + Math.sin(a) * rr, { sx: ss * 1.15, sy: ss * 0.75, sz: ss, rx: d(), ry: d() * 6, rz: d(), tint });
    }
    W.skirts.push({ x, z, y, r: s * 1.15 });
  }
  W.obstacles.push({ x, z, r: s + 0.3 });
  if (collide && s > 0.55) W.box(x - s, y, z - s, x + s, y + s * 0.9, z + s);
}

// ---------- towers ----------
// a tower of layered rock with a cap; `steps` smaller ones (each 1.05 lower) stand against one side so it can be
// climbed. The body is laid in strata, each band with its corners rounded and its top edge rolled, a shade of its
// own and darker at its foot, the lower ones standing out a little further (as a mesa's do); the cap (grass, sand,
// snow, moss) is a thick slab rolled over at its edge, spilling down the sides in rounded tongues; loose stones at
// its feet. Its colliders are as they always were, and the decoration source is drawn as it always was; the strata
// and the tongues come from a seeded source of the tower's own
export function tower(W, x, z, w, d, h, base, ox, oz, steps, { body, cap, step = body, lines = null, sound = 'stone' }) {
  const r = W.drng, low = W.quality === 'low', seg = low ? 2 : 3;
  const e = seeded(((Math.round(x * 23) * 7919) ^ (Math.round(z * 29) * 131)) + 4421);
  const part = (bx, bz, bw, bd, bh, color, isTop) => {
    // the strata, from the cap down
    const H = bh - 0.22, nb = Math.max(1, Math.round(H / 0.62)), hs = [];
    for (let j = 0; j < nb; j++) hs.push(0.8 + e() * 0.4);
    const sum = hs.reduce((u, v) => u + v, 0);
    let yy = base + H;
    for (let j = 0; j < nb; j++) {
      const hb = H * hs[j] / sum, o = j === 0 ? 0 : Math.min(0.075, 0.028 * j + e() * 0.02), c = lines && j % 2 ? mix(color, lines, 0.3) : shade(color, (j % 2 ? 0.94 : 1) * (0.97 + e() * 0.06));
      yy -= hb;
      put(W, GEO.slab(bw + 2 * o, hb + 0.04, bd + 2 * o, 0.13, 0.06, 0.03, seg), c, bx, yy, bz, { tint: footTint(0.84, 1.04) });
    }
    put(W, GEO.slab(bw + 0.16, 0.25, bd + 0.16, 0.17, 0.1, 0.02, seg), cap, bx, base + bh - 0.25, bz, { tint: capTint(shade(cap, 1.07), 0.55, 0.84) });
    // the cap spills over the edge here and there, in rounded tongues down the side
    for (let k = 0; k < 6; k++) {
      const side = Math.floor(r() * 4), t = (r() - 0.5) * 0.7, dw = 0.28 + r() * 0.4, dh = 0.14 + r() * 0.24;
      if (low) continue;
      const alongX = side < 2, sg = side % 2 ? 1 : -1, span = alongX ? bw : bd, ww = Math.min(dw * 1.2, span - 0.4), tt = Math.max(-(span / 2 - 0.2 - ww / 2), Math.min(span / 2 - 0.2 - ww / 2, t * span));
      const n2 = ww > 0.45 ? 3 : 2, ls = []; for (let j = 0; j < n2; j++) ls.push(dh * (0.6 + e() * 0.8) + 0.06);
      const off = (alongX ? bd : bw) / 2 + 0.014, nx = alongX ? 0 : sg, nz = alongX ? sg : 0, ux = alongX ? 1 : 0, uz = alongX ? 0 : 1;
      const place = (f, v) => [ux * (f - 0.5) * ww + nx * off, -v, uz * (f - 0.5) * ww + nz * off];
      own(W, mossTongues(place, () => [nx, 0, nz], ls, { m: 8, base: 0.04 }), cap, bx + ux * tt, base + bh - 0.2, bz + uz * tt, { tint: footTint(0.86, 1.02) });
    }
    // in the snow worlds icicles hang from its edge
    if (W.T.step === 'snow' && bh > 1.2) for (let k = 0; k < 7; k++) {
      const side = Math.floor(r() * 4), t = (r() - 0.5) * 0.9, il = 0.18 + r() * 0.34, alongX = side < 2, sg = side % 2 ? 1 : -1;
      put(W, GEO.cone(5), 0xdff4ff, alongX ? bx + t * bw : bx + sg * (bw / 2 + 0.05), base + bh - 0.2 - il / 2, alongX ? bz + sg * (bd / 2 + 0.05) : bz + t * bd, { sx: 0.05, sy: il, sz: 0.05, rx: Math.PI });
    }
    W.box(bx - bw / 2 - 0.08, base, bz - bd / 2 - 0.08, bx + bw / 2 + 0.08, base + bh, bz + bd / 2 + 0.08, { top: isTop, sound });
  };
  part(x, z, w, d, h, body, true);
  const sx = x + ox * (w / 2 + 0.7), sz = z + oz * (d / 2 + 0.7), px = -oz, pz = ox;
  if (steps >= 1) part(sx, sz, 1.4, 1.4, h - 1.05, step, false);
  if (steps >= 2) part(sx + px * 1.6, sz + pz * 1.6, 1.4, 1.4, h - 2.1, step, false);
  // loose stones at its feet, on the sides away from the steps
  for (let k = 0; k < 3; k++) {
    const a = r() * 6.283, ex = Math.cos(a), ez = Math.sin(a);
    if (ex * ox + ez * oz > 0.2) continue;
    const rx = x + ex * (w / 2 + 0.25) * 1.25, rz = z + ez * (d / 2 + 0.25) * 1.25, ss = 0.14 + r() * 0.16;
    put(W, GEO.rock(), shade(body, 0.9), rx, base + ss * 0.3, rz, { sx: ss * 1.2, sy: ss * 0.7, sz: ss, ry: r() * 6 });
  }
}

// ---------- houses ----------
// a little house: walls on a stone footing, a gable roof along its width with eaves and rows of tiles, a framed door
// with a step, two windows with frames and shutters facing `ry`, a window in each side wall; chimney: its colour
// box: [half size, height] of a square collider (else the walls' own footprint); clear: how far loose blocks keep off;
// lit: the windows glow; icicles: they hang from the eaves; smoke: it rises from the chimney
export function house(W, x, z, ry, { w = 2.8, d = 2.4, h = 2.0, roofH = 1.0, wall, roof, door = 0x7a4e32, glass = 0x7ec8f0, trim = null, chimney = null, shutters = null, footing = 0xb9b0a0,
  box = null, clear = null, lit = false, icicles = false, smoke = false, y = W.floorAt(x, z) ?? 0 }) {
  const fwd = [Math.sin(ry), Math.cos(ry)], side = [Math.cos(ry), -Math.sin(ry)];
  // local (across, up, out) → the world
  const at = (a, up, o) => [x + side[0] * a + fwd[0] * o, y + up, z + side[1] * a + fwd[1] * o];
  const frame = trim ?? shade(wall, 0.72), woodwork = shade(door ?? wall, 0.8), low = W.quality === 'low';
  // small parts: bevelled, or plain boxes on phones
  const bit = low ? (c, px, py, pz, sx, sy, sz, { ry: r = 0, tint = null } = {}) => put(W, GEO.box(), c, px, py, pz, { sx, sy, sz, ry: r, tint }) : (c, px, py, pz, sx, sy, sz, o) => block(W, c, px, py, pz, sx, sy, sz, o);
  block(W, footing, x, y + 0.11, z, w + 0.14, 0.22, d + 0.14, { b: 0.04, ry });
  block(W, wall, x, y + h / 2, z, w, h, d, { b: 0.04, ry, tint: footTint(0.9, 1.03) });
  // corner posts
  for (const sa of [-1, 1]) for (const so of [-1, 1]) bit(frame, ...at(sa * (w / 2 - 0.02), h / 2 + 0.1, so * (d / 2 - 0.02)), 0.14, h - 0.2, 0.14, { b: 0.035, ry });
  // the gables, in the walls' colour: the wall's outline up to the roof's underside (a pentagon), flush with the walls
  const hw = d / 2 + 0.34, rise = roofH * 1.5, eave = h - 0.05, slope = Math.atan2(rise, hw), run = Math.hypot(rise, hw), dark = shade(roof, 0.82);
  const gable = new THREE.Shape(), knee = rise * (1 - (d / 2) / hw);
  gable.moveTo(-d / 2, 0); gable.lineTo(d / 2, 0); gable.lineTo(d / 2, knee); gable.lineTo(0, rise); gable.lineTo(-d / 2, knee); gable.closePath();
  const gg = new THREE.ExtrudeGeometry(gable, { depth: w + 0.01, bevelEnabled: false }).translate(0, 0, -(w + 0.01) / 2);
  own(W, gg, wall, x, y + eave - 0.01, z, { ry: ry + Math.PI / 2 });
  // a round window high in each gable
  for (const sa of [-1, 1]) {
    const up = eave + rise * 0.4, ga = sa * (w / 2 + 0.005), f = [side[0] * sa, side[1] * sa];
    const p = at(ga, up, 0);
    putL(W, GEO.cyl(low ? 8 : 14), frame, p[0] + f[0] * 0.02, p[1], p[2] + f[1] * 0.02, { sx: 0.24, sy: 0.06, sz: 0.24, ry: ry + sa * Math.PI / 2, rx: Math.PI / 2 });
    putL(W, GEO.cyl(low ? 8 : 14), glass, p[0] + f[0] * 0.045, p[1], p[2] + f[1] * 0.045, { sx: 0.17, sy: 0.02, sz: 0.17, ry: ry + sa * Math.PI / 2, rx: Math.PI / 2, kind: lit ? 'glow' : 'solid' });
    bit(frame, p[0] + f[0] * 0.06, p[1], p[2] + f[1] * 0.06, 0.05, 0.34, 0.03, { b: 0.01, ry: ry + sa * Math.PI / 2 });
  }
  // roof: each slope four courses of thick tiles, each course laid a touch shallower than the roof so its lower edge
  // lifts and steps over the course below (as shingles lie), and every other course's joints halfway along, each tile
  // a shade of its own (from a seeded source of the house's own); under the eaves and gables they overhang the walls
  // all round. Phones: two courses of whole boards. A snowed-in roof (with icicles) is one thick smooth blanket of
  // snow on each slope.
  const N = icicles ? 1 : low ? 2 : 4, th = icicles ? 0.16 : 0.09, step = icicles ? 0 : 0.05, RW = w + 0.5;
  const tr = seeded(((Math.round(x * 31) * 977) ^ (Math.round(z * 29) * 131)) + 7);
  const nt = low || icicles ? 1 : Math.max(3, Math.round(RW / 0.6)), tw = RW / nt, lift = (th / 2 + step / 2) * run / hw;
  for (const so of [-1, 1]) {
    for (let k = 0; k < N; k++) {
      const t0 = k / N, t1 = Math.min(1.04, (k + 1) / N + (N > 1 ? 0.07 : 0)), tc = (t0 + t1) / 2, L = run * (t1 - t0), off = th / 2 + step / 2 - 0.01;
      const o = so * (hw * tc + (rise / run) * off), up = eave + rise * (1 - tc) + (hw / run) * off, tilt = so * (slope - Math.atan2(step, L));
      // (the tiles of a course, its ends cut to fit where the joints are staggered)
      const stag = k % 2 && nt > 1, edges = [-RW / 2];
      for (let j = 1; j < nt + (stag ? 1 : 0); j++) edges.push(-RW / 2 + (j - (stag ? 0.5 : 0)) * tw);
      edges.push(RW / 2);
      for (let j = 0; j < edges.length - 1; j++) {
        const a0 = edges[j], a1 = edges[j + 1], sh = (k % 2 ? 0.9 : 1) * (nt > 1 ? 0.93 + tr() * 0.12 : 1), c = at((a0 + a1) / 2, up, o);
        block(W, shade(roof, sh), c[0], c[1], c[2], a1 - a0, th, L, { b: icicles ? 0.06 : 0.028, ry, rx: tilt, tint: footTint(0.88, 1.05) });
      }
    }
    // bargeboards along the gable edges
    for (const sa of [-1, 1]) block(W, frame, ...at(sa * (w / 2 + 0.27), eave + rise * 0.5 + lift, so * hw * 0.5), 0.08, 0.2, run + 0.06, { b: 0.025, ry, rx: so * slope });
  }
  // a round ridge capping the top
  putL(W, GEO.cyl(low ? 8 : 12), dark, ...at(0, eave + rise + th * run / hw - 0.03, 0), { sx: 0.11, sy: w + 0.6, sz: 0.11, ry, rz: Math.PI / 2 });
  // door (door: null leaves the wall plain, for a caller's own): frame, a leaf of three boards, knob, a little hood
  // on brackets over it, a stone step
  const out = d / 2 + 0.01;
  if (door !== null) {
    bit(frame, ...at(0, 0.68, out), 0.9, 1.36, 0.07, { b: 0.025, ry });
    for (const t of [-1, 0, 1]) bit(t ? door : shade(door, 0.93), ...at(t * 0.234, 0.64, out + 0.03), 0.232, 1.24, 0.06, { b: 0.015, ry, tint: footTint(0.88, 1.04) });
    put(W, GEO.ico(), 0xffd23f, ...at(0.24, 0.64, out + 0.09), { sx: 0.045, sy: 0.045, sz: 0.045 });
    if (!low) {
      putL(W, GEO.box(), roof, ...at(0, 1.56, out + 0.2), { sx: 1.12, sy: 0.07, sz: 0.44, ry, rx: 0.32 });
      for (const t of [-0.46, 0.46]) putL(W, GEO.box(), frame, ...at(t, 1.42, out + 0.12), { sx: 0.06, sy: 0.06, sz: 0.3, ry, rx: -0.7 });
    }
    block(W, footing, ...at(0, 0.06, out + 0.28), 1.0, 0.12, 0.46, { b: 0.03, ry });
  }
  // windows: frame, pane (lighter towards its top, as the sky shows in it) with a cross, sill, shutters (front), and
  // one in each side wall
  const pane = (p, n, c, box) => c.multiplyScalar(0.86 + 0.28 * (p.y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y));
  const win = (a, up, o, turn) => {
    const r2 = ry + turn, f = turn ? [side[0] * Math.sign(a), side[1] * Math.sign(a)] : fwd;
    const p = at(a, up, o);
    bit(frame, p[0], p[1], p[2], 0.68, 0.68, 0.08, { b: 0.025, ry: r2 });
    put(W, GEO.box(), glass, p[0] + f[0] * 0.03, p[1], p[2] + f[1] * 0.03, { sx: 0.5, sy: 0.5, sz: 0.05, ry: r2, kind: lit ? 'glow' : 'solid', tint: lit ? null : pane });
    bit(frame, p[0] + f[0] * 0.06, p[1], p[2] + f[1] * 0.06, 0.06, 0.5, 0.025, { b: 0.01, ry: r2 });
    bit(frame, p[0] + f[0] * 0.06, p[1], p[2] + f[1] * 0.06, 0.5, 0.06, 0.025, { b: 0.01, ry: r2 });
    bit(frame, p[0] + f[0] * 0.07, p[1] - 0.37, p[2] + f[1] * 0.07, 0.8, 0.08, 0.17, { b: 0.025, ry: r2 });
  };
  for (const sa of [-1, 1]) {
    const a = sa * w * 0.3;
    win(a, 1.2, out, 0);
    if (shutters) for (const e of [-1, 1]) {
      bit(shutters, ...at(a + e * 0.44, 1.2, out + 0.03), 0.2, 0.62, 0.045, { b: 0.015, ry, tint: footTint(0.9, 1.04) });
      if (!low) for (const up of [1.02, 1.38]) block(W, shade(shutters, 0.85), ...at(a + e * 0.44, up, out + 0.06), 0.2, 0.05, 0.02, { b: 0.008, ry });
    }
    win(sa * (w / 2 + 0.01), 1.2, 0, Math.PI / 2);
  }
  if (trim) block(W, trim, x, y + h - 0.06, z, w + 0.08, 0.12, d + 0.08, { b: 0.03, ry });
  if (chimney) {
    const p = at(-w * 0.28, h + roofH * 0.55, -d * 0.2);
    block(W, chimney, p[0], p[1], p[2], 0.42, 1.1, 0.42, { b: 0.04, ry, tint: footTint(0.88, 1.02) });
    block(W, shade(chimney, 0.8), p[0], p[1] + 0.58, p[2], 0.54, 0.12, 0.54, { b: 0.03, ry });
    // a band of darker brick under the cap, and a clay pot on it
    bit(shade(chimney, 0.9), p[0], p[1] + 0.38, p[2], 0.46, 0.08, 0.46, { b: 0.02, ry });
    put(W, GEO.taper(low ? 8 : 12, 0.8), 0xc0704f, p[0], p[1] + 0.72, p[2], { sx: 0.12, sy: 0.18, sz: 0.12, tint: footTint(0.85, 1.05) });
    if (smoke) chimneySmoke(W, p[0], p[1] + 0.7, p[2]);
  }
  if (icicles) {
    const r = W.drng;
    for (const so of [-1, 1]) {
      // a lip of snow along the eave, icicles of uneven length under it
      putL(W, GEO.box(), roof, ...at(0, eave + 0.03, so * (hw - 0.06)), { sx: w + 0.6, sy: 0.17, sz: 0.3, ry, rx: so * slope });
      for (let t = -w / 2 - 0.15; t < w / 2 + 0.2; t += 0.26) {
        const il = 0.12 + r() * 0.3;
        if (r() < 0.25) continue;
        put(W, GEO.cone(5), 0xdff4ff, ...at(t + (r() - 0.5) * 0.1, eave - 0.12 - il / 2, so * (hw - 0.02)), { sx: 0.045, sy: il, sz: 0.045, rx: Math.PI });
      }
    }
  }
  const turned = Math.abs(Math.sin(ry)) > 0.5, ex = box ? box[0] : (turned ? d : w) / 2 + 0.05, ez = box ? box[0] : (turned ? w : d) / 2 + 0.05;
  W.box(x - ex, y, z - ez, x + ex, y + (box ? box[1] : h + roofH), z + ez, { sound: 'wood' });
  W.obstacles.push({ x, z, r: clear ?? Math.max(w, d) * 0.8 });
  W.skirts.push({ x, z, y, r: Math.max(w, d) * 0.62 });
  return { at, fwd, side };
}

// ---------- fences ----------
// Cached fence parts, each one shape in shades of its own (they multiply the colour it is put in):
// a post, 1 wide and 1 tall standing on its foot: an eight-sided shaft (a square with its corners cut, the cut faces a
// shade lighter) narrowing a touch to its head, and a cap; 'rail': a low pyramid cap; 'picket': a collar standing
// out round its head under a pyramid finial
const _fence = {};
const fencePost = kind => _fence[kind] || (_fence[kind] = (() => {
  const pos = [], col = [];
  // a square of half-size h at height y with its corners cut back by 0.3 h: the eight corners in turn
  const ring = (y, h) => { const c = h * 0.3, q = [[h, -h + c], [h, h - c], [h - c, h], [-h + c, h], [-h, h - c], [-h, -h + c], [-h + c, -h], [h - c, -h]]; return q.map(([x, z]) => [x, y, z]); };
  const quad = (A, B, C, D, sh) => { pos.push(...A, ...B, ...C, ...A, ...C, ...D); for (let k = 0; k < 6; k++) col.push(sh, sh, sh); };
  const tri = (A, B, C, sh) => { pos.push(...A, ...B, ...C); for (let k = 0; k < 3; k++) col.push(sh, sh, sh); };
  // a band of eight faces from ring a (below) to ring b (above), the cut corners lighter
  const band = (ra, rb, lit = 1.08) => { for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; quad(ra[i], ra[j], rb[j], rb[i], i % 2 ? lit : 1); } };
  const cap = (r, apex, sh) => { for (let i = 0; i < 8; i++) tri(r[i], r[(i + 1) % 8], apex, sh * (i % 2 ? 1.05 : 1)); };
  if (kind === 'rail') {
    const r0 = ring(0, 0.5), r1 = ring(0.88, 0.45);
    band(r0, r1);
    cap(r1, [0, 1, 0], 1.12);
  } else {
    const r0 = ring(0, 0.5), r1 = ring(0.8, 0.48), c0 = ring(0.8, 0.62), c1 = ring(0.88, 0.62), t0 = ring(0.88, 0.5);
    band(r0, r1);
    // the collar: its underside, its sides, its top round the finial
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; quad(r1[i], r1[j], c0[j], c0[i], 0.85); }
    band(c0, c1, 1.1);
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; quad(c1[i], c1[j], t0[j], t0[i], 1.08); }
    cap(t0, [0, 1, 0], 1.1);
  }
  // (built facing in: turn every triangle round so it faces out)
  for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) [pos[i + 3 + k], pos[i + 6 + k]] = [pos[i + 6 + k], pos[i + 3 + k]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.userData.shared = true;
  return g;
})());
// a split rail along z, 1 long and 1 across: a six-sided log (smooth sides, rounder than a plank) with its sawn ends
// lighter, as end grain is
const fenceRail = () => _fence.rail6 || (_fence.rail6 = (() => {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1).rotateX(Math.PI / 2).toNonIndexed();
  const n = g.attributes.normal, col = [];
  for (let i = 0; i < n.count; i++) { const end = Math.abs(n.getZ(i)) > 0.9; col.push(end ? 1.3 : 1, end ? 1.24 : 1, end ? 1.12 : 1); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.userData.shared = true;
  return g;
})());
// a straight fence from a to b with a collider: chamfered posts with a pointed cap, two split rails (plain boards on
// phones) that sag and tilt a little, nailed across the posts' face with their ends standing just past them
export function fence(W, ax, az, bx, bz, color = 0xc08a5c, { post = 0x8a5a3c, y = 0 } = {}) {
  const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.1)), r = W.drng;
  for (let k = 0; k <= n; k++) {
    const px = ax + (bx - ax) * k / n, pz = az + (bz - az) * k / n, h = 0.8 + (r() - 0.5) * 0.08;
    put(W, fencePost('rail'), post, px, y, pz, { sx: 0.15, sy: h + 0.1, sz: 0.15, ry, tint: footTint(0.8, 1.04) });
  }
  for (let k = 0; k < n; k++) {
    const x0 = ax + (bx - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n;
    // (nailed across the posts' face, on the side to the right of a → b)
    const fx = Math.cos(ry) * 0.1, fz = -Math.sin(ry) * 0.1;
    for (const ry0 of [0.35, 0.65]) putL(W, W.quality === 'low' ? GEO.box() : fenceRail(), (k + (ry0 > 0.5 ? 1 : 0)) % 2 ? color : shade(color, 0.93), (x0 + x1) / 2 + fx, y + ry0 + (r() - 0.5) * 0.03, (z0 + z1) / 2 + fz, { sx: 0.075, sy: 0.11, sz: L / n + 0.12, ry, rx: (r() - 0.5) * 0.05 });
  }
  W.box(Math.min(ax, bx) - 0.08, y, Math.min(az, bz) - 0.08, Math.max(ax, bx) + 0.08, y + 0.85, Math.max(az, bz) + 0.08, { sound: 'wood' });
}

// ---------- masonry ----------
// stone in the sun: a shade darker at its foot, and what faces the sky warmer and lighter
const WARM = new THREE.Color(0xf4dcbc);
export const sunTint = (lo = 0.9, hi = 1.03, k = 0.3) => (p, n, c, box) => {
  c.multiplyScalar(lo + (hi - lo) * (p.y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y));
  if (n.y > 0.2) c.lerp(WARM, k * (n.y - 0.2) / 0.8);
};
// a round column of stone drums on a square plinth (ruins, gates): a torus round its foot, the drums tapering a
// little going up and meeting in soft grooves, each a shade apart and a touch out of true; whole: under a flared
// capital and a square slab; otherwise it ends in a drum with its rim bitten away, a cushion of moss on it. moss:
// what grows on it (over the plinth's top, in tongues hanging from the top and creeping up from the foot). The
// decoration source is drawn as it always was; shades, cushions and the tongues' spread come from a seeded source
// of the column's own
export function column(W, x, z, w, h, { stone, dark = shade(stone, 0.84), moss = null, whole = true, base = 0, plinth = 0.3, courses = 0.66 } = {}) {
  const r = W.drng, top = base + h, low = W.quality === 'low', seg = low ? 10 : 16;
  const e = seeded(((Math.round(x * 31) * 7919) ^ (Math.round(z * 37) * 131)) + 577);
  stone = mix(stone, 0xcdb898, 0.24); dark = mix(dark, 0xa48e74, 0.18);
  block(W, dark, x, base + plinth / 2 - 0.03, z, w + 0.3, plinth, w + 0.3, { b: 0.06, tint: moss ? capTint(mix(dark, moss, 0.75), 0.7, 0.86) : footTint(0.86, 1.02) });
  put(W, GEO.colBase(seg), stone, x, base + plinth - 0.04, z, { sx: w, sy: 0.17, sz: w, tint: sunTint(0.88, 1.04) });
  const y0 = base + plinth - 0.06, span = top - y0 - (whole ? 0.22 : 0), n = Math.max(1, Math.round(span / courses)), ch = span / n;
  const taper = k => w * (1 - 0.07 * k / n);
  for (let k = 0; k < n; k++) {
    const last = k === n - 1 && !whole, jx = (r() - 0.5) * 0.03, jz = (r() - 0.5) * 0.03, rot = (r() - 0.5) * (last ? 0.3 : 0.05), ww = taper(k + 0.5);
    put(W, last ? GEO.drumWorn(Math.floor(e() * 4), seg) : GEO.drum(seg), shade(stone, (k % 2 ? 1 : 0.95) * (0.97 + e() * 0.06)), x + jx, y0 + ch * (k + 0.5), z + jz,
      { sx: ww, sy: ch + 0.004, sz: ww, ry: rot + e() * 6.283, tint: sunTint(0.9, 1.03) });
  }
  if (whole) {
    put(W, GEO.colFlare(seg), stone, x, top - 0.25, z, { sx: taper(n), sy: 0.12, sz: taper(n), tint: sunTint(0.92, 1.04) });
    block(W, dark, x, top - 0.07, z, w + 0.26, 0.15, w + 0.26, { b: 0.05, tint: moss ? capTint(moss, 0.6, 0.95) : sunTint() });
  } else if (moss && !low) {
    // a cushion of moss on the broken top, spilling over its rim on one side
    const a = e() * 6.283;
    put(W, GEO.softLump(Math.floor(e() * 4), 1), moss, x + Math.cos(a) * w * 0.36, top - 0.01, z + Math.sin(a) * w * 0.36, { sx: w * 0.2, sy: 0.07, sz: w * 0.24, ry: -a, tint: sunTint(0.85, 1.05, 0.12) });
  }
  if (moss) {
    // moss in tongues: hanging from the top and creeping up from the foot, by turns, each sheet of three, as long as
    // the shaft has room for
    const yLo = base + plinth + 0.1, yHi = top - (whole ? 0.25 : 0.02), room = yHi - yLo - 0.1;
    for (let k = 0; k < 4; k++) {
      const side = Math.floor(r() * 4), t0 = (r() - 0.5) * 0.5 * w, up = k % 2 === 0, ls = [];
      for (let j = 0; j < 3; j++) { const mh = 0.16 + r() * 0.42; r(); ls.push(Math.min(room * (up ? 0.45 : 0.6), mh * (up ? 0.9 : 1.35))); }
      if (room < 0.25) continue;
      const a0 = [-Math.PI / 2, Math.PI / 2, Math.PI, 0][side] + t0 / w + (e() - 0.5) * 0.3, R = (up ? taper(0) : taper(n)) * 0.5 * 1.06, span = 0.66 / R;
      const place = (f, v) => { const a = a0 + (f - 0.5) * span; return [Math.cos(a) * R, up ? v : -v, Math.sin(a) * R]; };
      own(W, mossTongues(place, f => [Math.cos(a0 + (f - 0.5) * span), 0, Math.sin(a0 + (f - 0.5) * span)], ls, { m: low ? 6 : 12, base: up ? 0.09 : 0.07 }),
        moss, x, up ? yLo : yHi, z, { tint: up ? footTint(0.84, 1.06) : footTint(0.84, 1.1) });
    }
  }
}
// a beam of big dressed stones laid end to end from a to b (a lintel), its top at y + h / 2, the middle one a
// keystone standing proud; moss lies on it in cushions, hanging over its face in tongues. The decoration source is
// drawn as it always was; shapes, shades and the tongues come from a seeded source of the lintel's own
export function lintel(W, ax, az, bx, bz, y, h, d, { stone, dark = shade(stone, 0.86), moss = null } = {}) {
  const r = W.drng, L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az) - Math.PI / 2, n = Math.max(2, Math.round(L / 1.6));
  const e = seeded(((Math.round(ax * 29) * 7919) ^ (Math.round(bz * 41) * 131)) + 389), low = W.quality === 'low';
  const ux = (bx - ax) / L, uz = (bz - az) / L, nx = Math.sin(ry), nz = Math.cos(ry);
  stone = mix(stone, 0xcdb898, 0.24); dark = mix(dark, 0xa48e74, 0.18);
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, key = n % 2 === 1 && k === (n - 1) / 2;
    putL(W, GEO.ashlar(Math.floor(e() * 4)), shade(key ? dark : k % 2 ? stone : shade(stone, 0.95), 0.97 + e() * 0.06), ax + (bx - ax) * t, y + (key ? 0.04 : 0) + (r() - 0.5) * 0.02, az + (bz - az) * t,
      { sx: L / n + 0.004, sy: h + (key ? 0.1 : 0), sz: d + (key ? 0.08 : 0), ry, tint: moss ? capTint(moss, 0.75, 0.95) : sunTint() });
  }
  if (moss) for (let k = 0; k < Math.round(L / 1.4); k++) {
    const t = r(), ml = 0.5 + r() * 0.8, dd = d * (0.6 + r() * 0.35), px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
    if (!low) put(W, GEO.softLump(Math.floor(e() * 4), 1), moss, px, y + h / 2 + 0.03, pz, { sx: ml / 2, sy: 0.07, sz: dd / 2, ry, tint: sunTint(0.85, 1.05, 0.12) });
    // tongues hanging over its face, on one side or the other
    const sg = r() < 0.6 ? (r() < 0.5 ? -1 : 1) : (e() < 0.5 ? -1 : 1), o = d / 2 + 0.02, wl = ml * 0.7, ls = [0, 1, 2].map(() => 0.14 + e() * 0.26);
    const place = (f, v) => [(f - 0.5) * wl * ux + sg * o * nx, h / 2 + 0.03 - v, (f - 0.5) * wl * uz + sg * o * nz];
    own(W, mossTongues(place, () => [sg * nx, 0, sg * nz], ls, { m: low ? 6 : 12 }), moss, px, y, pz, { tint: footTint(0.82, 1.06) });
  }
}

// ---------- garden and farm ----------
const _picket = {};
// one fence picket: a slat with a pointed top whose shoulders curve in to the point (a gothic picket; on phones a
// plain point), 1 tall, standing on its foot
const picketGeo = (low = false) => _picket[low] || (_picket[low] = (() => {
  const w = 0.5, t = 0.5, pos = [];
  const pts = low ? [[-w, 0], [w, 0], [w, 0.78], [0, 1], [-w, 0.78]] : [[-w, 0], [w, 0], [w, 0.72], [w * 0.62, 0.89], [0, 1], [-w * 0.62, 0.89], [-w, 0.72]];
  for (const sz of [-1, 1]) for (let i = 1; i < pts.length - 1; i++) {
    const tri = [pts[0], pts[i], pts[i + 1]];
    if (sz < 0) tri.reverse();
    for (const p of tri) pos.push(p[0], p[1], sz * t);
  }
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    pos.push(a[0], a[1], t, a[0], a[1], -t, b[0], b[1], -t, a[0], a[1], t, b[0], b[1], -t, b[0], b[1], t);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.userData.shared = true;
  return g;
})());
// a picket fence from a to b with a collider: chamfered posts with a collar and a finial, two bevelled rails, gothic
// pickets between, a touch darker at their feet
export function picketFence(W, ax, az, bx, bz, { color = 0xf8efdc, post = 0xf3e6cf, y = 0, h = 0.8 } = {}) {
  const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az) - Math.PI / 2, n = Math.max(1, Math.round(L / 1.15)), r = W.drng;
  const ux = (bx - ax) / L, uz = (bz - az) / L, low = W.quality === 'low'; // (phones: plainer posts and rails)
  for (let k = 0; k <= n; k++) {
    const px = ax + (bx - ax) * k / n, pz = az + (bz - az) * k / n;
    put(W, fencePost(low ? 'rail' : 'picket'), post, px, y, pz, { sx: 0.15, sy: h + 0.16, sz: 0.15, ry, tint: footTint(0.86, 1.03) });
  }
  for (const ry0 of [0.24, 0.58]) {
    if (low) put(W, GEO.box(), shade(color, 0.92), (ax + bx) / 2, y + ry0 * h / 0.8, (az + bz) / 2, { sx: L, sy: 0.065, sz: 0.05, ry });
    else block(W, shade(color, 0.92), (ax + bx) / 2, y + ry0 * h / 0.8, (az + bz) / 2, L, 0.065, 0.05, { b: 0.015, ry });
  }
  const m = Math.max(2, Math.round(L / 0.29));
  for (let k = 0; k < m; k++) {
    const t = (k + 0.5) / m, px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
    // (not where a post stands)
    if (Math.abs(((t * n + 0.5) % 1) - 0.5) * (L / n) < 0.13) continue;
    put(W, picketGeo(low), k % 3 ? color : shade(color, 0.95), px - uz * 0.035, y + 0.04, pz + ux * 0.035, { sx: 0.19, sy: (h - 0.1) * (0.96 + r() * 0.08), sz: 0.04, ry, tint: footTint(0.84, 1.03) });
  }
  W.box(Math.min(ax, bx) - 0.07, y, Math.min(az, bz) - 0.07, Math.max(ax, bx) + 0.07, y + h, Math.max(az, bz) + 0.07, { sound: 'wood' });
}

// a round bale of hay lying along x (alongX) or z, resting on y: smooth, its shoulders rolled over onto its ends,
// where the straw shows the spiral it was rolled in; two bands of twine round it, and loose straw at its foot in
// little heaps and straws. It is something to stand on.
export function bale(W, x, y, z, r, L, alongX = true, { straw = 0xf2cf6b, dark = 0xe0b752, loose = true } = {}) {
  const d = W.drng, turn = { rz: alongX ? Math.PI / 2 : 0, rx: alongX ? 0 : Math.PI / 2 }, low = W.quality === 'low', seg = low ? 10 : 16;
  const ax = alongX ? 1 : 0, az = alongX ? 0 : 1;
  put(W, GEO.bale(seg), straw, x, y + r, z, { sx: r, sy: L, sz: r, ...turn, tint: footTint(0.82, 1.06) });
  put(W, GEO.baleSpiral(low ? 20 : 32), shade(dark, 0.9), x, y + r, z, { sx: r, sy: L, sz: r, ...turn });
  for (const s of [-1, 1]) put(W, GEO.baleBand(seg), 0xa8743a, x + ax * s * L * 0.27, y + r, z + az * s * L * 0.27, { sx: r, sy: 0.055, sz: r, ...turn, tint: footTint(0.8, 1.08) });
  if (loose) for (let k = 0; k < 5; k++) {
    const t = (d() - 0.5) * L, o = (d() < 0.5 ? -1 : 1) * (r * 0.9 + d() * 0.25), px = x + ax * t + az * o, pz = z + az * t + ax * o, sl = 0.3 + d() * 0.25, ry = d() * 3;
    put(W, GEO.box(), k % 2 ? straw : dark, px, y + 0.02, pz, { sx: sl, sy: 0.025, sz: 0.035, ry, kind: 'fx' });
    // every other one on a little drift of it, and a straw across it
    if (!low && k % 2 === 0) {
      const hx = px, hz = pz;
      put(W, GEO.softLump(k % 4, 0), mix(straw, 0xfff2c4, 0.25), hx, y + 0.005, hz, { sx: 0.2, sy: 0.045, sz: 0.15, ry: ry + 1, kind: 'fx' });
      put(W, GEO.box(), shade(straw, 1.04), hx, y + 0.045, hz, { sx: sl * 0.8, sy: 0.022, sz: 0.032, ry: ry + 1.3, kind: 'fx' });
    }
  }
  W.box(x - (alongX ? L / 2 : r), y, z - (alongX ? r : L / 2), x + (alongX ? L / 2 : r), y + r * 2, z + (alongX ? r : L / 2), { top: true, sound: 'grass' });
}

// a bush: a leafy mound with clusters of leaves bulging all over its top, smooth and round and all one shape (see
// Lumps), each cluster its own shade, lighter where they face the sky, darker underneath and in the folds between
// them, a few lumps round its foot and two small ones tucked in low so it sits down in the grass (flowers or berries
// are the caller's)
export function bush(W, x, y, z, s, color, ry = 0) {
  const d = W.drng, low = W.quality === 'low', tone = k => C1.set(color).offsetHSL(0, 0, k).getHex();
  const t = seeded(((W.seed | 0) * 7919) ^ (Math.round(x * 97) * 131) ^ Math.round(z * 89) ^ 0x5bd1);
  const L = new Lumps(1), C = new THREE.Vector3(x, y + s * 0.55, z);
  const lump = (k, c, sx, sy, sz, turn, col, detail) => { M.compose(c, Q.setFromEuler(E.set(0, turn, 0)), V.set(sx, sy, sz)); L.add(k, M, col, detail); };
  lump(0, C, s * 1.2, s * 0.88, s, ry, color, low ? 1 : 2);
  const n = 2 + (d() < 0.5 ? 1 : 0), a0 = d() * 6.283;
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * 6.283 + (d() - 0.5), ss = s * (0.5 + d() * 0.2);
    lump(k + 1, new THREE.Vector3(x + Math.cos(a) * s * 0.75, y + ss * 0.6, z + Math.sin(a) * s * 0.75), ss * 1.15, ss, ss, d() * 6, tone((k % 2 ? 1 : -1) * 0.035), 1);
  }
  // clusters of leaves bulging out of its shoulders and crown, every other one a shade lighter
  const m = low ? 2 : 5, b0 = t() * 6.283;
  for (let k = 0; k < m; k++) {
    const a = b0 + (k / m) * 6.283 + (t() - 0.5) * 0.6, r = s * (0.5 + t() * 0.08);
    lump(k + 3, new THREE.Vector3(x + Math.cos(a) * s * 0.58, C.y + s * (0.4 + t() * 0.14), z + Math.sin(a) * s * 0.5), r * 1.1, r * 0.85, r, t() * 6, tone(k % 2 ? 0.045 : 0.01), 1);
  }
  lump(2, new THREE.Vector3(x + (t() - 0.5) * s * 0.25, C.y + s * 0.72, z + (t() - 0.5) * s * 0.25), s * 0.56, s * 0.44, s * 0.52, t() * 6, tone(0.06), 1);
  // two small ones low down between the others, a shade darker
  for (let k = 0; k < 2; k++) {
    const a = a0 + ((k + 0.5) / n) * 6.283 + (t() - 0.5) * 0.4, ss = s * (0.32 + t() * 0.08);
    lump(k + 2, new THREE.Vector3(x + Math.cos(a) * s * 0.95, y + ss * 0.35, z + Math.sin(a) * s * 0.95), ss * 1.2, ss * 0.8, ss, t() * 6, tone(-0.05), 1);
  }
  W.B.own(L.geometry(0.24), 0xffffff, null, 'solid', crownTint(C, s * 1.2));
  W.skirts.push({ x, z, y, r: s * 1.25 });
}

// ---------- the shore ----------
// stones in the shallows along an island's shore, in twos and threes, wet and dark at the waterline
export function shoreRocks(W, coast) {
  const d = W.drng, T = W.T, n = Math.round(W.bound * 0.9), dry = mix(T.rock, 0xffffff, 0.12);
  for (let i = 0, k = 0; i < n * 8 && k < n; i++) {
    const a = d() * 6.283, r = W.bound * (0.55 + d() * 0.6), x = Math.cos(a) * r, z = Math.sin(a) * r, sd = coast(x, z);
    if (sd < 0.3 || sd > 1.5) continue;
    k++;
    const s0 = 0.3 + d() * 0.4;
    for (let j = 0; j < 1 + Math.floor(d() * 3); j++) {
      const ss = j ? s0 * (0.4 + d() * 0.3) : s0, ja = d() * 6.283, jr = j ? s0 * (1 + d() * 0.5) : 0;
      const px = x + Math.cos(ja) * jr, pz = z + Math.sin(ja) * jr;
      if (coast(px, pz) < 0.2) continue;
      put(W, GEO.rock(), shade(T.rock, 0.86 + d() * 0.12), px, W.seaY + ss * 0.1, pz, { sx: ss * 1.3, sy: ss * 0.72, sz: ss, rx: d() * 0.6, ry: d() * 6, rz: d() * 0.6, tint: capTint(dry, 0.5, 0.7) });
    }
  }
}

// a standing stone: a block that narrows towards its top and leans a little, its edges cut
export function stoneGeo(w, h, d, { top = 0.74, b = 0.07, lean = 0, skew = 0 } = {}) {
  const g = bevelBox(w, h, d, b), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = (p.getY(i) + h / 2) / h, t = 1 + (top - 1) * k;
    p.setXYZ(i, p.getX(i) * t + lean * k * h, p.getY(i) + h / 2 - skew * p.getX(i) * k, p.getZ(i) * t);
  }
  g.computeVertexNormals();
  return g;
}

// ---------- paving and lamps ----------
// a round plaza of flagstones: rings of stones round a middle one, a shade apart, the ground showing in the joints
export function plaza(W, cx, cz, R, [c1, c2], { y = 0.012, inner = 0.9 } = {}) {
  const d = W.drng, c3 = mix(c1, c2, 0.5);
  W.B.own(new THREE.CircleGeometry(inner - 0.05, 10).rotateX(-Math.PI / 2).translate(cx, y, cz), c2, null, 'fx');
  const rings = Math.max(1, Math.round((R - inner) / 1.15)), dr = (R - inner) / rings;
  for (let k = 0; k < rings; k++) {
    const r0 = inner + k * dr, r1 = r0 + dr - 0.07, n = Math.round((2 * Math.PI * (r0 + dr / 2)) / 1.25), a0 = d() * 6.283;
    for (let i = 0; i < n; i++) {
      // (a stone missing here and there on the outer rings, where grass has taken over)
      if (k === rings - 1 && d() < 0.22) continue;
      const da = (Math.PI * 2) / n, gap = 0.07 / (r0 + dr / 2);
      W.B.own(new THREE.RingGeometry(r0, r1 - (d() < 0.3 ? 0.06 : 0), 3, 1, a0 + i * da + gap / 2, da - gap).rotateX(-Math.PI / 2).translate(cx, y, cz), [c1, c2, c3][Math.floor(d() * 3)], null, 'fx');
    }
  }
}
// a lamp post: a turned post on a flared foot, a collar part way up and another under its lantern, the lantern's
// glass framed at its corners and split by a bar on each face, glowing warm inside, brightest low down by the flame,
// under a four-sided roof with a flared eave, a ring and a ball on top (its light in `light`)
export function lampPost(W, x, z, h, light, { metal = 0x5c5c6a, y = 0 } = {}) {
  const low = W.quality === 'low', iron = mix(metal, 0x4a3c30, 0.3), dark = shade(iron, 0.82);
  put(W, GEO.lampFoot(low ? 8 : 12), dark, x, y, z, { tint: footTint(0.8, 1.05) });
  put(W, GEO.lampShaft(h, low ? 8 : 10), iron, x, y, z, { tint: footTint(0.85, 1.08) });
  block(W, dark, x, y + h + 0.025, z, 0.3, 0.05, 0.3, { b: 0.015 });
  put(W, GEO.box(), light, x, y + h + 0.21, z, { sx: 0.22, sy: 0.32, sz: 0.22, kind: 'glow', tint: footTint(1.15, 0.98) });
  for (const [ax, az] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) put(W, GEO.box(), dark, x + ax * 0.112, y + h + 0.21, z + az * 0.112, { sx: 0.036, sy: 0.34, sz: 0.036 });
  if (!low) for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(W, GEO.box(), dark, x + ax * 0.112, y + h + 0.21, z + az * 0.112, { sx: ax ? 0.014 : 0.022, sy: 0.32, sz: az ? 0.014 : 0.022 });
  block(W, dark, x, y + h + 0.385, z, 0.31, 0.04, 0.31, { b: 0.012 });
  put(W, GEO.lampRoof(), iron, x, y + h + 0.4, z, { ry: Math.PI / 4, tint: footTint(0.85, 1.1) });
  put(W, GEO.cyl(low ? 6 : 10), dark, x, y + h + 0.665, z, { sx: 0.05, sy: 0.025, sz: 0.05 });
  put(W, GEO.ball(1), iron, x, y + h + 0.72, z, { sx: 0.05, sy: 0.05, sz: 0.05 });
}

// several shapes gathered into one (vertex-coloured, each with its own colour and tint as Batch.add paints them), to
// go into the batch as a single part: a small figure stays in one tile's mesh however its parts fall
class Gather {
  constructor() { this.parts = []; }
  // as put (order 'XYZ') or putL (order 'YXZ')
  put(geo, color, x, y, z, { sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, tint = null } = {}, order = 'XYZ') {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, order)), new THREE.Vector3(sx, sy, sz));
    return this.add(geo, color, m, tint);
  }
  add(geo, color, m = null, tint = null) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    g.computeBoundingBox();
    const pa = g.attributes.position, na = g.attributes.normal, own = g.attributes.color || null, base = new THREE.Color(color), cc = new THREE.Color(), p = new THREE.Vector3(), n = new THREE.Vector3();
    const col = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) {
      cc.copy(base);
      if (own) { cc.r *= own.getX(i); cc.g *= own.getY(i); cc.b *= own.getZ(i); }
      if (tint) tint(p.fromBufferAttribute(pa, i), n.fromBufferAttribute(na, i), cc, g.boundingBox);
      col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
    }
    this.parts.push({ pos: pa.array, nor: na.array, col });
    g.dispose();
    return this;
  }
  geometry() {
    let n = 0;
    for (const q of this.parts) n += q.pos.length;
    const pos = new Float32Array(n), nor = new Float32Array(n), col = new Float32Array(n);
    let o = 0;
    for (const q of this.parts) { pos.set(q.pos, o); nor.set(q.nor, o); col.set(q.col, o); o += q.pos.length; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }
}
// wool in the sun: what faces the sky lighter and a touch warmer, what faces down only a little darker (so the fleece
// stays cream all round); cy: the height of the fleece's middle
const woolTint = cy => (p, n, c) => {
  const t = n.y * 0.7 + (p.y - cy) * 1.2;
  if (t > 0) c.offsetHSL(0.004 * t, 0.02 * t, 0.05 * Math.min(1, t));
  else c.multiplyScalar(1 + 0.12 * Math.max(-1, t));
};
// a sheep: a fleece of soft puffs (Lumps: merged into one smooth skin, darker in the folds between them, lighter on
// top), a tail of it and a tuft on its head; a dark face with a paler muzzle, floppy ears and round eyes with a glint;
// dark legs on little hooves. The decoration source is drawn as it always was (the puffs' shapes and turns)
export function sheep(W, x, z, ry, y = 0) {
  const d = W.drng, wool = 0xfff3df, face = 0x3d3236, hoof = 0x261e22, low = W.quality === 'low';
  const fx = Math.sin(ry), fz = Math.cos(ry), sx = Math.cos(ry), sz = -Math.sin(ry);
  const at = (a, up, f) => [x + sx * a + fx * f, y + up, z + sz * a + fz * f];
  const G = new Gather(), gput = (geo, color, p, o) => G.put(geo, color, ...p, o), gputL = (geo, color, p, o) => G.put(geo, color, ...p, o, 'YXZ');
  const ks = []; for (let k = 0; k < 5; k++) ks.push([1 + Math.floor(d() * 3), d() * 6]);
  const L = new Lumps(0.35), C = new THREE.Vector3(...at(0, 0.62, -0.02));
  const puff = (k, a, up, f, r, turn, sq = 0.88, detail = 1, tone = 0) => {
    M.compose(V.set(...at(a, up, f)), Q.setFromEuler(E.set(0, ry + turn, 0)), new THREE.Vector3(r, r * sq, r));
    L.add(k, M, C1.set(wool).offsetHSL(0, 0, tone).getHex(), detail);
  };
  // the body, and puffs set half into it all round its back and sides (so its outline is scalloped and its folds
  // shallow), in rings: one round its shoulders and one lower down, and two along its spine
  M.compose(V.set(...at(0, 0.58, -0.02)), Q.setFromEuler(E.set(0, ry, 0)), new THREE.Vector3(0.38, 0.3, 0.5));
  L.add(0, M, wool, low ? 1 : 2);
  let i = 0;
  for (const [el, n, r] of [[0.95, 7, 0.19], [0.3, low ? 6 : 9, 0.17]]) for (let j = 0; j < n; j++, i++) {
    const [k, t] = ks[i % 5], az = (j / n) * Math.PI * 2 + t * 0.05 + el;
    puff(k + i, Math.sin(az) * Math.cos(el) * 0.36, 0.58 + Math.sin(el) * 0.27, -0.02 + Math.cos(az) * Math.cos(el) * 0.47, r * (0.92 + (t % 1) * 0.16), t + i, 0.85, 1, ((i * 37) % 5 - 2) * 0.01);
  }
  for (const f of [0.14, -0.2]) { const [k, t] = ks[i++ % 5]; puff(k + i, 0, 0.86, f, 0.2, t, 0.8); }
  puff(3, 0, 0.64, -0.7, 0.1, 0.4); // the tail
  puff(1, 0, 0.88, 0.66, 0.12, 1.1, 0.8); // the tuft on its head
  { const fl = L.geometry(0.14); G.add(fl, 0xffffff, null, woolTint(C.y)); fl.dispose(); }
  // the face: a dark head, nose down, a paler muzzle
  gputL(GEO.softLump(2, low ? 1 : 2, 0.5), face, at(0, 0.7, 0.7), { sx: 0.16, sy: 0.18, sz: 0.23, ry, rx: 0.4 });
  gputL(GEO.softLump(1, 1, 0.5), shade(face, 1.35), at(0, 0.6, 0.86), { sx: 0.1, sy: 0.08, sz: 0.08, ry, rx: 0.4 });
  for (const e of [-1, 1]) {
    // floppy ears, hanging out and down
    gputL(GEO.softLump(e > 0 ? 0 : 3, 1, 0.5), shade(face, 1.12), at(e * 0.19, 0.76, 0.64), { sx: 0.13, sy: 0.04, sz: 0.07, ry: ry - e * 0.35, rz: -e * 0.55 });
    // round eyes, dark with a glint
    gput(GEO.ball(low ? 0 : 1), 0xfdfaf2, at(e * 0.095, 0.75, 0.82), { sx: 0.042, sy: 0.046, sz: 0.042 });
    gput(GEO.ball(low ? 0 : 1), 0x1c1418, at(e * 0.1, 0.75, 0.848), { sx: 0.03, sy: 0.034, sz: 0.024 });
    if (!low) gput(GEO.ball(0), 0xffffff, at(e * 0.092, 0.764, 0.866), { sx: 0.011, sy: 0.011, sz: 0.008 });
  }
  // dark legs on little hooves
  for (const [a, b] of [[0.22, 0.3], [-0.22, 0.3], [0.22, -0.32], [-0.22, -0.32]]) {
    gput(GEO.softTaper(8, 1.15), face, at(a, 0.2, b), { sx: 0.052, sy: 0.28, sz: 0.052, tint: footTint(0.85, 1.05) });
    gput(GEO.cyl(8), hoof, at(a, 0.04, b + 0.01), { sx: 0.062, sy: 0.08, sz: 0.066 });
  }
  W.B.own(G.geometry(), 0xffffff, null, 'solid');
  W.skirts.push({ x, z, y, r: 0.5 });
}

// ---------- snow ----------
// an igloo of snow blocks (iglooGeo: courses of pillowy blocks sinking into their joints, a round key block, an ice
// window over the tunnel, a vault of blocks for the tunnel with an arch round its mouth, dark inside up to the
// igloo's own doorway glowing warm, snow drifted against its foot), the tunnel facing `ry`, a few loose heaps of snow
// round it. R: its radius, H: its height, k: scales its details; tunnel: how far the tunnel's mouth stands out from
// the middle
export function igloo(W, x, z, ry, { R = 2, H = 1.6, y = 0, k = 1, tunnel = 2.4, snow = 0xfafcff } = {}) {
  const d = W.drng, { body, glow } = iglooGeo({ R, H, k, tunnel, low: W.quality === 'low' });
  put(W, body, snow, x, y, z, { ry });
  put(W, glow, 0xd8ae7c, x, y, z, { ry, kind: 'glow' });
  // loose heaps of snow round its foot
  for (let i = 0; i < 7; i++) {
    const a = ry + 0.7 + (i / 7) * (Math.PI * 2 - 1.4) + (d() - 0.5) * 0.3, ss = (0.5 + d() * 0.4) * k;
    put(W, GEO.ball(1), snow, x + Math.sin(a) * (R + 0.45 * k), y - ss * 0.14, z + Math.cos(a) * (R + 0.45 * k), { sx: ss * 0.7, sy: ss * 0.3, sz: ss * 0.46, ry: a, tint: snowTint });
  }
}

// a penguin (penguinGeo: one soft body with a white belly and face, eyes with a glint, beak, flippers, feet), one shape
export function penguin(W, x, y, z, ry, s = 1) {
  put(W, penguinGeo(W.quality === 'low'), 0xffffff, x, y, z, { sx: s, sy: s, sz: s, ry });
}

// smoke from a chimney: soft puffs that swell as they rise and drift with the wind, thinning out and fading away (one
// instanced mesh, as before). Each puff is a little cloud (puffGeo): a round body with a few soft lobes, warm
// grey-white, lighter on top, smooth-shaded and no ink; its rim fades to nothing (the more the surface turns away
// from the eye, the thinner it is), so it reads as a soft puff and not a pebble. A puff comes out small and nearly
// whole, grows and flattens a little as it climbs, spreading a little to one side, and fades out by the top; each is
// turned its own way. The path and pace are the ones it always had (phones: as many puffs as before, coarser)
export function chimneySmoke(W, x, y, z, color = 0xf4f1ec) {
  W.extras.push(() => {
    const low = W.quality === 'low', N = low ? 5 : 9;
    const geo = puffGeo(low).clone();
    const fade = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
    geo.setAttribute('aFade', fade);
    const im = new THREE.InstancedMesh(geo, smokeMaterial(color), N);
    im.layers.set(LAYER_FX);
    im.frustumCulled = false;
    W.group.add(im);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    W.updaters.push((dt, t) => {
      const wx = W.wind ? W.wind.x : 0, wz = W.wind ? W.wind.z : 0;
      for (let i = 0; i < N; i++) {
        const k = (t * 0.16 + i / N) % 1, s = 0.16 + 0.34 * (1 - (1 - k) * (1 - k));
        q.setFromEuler(e.set(0.3 * Math.sin(i * 2.1), i * 2.4 + k * 0.9, 0.25 * Math.cos(i * 1.3)));
        im.setMatrixAt(i, m.compose(p.set(x + k * k * (0.9 + wx * 3) + Math.sin(k * 5 + i) * 0.08 + Math.sin(i * 2.7) * 0.14 * k, y + k * 2.6, z + k * k * (0.4 + wz * 3) + Math.cos(i * 1.9) * 0.14 * k), q,
          sc.set(s * (1 + 0.15 * k), s * (0.85 - 0.15 * k), s * (1 + 0.1 * k))));
        fade.array[i] = 0.9 * Math.min(1, k / 0.06) * (1 - smooth01((k - 0.35) / 0.65));
      }
      im.instanceMatrix.needsUpdate = true;
      fade.needsUpdate = true;
    });
  });
}
const smooth01 = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };

// a smoke puff: a sphere pushed out into a few broad, soft lobes (a little flatter underneath), smooth-shaded,
// lighter on top and a warm grey underneath (as vertex colours, times the smoke's own colour); cached
const puffs = {};
function puffGeo(low) {
  if (puffs[low]) return puffs[low];
  const g = new THREE.IcosahedronGeometry(1, low ? 1 : 2), a = g.attributes.position, n = new THREE.Vector3();
  const lobes = [[0.2, 1, 0.1], [0.9, 0.35, 0.3], [-0.8, 0.4, 0.5], [0.2, 0.3, -0.95], [-0.3, -0.2, 0.9], [0.6, -0.3, -0.6]]
    .map(v => new THREE.Vector3(...v).normalize());
  const col = new Float32Array(a.count * 3), lo = new THREE.Color(0.93, 0.91, 0.87), hi = new THREE.Color(1, 1, 1), c = new THREE.Color();
  for (let i = 0; i < a.count; i++) {
    n.fromBufferAttribute(a, i).normalize();
    let r = 0.9;
    for (const L of lobes) r += 0.16 * Math.pow(Math.max(0, n.dot(L)), 4);
    a.setXYZ(i, n.x * r, n.y * r * (n.y < 0 ? 0.82 : 1), n.z * r);
    c.copy(lo).lerp(hi, Math.min(1, Math.max(0, 0.5 + 0.6 * n.y)));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return (puffs[low] = smoothNormals(g, 90));
}

// the smoke's material: smooth (Lambert) shading in its own colours, lifted so its shadowed side stays light; each
// puff's own fade (aFade) and a rim that thins to nothing make it see-through. It writes no depth (so draws no ink)
function smokeMaterial(color) {
  const mat = new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.45), vertexColors: true,
    transparent: true, depthWrite: false, fog: true });
  mat.customProgramCacheKey = () => 'vx-smoke';
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFade = aFade;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('#include <opaque_fragment>', `diffuseColor.a *= vFade * smoothstep(0.0, 0.5, abs(dot(normal, normalize(vViewPosition))));
  #include <opaque_fragment>`);
  };
  return mat;
}

// a snowman (snowmanGeo: three lumpy snowballs on a skirt of snow, a coal face and a grooved carrot, stick arms with
// twig fingers, a knitted scarf with fringed tails, an upturned bucket), one shape
export function snowman(W, x, z, ry, y = 0, s = 1) {
  put(W, snowmanGeo(W.quality === 'low'), 0xffffff, x, y, z, { sx: s, sy: s, sz: s, ry });
}

// a tree stump, squat and flared: thick, rounded roots running out over the ground, bark ridges running up it, the cut
// face showing its growth rings round a dark, cracked heart (stumpGeo); now and then a shelf or two of bracket fungus
// on its side; a cap of snow to one side of the cut face in the snow worlds, a cushion of moss elsewhere. The shapes'
// own draws come from a seeded source of the stump's own (the decoration source is drawn as before)
export function stump(W, x, z, y = 0, { r = 0.35, h = 0.5, bark = 0x8a5a3c } = {}) {
  const d = W.drng, snowy = W.T.step === 'snow', low = W.quality === 'low', G = stumpGeo(low);
  const ry = d() * 3, fa = d() * 6.283;
  d(); d();
  const e = seeded((Math.round(x * 97) * 131) ^ (Math.round(z * 89) * 7919) ^ 0x57a1);
  put(W, G.body, bark, x, y, z, { sx: r, sy: h, sz: r, ry });
  put(W, G.top, 0xffffff, x, y, z, { sx: r, sy: h, sz: r, ry });
  // bracket fungus: a broad shelf and a smaller one beside it, their flat undersides out from the bark
  if (e() < 0.65) for (let k = 0; k < (low ? 1 : 2); k++) {
    const a = fa + k * (0.42 + e() * 0.2), t = k ? 0.6 + e() * 0.12 : 0.36 + e() * 0.1, rr = G.at(a + ry, t) * r * 0.97, s = k ? 0.75 : 1;
    put(W, GEO.mound(), k ? 0xd9a05e : 0xc98a4a, x + Math.cos(a) * rr, y + t * h, z + Math.sin(a) * rr, { sx: 0.15 * s, sy: 0.06 * s, sz: 0.18 * s, ry: -a, tint: (p, n, c) => { if (n.y < -0.5) c.multiplyScalar(1.15); } });
  }
  if (snowy) {
    const a = d() * 6.283;
    put(W, snowMoundGeo(low), 0xfafcff, x + Math.cos(a) * r * 0.38, y + h - 0.005, z + Math.sin(a) * r * 0.38, { sx: r * 0.48, sy: 0.04, sz: r * 0.38, ry: a });
  } else if (e() < 0.6) {
    const a = e() * 6.283;
    put(W, GEO.lump(1), 0x6f9a3c, x + Math.cos(a) * r * 0.55, y + h, z + Math.sin(a) * r * 0.55, { sx: r * 0.32, sy: 0.07, sz: r * 0.26, ry: a, tint: (p, n, c) => c.multiplyScalar(0.85 + 0.2 * Math.max(0, n.y)) });
  }
  W.skirts.push({ x, z, y, r: r + 0.1 });
}

// ---------- boats ----------
// A boat's hull, bow towards +x, keel on y = 0: planks (strakes) running from stern to bow in alternating shades (the
// shades ride in the geometry's own colours), an inside you can look into, a rail round the top, a flat stern.
// L, B, D: length, beam, depth; hole(i, j, side): leave that plank piece out (a stove-in side); deck: close it over
export function hullGeo({ L = 5, B = 1.8, D = 0.9, stations = 12, strakes = 5, hole = null, deck = false, sheer = 0.3 } = {}) {
  const pos = [], col = [];
  const tri = (a, b, c, k) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) col.push(k, k, k); };
  const quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
  const half = t => (t > 0 ? Math.pow(Math.max(0, 1 - Math.pow(t, 2.1)), 0.55) : 0.62 + 0.38 * (1 - t * t)) * B / 2;
  const top = t => D * (1 + sheer * t * t + (t > 0.4 ? 0.5 * sheer * (t - 0.4) : 0));
  const keel = t => (t > 0.55 ? D * 0.75 * Math.pow((t - 0.55) / 0.45, 1.6) : 0);
  // the point of strake edge j (0 keel … strakes: the rail) at station i, on side sg; k < 1: the inside skin
  const P = (i, j, sg, k = 1) => {
    const t = -1 + (2 * i) / stations, s = j / strakes, a = (s * Math.PI) / 2;
    const y0 = keel(t), y1 = top(t);
    return [t * L / 2 * (k < 1 ? 0.985 : 1), y0 + (y1 - y0) * (1 - Math.cos(a)) + (k < 1 ? 0.05 * (1 - s) : 0), sg * half(t) * Math.pow(Math.sin(a), 0.75) * k];
  };
  const shades = [0.86, 1.0, 0.9, 1.04, 0.94, 1.0];
  for (const sg of [-1, 1]) for (let i = 0; i < stations; i++) for (let j = 0; j < strakes; j++) {
    if (hole?.(i, j, sg)) continue;
    const a = P(i, j, sg), b = P(i + 1, j, sg), c = P(i + 1, j + 1, sg), d = P(i, j + 1, sg), sh = shades[j % shades.length] * (i % 4 === 3 ? 0.95 : 1);
    if (sg > 0) quad(a, b, c, d, sh); else quad(a, d, c, b, sh);
    const a2 = P(i, j, sg, 0.9), b2 = P(i + 1, j, sg, 0.9), c2 = P(i + 1, j + 1, sg, 0.9), d2 = P(i, j + 1, sg, 0.9);
    if (sg > 0) quad(a2, d2, c2, b2, j % 2 ? 0.74 : 0.68); else quad(a2, b2, c2, d2, j % 2 ? 0.74 : 0.68);
  }
  // the rail, the stern board, and (deck) planks across the top
  for (const sg of [-1, 1]) for (let i = 0; i < stations; i++) {
    const a = P(i, strakes, sg), b = P(i + 1, strakes, sg), c = P(i + 1, strakes, sg, 0.9), d = P(i, strakes, sg, 0.9);
    if (sg > 0) quad(a, b, c, d, 1.1); else quad(a, d, c, b, 1.1);
  }
  for (let j = 0; j < strakes; j++) {
    quad(P(0, j, -1), P(0, j, 1), P(0, j + 1, 1), P(0, j + 1, -1), 0.8);
    quad(P(0, j, -1, 0.9), P(0, j + 1, -1, 0.9), P(0, j + 1, 1, 0.9), P(0, j, 1, 0.9), 0.6);
  }
  if (deck) for (let i = 0; i < stations; i++) {
    const a = P(i, strakes, -1, 0.9), b = P(i, strakes, 1, 0.9), c = P(i + 1, strakes, 1, 0.9), d = P(i + 1, strakes, -1, 0.9);
    for (const p of [a, b, c, d]) p[1] -= D * 0.12;
    quad(a, b, c, d, i % 2 ? 1.02 : 0.92);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.userData.frame = { half, top, keel };
  return g;
}

// a boat built at a place: M places the hull's own frame (bow +x) in the world. Returns put-ers in that frame.
function boatFrame(W, M0) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  return {
    add(geo, color, kind = 'solid', tint = null) { W.B.own(geo, color, M0, kind, tint); },
    // a shape at hull coordinates, turned (rx, ry, rz) in the hull's frame
    p(geo, color, x, y, z, { sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, kind = 'solid', tint = null } = {}) {
      m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), sc.set(sx, sy, sz)).premultiply(M0);
      W.B.add(geo, color, m, kind, tint);
    },
  };
}

// a rowing boat, clinker-built (clinkerHull): its overlapping planks each a shade apart, in `paint` with a painted
// stripe along the top in `trim`, wood inside; a rolled gunwale round the top, the keel running up into the stem;
// two thwarts and a seat in the stern, ribs inside and boards along the bottom; two oars resting in their rowlocks,
// shipped, their blades out over the stern. M0 places it. moor: a point in the world (on a post of
// radius moorR) its painter is tied to, from a ring at the bow, with a turn round the post
export function rowboat(W, M0, { L = 2.8, wood = 0xb07a50, trim = 0xfff1dc, paint = null, moor = null, moorR = 0.15 } = {}) {
  const low = W.quality === 'low', B = L * 0.42, D = L * 0.17, F = boatFrame(W, M0), iron = 0x5c5c6a, dark = shade(wood, 0.72);
  const inside = paint === null ? wood : mix(paint, 0xfff4e4, 0.3);
  const { skin, body, frame: fr } = clinkerHull({ L, B, D, stations: low ? 10 : 14, strakes: low ? 4 : 5, paint: paint ?? wood, trim, wood, inside });
  F.add(body, 0xffffff);
  F.add(skin, 0xffffff, 'fx');
  const tube = (pts, r, n, rs) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, rs, false);
  // the gunwale, rolled round the top of the planks; the keel running up into the stem
  for (const sg of [-1, 1]) {
    const pts = [];
    for (let k = 0; k <= 8; k++) { const t = -1 + (k / 8) * 1.97; pts.push(fr.P(t, 1, sg, 0.012).add(new THREE.Vector3(0, 0.004, 0))); }
    F.add(tube(pts, 0.024, low ? 10 : 18, low ? 4 : 6), shade(wood, 1.05));
  }
  const kp = [];
  for (let k = 0; k <= 6; k++) kp.push(fr.at(-1 + (k / 6) * 1.9, 0, 1).add(new THREE.Vector3(0, -0.012, 0)));
  for (const s of [0.25, 0.6, 1]) kp.push(fr.at(1, s, 1).add(new THREE.Vector3(0.012, s === 1 ? 0.07 : 0, 0)));
  F.add(tube(kp, 0.028, low ? 10 : 18, low ? 4 : 6), dark);
  // the thwarts, and a seat across the stern
  for (const [t, y, w] of [[-0.45, 0.72, 0.085], [0.1, 0.72, 0.085], [-0.84, 0.66, 0.12]]) F.p(GEO.bevel(0.12), shade(wood, 1.12), t * L / 2, D * y, 0, { sx: L * w, sy: 0.045, sz: fr.half(t) * (t < -0.8 ? 1.62 : 1.74) });
  // ribs inside, boards along the bottom (small: no ink)
  if (!low) for (const t of [-0.72, -0.58, -0.3, -0.16, 0.26, 0.42, 0.6]) for (const sg of [-1, 1]) {
    const pos = [];
    for (let k = 0; k < 4; k++) {
      const s0 = 0.06 + (k / 4) * 0.9, s1 = 0.06 + ((k + 1) / 4) * 0.9, a = fr.at(t, s0, sg, 0.87), b = fr.at(t, s1, sg, 0.87);
      const w = 0.018, q = [[a.x - w, a.y, a.z], [a.x + w, a.y, a.z], [b.x + w, b.y, b.z], [b.x - w, b.y, b.z]];
      for (const id of sg > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...q[id]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    F.add(g, dark, 'fx');
  }
  for (const z of low ? [0] : [-0.13, 0, 0.13]) F.p(GEO.box(), shade(wood, 0.96), -L * 0.12, 0.07, z, { sx: L * 0.6, sy: 0.02, sz: 0.085, kind: 'fx' });
  // the oars: each rests in a rowlock on the gunwale by the forward thwart, shipped, running aft across the boat to
  // its blade out over the stern
  for (const sg of [-1, 1]) {
    const R = fr.P(0.2, 1, sg, 0).add(new THREE.Vector3(0, 0.045, -sg * 0.02)), E = new THREE.Vector3(-L / 2 - 0.28, fr.top(-1) + 0.035, sg * 0.15);
    for (const dx of [-0.04, 0.04]) F.p(GEO.box(), iron, R.x + dx, R.y - 0.015, R.z, { sx: 0.014, sy: 0.07, sz: 0.014, kind: 'fx' });
    F.p(GEO.box(), iron, R.x, R.y - 0.045, R.z, { sx: 0.1, sy: 0.014, sz: 0.016, kind: 'fx' });
    const d = E.clone().sub(R).normalize(), H = R.clone().addScaledVector(d, -0.12), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'), shaft = E.clone().sub(H), len = shaft.length(), mid = H.clone().add(E).multiplyScalar(0.5);
    F.p(GEO.cyl(6), 0xd9c49a, mid.x, mid.y, mid.z, { sx: 0.022, sy: len, sz: 0.022, rx: e.x, ry: e.y, rz: e.z });
    F.p(GEO.cyl(6), shade(0xd9c49a, 0.8), H.x + d.x * 0.06, H.y + d.y * 0.06, H.z + d.z * 0.06, { sx: 0.026, sy: 0.12, sz: 0.026, rx: e.x, ry: e.y, rz: e.z });
    const bl = E.clone().addScaledVector(d, -0.2);
    F.p(GEO.bevel(0.25), 0xd9c49a, bl.x, bl.y + 0.005, bl.z, { sx: 0.12, sy: 0.4, sz: 0.018, rx: e.x, ry: e.y, rz: e.z });
  }
  // a ring at the stem for the painter
  const ring = fr.at(1, 1, 1).add(new THREE.Vector3(0.03, 0.02, 0));
  F.p(torusGeo(1, 0.2, 5, 12), iron, ring.x, ring.y, ring.z, { sx: 0.045, sy: 0.045, sz: 0.045, ry: Math.PI / 2, kind: 'fx' });
  if (moor) {
    // the painter: from the ring, sagging, to a turn round the post
    const inv = M0.clone().invert(), A = ring.clone(), Bp = new THREE.Vector3(...moor);
    const post = Bp.clone(), Bl = Bp.clone().applyMatrix4(inv), toB = Bl.clone().sub(A), dist = toB.length();
    const end = A.clone().add(toB.clone().multiplyScalar(1 - (moorR + 0.02) / dist)), pts = [];
    for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push(A.clone().lerp(end, u).add(new THREE.Vector3(0, -Math.sin(u * Math.PI) * (0.1 + dist * 0.08), 0))); }
    F.add(tube(pts, 0.016, low ? 8 : 14, low ? 4 : 5), 0xd9c49a);
    const turn = new THREE.TorusGeometry(moorR + 0.018, 0.02, low ? 4 : 5, low ? 10 : 16).rotateX(Math.PI / 2).translate(post.x, post.y, post.z);
    W.B.own(turn, 0xd9c49a, null, 'solid');
  }
}

// a wrecked sailing boat lying on its side: a stove-in hull with its ribs showing through the hole, deck beams, a
// broken mast with a rag of sail and a yard, a rudder, planks and a barrel lying about. M0 places the hull;
// big: a ship (a stern castle with windows, a bowsprit, a crow's nest, a ragged flag) rather than a boat.
export function shipwreck(W, M0, { L = 5.2, wood = 0x9a6b4f, dark = 0x6b4a36, sail = 0xf4efe6, big = false } = {}) {
  const B = L * (big ? 0.3 : 0.36), D = L * (big ? 0.2 : 0.17), N = big ? 16 : 12, K = big ? 6 : 5, d = W.drng, F = boatFrame(W, M0);
  // the hole: amidships on the upper side, ragged
  const h0 = Math.round(N * 0.42), hole = (i, j, sg) => sg > 0 && i >= h0 && i < h0 + (big ? 4 : 3) && j >= 1 && j < K - 1 && !(i === h0 && j === 1);
  const g = hullGeo({ L, B, D, stations: N, strakes: K, hole, deck: big, sheer: big ? 0.5 : 0.3 });
  const fr = g.userData.frame;
  F.add(g, wood, 'solid', footTint(0.84, 1.04));
  // ribs: curved frames inside, standing proud where the planks are gone; beams across the top
  for (let i = 1; i < N; i += big ? 1 : 1) {
    const t = -1 + (2 * i) / N, b = fr.half(t), y1 = fr.top(t), inHole = i >= h0 && i <= h0 + (big ? 4 : 3);
    if (!inHole && i % 2) continue;
    for (const sg of inHole ? [1] : [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const s0 = j / 3, s1 = (j + 1) / 3, a0 = s0 * Math.PI / 2, a1 = s1 * Math.PI / 2;
        const p0 = [b * Math.pow(Math.sin(a0), 0.75) * 0.9, (y1 - fr.keel(t)) * (1 - Math.cos(a0)) + fr.keel(t) + 0.04], p1 = [b * Math.pow(Math.sin(a1), 0.75) * 0.9, (y1 - fr.keel(t)) * (1 - Math.cos(a1)) + fr.keel(t) + 0.04];
        const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
        F.p(GEO.box(), dark, t * L / 2, (p0[1] + p1[1]) / 2, sg * (p0[0] + p1[0]) / 2, { sx: L * 0.016 + 0.03, sy: L * 0.014 + 0.03, sz: len + 0.03, rx: -sg * ang });
      }
    }
    if (!big && i % 4 === 0) F.p(GEO.box(), shade(wood, 1.08), t * L / 2, y1 * 0.86, 0, { sx: L * 0.03, sy: 0.05, sz: b * 1.75 });
  }
  // the keel and stem, a rudder at the stern
  F.p(GEO.box(), dark, -L * 0.06, -0.02, 0, { sx: L * 0.84, sy: 0.1 * (big ? 2 : 1), sz: 0.09 * (big ? 2 : 1) });
  F.p(GEO.box(), dark, L * 0.455, D * 0.52, 0, { sx: L * 0.035, sy: D * 1.25, sz: 0.09 * (big ? 2 : 1), rz: -0.5 });
  F.p(GEO.box(), shade(wood, 0.82), -L * 0.52, D * 0.42, 0, { sx: L * 0.05, sy: D * 0.85, sz: 0.05 * (big ? 2 : 1) });
  // the mast: snapped a little way up, the top lying across the rail with a rag of sail still on its yard
  const mx = L * 0.08, mh = L * (big ? 0.5 : 0.3), mr = L * 0.014 + 0.03;
  F.p(GEO.taper(7, 0.8), shade(wood, 1.12), mx, D * 0.4 + mh / 2, 0, { sx: mr, sy: mh, sz: mr, rz: 0.06 });
  F.p(GEO.cone(6), shade(wood, 1.2), mx - 0.03, D * 0.4 + mh + mr, 0, { sx: mr * 0.9, sy: mr * 2.4, sz: mr * 0.9, rz: 0.4 });
  const fall = L * (big ? 0.55 : 0.5);
  F.p(GEO.taper(7, 0.6), shade(wood, 1.12), mx + fall * 0.42, D * 0.95 + (big ? D * 0.3 : 0), B * 0.2 + fall * 0.22, { sx: mr * 0.85, sy: fall, sz: mr * 0.85, rx: Math.PI / 2 - 0.25, ry: -1.05 });
  const yardX = mx + fall * 0.62, yardZ = B * 0.2 + fall * 0.34, yardY = D * 1.05 + (big ? D * 0.3 : 0) + fall * 0.06;
  F.p(GEO.cyl(6), dark, yardX, yardY, yardZ, { sx: mr * 0.6, sy: L * 0.34, sz: mr * 0.6, rz: Math.PI / 2, ry: 0.5 });
  // (the sail: a ragged sheet hanging from the yard, in strips of uneven length)
  for (let k = 0; k < 6; k++) {
    const t = (k - 2.5) * L * 0.052, hl = L * (0.05 + d() * 0.2), wd = L * (0.035 + d() * 0.02);
    if (k === 3) continue; // (a strip torn away)
    F.p(GEO.box(), k % 2 ? sail : shade(sail, 0.9), yardX + Math.cos(0.5) * t, yardY - hl / 2 - 0.02, yardZ - Math.sin(0.5) * t, { sx: wd, sy: hl, sz: 0.03, ry: 0.5, rx: 0.1 * (k - 2.5), rz: (d() - 0.5) * 0.16 });
    // its ragged end
    F.p(GEO.cone(4), k % 2 ? sail : shade(sail, 0.9), yardX + Math.cos(0.5) * t, yardY - hl - 0.02 - L * 0.012, yardZ - Math.sin(0.5) * t, { sx: wd * 0.5, sy: L * 0.03, sz: 0.02, ry: 0.5, rx: Math.PI });
  }
  if (big) {
    // the stern castle: a raised cabin with a rail and windows across the back, a lantern; a bowsprit; a crow's nest
    // still on the mast's stump; a ragged flag
    const sx = -L * 0.36, sw = fr.half(-0.72) * 1.7, sy = fr.top(-0.72);
    F.p(GEO.bevel(0.05), shade(wood, 0.92), sx, sy + D * 0.2, 0, { sx: L * 0.24, sy: D * 0.62, sz: sw, tint: footTint(0.86, 1.04) });
    F.p(GEO.box(), shade(wood, 1.1), sx, sy + D * 0.52, 0, { sx: L * 0.26, sy: 0.07, sz: sw + 0.14 });
    for (const sg of [-1, 1]) for (let k = 0; k < 4; k++) F.p(GEO.box(), dark, sx - L * 0.1 + k * L * 0.065, sy + D * 0.68, sg * (sw / 2 + 0.02), { sx: 0.06, sy: D * 0.3, sz: 0.06 });
    for (const sg of [-1, 1]) F.p(GEO.box(), shade(wood, 1.1), sx, sy + D * 0.84, sg * (sw / 2 + 0.02), { sx: L * 0.25, sy: 0.06, sz: 0.08 });
    for (const zz of [-0.3, 0, 0.3]) {
      F.p(GEO.box(), 0xf2cf6b, sx - L * 0.121, sy + D * 0.22, zz * sw, { sx: 0.04, sy: D * 0.26, sz: sw * 0.2, kind: 'glow' });
      F.p(GEO.box(), dark, sx - L * 0.124, sy + D * 0.22, zz * sw, { sx: 0.03, sy: D * 0.3, sz: 0.035 });
    }
    F.p(GEO.box(), dark, sx + L * 0.121, sy + D * 0.1, 0, { sx: 0.05, sy: D * 0.42, sz: sw * 0.26 });
    F.p(GEO.taper(6, 0.5), shade(wood, 1.12), L * 0.56, fr.top(1) + D * 0.12, 0, { sx: mr * 0.8, sy: L * 0.24, sz: mr * 0.8, rz: -Math.PI / 2 + 0.3 });
    F.p(GEO.taper(8, 1.25), shade(wood, 0.9), mx + 0.02, D * 0.4 + mh * 0.82, 0, { sx: mr * 2.6, sy: mr * 2.2, sz: mr * 2.6, rz: 0.06 });
    F.p(GEO.cyl(8), dark, mx + 0.03, D * 0.4 + mh * 0.82 + mr * 1.2, 0, { sx: mr * 3.4, sy: 0.06, sz: mr * 3.4, rz: 0.06 });
    // deck fittings: a hatch, the wheel on the stern castle
    F.p(GEO.box(), dark, L * 0.24, fr.top(0.48) - D * 0.08, 0, { sx: L * 0.1, sy: 0.08, sz: B * 0.36 });
    for (let k = 0; k < 3; k++) F.p(GEO.box(), shade(wood, 0.8), L * 0.24, fr.top(0.48) - D * 0.03, (k - 1) * B * 0.11, { sx: L * 0.1, sy: 0.03, sz: 0.04 });
    F.p(GEO.cyl(5), dark, sx + L * 0.06, sy + D * 0.76, 0, { sx: 0.05, sy: D * 0.5, sz: 0.05 });
    for (let k = 0; k < 4; k++) F.p(GEO.box(), shade(wood, 1.15), sx + L * 0.065, sy + D * 0.98, 0, { sx: 0.035, sy: D * 0.46, sz: 0.035, rx: (k * Math.PI) / 4 });
    F.p(GEO.cyl(10), dark, sx + L * 0.065, sy + D * 0.98, 0, { sx: D * 0.17, sy: 0.05, sz: D * 0.17, rz: Math.PI / 2 });
  }
  return F;
}

// ---------- the beach ----------
// a starfish lying on (x, y, z): one smooth, puffy body, five arms rounding off at their tips (starfishGeo)
export function starfish(W, x, y, z, color, turn = 0, s = 1, kind = 'fx') {
  put(W, starfishGeo(W.quality === 'low'), color, x, y, z, { sx: 0.22 * s, sy: 0.045 * s, sz: 0.22 * s, ry: turn, kind });
}
// a wooden crate (s across, standing on y, turned ry): a frame of bevelled battens along its twelve edges and planks
// between them on its sides and top, each its own shade, with dark joints; a brace across two sides, a rope handle on
// the other two, nail heads on the frame. One piece; the planks, nails and ropes shade as the sides they lie on, so
// only the frame and braces draw ink
export function crate(W, x, y, z, s, ry, wood = 0xb07a50) {
  const low = W.quality === 'low', h = s / 2, bw = s * 0.125, gap = s * 0.026, pl = (s - 2 * bw - 2 * gap) / 3;
  const r = seeded(1 + Math.floor(Math.abs(x * 73.13 + z * 37.71) * 10)), g = new Gather();
  const bar = (w, hh, d) => (low ? new THREE.BoxGeometry(w, hh, d) : bevelBox(w, hh, d, s * 0.025)); // (phones: square battens)
  const bat = () => shade(wood, 0.8 + r() * 0.08), nail = 0x4a3a30, rope = 0xc49a62, side = (a, u, w) => [Math.cos(a) * u + Math.sin(a) * w, -Math.sin(a) * u + Math.cos(a) * w];
  // the dark inside, seen in the joints
  g.put(GEO.box(), shade(wood, 0.32), 0, h, 0, { sx: s - 0.08, sy: s - 0.08, sz: s - 0.08 });
  // the frame: corner posts, and a batten along each side's top and bottom between them
  for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.put(bar(bw, s, bw), bat(), cx * (h - bw / 2), h, cz * (h - bw / 2));
  for (let k = 0; k < 4; k++) for (const v of [bw / 2, s - bw / 2]) {
    const a = (k * Math.PI) / 2, [px, pz] = side(a, 0, h - bw / 2);
    g.put(bar(s - 2 * bw, bw, bw), bat(), px, v, pz, { ry: a }, 'YXZ');
  }
  // planks across each side (under the frame at their ends), and across the top
  for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) {
    const a = (k * Math.PI) / 2, [px, pz] = side(a, 0, h - 0.04);
    g.put(GEO.flatBox('z'), shade(wood, 0.93 + r() * 0.15), px, bw + pl / 2 + i * (pl + gap), pz, { sx: s - 2 * bw + 0.04, sy: pl, sz: 0.03, ry: a }, 'YXZ');
  }
  for (let i = 0; i < 3; i++) g.put(GEO.flatBox('y'), shade(wood, 0.98 + r() * 0.14), 0, s - 0.04, -h + bw + pl / 2 + i * (pl + gap), { sx: s - 2 * bw + 0.04, sy: 0.03, sz: pl });
  // a brace corner to corner across two sides (its ends under the frame), nailed where it crosses the planks
  for (const k of [0, 2]) {
    const a = (k * Math.PI) / 2, t = r() < 0.5 ? 1 : -1, [px, pz] = side(a, 0, h - 0.0175);
    g.put(bevelBox(Math.SQRT2 * (s - 2 * bw) + 0.04, bw * 0.85, 0.019, 0.008), shade(wood, 0.88), px, h, pz, { ry: a, rz: (t * Math.PI) / 4 }, 'YXZ');
    if (!low) for (let i = 0; i < 3; i++) { const v = bw + pl / 2 + i * (pl + gap), [nx, nz] = side(a, t * (v - h), h - 0.005); g.put(GEO.decal(), nail, nx, v, nz, { sx: 0.026, sy: 0.026, ry: a }, 'YXZ'); }
  }
  // a rope handle on each of the other two, through two holes, its loop hanging a little out from the side
  for (const k of [1, 3]) {
    const a = (k * Math.PI) / 2, v = s * 0.64, [px, pz] = side(a, 0, h - 0.03);
    g.put(GEO.ropeLoop(low), rope, px, v, pz, { sx: s * 0.13, sy: s * 0.13, sz: s * 0.13, ry: a, rx: -0.25, rz: Math.PI }, 'YXZ');
    for (const u of [-1, 1]) { const [kx, kz] = side(a, u * s * 0.13, h - 0.022); g.put(GEO.dot(), 0x3a2a20, kx, v, kz, { sx: s * 0.034, sy: s * 0.034, ry: a }, 'YXZ'); }
  }
  // nail heads on the corner posts where the planks meet them, and on the top battens at the top planks' ends
  if (!low) {
    for (let k = 0; k < 4; k++) for (const u of [-1, 1]) for (let i = 0; i < 3; i++) {
      const a = (k * Math.PI) / 2, [nx, nz] = side(a, u * (h - bw / 2), h + 0.003);
      g.put(GEO.decal(), nail, nx, bw + pl / 2 + i * (pl + gap), nz, { sx: 0.026, sy: 0.026, ry: a }, 'YXZ');
    }
    for (const u of [-1, 1]) for (let i = 0; i < 3; i++) g.put(GEO.decal(), nail, u * (h - bw / 2), s + 0.003, -h + bw + pl / 2 + i * (pl + gap), { sx: 0.026, sy: 0.026, rx: -Math.PI / 2 });
  }
  own(W, g.geometry(), 0xffffff, x, y, z, { ry, tint: footTint(0.86, 1.04) });
}
// a barrel (r: about its radius, its belly a little wider and its ends a little narrower; h tall, standing on y): staves bulging to the middle, each its own
// shade, three iron hoops standing proud of them, and a lid set in below the staves' ends, its planks' joints and a
// bung painted on it (they shade as the lid, so draw no ink). One piece, turned its own way
export function barrel(W, x, y, z, r = 0.38, h = 0.9, wood = 0x9a6b4f) {
  const low = W.quality === 'low', n = low ? 10 : 14, S = r * 2.1, iron = 0x54463d, ry = (((x * 12.99 + z * 78.23) % 6.283) + 6.283) % 6.283;
  const g = new Gather(), lid = 0.385 * S, top = h * 0.968; // (lid: the chime's inside, GEO.barrelChime)
  g.put(GEO.barrel(n), wood, 0, 0, 0, { sx: S, sy: h, sz: S, tint: footTint(0.84, 1.04) });
  g.put(GEO.barrelChime(n * 2), shade(wood, 0.96), 0, 0, 0, { sx: S, sy: h, sz: S });
  for (const t of [0.13, 0.5, 0.87]) g.put(GEO.barrelHoop(t, 0.075, 0.03, low ? n : n * 2), iron, 0, 0, 0, { sx: S, sy: h, sz: S });
  g.put(GEO.dot(n * 2), shade(wood, 1.08), 0, top, 0, { sx: lid + 0.005 * S, sy: lid + 0.005 * S, rx: -Math.PI / 2 });
  for (const d of [-1, 1]) { const o = (d * lid) / 3; g.put(GEO.decal(), shade(wood, 0.5), 0, top + 0.002, o, { sx: 2 * Math.sqrt(lid * lid - o * o) - 0.01, sy: 0.014, rx: -Math.PI / 2 }); }
  g.put(GEO.dot(), shade(wood, 0.66), lid * 0.5, top + 0.003, 0, { sx: 0.035, sy: 0.035, rx: -Math.PI / 2 });
  own(W, g.geometry(), 0xffffff, x, y, z, { ry });
}
// a giant clam, its hinge towards `ry`: two fluted shells (one lying, one tilted open), a pearl on a soft tongue
export function clam(W, x, y, z, ry, { shell = 0xff9eb8, lip = 0xffc2d4 } = {}) {
  const fx = Math.sin(ry), fz = Math.cos(ry);
  put(W, GEO.dome(), shell, x, y, z, { sx: 1.0, sy: 0.32, sz: 0.85, ry, tint: footTint(0.86, 1.06) });
  putL(W, GEO.dome(), lip, x - fx * 0.6, y + 0.18, z - fz * 0.6, { sx: 1.0, sy: 0.32, sz: 0.85, ry, rx: -1.0, tint: footTint(0.9, 1.08) });
  // flutes: ridges fanning out from the hinge over both shells, a scalloped lip
  for (let k = -3; k <= 3; k++) {
    const a = ry + k * 0.3, rx = Math.sin(a), rz = Math.cos(a);
    putL(W, GEO.taper(5, 0.4), shade(shell, 0.9), x - fx * 0.5 + rx * 0.62, y + 0.2, z - fz * 0.5 + rz * 0.62, { sx: 0.07, sy: 1.0, sz: 0.05, ry: a, rx: Math.PI / 2 - 0.2 });
    put(W, GEO.blob(), lip, x - fx * 0.42 + rx * 1.22, y + 0.06, z - fz * 0.42 + rz * 1.22, { sx: 0.13, sy: 0.07, sz: 0.13 });
  }
  put(W, GEO.dome(), 0xffe0ea, x, y + 0.14, z, { sx: 0.62, sy: 0.14, sz: 0.52, ry });
  put(W, GEO.blob(), 0xfff8ec, x, y + 0.33, z, { sx: 0.2, sy: 0.2, sz: 0.2, kind: 'glow' });
}
// a little crab: a shell, two eyes on stalks, claws up, legs out to the sides
export function crab(W, x, y, z, ry, s = 1, color = 0xe8553b) {
  const fx = Math.sin(ry), fz = Math.cos(ry), sx = Math.cos(ry), sz = -Math.sin(ry);
  put(W, GEO.blob(), color, x, y + 0.07 * s, z, { sx: 0.13 * s, sy: 0.07 * s, sz: 0.1 * s, ry });
  for (const e of [-1, 1]) {
    put(W, GEO.cyl(4), color, x + sx * e * 0.05 * s + fx * 0.07 * s, y + 0.15 * s, z + sz * e * 0.05 * s + fz * 0.07 * s, { sx: 0.012 * s, sy: 0.07 * s, sz: 0.012 * s });
    put(W, GEO.ico(), 0x2a1f3d, x + sx * e * 0.05 * s + fx * 0.07 * s, y + 0.19 * s, z + sz * e * 0.05 * s + fz * 0.07 * s, { sx: 0.022 * s, sy: 0.022 * s, sz: 0.022 * s });
    put(W, GEO.blob(), shade(color, 1.1), x + sx * e * 0.17 * s + fx * 0.09 * s, y + 0.12 * s, z + sz * e * 0.17 * s + fz * 0.09 * s, { sx: 0.05 * s, sy: 0.04 * s, sz: 0.035 * s });
    for (let k = 0; k < 3; k++) putL(W, GEO.box(), shade(color, 0.85), x + sx * e * 0.16 * s + fx * (k - 1.2) * 0.05 * s, y + 0.04 * s, z + sz * e * 0.16 * s + fz * (k - 1.2) * 0.05 * s, { sx: 0.11 * s, sy: 0.018 * s, sz: 0.018 * s, ry, rz: -e * 0.5 });
  }
}
// a beach parasol: a canopy of eight panels in two colours, bellied and sagging a little between the ribs, a
// scalloped valance in the other colour (parasolGeo), on a white pole with a runner and stretchers under it, the ribs'
// tips showing at the rim, a round finial; a little sand heaped round the pole's foot
export function parasol(W, x, y, z, [c0, c1], turn = 0) {
  const low = W.quality === 'low', pole = 0xf5f0e8, sand = W.T.grass, [even, odd] = parasolGeo(low);
  put(W, GEO.cyl(8), pole, x, y + 1.1, z, { sx: 0.045, sy: 2.2, sz: 0.045 });
  put(W, low ? GEO.mound() : snowMoundGeo(), sand, x, y - 0.01, z, { sx: 0.3, sy: 0.1, sz: 0.27, ry: turn });
  put(W, even, c0, x, y + 2.0, z, { sx: 1.42, sy: 0.52, sz: 1.42, ry: turn });
  put(W, odd, c1, x, y + 2.0, z, { sx: 1.42, sy: 0.52, sz: 1.42, ry: turn });
  put(W, GEO.blob(), c1, x, y + 2.57, z, { sx: 0.075, sy: 0.085, sz: 0.075 });
  put(W, GEO.cyl(8), pole, x, y + 1.66, z, { sx: 0.075, sy: 0.08, sz: 0.075 });
  // the ribs under the seams, their tips at the rim; stretchers from the runner up to each rib
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * 6.283 - turn, ca = Math.cos(a), sa = Math.sin(a);
    putL(W, GEO.box(), pole, x + ca * 0.72, y + 2.22, z + sa * 0.72, { sx: 1.42, sy: 0.022, sz: 0.022, ry: -a, rz: -0.33 });
    if (!low) {
      put(W, GEO.ico(), pole, x + ca * 1.43, y + 1.99, z + sa * 1.43, { sx: 0.03, sy: 0.03, sz: 0.03 });
      putL(W, GEO.box(), pole, x + ca * 0.36, y + 1.92, z + sa * 0.36, { sx: 0.78, sy: 0.016, sz: 0.016, ry: -a, rz: 0.62 });
    }
  }
}
// a sandcastle on a soft heap of sand in a ring of wet sand: a keep with crenels, a door and two shells pressed into
// its front, four bucket-moulded towers at its corners (the bucket's rings round them, crenels on top), a taller
// tower on the keep with a pennant, a toy spade stuck in the sand beside it (phones: plainer towers, no rings, no
// crenels on the keep, no shells)
export function sandcastle(W, x, y, z, s = 1, sand = 0xf0d08a) {
  const dark = shade(sand, 0.86), low = W.quality === 'low', ft = footTint(0.86, 1.04);
  put(W, GEO.cyl(20), dark, x, y + 0.01, z, { sx: 0.64 * s, sy: 0.02, sz: 0.64 * s, kind: 'fx' });
  put(W, low ? GEO.mound() : snowMoundGeo(true), sand, x, y - 0.01, z, { sx: 0.52 * s, sy: 0.08 * s, sz: 0.52 * s, tint: ft });
  block(W, sand, x, y + 0.17 * s, z, 0.46 * s, 0.26 * s, 0.46 * s, { b: 0.05 * s, tint: ft });
  // crenels along the keep's top, between the towers
  if (!low) for (const e of [-1, 1]) for (const f of [-1, 1]) {
    put(W, GEO.box(), sand, x + e * 0.1 * s, y + 0.33 * s, z + f * 0.205 * s, { sx: 0.08 * s, sy: 0.07 * s, sz: 0.05 * s });
    put(W, GEO.box(), sand, x + f * 0.205 * s, y + 0.33 * s, z + e * 0.1 * s, { sx: 0.05 * s, sy: 0.07 * s, sz: 0.08 * s });
  }
  // the door, and two shells pressed into the wall
  put(W, GEO.cyl(10), shade(sand, 0.55), x, y + 0.14 * s, z + 0.232 * s, { sx: 0.055 * s, sy: 0.01, sz: 0.055 * s, rx: Math.PI / 2 });
  put(W, GEO.box(), shade(sand, 0.55), x, y + 0.09 * s, z + 0.232 * s, { sx: 0.11 * s, sy: 0.1 * s, sz: 0.01 });
  if (!low) for (const e of [-1, 1]) put(W, GEO.mound(), e > 0 ? 0xffc2d4 : 0xfff1dc, x + e * 0.14 * s, y + 0.2 * s, z + 0.228 * s, { sx: 0.035 * s, sy: 0.018 * s, sz: 0.03 * s, rx: Math.PI / 2 });
  // the towers, moulded in a bucket: a little narrower at the top, its rings round them, crenels on top
  const tower = (tx, tz, r, h, y0) => {
    put(W, GEO.taper(low ? 8 : 12, 0.84), sand, tx, y0 + h / 2, tz, { sx: r, sy: h, sz: r, tint: ft });
    if (!low) for (const t of [0.3, 0.62]) put(W, GEO.cyl(12), dark, tx, y0 + h * t, tz, { sx: r * (1.02 - t * 0.16), sy: 0.012 * s, sz: r * (1.02 - t * 0.16) });
    const n = low ? 3 : 4;
    for (let k = 0; k < n; k++) { const a = (k / n) * 6.283; putL(W, GEO.box(), sand, tx + Math.cos(a) * r * 0.66, y0 + h + 0.025 * s, tz + Math.sin(a) * r * 0.66, { sx: r * 0.42, sy: 0.05 * s, sz: r * 0.3, ry: -a }); }
  };
  for (const [ax, az] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) tower(x + ax * 0.26 * s, z + az * 0.26 * s, 0.11 * s, 0.4 * s, y);
  tower(x, z, 0.14 * s, 0.2 * s, y + 0.3 * s);
  put(W, GEO.cyl(4), 0x8a5a3c, x, y + 0.66 * s, z, { sx: 0.01 * s, sy: 0.3 * s, sz: 0.01 * s });
  putL(W, GEO.cone(4), 0xff6b6b, x + 0.07 * s, y + 0.76 * s, z, { sx: 0.045 * s, sy: 0.14 * s, sz: 0.008 * s, rz: -Math.PI / 2 });
  // a toy spade stuck in the sand
  putL(W, GEO.cyl(6), 0x4cc9f0, x + 0.46 * s, y + 0.2 * s, z + 0.12 * s, { sx: 0.018 * s, sy: 0.34 * s, sz: 0.018 * s, ry: 0.5, rz: 0.35 });
  putL(W, GEO.bevel(0.2), 0xffd23f, x + 0.52 * s, y + 0.06 * s, z + 0.12 * s, { sx: 0.12 * s, sy: 0.14 * s, sz: 0.025 * s, ry: 0.5 + Math.PI / 2, rx: 0.35 });
}

// ---------- the Moon ----------
// a little moon buggy: a rounded white tub with panel seams (roverPodGeo) on six chunky wheels with staggered treads
// and spoked hubs (roverWheelGeo), hung on rocker arms; a glass bubble of a cab at the front, a yellow bumper and two
// headlights; a solar deck behind, a little dish and a stubby aerial with a red light, and a mast with a camera head
// that looks about with two round lenses. Gathered into one part of the batch, and its lights into one of the glow
// (no collider: park it where nothing else goes)
export function rover(W, x, z, ry, y = 0, s = 1) {
  const low = W.quality === 'low', white = 0xf2f4fa, steel = 0xa9a5ba, iron = 0x8f8aa3, dark = 0x2a2438;
  const G = new Gather(), L = new Gather();
  // (a place on the rover: a to its right, up, f forwards; and a part put there, turned with it, sized by s)
  const frame = (r0) => { const fx = Math.sin(r0), fz = Math.cos(r0), sx = Math.cos(r0), sz = -Math.sin(r0); return (a, up, f) => new THREE.Vector3(x + sx * a * s + fx * f * s, y + up * s, z + sz * a * s + fz * f * s); };
  const at = frame(ry);
  const add = (g, geo, color, p, { sx = 1, sy = 1, sz = 1, rx = 0, turn = 0, rz = 0, tint = null } = {}) =>
    g.put(geo, color, p.x, p.y, p.z, { sx: sx * s, sy: sy * s, sz: sz * s, rx, ry: ry + turn, rz, tint }, 'YXZ');
  const rod = (g, p, q, r, color, n = low ? 5 : 6) => {
    const d = q.clone().sub(p), l = d.length();
    g.add(GEO.cyl(n), color, new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(l)), new THREE.Vector3(r * s, l, r * s)));
  };
  // the tub, a bumper across its nose and a darker one behind; two headlights in its nose
  add(G, roverPodGeo(0.6, 1.0, 0.27, 0.13, low), white, at(0, 0.22, 0));
  add(G, GEO.cyl(8), 0xffd23f, at(0, 0.3, 0.53), { sx: 0.034, sy: 0.5, sz: 0.034, rz: Math.PI / 2 });
  if (!low) add(G, GEO.cyl(8), iron, at(0, 0.29, -0.52), { sx: 0.03, sy: 0.42, sz: 0.03, rz: Math.PI / 2 });
  for (const e of [-1, 1]) {
    add(G, GEO.bead(), 0xffd23f, at(e * 0.25, 0.3, 0.53), { sx: 0.042, sy: 0.042, sz: 0.042 });
    add(G, GEO.cyl(8), 0x5a5670, at(e * 0.17, 0.39, 0.5), { sx: 0.056, sy: 0.03, sz: 0.056, rx: Math.PI / 2 });
    add(L, GEO.bead(), 0xfff1b8, at(e * 0.17, 0.39, 0.515), { sx: 0.042, sy: 0.042, sz: 0.016 });
  }
  // the wheels on rocker arms: on each side a rocker from a pivot on the tub to the front wheel and to a bogie that
  // carries the middle and back wheels
  for (const e of [-1, 1]) {
    for (const f of [-0.38, 0, 0.38]) {
      add(G, roverWheelGeo(low), 0xffffff, at(e * 0.42, 0.165, f), { turn: e > 0 ? 0 : Math.PI });
    }
    const piv = at(e * 0.335, 0.34, 0.1), bog = at(e * 0.335, 0.27, -0.19);
    rod(G, piv, at(e * 0.335, 0.165, 0.38), 0.022, iron);
    rod(G, piv, bog, 0.022, iron);
    rod(G, bog, at(e * 0.335, 0.165, 0), 0.02, iron);
    rod(G, bog, at(e * 0.335, 0.165, -0.38), 0.02, iron);
    if (!low) for (const p of [piv, bog]) add(G, GEO.cyl(8), 0x6f6a85, p, { sx: 0.042, sy: 0.05, sz: 0.042, rz: Math.PI / 2 });
  }
  // the cab: a glass bubble in a ring, with a glint
  const bub = new THREE.SphereGeometry(1, low ? 9 : 12, low ? 3 : 5, 0, Math.PI * 2, 0, Math.PI / 2);
  add(G, bub, 0x8fd3ec, at(0, 0.485, 0.17), { sx: 0.2, sy: 0.18, sz: 0.23 });
  bub.dispose();
  const ring = new THREE.TorusGeometry(1, 0.09, 3, low ? 12 : 14).rotateX(Math.PI / 2);
  add(G, ring, 0xd9dce6, at(0, 0.49, 0.17), { sx: 0.205, sy: 0.205, sz: 0.235 });
  ring.dispose();
  if (!low) add(L, GEO.bead(), 0xffffff, at(-0.08, 0.63, 0.25), { sx: 0.035, sy: 0.016, sz: 0.026, rx: -0.5 });
  // the solar deck behind it, in cells
  add(G, GEO.box(), iron, at(0, 0.5, -0.25), { sx: 0.3, sy: 0.03, sz: 0.2 });
  add(G, GEO.bevel(0.08), 0x2d3f9e, at(0, 0.52, -0.25), { sx: 0.54, sy: 0.035, sz: 0.4 });
  for (const f of [-0.18, -0.32]) add(G, GEO.box(), 0x6f86e0, at(0, 0.538, f), { sx: 0.5, sy: 0.006, sz: 0.012 });
  add(G, GEO.box(), 0x6f86e0, at(0, 0.538, -0.25), { sx: 0.012, sy: 0.006, sz: 0.36 });
  // a little dish on a post at the back, and a stubby aerial with a red light
  rod(G, at(-0.2, 0.53, -0.39), at(-0.2, 0.7, -0.39), 0.02, steel, 6);
  add(G, dishGeo(low ? 6 : 8), 0xe8ebf3, at(-0.2, 0.71, -0.39), { sx: 0.15, sy: 0.15, sz: 0.15, rx: -0.75 });
  rod(G, at(-0.2, 0.72, -0.39), at(-0.2, 0.79, -0.45), 0.008, steel, 5);
  add(G, GEO.bead(), steel, at(-0.2, 0.795, -0.455), { sx: 0.02, sy: 0.02, sz: 0.02 });
  rod(G, at(0.22, 0.5, -0.42), at(0.22, 0.84, -0.42), 0.012, steel, 6);
  add(L, GEO.bead(), 0xff6b6b, at(0.22, 0.86, -0.42), { sx: 0.03, sy: 0.03, sz: 0.03 });
  // the mast and its camera head, turned a little to look about: two round dark lenses, each with a glint
  add(G, GEO.cyl(8), iron, at(0.22, 0.515, -0.02), { sx: 0.05, sy: 0.05, sz: 0.05 });
  rod(G, at(0.22, 0.5, -0.02), at(0.22, 0.95, -0.02), 0.024, steel);
  const head = at(0.22, 1.0, -0.02), hd = frame(ry + 0.3), O = new THREE.Vector3(x, y, z), ha = (a, up, f) => hd(a, up, f).sub(O).add(head);
  const box = bevelBox(0.22, 0.12, 0.14, 0.035);
  add(G, box, white, head, { turn: 0.3 });
  add(G, GEO.box(), iron, ha(0, -0.065, 0), { sx: 0.08, sy: 0.02, sz: 0.06, turn: 0.3 });
  for (const e of [-1, 1]) {
    add(G, GEO.cyl(8), dark, ha(e * 0.052, 0.005, 0.07), { sx: 0.036, sy: 0.03, sz: 0.036, rx: Math.PI / 2, turn: 0.3 });
    if (!low) add(L, GEO.bead(), 0xffffff, ha(e * 0.052 - 0.012, 0.018, 0.087), { sx: 0.009, sy: 0.009, sz: 0.005, turn: 0.3 });
  }
  box.dispose();
  W.B.own(G.geometry(), 0xffffff, null, 'solid');
  W.B.own(L.geometry(), 0xffffff, null, 'glow');
}

// ---------- high cliffs ----------
// what a tall cliff has about it: fallen blocks of its own rock in the sea at its foot, and grassy ledges jutting
// out of its face a little way down
export function cliffFoot(W, coast, { rock = W.T.cliff, grass = W.T.grass } = {}) {
  const d = W.drng, n = Math.round(W.bound * 0.55);
  for (let i = 0, k = 0; i < n * 10 && k < n; i++) {
    const a = d() * 6.283, r = W.bound * (0.6 + d() * 0.55), x = Math.cos(a) * r, z = Math.sin(a) * r, sd = coast(x, z);
    if (sd < 0.6 || sd > 3.2) continue;
    k++;
    const s0 = 0.8 + d() * 1.5;
    for (let j = 0; j < 1 + Math.floor(d() * 3); j++) {
      const ss = j ? s0 * (0.35 + d() * 0.3) : s0, ja = d() * 6.283, jr = j ? s0 * (0.9 + d() * 0.5) : 0, px = x + Math.cos(ja) * jr, pz = z + Math.sin(ja) * jr;
      if (coast(px, pz) < 0.4) continue;
      if (j === 0 && d() < 0.5) block(W, shade(rock, 0.9 + d() * 0.1), px, W.seaY + ss * 0.25, pz, ss * 1.3, ss * 0.9, ss, { b: ss * 0.12, ry: d() * 3, rx: (d() - 0.5) * 0.5, rz: (d() - 0.5) * 0.5, tint: footTint(0.72, 1.04) });
      else put(W, GEO.rock(), shade(rock, 0.88 + d() * 0.12), px, W.seaY + ss * 0.15, pz, { sx: ss * 1.2, sy: ss * 0.8, sz: ss, rx: d(), ry: d() * 6, rz: d(), tint: footTint(0.72, 1.04) });
    }
  }
  // ledges
  const m = Math.round(W.bound * 0.45);
  for (let i = 0, k = 0; i < m * 12 && k < m; i++) {
    const a = d() * 6.283, r = W.bound * (0.7 + d() * 0.45), x = Math.cos(a) * r, z = Math.sin(a) * r, sd = coast(x, z);
    if (sd < 0.15 || sd > 0.6) continue;
    k++;
    const y = -1.2 - d() * Math.min(6, -W.seaY * 0.5), w = 0.9 + d() * 1.1;
    put(W, GEO.rock(), shade(rock, 0.94), x, y - 0.25, z, { sx: w, sy: 0.5, sz: w * 0.8, ry: d() * 6 });
    put(W, GEO.mound(), grass, x, y - 0.02, z, { sx: w * 0.8, sy: 0.16, sz: w * 0.62, ry: d() * 6 });
    if (d() < 0.5) put(W, GEO.lump(1), shade(grass, 0.86), x + (d() - 0.5) * 0.4, y + 0.14, z + (d() - 0.5) * 0.4, { sx: 0.26, sy: 0.2, sz: 0.24 });
  }
}

// a length of dry stone wall from a to b: two uneven courses of field stones (GEO.wallStone: corners rounded, no two
// alike) under a row of coping stones set on edge, moss where they face the sky, small flat stones wedged into the
// joints and now and then a stone at the foot. draws: the layout's own random numbers for it (five a step); the
// decoration source is drawn as it always was, and each stone's shape and shade and the wedges come from a seeded
// source of the wall's own
export function stoneWall(W, ax, az, bx, bz, draws, { stone = [0xa59f92, 0x8f897d], top = [0xb9b3a6, 0x9a9488] } = {}) {
  const d = W.drng, L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az) - Math.PI / 2, moss = mix(W.T.rock, W.T.tuft, 0.6);
  const e = seeded(((Math.round(ax * 53) * 7919) ^ (Math.round(az * 47) * 131)) + 911), ux = (bx - ax) / L, uz = (bz - az) / L;
  const nx = Math.sin(ry), nz = Math.cos(ry), low = W.quality === 'low';
  let i = 0;
  for (let t = 0; t <= L; t += 0.5, i++) {
    const px = ax + (bx - ax) * (t / L), pz = az + (bz - az) * (t / L), [c0, r0, c1, off, r1] = draws[i] || [0.3, 0.1, 0.7, 0.5, 0.2];
    const w0 = 0.46 + d() * 0.14, h0 = 0.36 + d() * 0.1, k0 = Math.floor(e() * 4), k1 = Math.floor(e() * 4), s0 = 0.95 + e() * 0.1, s1 = 0.95 + e() * 0.1;
    put(W, GEO.wallStone(k0), shade(c0 < 0.5 ? stone[0] : stone[1], s0), px, h0 / 2 + 0.01, pz, { sx: w0 * 1.04, sy: h0 * 1.04, sz: 0.5 + d() * 0.1, ry: ry + r0 * 0.3, tint: footTint(0.84, 1.04) });
    put(W, GEO.wallStone(k1), shade(c1 < 0.5 ? top[0] : top[1], s1), px + (off - 0.5) * 0.1, h0 + 0.15, pz, { sx: (0.4 + d() * 0.14) * 1.04, sy: 0.31, sz: 0.44 + d() * 0.08, ry: ry + r1 * 0.4, tint: capTint(moss, 0.86, 0.9) });
    // a coping stone on edge, and now and then a small stone at the foot
    if (i % 2 === 0) putL(W, GEO.wallStone(k0 + 2), i % 4 ? top[0] : stone[0], px + ux * 0.22, h0 + 0.44, pz + uz * 0.22, { sx: 0.21, sy: 0.31, sz: 0.48, ry, rz: (d() - 0.5) * 0.3, tint: capTint(moss, 0.75, 0.94) });
    if (d() < 0.3) { const sg = d() < 0.5 ? -1 : 1; put(W, GEO.rock(), stone[1], px - nx * sg * 0.42, 0.07, pz - nz * sg * 0.42, { sx: 0.16, sy: 0.11, sz: 0.13, ry: d() * 6 }); }
    // a small flat stone wedged into the joint between two stones of the bottom course, on one face or the other
    if (!low && i % 2 === 1 && t + 0.25 <= L) {
      const sg = e() < 0.5 ? -1 : 1;
      put(W, GEO.wallStone(k1 + 1), shade(stone[1], 0.9), px + ux * 0.25 - nx * sg * 0.24, h0 * (0.35 + e() * 0.4), pz + uz * 0.25 - nz * sg * 0.24, { sx: 0.2, sy: 0.08, sz: 0.14, ry: ry + (e() - 0.5) * 0.5 });
    }
  }
  W.skirts.push({ x: (ax + bx) / 2, z: (az + bz) / 2, y: 0, r: 0.7 });
}
