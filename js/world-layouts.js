// Island generators, one per chapter world. Each fills the shared builder `W` (see buildWorld):
// ground shapes (W.walkSd / W.floorAt), colliders + tops, decoration into the merged batch W.B,
// and optional gameplay twists (W.surfaceAt, W.gravityScale, W.wind, W.pads, W.voidY).
import * as THREE from 'three';
import { LAYER_FX, LAYER_OVERLAY, toon } from './render.js';
import { GEO, contours, topGeometry, sdBlob, sdBox, sdEllipse, sdCapsule, sdUnion, seeded, wedgeGeo, torusGeo, mergeColored, flowerGeo, prismGeo, plankGeo, padGeo, bladeGeo, cattailGeo, stoneGeo, ivyLeaf, earGeo, cabbageGeo, bevelBox, snowMoundGeo, clintGeo, pompomGeo, cushionGeo, smoothNormals, driftGeo } from './world-kit.js';
import { GRAVITY } from './player.js';
import { glows } from './looks.js';
import { makePortal, paintView } from './portal.js';
import { put, putQ, putL, own, block, shade, mix, footTint, capTint, leafTint, tree, rock, tower, house, fence, column, lintel, picketFence, bale, bush, plaza, lampPost, sheep, igloo, penguin, snowman, stump, rowboat, shipwreck, starfish, crate, barrel, clam, crab, parasol, sandcastle, rover, cliffFoot, stoneWall } from './world-props.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = t => t * t * (3 - 2 * t);
const Q = new THREE.Quaternion(), V = new THREE.Vector3(), M = new THREE.Matrix4(), E = new THREE.Euler();

// each world's clouds: how many, the ring's inner radius, their height, size and how fast the ring turns (see
// buildWorld); the hub of a world's archipelago uses them for the whole archipelago
const SKIES = {
  meadow: { clouds: 18, cloudScale: 1.35, cloudY: 18 },
  farm: { clouds: 16, cloudScale: 1.3, cloudY: 17 },
  frost: { clouds: 9, cloudY: 22 },
  frostwood: { clouds: 10, cloudY: 20, cloudScale: 1.2 },
  reef: { clouds: 12, cloudY: 8, cloudScale: 1.2, cloudR: 90 },
  cove: { clouds: 14, cloudY: 18 },
  starfall: { clouds: 0 },
  moon: { clouds: 0 },
  cliffs: { clouds: 22, cloudY: 16, cloudSpin: 0.03, cloudScale: 1.2 },
  storm: { clouds: 26, cloudR: 45, cloudY: 24, cloudSpin: 0.045, cloudScale: 1.3 },
};

// ---------- shared props: js/world-props.js ----------
// classic plateaus: 1-3 tiers, stairs facing the pedestal
function plateauField(W, n, colors, test = () => true) {
  const { rng, clearR, difficulty } = W;
  const made = [];
  let tries = 0;
  while (made.length < n && tries++ < 700) {
    const th = rng() * Math.PI * 2, r = Math.sqrt(rng()) * W.bound;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    const w = 2 + Math.round(rng() * 2) * 0.6, d = 2 + Math.round(rng() * 2) * 0.6;
    const ext = Math.max(w, d) / 2;
    const roll = rng();
    const tier = roll < 0.4 ? 1 : roll < 0.85 - difficulty * 0.2 ? 2 : 3;
    if (r < Math.max(6.5, clearR + 3.8)) continue;
    if (W.walkSd(x, z) > -(ext + 2.8)) continue;
    if (W.spawnPath(x, z, ext + 1)) continue;
    if (made.some(p => Math.abs(p.x - x) < (p.w + w) / 2 + 4.2 && Math.abs(p.z - z) < (p.d + d) / 2 + 4.2)) continue;
    if (W.crowded(x, z, ext + 1.2)) continue;
    const base = W.flatAt(x, z, ext + 2.2, 0.02);
    if (base === null || !test(x, z, ext, base)) continue;
    if (W.blocked(x, z, ext + 2.2, base, 4)) continue;
    const ox = -x / r, oz = -z / r; // towards the centre
    if (tier === 1) tower(W, x, z, w, d, 0.9 + rng() * 0.3, base, ox, oz, 0, colors);
    else if (tier === 2) tower(W, x, z, w, d, 2.0 + rng() * 0.4, base, ox, oz, 1, colors);
    else tower(W, x, z, w, d, 3.1 + rng() * 0.3, base, ox, oz, 2, colors);
    made.push({ x, z, w: w + 0.16, d: d + 0.16 });
    W.obstacles.push({ x, z, r: 0.2 });
  }
  return made;
}

// scatter n things with a minimum spacing; test(x, z) -> truthy
function scatterProps(W, n, test, fn, tries = 8) {
  let k = 0;
  for (let i = 0; i < n * tries && k < n; i++) {
    const th = W.rng() * Math.PI * 2, r = Math.sqrt(W.rng()) * W.bound;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    if (!test(x, z)) continue;
    fn(x, z);
    k++;
  }
  return k;
}
const okTree = (W, x, z, edge = 1.5) => !W.nearCentre(x, z, 1.9) && W.walkSd(x, z) < -edge && !W.spawnPath(x, z, 0.4)
  && W.flatAt(x, z, 0.5, 0.02) !== null && !W.crowded(x, z, 2.2) && !W.blocked(x, z, 0.9, W.floorAt(x, z) ?? 0, 3);

// ---------- classic: the original round island (Kubo's Garden) ----------
function classic(W) {
  const { R, T, seed } = W;
  const isl = sdBlob(0, 0, R, seed);
  W.walkSd = isl; W.radiusAt = isl.radiusAt;
  W.ground(isl, { top: T.grass, side: T.cliff });
  plateauField(W, Math.round(4 + R * 0.25), { body: T.dirt, cap: T.cap, step: T.cliff });
  scatterProps(W, Math.round(R * 0.7), (x, z) => okTree(W, x, z), (x, z) => tree(W, T.trees, x, z, 0.8 + W.rng() * 0.5));
  scatterProps(W, Math.round(R * 0.4), (x, z) => okTree(W, x, z, 1), (x, z) => rock(W, x, z, 0.35 + W.rng() * 0.45));
}

// ---------- meadow: terraced hills, a pond with a bridge, fences and flower beds ----------
function meadow(W) {
  const { R, T, seed, rng, clearR } = W;
  const isl = sdBlob(0, 0, R, seed);
  W.radiusAt = isl.radiusAt;
  const STEP_H = 0.45, RING = 1.8;
  const hills = [];
  const th0 = -Math.PI / 2 + (rng() - 0.5) * 0.8;
  for (const a of [th0 - 1.2 - rng() * 0.3, th0 + 1.2 + rng() * 0.3]) {
    let rh = clamp(R * 0.3, 4.5, 8.5);
    const room = (R * 0.92 - 2.6 - clearR - 2.4) / 2;
    rh = Math.min(rh, room);
    if (rh < 3.4) continue;
    const dmin = clearR + 2.4 + rh, dmax = R * 0.92 - 2.6 - rh;
    const d = dmin + rng() * Math.max(0, dmax - dmin);
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    if (hills.some(h => Math.hypot(h.cx - cx, h.cz - cz) < h.rh + rh + 2)) continue;
    hills.push({ cx, cz, rh, sd: sdBlob(cx, cz, rh, seed + 3 + hills.length, 0.9), levels: rh > 6.2 ? 3 : 2 });
  }
  const levelAt = (h, x, z) => { const s = h.sd(x, z); return s < 0 ? Math.min(h.levels, 1 + Math.floor(-s / RING)) : 0; };
  const terraceY = (x, z) => { let k = 0; for (const h of hills) k = Math.max(k, levelAt(h, x, z)); return k * STEP_H; };

  // pond (a hole in the ground) with a plank bridge across
  let pond = null, bridge = null;
  for (let i = 0; i < 30 && !pond; i++) {
    const rp = clamp(R * 0.13, 2.3, 3.6);
    const a = rng() * Math.PI * 2, d = clearR + 3 + rp + rng() * Math.max(0, R * 0.9 - 3 - rp - (clearR + 3 + rp));
    const px = Math.cos(a) * d, pz = Math.sin(a) * d;
    if (hills.some(h => Math.hypot(h.cx - px, h.cz - pz) < h.rh * 1.15 + rp + 2.5)) continue;
    if (W.spawnPath(px, pz, rp + 1.5) || isl(px, pz) > -(rp + 2.5)) continue;
    pond = { px, pz, rp, sd: sdBlob(px, pz, rp, seed + 9, 0.5) };
  }
  const land = pond ? (x, z) => Math.max(isl(x, z), -pond.sd(x, z)) : isl;
  if (pond) {
    const half = pond.rp * 1.2 + 1.1;
    bridge = { x0: pond.px - half, x1: pond.px + half, z: pond.pz };
    const rect = sdBox(pond.px, pond.pz, half, 1.0);
    W.walkSd = (x, z) => Math.min(land(x, z), rect(x, z));
  } else W.walkSd = land;
  W.coastSd = isl;
  W.floorAt = (x, z) => terraceY(x, z);
  W.surfaceAt = (x, z, y) => (bridge && Math.abs(z - bridge.z) < 0.9 && x > bridge.x0 && x < bridge.x1 && y > 0.1 ? { friction: 1, slow: 1, sound: 'wood' } : null);

  W.ground(isl, { top: T.grass, side: T.cliff, hole: pond?.sd, holeDepth: 0.65, holeColor: T.dirt });
  // terraces: nested rings, each one step higher, each step faced with a dry-stone wall under the turf's lip: two
  // courses of honey stones of uneven length (a few grey, some mossy), every one a shade of its own; no ink on the
  // stones, the dark joints part them and the wall's outline is the step's own
  const terraceTops = [0x9fe27a, 0xaee98a, 0xbcef98];
  const lowQ = W.quality === 'low', te = seeded(((seed | 0) * 7919) ^ 0x7e1a);
  const stoneC = mix(T.pedestal[0], 0xe0b878, 0.25), greyC = mix(T.rock, T.pedestal[1], 0.5), mossC = mix(T.pedestal[0], T.tuft, 0.5);
  for (const h of hills) {
    const rect = [h.cx - h.rh * 1.4, h.cz - h.rh * 1.4, h.cx + h.rh * 1.4, h.cz + h.rh * 1.4];
    for (let k = 1; k <= h.levels; k++) {
      const sdk = (x, z) => h.sd(x, z) + (k - 1) * RING;
      W.ground(sdk, { y: k * STEP_H, top: terraceTops[k - 1], side: shade(k % 2 ? T.dirt : 0xd79a6a, 0.5), depth: STEP_H + 0.02, lip: 0.1, lipDepth: 0.12, rect, cliffKind: 'solid', step: 0.4 });
      const base = (k - 1) * STEP_H, courses = lowQ ? 1 : 2, ch = (k * STEP_H - 0.1 - base) / courses;
      for (const loop of contours((x, z) => sdk(x, z) + 0.05, ...rect, 0.3)) {
        const n = loop.length, cum = [0];
        for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + loop[i % n].distanceTo(loop[i - 1]));
        const total = cum[n];
        const at = s => {
          s = ((s % total) + total) % total;
          let i = 1;
          while (cum[i] < s) i++;
          const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), a = loop[i - 1], b = loop[i % n];
          return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
        };
        for (let c = 0; c < courses; c++) {
          let s = c * (0.22 + te() * 0.1);
          const end = s + total;
          while (s < end - 0.15) {
            let len = lowQ ? 0.6 + te() * 0.4 : (c ? 0.34 : 0.42) + te() * 0.32;
            if (end - s - len < 0.25) len = end - s;
            const [ax, az] = at(s), [bx, bz] = at(s + len);
            s += len;
            const tx = bx - ax, tz = bz - az, chord = Math.hypot(tx, tz);
            if (chord < 0.12) continue;
            // set out from the wall a little: its face just proud of the earth, still under the lip
            let mx = (ax + bx) / 2, mz = (az + bz) / 2;
            const gx = sdk(mx + 0.05, mz) - sdk(mx - 0.05, mz), gz = sdk(mx, mz + 0.05) - sdk(mx, mz - 0.05), gl = Math.hypot(gx, gz) || 1;
            const dz = 0.2 + te() * 0.06, push = 0.03 - dz / 2 - sdk(mx, mz);
            mx += (gx / gl) * push; mz += (gz / gl) * push;
            const sh = 0.84 + te() * 0.24, r = te(), col = shade(r < 0.14 ? mossC : r < 0.3 ? greyC : stoneC, sh);
            putL(W, stoneGeo(), col, mx, base + ch * (c + 0.5) + (te() - 0.5) * 0.015, mz, {
              sx: chord - 0.035, sy: ch - 0.025 - te() * 0.02, sz: dz, ry: Math.atan2(gx, gz) + (te() - 0.5) * 0.08, rz: (te() - 0.5) * 0.06, kind: 'fx', tint: footTint(0.86, 1.04),
            });
          }
        }
      }
    }
  }
  if (pond) {
    const { px, pz, rp } = pond, d = W.drng, low = W.quality === 'low';
    const e = seeded(((seed | 0) * 7919) ^ Math.round(px * 97) ^ (Math.round(pz * 89) * 131) ^ 0x90d);
    const area = [px - rp * 1.5, pz - rp * 1.5, px + rp * 1.5, pz + rp * 1.5], res = low ? 0.3 : 0.2;
    // the water: a pale line at the shore, then deeper and deeper blue towards the middle
    const bands = [[0.02, 0xcff3f7, -0.3], [0.1, 0x8fdff0, -0.297], [0.5, 0x66cfe9, -0.294], [rp * 0.42, 0x4cbde3, -0.291], [rp * 0.66, 0x3daad9, -0.288]];
    const water = low ? [[0.02, 0x8fdff0, -0.3], bands[2], bands[4]] : bands;
    // each band a ring round the next (the deepest a pool), so no water is drawn twice
    water.forEach(([inset, c, y], i) => {
      const next = water[i + 1]?.[0], sd = next === undefined ? (x, z) => pond.sd(x, z) + inset : (x, z) => Math.max(pond.sd(x, z) + inset, -(pond.sd(x, z) + next) - 0.01);
      W.B.add(topGeometry(contours(sd, ...area, res), y), c, null, 'fx');
    });
    // the bank: wet and darker just round the water
    W.B.add(topGeometry(contours((x, z) => Math.max(pond.sd(x, z) - 0.32, -pond.sd(x, z)), ...area, res), 0.006), mix(shade(T.grass, 0.85), T.dirt, 0.1), null, 'fx');
    // rings spreading on the water here and there
    if (!low) for (let k = 0; k < 3; k++) {
      const a = e() * 6.283, r = Math.sqrt(e()) * rp * 0.7, x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      if (Math.abs(z - pz) < 1.1) continue;
      for (const rr of [0.16, 0.3]) W.B.own(new THREE.RingGeometry(rr, rr + 0.014, 24).rotateX(-Math.PI / 2).translate(x, -0.285, z), 0x9fe2f0, null, 'fx');
    }
    // stones round the rim (not where the bridge lands), wet and mossy, pebbles between them
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * Math.PI * 2 + d() * 0.2, rr = pond.sd.radiusAt(a) + 0.12 + d() * 0.12;
      const x = px + Math.cos(a) * rr, z = pz + Math.sin(a) * rr, ss = 0.14 + d() * 0.16;
      if (Math.abs(z - pz) < 1.25 || d() < 0.2) continue;
      put(W, GEO.rock(), shade(T.rock, 0.9 + d() * 0.16), x, 0.02, z, { sx: ss * 1.25, sy: ss * 0.7, sz: ss, ry: d() * 6, tint: capTint(mix(T.rock, T.tuft, 0.5), 0.6, 0.78) });
      if (!low) for (let i = 0; i < 2; i++) {
        const pa = a + (e() - 0.5) * 0.25, pr = rr + (e() - 0.4) * 0.3, ps = 0.04 + e() * 0.04;
        put(W, GEO.bead(), shade(T.rock, 0.8 + e() * 0.3), px + Math.cos(pa) * pr, 0.0, pz + Math.sin(pa) * pr, { sx: ps * 1.3, sy: ps * 0.6, sz: ps, ry: e() * 6 });
      }
    }
    W.skirts.push({ x: px, z: pz, y: 0, r: rp + 0.45 });
    // lily pads, turned up a little at the rim, veined; water lilies open on some, buds on others
    for (let i = 0; i < 9; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * rp * 0.8;
      const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      if (Math.abs(z - pz) < 1.1) continue;
      const s = 0.35 + rng() * 0.25, turn = d() * 6.283;
      put(W, padGeo(), i % 2 ? 0x4fae4a : 0x5fbf55, x, -0.282, z, { sx: s, sy: s, sz: s, ry: turn, kind: 'fx' });
      // smaller pads crowding round it
      if (!low) for (let k = 0, n = 1 + Math.floor(e() * 2); k < n; k++) {
        const ca = e() * 6.283, cs = s * (0.45 + e() * 0.3), cr = s + cs * 0.85;
        const cx = x + Math.cos(ca) * cr, cz = z + Math.sin(ca) * cr;
        if (pond.sd(cx, cz) > -cs * 0.8 || Math.abs(cz - pz) < 0.95) continue;
        put(W, padGeo(), shade(i % 2 ? 0x4fae4a : 0x5fbf55, 0.9 + e() * 0.2), cx, -0.283 - k * 0.001, cz, { sx: cs, sy: cs, sz: cs, ry: e() * 6.283, kind: 'fx' });
      }
      if (rng() < 0.4) {
        // a water lily: an outer ring of pale petals opening wide, an inner ring of pinker ones cupped, a golden heart
        const fy = -0.24, t0 = e() * 6.283;
        for (let k = 0; k < (low ? 6 : 8); k++) {
          const pa = t0 + (k / (low ? 6 : 8)) * 6.283;
          putL(W, GEO.leaf(), 0xffe4ef, x + Math.cos(pa) * 0.09, fy + 0.02, z + Math.sin(pa) * 0.09, { sx: 0.1, sy: 0.21, sz: 0.1, ry: -pa + Math.PI / 2, rx: -1.0, kind: 'fx' });
        }
        if (!low) for (let k = 0; k < 6; k++) {
          const pa = t0 + 0.3 + (k / 6) * 6.283;
          putL(W, GEO.leaf(), 0xff9ec7, x + Math.cos(pa) * 0.055, fy + 0.06, z + Math.sin(pa) * 0.055, { sx: 0.07, sy: 0.15, sz: 0.07, ry: -pa + Math.PI / 2, rx: -0.45, kind: 'fx' });
        }
        put(W, GEO.bead(), 0xffd23f, x, fy + 0.05, z, { sx: 0.055, sy: 0.04, sz: 0.055, kind: 'fx' });
      } else if (!low && e() < 0.35) {
        const bx = x + Math.cos(turn + 3) * s * 0.4, bz = z - Math.sin(turn + 3) * s * 0.4;
        put(W, GEO.bead(), 0xff9ec7, bx, -0.2, bz, { sx: 0.045, sy: 0.08, sz: 0.045, kind: 'fx' });
        put(W, GEO.cyl(4), 0x4f9a44, bx, -0.26, bz, { sx: 0.012, sy: 0.06, sz: 0.012, kind: 'fx' });
      }
    }
    // reeds: a cattail on a slender stem among long arching leaves, and rushes in clumps along the shore
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2;
      const x = px + Math.cos(a) * (rp + 0.1), z = pz + Math.sin(a) * (rp * 0.95);
      if (Math.abs(z - pz) < 1.3) continue;
      const h = 0.7 + rng() * 0.5;
      const stand = [[x, z, h, 0, 0]];
      if (!low) for (let k = 0, n = Math.floor(e() * 2); k < n; k++) {
        const sa = e() * 6.283, sr = 0.1 + e() * 0.12;
        stand.push([x + Math.cos(sa) * sr, z + Math.sin(sa) * sr, h * (0.6 + e() * 0.35), (e() - 0.5) * 0.24, (e() - 0.5) * 0.24]);
      }
      for (const [cx, cz, ch, lx, lz] of stand) {
        // leaning a little: the stem, the brown head two thirds of the way up its top, a thin spike above
        const at = t => [cx + lx * t * ch, -0.3 + t * ch, cz + lz * t * ch];
        putL(W, GEO.cyl(4), 0x5a9e48, ...at(0.5), { sx: 0.02, sy: ch, sz: 0.02, rx: lz, rz: -lx, kind: 'fx' });
        putL(W, cattailGeo(), 0x7a5236, ...at(1 - 0.12 / ch), { sx: 0.062, sy: 0.08, sz: 0.062, rx: lz, rz: -lx, tint: footTint(0.82, 1.1) });
        putL(W, GEO.cyl(4), 0x9a7a52, ...at(1 + 0.05 / ch), { sx: 0.008, sy: 0.1, sz: 0.008, rx: lz, rz: -lx, kind: 'fx' });
      }
      for (let k = 0; k < (low ? 2 : 3); k++) {
        const la = k < 2 ? d() * 6.283 : e() * 6.283, lh = h * (k < 2 ? 0.6 + d() * 0.3 : 0.5 + e() * 0.3);
        put(W, bladeGeo(), [0x6cb352, 0x4f9444, 0x5fa64a][k], x + Math.cos(la) * 0.03, -0.32, z + Math.sin(la) * 0.03, { sx: 0.9, sy: lh, sz: lh * 0.7, ry: Math.PI / 2 - la, kind: 'fx' });
      }
    }
    if (!low) for (let i = 0; i < 7; i++) {
      const a = e() * 6.283, rr = pond.sd.radiusAt(a) + 0.05, x = px + Math.cos(a) * rr, z = pz + Math.sin(a) * rr;
      if (Math.abs(z - pz) < 1.4) continue;
      for (let k = 0; k < 5; k++) put(W, bladeGeo(), shade(0x5fa64a, 0.85 + e() * 0.3), x + (e() - 0.5) * 0.12, -0.05, z + (e() - 0.5) * 0.12, { sx: 0.5, sy: 0.4 + e() * 0.35, sz: 0.25, ry: e() * 6.283, kind: 'fx' });
    }
    // bridge: two side beams on piles, worn planks of uneven length with chamfered edges, chamfered posts with caps,
    // two rails and braces
    const { x0, x1, z } = bridge;
    const L = x1 - x0, cx = (x0 + x1) / 2;
    put(W, GEO.box(), 0x6e4630, cx, 0.17, z, { sx: L, sy: 0.1, sz: 1.3 });
    for (const s of [-1, 1]) put(W, prismGeo(0.18), 0x8a5a3c, cx, 0.17, z + s * 0.7, { sx: 0.14, sy: 0.16, sz: L, ry: Math.PI / 2, tint: footTint(0.85, 1.04) });
    let pi = 0;
    for (let x = x0 + 0.25; x < x1; x += 0.5) {
      const odd = Math.round((x - x0) * 2) % 2, dz = (d() - 0.5) * 0.06, len = 1.58 + d() * 0.1;
      put(W, plankGeo(pi++), odd ? 0xc08a5c : 0xb27b50, x, 0.26, z + dz, { sx: len, sy: 1.25, sz: 1.04, ry: Math.PI / 2 + (e() - 0.5) * 0.03 });
    }
    const rx0 = pond.px - pond.rp * 1.2 - 0.2, rx1 = pond.px + pond.rp * 1.2 + 0.2;
    for (const s of [-1, 1]) {
      const nP = Math.max(2, Math.round((rx1 - rx0) / 1.3));
      for (let k = 0; k <= nP; k++) {
        const x = rx0 + ((rx1 - rx0) * k) / nP;
        if (k === 0 || k === nP) {
          // the newel posts at either end: stouter and taller, a moulded cap and a turned knob
          put(W, prismGeo(0.18, 'post'), 0x7a4e32, x, 0.72, z + s * 0.8, { sx: 0.19, sy: 0.98, sz: 0.19, tint: footTint(0.8, 1.04) });
          put(W, prismGeo(0.25, 'post'), 0x6e4630, x, 1.24, z + s * 0.8, { sx: 0.24, sy: 0.06, sz: 0.24 });
          put(W, GEO.cyl(8), 0x8a5a3c, x, 1.29, z + s * 0.8, { sx: 0.07, sy: 0.05, sz: 0.07 });
          put(W, GEO.ball(low ? 1 : 2), 0x9a6844, x, 1.36, z + s * 0.8, { sx: 0.1, sy: 0.1, sz: 0.1, tint: footTint(0.85, 1.1) });
        } else {
          put(W, prismGeo(0.18, 'post'), 0x7a4e32, x, 0.65, z + s * 0.8, { sx: 0.14, sy: 0.84, sz: 0.14, tint: footTint(0.8, 1.04) });
          put(W, GEO.cone(4), 0x8a5a3c, x, 1.13, z + s * 0.8, { sx: 0.125, sy: 0.12, sz: 0.125, ry: Math.PI / 4 });
          put(W, GEO.box(), 0x6e4630, x, 1.065, z + s * 0.8, { sx: 0.16, sy: 0.02, sz: 0.16 });
        }
        // a brace up to the rail
        if (k < nP) putL(W, prismGeo(0.2), 0x8a5a3c, x + (rx1 - rx0) / nP / 2, 0.66, z + s * 0.8, { sx: 0.05, sy: 0.05, sz: Math.hypot((rx1 - rx0) / nP, 0.5) - 0.1, ry: Math.PI / 2, rx: (k % 2 ? 1 : -1) * Math.atan2(0.5, (rx1 - rx0) / nP) });
      }
      put(W, prismGeo(0.2), 0xc08a5c, (rx0 + rx1) / 2, 1.0, z + s * 0.8, { sx: 0.12, sy: 0.1, sz: rx1 - rx0 + 0.2, ry: Math.PI / 2 });
      put(W, prismGeo(0.2), 0xb27b50, (rx0 + rx1) / 2, 0.42, z + s * 0.8, { sx: 0.07, sy: 0.07, sz: rx1 - rx0, ry: Math.PI / 2 });
      for (const ex of [rx0 + 0.5, rx1 - 0.5]) {
        put(W, GEO.cyl(7), 0x6b4a36, ex, -0.2, z + s * 0.62, { sx: 0.11, sy: 0.75, sz: 0.11, tint: footTint(0.55, 1.05) });
        // rings on the water round each pile
        if (!low && pond.sd(ex, z + s * 0.62) < 0) W.B.own(new THREE.RingGeometry(0.16, 0.19, 16).rotateX(-Math.PI / 2).translate(ex, -0.284, z + s * 0.62), 0xd6f5f9, null, 'fx');
      }
      W.box(rx0 - 0.1, 0.25, z + s * 0.8 - 0.08, rx1 + 0.1, 1.1, z + s * 0.8 + 0.08, { sound: 'wood' });
    }
    W.box(x0, -0.8, z - 0.8, x1, 0.3, z + 0.8, { sound: 'wood' });
  }

  // a flower bed's garden: a rose arbour over its opening, a kerb of honey stones round its soil, a watering can
  // left by the way in (decoration only, from a source of its own)
  function gardenBed(W, x, y, z, hx, hz, open, pal) {
    const low = W.quality === 'low', e = seeded(((seed | 0) * 7919) ^ (Math.round(x * 97) * 131) ^ Math.round(z * 89) ^ 0xbed);
    const ns = open === 'n' || open === 's';
    const [ux, uz] = ns ? [1, 0] : [0, 1], [vx, vz] = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[open];
    const ox = x + vx * hx, oz = z + vz * hz, ry = Math.atan2(-uz, ux);
    const at = (a, b) => [ox + ux * a + vx * b, oz + uz * a + vz * b];
    const white = 0xf8efdc, H = 1.25, A = 0.82;
    // the arbour: four posts, an arch over each pair, slats across the top
    for (const a of [-A, A]) for (const b of [-0.22, 0.22]) {
      const [px, pz] = at(a, b);
      put(W, prismGeo(0.18, 'post'), white, px, y + H / 2, pz, { sx: 0.1, sy: H, sz: 0.1, tint: footTint(0.86, 1.03) });
    }
    for (const b of [-0.22, 0.22]) {
      const [px, pz] = at(0, b);
      own(W, new THREE.TorusGeometry(A, 0.045, 5, low ? 10 : 16, Math.PI), white, px, y + H, pz, { ry });
    }
    for (let k = 0; k < 7; k++) {
      const th = ((k + 0.5) / 7) * Math.PI, [px, pz] = at(Math.cos(th) * A, 0);
      putL(W, GEO.box(), shade(white, 0.95), px, y + H + Math.sin(th) * A, pz, { sx: 0.05, sy: 0.035, sz: 0.62, ry, rz: th - Math.PI / 2 });
    }
    // climbing roses: leaves up the posts and over the arch, blooms in the bed's colour
    const path = s => {
      // s from 0 to 1: up one side, over the arch, down the other
      const L1 = H - 0.25, L2 = Math.PI * A, d = s * (2 * L1 + L2);
      if (d < L1) return [-A, 0.25 + d];
      if (d < L1 + L2) { const th = Math.PI - ((d - L1) / L2) * Math.PI; return [Math.cos(th) * A, H + Math.sin(th) * A]; }
      return [A, 0.25 + (2 * L1 + L2 - d)];
    };
    const rose = pal[0], leafC = [0x4f9a44, 0x5fae4f, 0x468c3e];
    for (let k = 0, n = low ? 18 : 64; k < n; k++) {
      const s = e() < 0.6 ? 0.25 + e() * 0.5 : e(), [a, h] = path(s), b = (e() < 0.5 ? -0.22 : 0.22) + (e() - 0.5) * 0.16, [px, pz] = at(a + (e() - 0.5) * 0.12, b);
      putL(W, ivyLeaf(), leafC[k % 3], px, y + h + (e() - 0.5) * 0.1, pz, { sx: 0.13, sy: 0.13, sz: 0.13, ry: e() * 6.283, rx: (e() - 0.5) * 2.4, kind: 'fx' });
    }
    for (let k = 0, n = low ? 8 : 22; k < n; k++) {
      const s = 0.15 + e() * 0.7, [a, h] = path(s), b = (e() < 0.5 ? -1 : 1) * (0.22 + e() * 0.06), [px, pz] = at(a, b), [fx, fz] = [vx * Math.sign(b), vz * Math.sign(b)];
      const r = 0.06 + e() * 0.03;
      // facing out of the arbour, tipped up a little
      putL(W, flowerGeo(5, 4), shade(rose, 0.92 + e() * 0.16), px + fx * 0.04, y + h, pz + fz * 0.04, { sx: r, sy: r, sz: r, ry: Math.atan2(fx, fz) + (e() - 0.5) * 0.8, rx: -0.4 - e() * 0.5, kind: 'fx' });
      if (!low) put(W, GEO.bead(), shade(rose, 0.7), px + fx * 0.05, y + h + 0.01, pz + fz * 0.05, { sx: r * 0.35, sy: r * 0.3, sz: r * 0.35, kind: 'fx' });
    }
    if (low) return;
    // a kerb of honey stones round the soil, open where the arbour is
    const kerb = mix(T.pedestal[0], 0xe0b878, 0.25), kx = hx - 0.25, kz = hz - 0.25;
    for (const [sx0, sz0, sx1, sz1] of [[-kx, -kz, kx, -kz], [kx, -kz, kx, kz], [kx, kz, -kx, kz], [-kx, kz, -kx, -kz]]) {
      const L = Math.hypot(sx1 - sx0, sz1 - sz0), dx = (sx1 - sx0) / L, dz = (sz1 - sz0) / L;
      for (let t = 0; t < L - 0.1;) {
        const len = Math.min(0.26 + e() * 0.16, L - t), cx = x + sx0 + dx * (t + len / 2), cz = z + sz0 + dz * (t + len / 2);
        t += len;
        // (not across the way in)
        if (Math.abs((cx - ox) * ux + (cz - oz) * uz) < A && Math.abs((cx - ox) * vx + (cz - oz) * vz) < 0.4) continue;
        putL(W, stoneGeo(), shade(e() < 0.15 ? mix(T.rock, T.pedestal[1], 0.5) : kerb, 0.86 + e() * 0.22), cx, y + 0.045, cz, {
          sx: len - 0.03, sy: 0.15, sz: 0.11, ry: Math.atan2(-dz, dx) + (e() - 0.5) * 0.08, rx: -Math.PI / 2, kind: 'fx', tint: footTint(0.85, 1.04),
        });
      }
    }
    // a watering can by the way in, its spout turned somewhere
    const side = e() < 0.5 ? -1 : 1, [cx, cz] = at(side * (A + 0.45), 0.45 + e() * 0.2), ph = e() * 6.283, dx = Math.cos(ph), dz = Math.sin(ph);
    const can = 0x5f9e86, tip = 0.85;
    put(W, GEO.cyl(10), can, cx, y + 0.11, cz, { sx: 0.11, sy: 0.22, sz: 0.11, tint: footTint(0.8, 1.06) });
    put(W, GEO.cyl(10), shade(can, 0.85), cx, y + 0.225, cz, { sx: 0.1, sy: 0.012, sz: 0.1 });
    const bx = cx + dx * 0.09, bz = cz + dz * 0.09, by = y + 0.07, sl = 0.26;
    putL(W, GEO.cyl(5), can, bx + dx * Math.sin(tip) * sl / 2, by + Math.cos(tip) * sl / 2, bz + dz * Math.sin(tip) * sl / 2, { sx: 0.017, sy: sl, sz: 0.017, ry: Math.atan2(dx, dz), rx: tip });
    putL(W, GEO.cone(7), shade(can, 1.08), bx + dx * Math.sin(tip) * sl, by + Math.cos(tip) * sl, bz + dz * Math.sin(tip) * sl, { sx: 0.035, sy: 0.05, sz: 0.035, ry: Math.atan2(dx, dz), rx: tip + Math.PI });
    own(W, new THREE.TorusGeometry(0.075, 0.013, 4, 8, Math.PI), shade(can, 0.9), cx - dx * 0.02, y + 0.225, cz - dz * 0.02, { ry: Math.atan2(-dz, dx) });
  }

  // flower beds behind little fences (an opening faces the pedestal)
  const beds = [];
  scatterProps(W, 2, (x, z) => {
    if (W.nearCentre(x, z, 3) || W.spawnPath(x, z, 3) || W.walkSd(x, z) > -4.2) return false;
    if (beds.some(b => Math.hypot(b.x - x, b.z - z) < 9)) return false;
    return W.flatAt(x, z, 3.4, 0.01) !== null && !W.blocked(x, z, 3.2, W.floorAt(x, z), 2) && !W.crowded(x, z, 3.5);
  }, (x, z) => {
    const y = W.floorAt(x, z), hx = 2.3, hz = 1.7;
    beds.push({ x, z });
    const open = Math.abs(x) > Math.abs(z) ? (x > 0 ? 'w' : 'e') : (z > 0 ? 'n' : 's');
    // a bed of dark soil with a stone at each corner
    put(W, GEO.box(), 0x9a6a46, x, y + 0.012, z, { sx: hx * 2 - 0.3, sy: 0.03, sz: hz * 2 - 0.3, kind: 'fx' });
    put(W, GEO.box(), 0x7d5236, x, y + 0.016, z, { sx: hx * 2 - 0.9, sy: 0.03, sz: hz * 2 - 0.9, kind: 'fx' });
    const side = (ax, az, bx, bz, gapSide) => {
      // a white picket fence, with a 1.6 m opening in the middle of the open side
      const L = Math.hypot(bx - ax, bz - az);
      const segs = gapSide ? [[0, 0.5 - 0.8 / L], [0.5 + 0.8 / L, 1]] : [[0, 1]];
      for (const [t0, t1] of segs) picketFence(W, ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1, { y });
    };
    side(x - hx, z - hz, x + hx, z - hz, open === 'n');
    side(x - hx, z + hz, x + hx, z + hz, open === 's');
    side(x - hx, z - hz, x - hx, z + hz, open === 'w');
    side(x + hx, z - hz, x + hx, z + hz, open === 'e');
    W.extraFlowers = W.extraFlowers || [];
    const pal = [T.flowers[Math.floor(rng() * T.flowers.length)], T.flowers[Math.floor(rng() * T.flowers.length)], 0xffffff];
    for (let i = 0; i < 70; i++) {
      const fx = x + (rng() - 0.5) * (hx * 2 - 0.5), fz = z + (rng() - 0.5) * (hz * 2 - 0.5);
      W.extraFlowers.push({ x: fx, y, z: fz, c: pal[i % 3], s: 1.3 + rng() * 0.6 });
    }
    gardenBed(W, x, y, z, hx, hz, open, pal);
    W.obstacles.push({ x, z, r: 0.1 });
  });
  W.noTuft = (x, z) => beds.some(b => Math.abs(b.x - x) < 2.5 && Math.abs(b.z - z) < 1.9);

  // hay bales: a pyramid of three to hop up
  scatterProps(W, Math.round(2 + R * 0.08), (x, z) => !W.nearCentre(x, z, 3.5) && !W.spawnPath(x, z, 2) && W.walkSd(x, z) < -3.5
    && W.flatAt(x, z, 2.2, 0.01) !== null && !W.blocked(x, z, 2.2, W.floorAt(x, z), 3) && !W.crowded(x, z, 2.6), (x, z) => {
    const y = W.floorAt(x, z), r = 0.55, L = 1.3;
    bale(W, x, y, z - r - 0.02, r, L); bale(W, x, y, z + r + 0.02, r, L);
    if (rng() < 0.7) bale(W, x, y + r * 2, z, r, L, true, { loose: false });
    W.obstacles.push({ x, z, r: 0.3 });
  });

  // a cottage at the edge of the island
  scatterProps(W, 1, (x, z) => !W.nearCentre(x, z, 6) && !W.spawnPath(x, z, 3) && W.walkSd(x, z) < -3 && W.walkSd(x, z) > -7
    && W.flatAt(x, z, 2.6, 0.01) !== null && !W.blocked(x, z, 2.6, W.floorAt(x, z), 4) && !W.crowded(x, z, 3), (x, z) => {
    const y = W.floorAt(x, z), ry = Math.round(Math.atan2(-x, -z) / (Math.PI / 2)) * (Math.PI / 2);
    const H = house(W, x, z, ry, { wall: 0xfff1dc, roof: 0xe0604f, door: 0x9a6b4f, chimney: 0xb8705a, shutters: 0x4fa58a, smoke: true, box: [1.45, 3.2], clear: 2.4, y });
    // a flower box under each front window, and stepping stones to the door
    for (const sa of [-1, 1]) {
      const a = sa * 2.8 * 0.3;
      put(W, GEO.box(), 0x8a5a3c, ...H.at(a, 0.8, 1.31), { sx: 0.62, sy: 0.14, sz: 0.2, ry });
      for (let k = 0; k < 4; k++) put(W, GEO.ico(), T.flowers[(k + (sa > 0 ? 1 : 0)) % T.flowers.length], ...H.at(a - 0.22 + k * 0.15, 0.93, 1.33), { sx: 0.07, sy: 0.07, sz: 0.07 });
    }
    for (let k = 0; k < 3; k++) {
      const [sx, sy, sz] = H.at((W.drng() - 0.5) * 0.3, 0.015, 2.05 + k * 0.68);
      if (W.walkSd(sx, sz) < -0.6 && Math.abs((W.floorAt(sx, sz) ?? 99) - y) < 0.01) put(W, GEO.cyl(7), k % 2 ? 0xd9cfbd : 0xc9bea9, sx, sy, sz, { sx: 0.3, sy: 0.04, sz: 0.24, ry: W.drng() * 3, kind: 'fx' });
    }
  });

  W.landmark(); // before the trees and rocks, which grow around it
  scatterProps(W, W.more('trees', Math.round(R * 0.5)), (x, z) => okTree(W, x, z), (x, z) => tree(W, 'round', x, z, 0.75 + rng() * 0.5));
  // bushes and rocks
  scatterProps(W, Math.round(R * 0.6), (x, z) => okTree(W, x, z, 1.0), (x, z) => {
    const y = W.floorAt(x, z), s = 0.45 + rng() * 0.35;
    bush(W, x, y, z, s, T.leaves[Math.floor(rng() * 4)], rng() * 3);
    // some are in flower
    if (rng() < 0.5) for (let k = 0; k < 3; k++) {
      const c = T.flowers[Math.floor(rng() * T.flowers.length)], fx = x + (rng() - 0.5) * s * 1.6, fy = y + s * (0.7 + rng() * 0.4), fz = z + (rng() - 0.5) * s * 1.6;
      put(W, GEO.ico(), c, fx, fy, fz, { sx: 0.09, sy: 0.09, sz: 0.09 });
      for (let j = 0; j < 2; j++) put(W, GEO.ico(), c, x + (W.drng() - 0.5) * s * 1.8, y + s * (0.5 + W.drng() * 0.6), z + (W.drng() - 0.5) * s * 1.5, { sx: 0.07, sy: 0.07, sz: 0.07 });
    }
    W.obstacles.push({ x, z, r: s + 0.4 });
  });
  scatterProps(W, W.more('rocks', Math.round(R * 0.2)), (x, z) => okTree(W, x, z, 1.0), (x, z) => rock(W, x, z, 0.3 + rng() * 0.4));
  Object.assign(W, SKIES.meadow);
  W.extras.push(() => butterflies(W));
}

function butterflies(W) {
  const { rng, group, updaters, T } = W;
  const n = 14;
  const g = butterflyGeo(W.quality === 'low');
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true });
  const u = { uTime: { value: 0 } };
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = u.uTime;
    // the wings beat from high over the back to a little below level; every so often a butterfly glides a while on
    // wings held up in a shallow V, and its body rises and dips with the beats
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 ip = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float ph = uTime * 15.0 + ip.x * 3.0 + ip.z * 2.0;
      float glide = smoothstep(0.55, 0.85, sin(uTime * 0.8 + ip.x * 1.7 + ip.z * 0.9));
      float flap = mix(0.45 + sin(ph) * 0.85, 0.4, glide);
      float ax = abs(transformed.x);
      transformed.y += ax * sin(flap) + cos(ph) * 0.012 * (1.0 - glide);
      transformed.x = sign(transformed.x) * ax * cos(flap);`);
  };
  mat.customProgramCacheKey = () => 'vx-butterfly';
  const im = new THREE.InstancedMesh(g, mat, n);
  const cols = [0xffd23f, 0xff8fc7, 0xffffff, 0x9b5de5, 0xff9f43];
  const bs = [];
  for (let i = 0; i < n; i++) {
    const p = W.sample((x, z) => W.walkSd(x, z) < -2 && !W.nearCentre(x, z, 1)) || { x: 6, z: 6 };
    bs.push({ x: p.x, z: p.z, cx: p.x, cz: p.z, ph: rng() * 10, sp: 0.6 + rng() * 0.6, r: 1.5 + rng() * 2.5 });
    im.setColorAt(i, new THREE.Color(cols[i % cols.length]));
  }
  im.layers.set(LAYER_OVERLAY);
  // (they never leave their island: drawn only when it's in view)
  im.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), (W.R || 12) + 5);
  im.userData.fairWeather = true; // hidden in the storm cutscene
  group.add(im);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1.4, 1.4, 1.4), up = new THREE.Vector3(0, 1, 0);
  updaters.push((dt, t) => {
    u.uTime.value = t;
    bs.forEach((b, i) => {
      const a = t * b.sp + b.ph;
      const x = b.cx + Math.cos(a) * b.r + Math.sin(a * 2.3) * 0.4, z = b.cz + Math.sin(a * 1.3) * b.r;
      const y = (W.floorAt(x, z) ?? 0) + 0.7 + Math.sin(a * 3.1) * 0.35 + Math.sin(a * 0.7) * 0.3;
      q.setFromAxisAngle(up, Math.atan2(x - b.x, z - b.z));
      b.x = x; b.z = z;
      im.setMatrixAt(i, m.compose(p.set(x, y, z), q, s));
    });
    im.instanceMatrix.needsUpdate = true;
  });

  // A butterfly, facing +z, its wings lying flat (y = 0) out to either side of its body: on each side a forewing
  // reaching forwards and out to a rounded tip and a smaller, rounder hindwing behind it, each shaded in its own
  // colours (they multiply the butterfly's colour): darker at the root, full colour across the middle, a dark band
  // round the edge with a pale spot near the forewing's tip; a dark slender body (thorax, abdomen, head) between them
  // and two antennae. low: plain wings, no antennae.
  function butterflyGeo(low) {
    const pos = [], col = [];
    const tri = (a, b, c, ka, kb, kc) => { pos.push(...a, ...b, ...c); col.push(...ka, ...kb, ...kc); };
    const grey = k => [k, k, k];
    const FORE = [[0.012, 0.03], [0.05, 0.08], [0.11, 0.108], [0.16, 0.092], [0.182, 0.06], [0.17, 0.025], [0.12, 0.002], [0.06, -0.004], [0.014, -0.004]];
    const HIND = [[0.014, -0.004], [0.07, -0.016], [0.112, -0.05], [0.112, -0.09], [0.08, -0.122], [0.045, -0.118], [0.022, -0.085], [0.01, -0.035]];
    for (const sg of [-1, 1]) {
      for (const [outline, cx, cz, spot] of [[FORE, 0.07, 0.04, 3], [HIND, 0.05, -0.05, -1]]) {
        const m = outline.length, C = [sg * cx, 0, cz];
        const O = i => [sg * outline[i][0], 0, outline[i][1]];
        // rings part of the way out from the middle: the colour fills to J, then a crisp dark band runs round the edge
        // (shades are linear: 0.1 reads as a deep tone of the colour, 2 as a pale one); the root, at the body, is
        // dusky, and a pale spot sits in the band near the forewing's tip
        const ring = f => i => [C[0] + (O(i)[0] - C[0]) * f, 0, C[2] + (O(i)[2] - C[2]) * f], J = ring(0.84);
        const root = i => Math.abs(outline[i][0]) < 0.03, kI = i => grey(root(i) ? 0.3 : 1.0), kB = i => grey(root(i) ? 0.25 : i === spot ? 2.0 : 0.07);
        const quad = (A, B, ka, kb, i, j) => { tri(A(i), B(i), B(j), ka(i), kb(i), kb(j)); tri(A(i), B(j), A(j), ka(i), kb(j), ka(j)); };
        for (let i = 0; i < m; i++) {
          const j = (i + 1) % m;
          if (low) { tri(C, O(i), O(j), grey(0.92), kB(i).map(v => Math.min(Math.max(v, 0.3), 1)), kB(j).map(v => Math.min(Math.max(v, 0.3), 1))); continue; }
          tri(C, J(i), J(j), grey(0.9), kI(i), kI(j));
          quad(J, O, kB, kB, i, j);
        }
      }
    }
    // the body: a slender four-sided spindle from the tail to the head, thickest at the thorax
    const dark = grey(0.035), R = [[-0.11, 0.004], [-0.03, 0.011], [0.02, 0.014], [0.055, 0.01], [0.07, 0.0]];
    for (let j = 0; j < R.length - 1; j++) for (let k = 0; k < 4; k++) {
      const a0 = (k / 4) * Math.PI * 2, a1 = ((k + 1) / 4) * Math.PI * 2;
      const P = (r, z, a) => [Math.cos(a) * r, 0.006 + Math.sin(a) * r, z];
      const [z0, r0] = R[j], [z1, r1] = R[j + 1];
      tri(P(r0, z0, a0), P(r1, z1, a0), P(r1, z1, a1), dark, dark, dark);
      tri(P(r0, z0, a0), P(r1, z1, a1), P(r0, z0, a1), dark, dark, dark);
    }
    if (!low) for (const sg of [-1, 1]) tri([sg * 0.004, 0.01, 0.058], [sg * 0.05, 0.035, 0.125], [sg * 0.009, 0.01, 0.056], dark, dark, dark);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
}

// a mark on the ice at (x, z): a crack that zigzags and forks, white with its blue depth showing along one side, or a
// streak of shine with a shorter one beside it; and near it a cluster of bubbles frozen in the ice (from a seeded
// source of its own)
function iceMark(W, x, z, y, len, ry) {
  const d = W.drng, c = Math.cos(ry), s = Math.sin(ry), deep = 0x7cc4e8;
  if (d() < 0.55) {
    let px = x - c * len / 2, pz = z + s * len / 2, a = ry;
    for (let k = 0; k < 3; k++) {
      const l = len / 3, na = ry + (d() - 0.5) * 0.9, ex = px + Math.cos(na) * l, ez = pz - Math.sin(na) * l, ox = Math.sin(na) * 0.04, oz = Math.cos(na) * 0.04;
      put(W, GEO.box(), deep, (px + ex) / 2 + ox, y - 0.002, (pz + ez) / 2 + oz, { sx: l + 0.03, sy: 0.01, sz: 0.05, ry: na, kind: 'fx' });
      put(W, GEO.box(), 0xf4fcff, (px + ex) / 2, y, (pz + ez) / 2, { sx: l + 0.03, sy: 0.01, sz: 0.055, ry: na, kind: 'fx' });
      if (k === 1) {
        const bx = px + Math.cos(na + 0.9) * l * 0.3, bz = pz - Math.sin(na + 0.9) * l * 0.3;
        put(W, GEO.box(), deep, bx + Math.sin(na + 0.9) * 0.03, y - 0.002, bz + Math.cos(na + 0.9) * 0.03, { sx: l * 0.6, sy: 0.01, sz: 0.04, ry: na + 0.9, kind: 'fx' });
        put(W, GEO.box(), 0xf4fcff, bx, y, bz, { sx: l * 0.6, sy: 0.01, sz: 0.04, ry: na + 0.9, kind: 'fx' });
      }
      px = ex; pz = ez; a = na;
    }
  } else {
    put(W, GEO.box(), 0xdff4ff, x, y, z, { sx: len, sy: 0.01, sz: 0.13, ry, kind: 'fx' });
    put(W, GEO.box(), 0xdff4ff, x + s * 0.3 + c * 0.2, y, z + c * 0.3 - s * 0.2, { sx: len * 0.45, sy: 0.01, sz: 0.07, ry, kind: 'fx' });
  }
  if (W.quality === 'low') return;
  const e = seeded((Math.round(x * 97) * 131) ^ (Math.round(z * 89) * 7919) ^ 0xb0b);
  const bx = x + (e() - 0.5) * 1.2, bz = z + (e() - 0.5) * 1.2;
  for (let k = 0, n = 3 + Math.floor(e() * 4); k < n; k++) {
    const r = 0.035 + e() * 0.07, px = bx + (e() - 0.5) * 0.5, pz = bz + (e() - 0.5) * 0.5;
    put(W, GEO.cyl(10), 0xf4fcff, px, y - 0.001, pz, { sx: r, sy: 0.008, sz: r, kind: 'fx' });
    put(W, GEO.cyl(10), 0xc8ecfa, px + r * 0.2, y + 0.001, pz - r * 0.2, { sx: r * 0.55, sy: 0.008, sz: r * 0.55, kind: 'fx' });
  }
}

// ---------- frost: an archipelago of snowy islets joined by a frozen lake and ice bridges ----------
function frost(W) {
  const { R, T, seed, rng, clearR } = W;
  const Rm = Math.max(11.5, clearR + 7.5, R * 0.58);
  const main = sdBlob(0, 0, Rm, seed, 0.8);
  const n = R > 26 ? 4 : 3;
  const rs = clamp(R * 0.34, 5.5, 10);
  const sats = [], links = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i - (n - 1) / 2) * (2 * Math.PI / (n + 1)) + (rng() - 0.5) * 0.25;
    const D = main.radiusAt(a) + 3.2 + rs;
    const cx = Math.cos(a) * D, cz = Math.sin(a) * D;
    sats.push({ a, cx, cz, sd: sdBlob(cx, cz, rs, seed + 11 + i, 0.9) });
  }
  // the satellite straight ahead is joined by a wide frozen lake, the others by ice bridges
  const mid = sats.reduce((b, s) => (Math.abs(s.a + Math.PI / 2) < Math.abs(b.a + Math.PI / 2) ? s : b), sats[0]);
  for (const s of sats) {
    const dx = Math.cos(s.a), dz = Math.sin(s.a), e = main.radiusAt(s.a);
    if (s === mid) links.push(sdCapsule(dx * (e - 1.5), dz * (e - 1.5), s.cx - dx * (rs - 2), s.cz - dz * (rs - 2), 4.2));
    else links.push(sdCapsule(dx * (e - 1.5), dz * (e - 1.5), s.cx - dx * (rs - 1.5), s.cz - dz * (rs - 1.5), 1.45));
  }
  // a little skating rink on the main island, so the slippery ice shows up early
  let rink = null, rinkC = null;
  for (let i = 0; i < 20 && !rink; i++) {
    const a = rng() * Math.PI * 2, rr = 2.6, d = clearR + 2.2 + rr + rng() * 2;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (W.spawnPath(x, z, rr + 0.5) || main(x, z) > -(rr + 2)) continue;
    rink = sdBlob(x, z, rr, seed + 31, 0.6); rinkC = [x, z];
  }
  const islands = sdUnion(main, ...sats.map(s => s.sd));
  const ice = rink ? sdUnion(...links, rink) : sdUnion(...links);
  const coast = sdUnion(islands, ...links);
  W.walkSd = coast; W.coastSd = coast;
  W.bound = Math.max(...sats.map(s => Math.hypot(s.cx, s.cz) + rs * 1.15)) + 1;
  W.seaY = -0.85;
  const onIce = (x, z) => (rink && rink(x, z) < 0) || (islands(x, z) > 0.1 && ice(x, z) < 0);
  W.surfaceAt = (x, z) => (onIce(x, z) ? { friction: 0.12, slow: 1, sound: 'ice' } : null);
  W.noBlocks = (x, z) => rink && rink(x, z) < 0.6;
  W.noTuft = (x, z) => onIce(x, z);

  W.ground(islands, { top: T.grass, side: T.cliff, depth: 5, hole: rink, holeDepth: 0 });
  W.ground(ice, { y: -0.05, top: T.ice, side: T.iceSide, depth: 0.9, lip: 0 });
  // the frozen lake's clear depths: a few large, faint pools under its surface, darkest at their middles and fading
  // into the ice at their edges; a rim of frost along the ice's border, white at the edge (and a touch over it) and
  // fading inwards, wandering wider and narrower, a squat heap of snow at a corner or two; and the curling trails
  // of skates across the lake, a figure of eight (and a loop round the rink); from seeded sources of the lake's own
  {
    const lk = seeded(((seed | 0) * 7919) ^ 0x1ce), dx = Math.cos(mid.a), dz = Math.sin(mid.a), e0 = main.radiusAt(mid.a);
    const onLake = (x, z) => ice(x, z) < -0.5 && islands(x, z) > 0.3, low = W.quality === 'low';
    const iceC = new THREE.Color(T.ice);
    const fade = (cx, cz, r) => (p, n, c) => { const k = Math.min(1, Math.hypot(p.x - cx, p.z - cz) / r); c.lerp(iceC, k * k * (3 - 2 * k)); };
    for (let k = 0; k < 5; k++) {
      const t = e0 + 0.6 + lk() * 2.0, w = (lk() - 0.5) * 6, x = dx * t - dz * w, z = dz * t + dx * w, r = 1.5 + lk() * 0.9, sq = 0.6 + lk() * 0.3, ry = lk() * 3;
      if (!onLake(x, z) || ice(x, z) > -r * 0.45) continue;
      put(W, GEO.cyl(24), mix(T.ice, 0x3f9fd8, 0.32), x, -0.049, z, { sx: r, sy: 0.004, sz: r * sq, ry, kind: 'fx', tint: fade(x, z, r * sq) });
    }
    {
      const wand = (x, z) => 0.55 + 0.25 * Math.sin(x * 1.3 + z * 0.7) * Math.cos(z * 1.1 - x * 0.45);
      const band = (x, z) => { const v = ice(x, z); return Math.max(v - 0.06, -(v + wand(x, z))); };
      const B = W.bound, frost = new THREE.Color(0xffffff);
      const g = topGeometry(contours(band, -B, -B, B, B, low ? 0.4 : 0.25), -0.046);
      W.B.add(g, 0xffffff, null, 'fx', (p, n, c) => { const k = Math.min(1, Math.max(0, -ice(p.x, p.z) / wand(p.x, p.z))); c.copy(frost).lerp(iceC, Math.pow(k, 2.2)); });
      g.dispose();
      // (a heap or two of snow at the lake's corners, where its long sides meet the shore: each its own size, squat,
      // half sunk into the snow)
      const corners = [];
      for (const sd of [-1, 1]) {
        const w = sd * 3.9;
        for (let i = 1, prev = null; i <= 60; i++) {
          const t = e0 - 1.5 + i * 0.1, x = dx * t - dz * w, z = dz * t + dx * w, inside = islands(x, z) < 0;
          if (prev !== null && inside !== prev) corners.push([x, z, inside ? 1 : -1]);
          prev = inside;
        }
      }
      const skip = Math.floor(lk() * corners.length);
      corners.forEach(([x, z, into], i) => {
        if (i === skip || i > 3) return;
        const ss = 0.3 + lk() * 0.35, ry = lk() * 3, px = x + dx * into * 0.25, pz = z + dz * into * 0.25;
        put(W, snowMoundGeo(low), 0xffffff, px, -0.12, pz, { sx: ss * 1.6, sy: ss * 0.42, sz: ss * 1.1, ry, kind: 'fx', tint: footTint(0.86, 1.04) });
      });
    }
    const trail = (pts) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
        if (!onLake(x0, z0) && !(rink && rink(x0, z0) < -0.2)) continue;
        put(W, GEO.box(), 0xf4fcff, (x0 + x1) / 2, -0.043, (z0 + z1) / 2, { sx: Math.hypot(x1 - x0, z1 - z0) + 0.02, sy: 0.006, sz: 0.035, ry: -Math.atan2(z1 - z0, x1 - x0), kind: 'fx' });
      }
    };
    const cx = dx * (e0 + 1.6), cz = dz * (e0 + 1.6), pts = [];
    for (let i = 0; i <= 40; i++) { const t = (i / 40) * Math.PI * 2, w = Math.sin(t) * 2.6, u = Math.sin(2 * t) * 0.7; pts.push([cx - dz * w + dx * u, cz + dx * w + dz * u]); }
    trail(pts);
    if (rink) {
      const rc = rinkC, rp = [];
      for (let i = 0; i <= 28; i++) { const t = (i / 28) * Math.PI * 2.2; rp.push([rc[0] + Math.cos(t) * (1.5 - i * 0.012), rc[1] + Math.sin(t) * (1.2 - i * 0.01)]); }
      trail(rp);
    }
  }
  // cracks and frosty streaks on the ice
  scatterProps(W, 26, (x, z) => ice(x, z) < -0.8 && (islands(x, z) > 0.3 || (rink && rink(x, z) < -0.3)), (x, z) => iceMark(W, x, z, -0.045, 0.8 + rng() * 1.4, rng() * 3));
  // snow lies in little heaps where the ice meets the shore, smooth and soft-footed
  for (let i = 0, k = 0; i < 400 && k < 36; i++) {
    const a = W.drng() * 6.283, r = Math.sqrt(W.drng()) * W.bound, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (ice(x, z) > -0.1 || islands(x, z) < 0.05 || islands(x, z) > 0.4) continue;
    const ss = 0.3 + W.drng() * 0.35;
    put(W, snowMoundGeo(W.quality === 'low'), 0xffffff, x, -0.06, z, { sx: ss * 1.3, sy: ss * 0.42, sz: ss, ry: W.drng() * 3, kind: 'fx', tint: footTint(0.88, 1.04) });
    k++;
  }

  plateauField(W, Math.round(3 + R * 0.2), { body: 0x9fd4f2, cap: 0xffffff, step: 0xbfe4f8, sound: 'snow' }, (x, z, ext) => islands(x, z) < -(ext + 2.6) && ice(x, z) > ext + 2);
  // igloo on a satellite
  const ig = sats[(sats.indexOf(mid) + 1) % sats.length];
  {
    const p = W.sample((x, z) => ig.sd(x, z) < -3.4 && W.flatAt(x, z, 2.8, 0.01) !== null && !W.blocked(x, z, 2.8, 0, 3), 80);
    if (p) {
      const { x, z } = p, ry = Math.atan2(-x, -z);
      igloo(W, x, z, ry, { R: 2.0, H: 1.6, tunnel: 2.45 });
      // a sledge leaning on it, and a fishing hole with a rod beside the tunnel
      const fx = Math.sin(ry), fz = Math.cos(ry), sx0 = Math.cos(ry), sz0 = -Math.sin(ry);
      for (const e of [-1, 1]) putL(W, GEO.box(), 0x8a5a3c, x + sx0 * 2.2 + fx * (0.4 + e * 0.22), 0.5, z + sz0 * 2.2 + fz * (0.4 + e * 0.22), { sx: 0.06, sy: 1.2, sz: 0.1, ry, rz: 0.35 });
      for (const t of [-0.3, 0.05, 0.4]) putL(W, GEO.box(), 0xb07a50, x + sx0 * (2.2 - t * 0.36) + fx * 0.4, 0.5 + t, z + sz0 * (2.2 - t * 0.36) + fz * 0.4, { sx: 0.05, sy: 0.07, sz: 0.56, ry, rz: 0.35 });
      W.box(x - 1.45, 0, z - 1.45, x + 1.45, 1.4, z + 1.45, { sound: 'snow' });
      W.box(x - 0.9, 1.4, z - 0.9, x + 0.9, 1.65, z + 0.9, { sound: 'snow' });
      W.obstacles.push({ x, z, r: 2.6 }, { x: x + fx * 2, z: z + fz * 2, r: 0.9 });
    }
  }
  // pine forest along the shores
  W.landmark(); // before the trees and rocks, which grow around it
  scatterProps(W, W.more('trees', Math.round(R * 0.95)), (x, z) => islands(x, z) < -1.4 && islands(x, z) > -5 && ice(x, z) > 1.5 && okTree(W, x, z, 1.2),
    (x, z) => tree(W, 'pine', x, z, 0.8 + rng() * 0.55, 0), 10);
  // snow drifts, shaped by the wind off the sea (it blows the same way across the whole island, give or take): a
  // heap with a long, full, rounded windward slope up to a low crest that rolls over into a soft lip, the short lee
  // face under it faintly blue, a pale blue shadow on the snow at its foot; each its own length, width and height,
  // now and then a smaller one beside it (from a seeded source of the drift's own; the layout and decoration sources
  // are drawn as they always were)
  const wind = ((((seed | 0) % 628) + 628) % 628) / 100, iceC = new THREE.Color(0xbfe0f4), snowC = new THREE.Color(0xf4f9ff);
  scatterProps(W, Math.round(R * 0.6), (x, z) => islands(x, z) < -0.8 && ice(x, z) > 1 && okTree(W, x, z, 0.8), (x, z) => {
    const s = 0.8 + rng() * 1.2, hh = 0.3 + rng() * 0.2, ry0 = rng() * 3, d = W.drng, low = W.quality === 'low';
    for (let k = 0; k < 8; k++) d();
    const e = seeded((Math.round(x * 97) * 131) ^ (Math.round(z * 89) * 7919) ^ 0xd21f);
    const drift = (px, pz, len, wid, ht, ry) => {
      put(W, driftGeo(low), 0xfafcff, px, -0.05, pz, { sx: len, sy: ht, sz: wid, ry, kind: 'solid' });
      // (its shadow: a pale blue patch on the snow along the lee foot, fading out at its edges)
      const fx = Math.cos(ry), fz = -Math.sin(ry), cx = px + fx * len * 0.82, cz = pz + fz * len * 0.82, r = wid * 0.85;
      put(W, GEO.cyl(16), 0xbfe0f4, cx, 0.006, cz, { sx: len * 0.3, sy: 0.004, sz: r, ry, kind: 'fx',
        tint: (p, n, c) => { const q = Math.min(1, Math.hypot(((p.x - cx) * fx + (p.z - cz) * fz) / (len * 0.3), ((p.x - cx) * Math.sin(ry) + (p.z - cz) * Math.cos(ry)) / r)); c.copy(iceC).lerp(snowC, q * q); } });
    };
    const ry = wind + (e() - 0.5) * 0.9, len = s * (1.1 + e() * 0.35), wid = s * (0.95 + e() * 0.3), ht = hh * (0.95 + e() * 0.25);
    drift(x, z, len, wid, ht, ry);
    if (e() < 0.6) {
      const side = e() < 0.5 ? -1 : 1, off = wid * (0.9 + e() * 0.3), back = -len * (0.3 + e() * 0.4), r2 = ry + (e() - 0.5) * 0.6, k2 = 0.4 + e() * 0.25;
      drift(x + Math.cos(ry) * back + Math.sin(ry) * off * side, z - Math.sin(ry) * back + Math.cos(ry) * off * side, len * k2, wid * k2, ht * (k2 + 0.15), r2);
    }
    W.obstacles.push({ x, z, r: s + 0.3 });
  });
  scatterProps(W, W.more('rocks', Math.round(R * 0.3)), (x, z) => islands(x, z) < -1 && ice(x, z) > 1 && okTree(W, x, z, 1), (x, z) => rock(W, x, z, 0.5 + rng() * 0.6, 0, 'ice'));
  // ice floes drifting on the dark water
  scatterProps(W, 30, (x, z) => coast(x, z) > 2 && coast(x, z) < 16, (x, z) => {
    const s = 0.6 + rng() * 1.6, sq = 0.6 + rng() * 0.5, ry = rng() * 3, d = W.drng;
    // a floe: a slab of ice with a paler rim under a cap of snow; a penguin or two stand on the bigger ones
    put(W, GEO.cyl(d() < 0.5 ? 6 : 7), 0xbfe4fa, x, W.seaY + 0.05, z, { sx: s, sy: 0.16, sz: s * sq, ry, kind: 'fx' });
    put(W, GEO.cyl(6), 0xf8fcff, x, W.seaY + 0.14, z, { sx: s * 0.86, sy: 0.06, sz: s * sq * 0.86, ry: ry + 0.2, kind: 'fx' });
    if (s > 1.5 && d() < 0.55) for (let k = 0; k < 1 + (d() < 0.4 ? 1 : 0); k++) penguin(W, x + (d() - 0.5) * s * 0.7, W.seaY + 0.17, z + (d() - 0.5) * s * sq * 0.7, Math.atan2(-x, -z) + (d() - 0.5), 0.9 + d() * 0.3);
  }, 4);
  Object.assign(W, SKIES.frost);
}

// ---------- reef: a sandy crescent around a shallow lagoon, piers and sea stacks ----------
function reef(W) {
  const { R, T, seed, rng, clearR } = W;
  const isl = sdBlob(0, 0, R, seed, 0.8);
  W.radiusAt = isl.radiusAt;
  const b = clamp((R - 2.2 - clearR - 2.5) / 2, 4, 9.5);
  const dL = clearR + 2.5 + b;
  const a = Math.min(b * 1.55, Math.sqrt(Math.max(0, (R * 0.88 - 2.4) ** 2 - dL ** 2)) * 1.05, R * 0.75);
  const lag = sdEllipse(0, -dL, Math.max(a, b * 0.9), b);
  const DEPTH = 0.5;
  W.walkSd = isl; W.coastSd = isl;
  W.floorAt = (x, z) => { const l = lag(x, z); return l < 0 ? -DEPTH * smooth(Math.min(1, -l / 2.2)) : 0; };
  W.surfaceAt = (x, z, y) => {
    const f = W.floorAt(x, z);
    return f < -0.12 && y < f + 0.1 ? { friction: 0.8, slow: 0.68, sound: 'water', splash: true } : null;
  };
  W.topSound = 'wood';
  W.ground(isl, { top: T.grass, side: T.cliff, hole: lag, holeDepth: 0 });
  // lagoon bed: a small heightfield coloured from wet sand to turquoise
  {
    const A = Math.max(a, b * 0.9) + 1, x0 = -A, x1 = A, z0 = -dL - b - 1, z1 = -dL + b + 1, st = 0.5;
    const nx = Math.ceil((x1 - x0) / st), nz = Math.ceil((z1 - z0) / st);
    const pos = [], col = [], idx = [];
    const c0 = new THREE.Color(0xe9c98a), c1 = new THREE.Color(T.lagoonDeep), c = new THREE.Color();
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * st, z = z0 + j * st;
      const l = lag(x, z);
      const y = l < 0 ? W.floorAt(x, z) : -0.03;
      pos.push(x, y, z);
      c.copy(c0).lerp(c1, clamp(-y / DEPTH, 0, 1) * 0.75);
      col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i;
      idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const bed = new THREE.Mesh(g, toon(0xffffff, { vertexColors: true }));
    bed.receiveShadow = true;
    W.group.add(bed);
    W.blockers.push(bed);
    const wl = contours((x, z) => lag(x, z) + 0.05, x0, z0, x1, z1, 0.4);
    const water = new THREE.Mesh(topGeometry(wl, -0.12), toon(T.lagoon, { transparent: true, opacity: 0.6, depthWrite: false }));
    water.layers.set(LAYER_FX);
    water.renderOrder = 2;
    W.group.add(water);
    W.updaters.push((dt, t) => { water.material.opacity = 0.58 + Math.sin(t * 0.9) * 0.05; });
  }
  // piers: plank walkways into the lagoon with a wide end to stand on
  const pier = (x0, z0, x1, z1, end) => {
    const y = 0.32, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const L = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0), w = 1.8;
    const d = W.drng;
    put(W, GEO.box(), 0x9a6a46, cx, y - 0.1, cz, { sx: alongX ? L : w, sy: 0.2, sz: alongX ? w : L });
    // planks of uneven length, a touch askew; piles with a rope band round their heads
    for (let t = 0.2; t < L; t += 0.55) {
      const px = alongX ? Math.min(x0, x1) + t : cx, pz = alongX ? cz : Math.min(z0, z1) + t, len = w + 0.06 + d() * 0.14, skew = (d() - 0.5) * 0.04;
      put(W, GEO.box(), Math.round(t / 0.55) % 2 ? 0xc89466 : d() < 0.2 ? 0xa97549 : 0xb98257, px, y + 0.01, pz, { sx: alongX ? 0.46 : len, sy: 0.04, sz: alongX ? len : 0.46, ry: skew });
    }
    for (let t = 0.6; t < L; t += 1.6) for (const s of [-1, 1]) {
      const px = alongX ? Math.min(x0, x1) + t : cx + s * (w / 2 + 0.05), pz = alongX ? cz + s * (w / 2 + 0.05) : Math.min(z0, z1) + t;
      put(W, GEO.taper(7, 0.85), 0x7a5236, px, y - 0.4, pz, { sx: 0.14, sy: 1.1, sz: 0.14, tint: footTint(0.7, 1.05) });
      put(W, GEO.cyl(7), 0xd9c49a, px, y + 0.05, pz, { sx: 0.14, sy: 0.06, sz: 0.14 });
    }
    W.box(Math.min(x0, x1) - (alongX ? 0 : w / 2), -0.8, Math.min(z0, z1) - (alongX ? w / 2 : 0), Math.max(x0, x1) + (alongX ? 0 : w / 2), y, Math.max(z0, z1) + (alongX ? w / 2 : 0), { sound: 'wood' });
    if (end) {
      const [ex, ez] = end, hw = 2.1, hd = 1.6;
      put(W, GEO.box(), 0x9a6a46, ex, y - 0.1, ez, { sx: hw * 2, sy: 0.2, sz: hd * 2 });
      put(W, GEO.box(), 0xc89466, ex, y + 0.01, ez, { sx: hw * 2 + 0.1, sy: 0.04, sz: hd * 2 + 0.1 });
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        put(W, GEO.taper(7, 0.85), 0x7a5236, ex + sx * hw, y - 0.1, ez + sz * hd, { sx: 0.16, sy: 1.6, sz: 0.16, tint: footTint(0.7, 1.05) });
        put(W, GEO.cyl(7), 0xffffff, ex + sx * hw, y + 0.6, ez + sz * hd, { sx: 0.15, sy: 0.12, sz: 0.15 });
        put(W, GEO.cyl(7), 0xd9c49a, ex + sx * hw, y + 0.42, ez + sz * hd, { sx: 0.155, sy: 0.07, sz: 0.155 });
      }
      // a rope slung between the posts on the lagoon side, a coil of rope, and a rowing boat tied up alongside
      for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) {
        const t = (k + 0.5) / 4, sag = Math.sin(t * Math.PI) * 0.16;
        putL(W, GEO.cyl(5), 0xd9c49a, ex + sx * hw, y + 0.5 - sag, ez - hd + t * hd * 2, { sx: 0.022, sy: hd / 2 + 0.03, sz: 0.022, rx: Math.PI / 2 + (0.5 - t) * 0.5 });
      }
      for (let k = 0; k < 3; k++) put(W, GEO.cyl(10), k % 2 ? 0xc9b48a : 0xd9c49a, ex + hw * 0.55, y + 0.05 + k * 0.045, ez + hd * 0.5, { sx: 0.22 - k * 0.03, sy: 0.045, sz: 0.22 - k * 0.03 });
      rowboat(W, new THREE.Matrix4().compose(new THREE.Vector3(ex - hw - 0.75, -0.2, ez - 0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, Math.PI / 2 + 0.15, 0.03, 'YXZ')), new THREE.Vector3(1, 1, 1)), { paint: 0x4cc9f0, moor: [ex - hw, y + 0.3, ez - hd] });
      W.box(ex - hw, -0.8, ez - hd, ex + hw, y, ez + hd, { top: true, sound: 'wood' });
      W.box(ex + hw - 0.15, y, ez + hd - 0.15, ex + hw + 0.15, y + 0.75, ez + hd + 0.15);
      W.box(ex - hw - 0.15, y, ez - hd - 0.15, ex - hw + 0.15, y + 0.75, ez - hd + 0.15);
      W.box(ex + hw - 0.15, y, ez - hd - 0.15, ex + hw + 0.15, y + 0.75, ez - hd + 0.15);
      W.box(ex - hw - 0.15, y, ez + hd - 0.15, ex - hw + 0.15, y + 0.75, ez + hd + 0.15);
    }
  };
  const A = Math.max(a, b * 0.9);
  const pxA = -A * 0.42, zS = -dL + b * Math.sqrt(1 - (pxA / A) ** 2);
  pier(pxA, zS + 1.4, pxA, -dL - b * 0.25, [pxA, -dL - b * 0.25 - 1.6]);
  const pzB = -dL + b * 0.3, xE = A * Math.sqrt(1 - (0.3) ** 2);
  if (isl(xE + 1.6, pzB) < -1.2) pier(xE + 1.6, pzB, A * 0.2, pzB, null);
  // a sea stack in the lagoon with stepping stones up
  {
    const sx = A * 0.38, sz = -dL - b * 0.35, base = W.floorAt(sx, sz);
    tower(W, sx, sz, 2.2, 2.2, 3.1, base, -0.2, 1, 2, { body: 0xc98a5e, cap: 0x9edb6a, step: 0xd8a070, sound: 'stone' });
    W.obstacles.push({ x: sx, z: sz, r: 3.4 });
  }
  W.noTuft = (x, z) => lag(x, z) < 0.4;
  plateauField(W, Math.round(2 + R * 0.12), { body: 0xe3b27a, cap: 0xf3d9a4, step: 0xeec48c, sound: 'stone' }, (x, z, ext) => lag(x, z) > ext + 2.5);
  // palms along the beach, umbrellas, shells and starfish
  W.landmark(); // before the trees and rocks, which grow around it
  scatterProps(W, W.more('trees', Math.round(R * 0.6)), (x, z) => isl(x, z) < -1.8 && lag(x, z) > 1.6 && okTree(W, x, z, 1.6), (x, z) => tree(W, 'palm', x, z, 0.85 + rng() * 0.45, 0), 10);
  scatterProps(W, 3, (x, z) => lag(x, z) > 2.5 && okTree(W, x, z, 3), (x, z) => {
    const cols = [[0xff6b6b, 0xffffff], [0x4cc9f0, 0xffffff], [0xffd23f, 0xff8fc7]][Math.floor(rng() * 3)], d = W.drng;
    parasol(W, x, 0, z, cols, d() * 3);
    // a striped towel, a beach ball, a bucket and a sandcastle in its shade
    const tr = rng(), tc = Math.cos(tr), ts = Math.sin(tr);
    put(W, GEO.box(), cols[0], x + 0.9, 0.03, z + 0.3, { sx: 0.8, sy: 0.04, sz: 1.6, ry: tr, kind: 'fx' });
    for (const t of [-0.5, 0, 0.5]) put(W, GEO.box(), cols[1], x + 0.9 + ts * t, 0.035, z + 0.3 + tc * t, { sx: 0.8, sy: 0.04, sz: 0.16, ry: tr, kind: 'fx' });
    put(W, GEO.blob(), 0xffffff, x - 0.7, 0.2, z + 0.75, { sx: 0.2, sy: 0.2, sz: 0.2 });
    for (let k = 0; k < 3; k++) put(W, GEO.blob(), [cols[0], 0xffd23f, 0x4cc9f0][k], x - 0.7, 0.2, z + 0.75, { sx: 0.205, sy: 0.205, sz: 0.07, ry: k * 1.05 });
    put(W, GEO.taper(8, 1.3), 0x4cc9f0, x - 0.2, 0.11, z - 0.85, { sx: 0.1, sy: 0.2, sz: 0.1 });
    sandcastle(W, x - 0.85, 0, z - 0.45, 1, mix(T.grass, 0xffffff, 0.1));
    W.box(x - 0.12, 0, z - 0.12, x + 0.12, 2.2, z + 0.12);
    W.obstacles.push({ x, z, r: 1.6 });
  });
  scatterProps(W, Math.round(R * 1.6), (x, z) => isl(x, z) < -1 && lag(x, z) > 0.2 && !W.nearCentre(x, z, 0) && !W.crowded(x, z, 0.4), (x, z) => {
    if (rng() < 0.5) {
      // a scallop shell: a low fan with ribs
      const c = [0xffd6e0, 0xfff1e0, 0xffc9a8][Math.floor(rng() * 3)], ry = rng() * 3;
      put(W, GEO.mound(), c, x, 0, z, { sx: 0.16, sy: 0.08, sz: 0.13, ry, kind: 'fx' });
      for (let k = -1; k <= 1; k++) putL(W, GEO.box(), shade(c, 0.86), x, 0.05, z, { sx: 0.012, sy: 0.05, sz: 0.24, ry: ry + k * 0.5, kind: 'fx' });
    } else {
      const c = [0xff7a6b, 0xffa94d, 0xff8fc7][Math.floor(rng() * 3)], ry = rng() * 3;
      starfish(W, x, 0.005, z, c, ry);
    }
  }, 3);
  // coral and seaweed on the lagoon floor
  scatterProps(W, W.more('rocks', Math.round(b * 2.2)), (x, z) => lag(x, z) < -2.4 && !W.blocked(x, z, 0.8, -0.6, 2) && !W.crowded(x, z, 0.8), (x, z) => rock(W, x, z, 0.22 + rng() * 0.18, W.floorAt(x, z), 'coral', false));
  // tall sea stacks out in the sea
  scatterProps(W, 7, (x, z) => isl(x, z) > 5 && isl(x, z) < 22, (x, z) => {
    let y = W.seaY - 0.5, s = 1.6 + rng() * 1.4;
    const h = 4 + rng() * 6;
    const cols = [0xc98a5e, 0xd8a070, 0xb87a52];
    for (let k = 0; y < h; k++) {
      const hh = 1.2 + rng() * 1.2;
      // each layer a dressed block of rock, a ledge where one sits on the next
      block(W, cols[k % 3], x + (rng() - 0.5) * 0.4, y + hh / 2, z + (rng() - 0.5) * 0.4, s, hh, s * 0.9, { b: 0.12, ry: rng(), tint: footTint(0.86, 1.04) });
      y += hh; s *= 0.88;
    }
    block(W, 0x9edb6a, x, y + 0.12, z, s * 1.1, 0.25, s, { b: 0.06, ry: rng() });
    for (let k = 0; k < 3; k++) { const a = W.drng() * 6.283; put(W, GEO.rock(), cols[k % 3], x + Math.cos(a) * s * 1.1, W.seaY + 0.05, z + Math.sin(a) * s * 1.1, { sx: 0.5, sy: 0.35, sz: 0.42, ry: a }); }
    if (rng() < 0.5) { tree(W, 'palm', x, z, 0.6, y + 0.2); W.colliders.pop(); W.obstacles.pop(); }
  }, 6);
  Object.assign(W, SKIES.reef);
}

// ---------- starfall: floating islets over a sea of clouds, low gravity and jump pads ----------
const STAR_G = 0.6;
function launchVel(from, to, extra = 1.6, gScale = STAR_G) {
  const g = GRAVITY * gScale;
  const apex = Math.max(from.y, to.y) + extra;
  const vy = Math.sqrt(2 * g * (apex - from.y));
  const T = vy / g + Math.sqrt(2 * (apex - to.y) / g);
  return { vel: new THREE.Vector3((to.x - from.x) / T, vy, (to.z - from.z) / T), t: T };
}
function starfall(W) {
  const { R, T, seed, rng, clearR } = W;
  const Rm = Math.max(11.5, clearR + 7.5, R * 0.62);
  const main = sdBlob(0, 0, Rm, seed, 0.9);
  W.walkSd = main; W.coastSd = main; W.radiusAt = main.radiusAt;
  W.hasSea = false; W.voidY = -7; W.gravityScale = STAR_G;
  W.floorAt = (x, z) => (main(x, z) < 0.05 ? 0 : null);
  W.topSound = 'crystal';
  W.ground(main, { top: T.grass, side: T.cliff, depth: 3.2, taper: 1.0, jag: 0.5 });
  underside(W, Rm - 1.1, -3.3, Rm * 1.2, T.leaves);
  for (let i = 0; i < 7; i++) {
    const a = rng() * Math.PI * 2, r = rng() * Rm * 0.6, h = 1.5 + rng() * 2.5;
    put(W, GEO.octa(), T.leaves[i % 3], Math.cos(a) * r, -3.4 - Rm * 0.2 * rng() - h * 0.5, Math.sin(a) * r, { sx: 0.4, sy: h, sz: 0.4, kind: 'glow' });
  }
  const islets = [];
  const fits = (x, z, r) => !islets.some(s => Math.hypot(s.x - x, s.z - z) < s.r + r + 1.4) && main(x, z) > r + 0.6;
  const islet = (x, z, r, top, deco = true) => {
    const cap = [T.cap, 0x9be0c0, 0x7fd0b0][islets.length % 3], d = W.drng;
    // a cushion of turf over jagged rock, turf and vines hanging off its lip (floatIslet), crystals under it
    floatIslet(W, x, z, r, top, cap, [T.leaves[islets.length % 3], T.leaves[(islets.length + 1) % 3]]);
    for (let k = 0; k < 24; k++) d(); // (the crags and turf it had drew these)
    if (deco) {
      put(W, GEO.shard(), T.leaves[islets.length % 3], x + r * 0.3, top - 1.5 - r * 0.9, z - r * 0.2, { sx: 0.22, sy: 0.75, sz: 0.22, rx: Math.PI, kind: 'glow' });
      put(W, GEO.shard(), T.leaves[(islets.length + 1) % 3], x - r * 0.35, top - 1.45 - r * 0.5, z + r * 0.25, { sx: 0.14, sy: 0.5, sz: 0.14, rx: Math.PI, kind: 'glow' });
    }
    for (const [hx, hz] of [[0.92, 0.38], [0.38, 0.92]]) W.box(x - hx * r, top - 1.3, z - hz * r, x + hx * r, top, z + hz * r, { sound: 'crystal' });
    W.box(x - 0.68 * r, top - 1.3, z - 0.68 * r, x + 0.68 * r, top, z + 0.68 * r, { top: true, sound: 'crystal' });
    islets.push({ x, z, r, top });
  };
  // chains of islets that climb away from the main island (each hop is an easy floaty jump)
  const nC = R > 24 ? 3 : 2;
  for (let k = 0; k < nC; k++) {
    const a = -Math.PI / 2 + (k - (nC - 1) / 2) * (nC === 3 ? 1.45 : 1.6) + (rng() - 0.5) * 0.2;
    const r1 = 2.6 + rng() * 0.5, d1 = main.radiusAt(a) + 0.8 + r1;
    let x = Math.cos(a) * d1, z = Math.sin(a) * d1, top = 1.35 + rng() * 0.2, r = r1;
    if (!fits(x, z, r1)) continue;
    islet(x, z, r1, top);
    const hops = R > 26 ? 2 : 1;
    let a2 = a;
    for (let h = 0; h < hops; h++) {
      a2 += (rng() < 0.5 ? -1 : 1) * (0.35 + rng() * 0.2);
      const r2 = 2.3 + rng() * 0.4;
      const nx = x + Math.cos(a2) * (r + 1.0 + r2), nz = z + Math.sin(a2) * (r + 1.0 + r2);
      if (!fits(nx, nz, r2)) break;
      top += 1.25 + rng() * 0.2;
      islet(nx, nz, r2, top);
      x = nx; z = nz; r = r2;
    }
  }
  // jump pads on the main island fling you up to the high islets (and back)
  const pad = (x, y, z, to) => {
    const { vel, t } = launchVel({ x, y, z }, to);
    W.pads.push({ x, y, z, r: 0.85, vel, t });
    // a dais of dark stone ringed with gold and gems round a disc of light with a star on it (starPad)
    starPad(W, x, y, z);
    W.obstacles.push({ x, z, r: 1.5 });
    padRings.push({ x, y, z });
  };
  const padRings = [];
  for (const s of [-1, 1]) {
    const a = Math.PI / 2 + s * (1.1 + rng() * 0.15);
    const e = main.radiusAt(a), rH = 3.1;
    const px = Math.cos(a) * (e - 2.6), pz = Math.sin(a) * (e - 2.6);
    const hx = Math.cos(a) * (e + 2.6 + rH), hz = Math.sin(a) * (e + 2.6 + rH);
    if (!fits(hx, hz, rH)) continue;
    const top = 4.5 + rng() * 0.7;
    islet(hx, hz, rH, top);
    pad(px, 0, pz, { x: hx, y: top, z: hz });
    const bx = hx - Math.cos(a) * rH * 0.45, bz = hz - Math.sin(a) * rH * 0.45;
    pad(bx, top, bz, { x: Math.cos(a) * (e - 6), y: 0, z: Math.sin(a) * (e - 6) });
  }
  W.bound = Math.max(Rm * 1.15, ...islets.map(s => Math.hypot(s.x, s.z) + s.r)) + 1;

  // glowing pulse rings over each pad, soft-edged, and motes of light swirling up from it
  W.extras = [() => {
    const ringGeo = new THREE.PlaneGeometry(1.8, 1.8);
    ringGeo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffb3f0, map: pulseTexture(), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const im = new THREE.InstancedMesh(ringGeo, mat, padRings.length * 2);
    im.layers.set(LAYER_OVERLAY);
    glows(im);
    im.frustumCulled = false;
    W.group.add(im);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    W.updaters.push((dt, t) => {
      padRings.forEach((r, i) => {
        for (let k = 0; k < 2; k++) {
          const f = (t * 0.8 + k * 0.5 + i * 0.17) % 1;
          im.setMatrixAt(i * 2 + k, m.compose(p.set(r.x, r.y + 0.1 + f * 1.4, r.z), q, s.setScalar(1 + f * 0.5)));
        }
      });
      im.instanceMatrix.needsUpdate = true;
      mat.opacity = 0.7 + Math.sin(t * 5) * 0.2;
    });
    if (W.quality === 'low') return;
    const NM = 9, mp = new Float32Array(padRings.length * NM * 3), mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    const mm = new THREE.PointsMaterial({ color: 0xffd8f6, size: 0.1, map: dotTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const motes = new THREE.Points(mg, mm);
    motes.layers.set(LAYER_OVERLAY);
    motes.frustumCulled = false;
    W.group.add(motes);
    W.updaters.push((dt, t) => {
      padRings.forEach((r, i) => {
        for (let k = 0; k < NM; k++) {
          const f = (t * 0.45 + k / NM + i * 0.31) % 1, a = k * 2.4 + t * 1.3 + f * 2, rr = 0.25 + 0.45 * ((k * 0.37) % 1) + f * 0.15, o = (i * NM + k) * 3;
          mp[o] = r.x + Math.cos(a) * rr; mp[o + 1] = r.y + 0.15 + f * 1.9; mp[o + 2] = r.z + Math.sin(a) * rr;
        }
      });
      mg.attributes.position.needsUpdate = true;
      mm.opacity = 0.85;
    });
  }];

  plateauField(W, Math.round(1 + R * 0.08), { body: 0x7a6bb0, cap: T.cap, step: 0x8a7bc0, sound: 'crystal' });
  W.landmark(); // before the trees and rocks, which grow around it
  scatterProps(W, W.more('trees', Math.round(R * 0.55)), (x, z) => okTree(W, x, z, 1.4), (x, z) => tree(W, 'crystal', x, z, 0.8 + rng() * 0.6, 0));
  // tall crystal spires at the rim
  scatterProps(W, 3, (x, z) => main(x, z) < -1.2 && main(x, z) > -3.5 && okTree(W, x, z, 1.2), (x, z) => {
    const c = T.leaves[Math.floor(rng() * 3)], h = 4 + rng() * 3;
    const turn = rng() * 3, d = W.drng;
    // a great crystal out of a mound of rock, smaller ones leaning from its foot (crystalSpire)
    crystalSpire(W, x, z, h, c, turn);
    for (let k = 0; k < 4; k++) d(); // (the rocks round it drew these)
    W.skirts.push({ x, z, y: 0, r: 1.1 });
    W.box(x - 0.6, 0, z - 0.6, x + 0.6, h, z + 0.6, { sound: 'crystal' });
    W.obstacles.push({ x, z, r: 1.4 });
  }, 12);
  scatterProps(W, W.more('rocks', Math.round(R * 0.25)), (x, z) => okTree(W, x, z, 1), (x, z) => rock(W, x, z, 0.3 + rng() * 0.4, 0));
  // distant floating rocks for depth
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2, d = W.bound + 10 + rng() * 45, r = 1 + rng() * 3.5;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, y = -14 + rng() * 30;
    floatIslet(W, x, z, r, y + 0.2, T.cap, null, true);
    if (rng() < 0.5) put(W, GEO.shard(), T.leaves[i % 3], x, y + 0.15, z, { sx: 0.32, sy: 1.1, sz: 0.32, kind: 'glow' });
  }
  Object.assign(W, SKIES.starfall);
}

// ---------- storm: a windswept cliff-top plateau with ruins, under a swirling vortex ----------
function storm(W) {
  const { R, T, seed, rng, clearR, spawnZ } = W;
  const isl = sdBlob(0, 0, R, seed, 1.6);
  W.walkSd = isl; W.radiusAt = isl.radiusAt;
  W.seaY = -9;
  W.windDir = rng() * Math.PI * 2;
  W.ground(isl, { top: T.grass, side: T.cliff, depth: 18, jag: 0.9, taper: -0.6 });
  W.surfaceAt = null;
  const ruin = { body: T.stone, cap: T.moss, step: T.stoneDark, lines: T.stoneDark, sound: 'stone' };

  // a gate arch over the path from where you start
  // as far ahead as the figure's footprint allows, so it frames the view from the start
  let gz = spawnZ - 5.5;
  while (gz < spawnZ - 1.6 && Math.hypot(3, gz) <= clearR + 2.2) gz += 0.5;
  if (Math.hypot(3, gz) > clearR + 2.2) {
    const st = { stone: T.stone, dark: T.stoneDark, moss: T.moss };
    for (const s of [-1, 1]) {
      column(W, s * 3.0, gz, 0.9, 4.08, st);
      W.box(s * 3.0 - 0.6, 0, gz - 0.6, s * 3.0 + 0.6, 4.1, gz + 0.6);
    }
    lintel(W, -3.7, gz, 3.7, gz, 4.45, 0.75, 1.2, st);
    W.box(-3.7, 4.05, gz - 0.6, 3.7, 4.85, gz + 0.6);
    W.obstacles.push({ x: -3, z: gz, r: 1 }, { x: 3, z: gz, r: 1 });
  }
  // a broken colonnade around the pedestal: low stumps can be hopped onto
  const rr = clearR + 4.4;
  if (rr < R - 4) {
    const n = Math.max(8, Math.round((2 * Math.PI * rr) / 3.4));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.2;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (W.spawnPath(x, z, 0.8) || rng() < 0.25 || W.blocked(x, z, 0.8, 0, 3)) continue;
      const roll = rng();
      const h = roll < 0.35 ? 0.5 : roll < 0.6 ? 1.05 : 2.4 + rng() * 2.2;
      // a whole column keeps its capital; a stump ends in a broken course with a loose stone on it
      column(W, x, z, 0.95, h > 2 ? h + 0.24 : h, { stone: T.stone, dark: T.stoneDark, moss: T.moss, whole: h > 2, plinth: 0.24 });
      if (h > 2) {
        W.box(x - 0.62, 0, z - 0.62, x + 0.62, h + 0.24, z + 0.62);
      } else {
        block(W, T.stone, x + 0.1, h + 0.12, z - 0.1, 0.6, 0.24, 0.5, { b: 0.04, ry: rng(), tint: capTint(T.moss, 0.6, 0.95) });
        const ra = W.drng() * 6.283;
        put(W, GEO.rock(), T.stoneDark, x + Math.cos(ra) * 0.95, 0.12, z + Math.sin(ra) * 0.95, { sx: 0.3, sy: 0.2, sz: 0.24, ry: ra });
        W.box(x - 0.62, 0, z - 0.62, x + 0.62, h, z + 0.62, { top: h > 0.9, sound: 'stone' });
      }
      W.obstacles.push({ x, z, r: 0.9 });
    }
  }
  // climbable arches: two pillars and a lintel, with a stump to hop up from
  const arches = [];
  scatterProps(W, Math.round(1 + R * 0.06), (x, z) => !W.nearCentre(x, z, 6) && !W.spawnPath(x, z, 4) && isl(x, z) < -5 && !W.blocked(x, z, 3.4, 0, 3) && !W.crowded(x, z, 3.6)
    && !arches.some(p => Math.hypot(p.x - x, p.z - z) < 10), (x, z) => {
    arches.push({ x, z });
    const alongX = rng() < 0.5, ph = 1.75, L = 4.4;
    const ax = alongX ? 1 : 0, az = alongX ? 0 : 1;
    const st = { stone: T.stone, dark: T.stoneDark, moss: T.moss };
    for (const s of [-1, 1]) {
      const px = x + ax * s * 1.7, pz = z + az * s * 1.7;
      column(W, px, pz, 0.9, ph, { ...st, whole: false, plinth: 0.22 });
      W.box(px - 0.45, 0, pz - 0.45, px + 0.45, ph, pz + 0.45);
    }
    lintel(W, x - ax * L / 2, z - az * L / 2, x + ax * L / 2, z + az * L / 2, ph + 0.2, 0.4, 1.0, st);
    W.box(x - (alongX ? L / 2 : 0.5), ph, z - (alongX ? 0.5 : L / 2), x + (alongX ? L / 2 : 0.5), ph + 0.42, z + (alongX ? 0.5 : L / 2), { top: true, sound: 'stone' });
    // the stump sits off one end of the lintel
    const sx = x + ax * (L / 2 + 0.8), sz = z + az * (L / 2 + 0.8);
    block(W, T.stoneDark, sx, 0.55, sz, 1.1, 1.1, 1.1, { b: 0.07, tint: capTint(T.moss, 0.6, 0.86) });
    W.box(sx - 0.55, 0, sz - 0.55, sx + 0.55, 1.1, sz + 0.55, { top: true, sound: 'stone' });
    W.obstacles.push({ x, z, r: 0.6 }, { x: sx, z: sz, r: 0.8 });
  });
  plateauField(W, Math.round(3 + R * 0.17), ruin);
  // fallen columns
  scatterProps(W, Math.round(R * 0.1), (x, z) => okTree(W, x, z, 2.5) && !W.blocked(x, z, 2, 0, 2), (x, z) => {
    const alongX = rng() < 0.5, L = 2.6;
    // three drums lying end to end, a little apart and each turned its own way, with a band where two meet
    const d = W.drng, turn = { rx: alongX ? 0 : Math.PI / 2, rz: alongX ? Math.PI / 2 : 0 };
    for (let k = 0; k < 3; k++) {
      const t = (k - 1) * (L / 3 + 0.02), dl = L / 3 - 0.03 - (k === 2 ? 0.18 : 0), o = (d() - 0.5) * 0.05;
      put(W, GEO.cyl(10), k % 2 ? shade(T.stone, 0.94) : T.stone, x + (alongX ? t - (k === 2 ? 0.09 : 0) : o), 0.42, z + (alongX ? o : t - (k === 2 ? 0.09 : 0)), { sx: 0.42, sy: dl, sz: 0.42, ...turn, tint: capTint(T.moss, 0.72, 0.9) });
      if (k < 2) put(W, GEO.cyl(10), T.stoneDark, x + (alongX ? t + L / 6 : 0), 0.42, z + (alongX ? 0 : t + L / 6), { sx: 0.45, sy: 0.07, sz: 0.45, ...turn });
    }
    put(W, GEO.rock(), T.stone, x + (alongX ? L / 2 + 0.25 : 0.2), 0.14, z + (alongX ? 0.2 : L / 2 + 0.25), { sx: 0.3, sy: 0.2, sz: 0.26, ry: d() * 6, tint: capTint(T.moss, 0.6, 0.9) });
    W.box(x - (alongX ? L / 2 : 0.42), 0, z - (alongX ? 0.42 : L / 2), x + (alongX ? L / 2 : 0.42), 0.84, z + (alongX ? 0.42 : L / 2), { sound: 'stone' });
    W.obstacles.push({ x, z, r: 1.6 });
  });
  // worn flagstones around the pedestal
  for (let i = 0; i < 70; i++) {
    const a = rng() * Math.PI * 2, r = clearR + 0.5 + rng() * 5.5;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (isl(x, z) > -1 || W.blocked(x, z, 0.4, 0, 1)) continue;
    const fc = rng() < 0.5 ? 0x6a6a78 : 0x5c5c6a, fw = 0.45 + rng() * 0.4, fd = 0.4 + rng() * 0.3, fr = rng() * 0.4;
    // a worn slab: a corner knocked off, a paler patch where feet have polished it
    put(W, GEO.cyl(i % 2 ? 5 : 6), fc, x, 0.015, z, { sx: fw * 0.62, sy: 0.04, sz: fd * 0.62, ry: fr + i, kind: 'fx' });
    if (i % 3 === 0) put(W, GEO.cyl(5), 0x77778a, x + 0.03, 0.02, z, { sx: fw * 0.3, sy: 0.04, sz: fd * 0.28, ry: fr, kind: 'fx' });
  }
  W.landmark(); // before the trees and rocks, which grow around it
  scatterProps(W, W.more('trees', Math.round(R * 0.3)), (x, z) => okTree(W, x, z), (x, z) => tree(W, 'bent', x, z, 0.7 + rng() * 0.4, 0));
  scatterProps(W, W.more('rocks', Math.round(R * 0.45)), (x, z) => okTree(W, x, z, 1), (x, z) => rock(W, x, z, 0.35 + rng() * 0.5, 0));
  // jagged rocks rising from the sea
  scatterProps(W, 9, (x, z) => isl(x, z) > 4 && isl(x, z) < 30, (x, z) => {
    const h = 6 + rng() * 9, s = 1.5 + rng() * 2;
    put(W, GEO.cone(5), T.cliff, x, W.seaY + h / 2, z, { sx: s, sy: h, sz: s, ry: rng() * 3, rz: (rng() - 0.5) * 0.2, tint: footTint(0.7, 1.15) });
    // a shorter fang beside it, rocks awash at its foot
    const a = W.drng() * 6.283;
    put(W, GEO.cone(5), shade(T.cliff, 0.9), x + Math.cos(a) * s * 0.75, W.seaY + h * 0.2, z + Math.sin(a) * s * 0.75, { sx: s * 0.42, sy: h * 0.45, sz: s * 0.42, ry: a, rz: 0.15, tint: footTint(0.7, 1.12) });
    for (let k = 0; k < 3; k++) { const b = W.drng() * 6.283; put(W, GEO.rock(), T.cliff, x + Math.cos(b) * s * 1.05, W.seaY + 0.1, z + Math.sin(b) * s * 1.05, { sx: 0.7, sy: 0.45, sz: 0.6, ry: b }); }
  }, 6);
  cliffFoot(W, isl, { grass: T.moss });

  // wind gusts: every so often a gentle push, with leaves and rain blowing sideways
  W.tuftScale = 1.3; W.sway = 1.8;
  gusts(W, { first: 5 + rng() * 3, len: 3.0, peak: 1.1 });
  Object.assign(W, SKIES.storm);
  W.extras.push(() => leaves(W));
}

// every so often a gust of `len` seconds pushes the player (peak in m/s), from around W.windDir
function gusts(W, { first = 5, len = 3, peak = 1.1, calm = [8, 6] }) {
  W.wind = new THREE.Vector3();
  let wait = first, gust = 0, dir = W.windDir;
  W.updaters.push((dt, t, cam, api) => {
    if (gust > 0) {
      gust -= dt;
      const k = Math.sin(Math.PI * clamp(1 - gust / len, 0, 1));
      W.wind.set(Math.cos(dir) * k * peak, 0, Math.sin(dir) * k * peak);
      if (gust <= 0) { W.wind.set(0, 0, 0); wait = calm[0] + Math.random() * calm[1]; }
    } else if ((wait -= dt) <= 0) {
      gust = len;
      dir = W.windDir + (Math.random() - 0.5) * 1.4;
      api.onGust?.(dir);
    }
  });
}

// a bounce pad on the ground at (x, y, z) that throws the player onto `to`; draw(x, y, z) adds its look
function bouncePad(W, x, y, z, to, gScale, draw) {
  const { vel, t } = launchVel({ x, y, z }, to, 1.6, gScale);
  W.pads.push({ x, y, z, r: 0.85, vel, t });
  draw(x, y, z);
  W.obstacles.push({ x, z, r: 1.5 });
}

function leaves(W) {
  const n = 80, span = 30;
  const pos = new Float32Array(n * 3), seeds = new Float32Array(n), col = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    pos.set([(W.rng() - 0.5) * span, W.rng() * 5, (W.rng() - 0.5) * span], i * 3);
    seeds[i] = W.rng() * 100;
    c.setHex([0x6fa58a, 0x9bc46a, 0xc9a35a, 0x4c9a7a][i % 4]);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pm = new THREE.PointsMaterial({ size: 0.2, vertexColors: true, transparent: true, opacity: 0, depthWrite: false });
  const pts = new THREE.Points(g, pm);
  pts.layers.set(LAYER_OVERLAY);
  pts.frustumCulled = false;
  W.group.add(pts);
  W.updaters.push((dt, t, cam) => {
    if (!cam) return;
    const wl = W.wind.length();
    pm.opacity = Math.min(1, wl * 1.2);
    if (wl < 0.02) return;
    const a = g.attributes.position.array, h = span / 2;
    for (let i = 0; i < n; i++) {
      const s = seeds[i];
      let x = a[i * 3] + (W.wind.x * 9 + Math.sin(t * 3 + s) * 0.6) * dt;
      let y = a[i * 3 + 1] + Math.sin(t * 4 + s * 2) * dt * 1.2;
      let z = a[i * 3 + 2] + (W.wind.z * 9 + Math.cos(t * 2.6 + s) * 0.6) * dt;
      if (y < cam.y - 1.4) y += 4; else if (y > cam.y + 3) y -= 4;
      if (x - cam.x > h) x -= span; else if (x - cam.x < -h) x += span;
      if (z - cam.z > h) z -= span; else if (z - cam.z < -h) z += span;
      a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
    }
    g.attributes.position.needsUpdate = true;
  });
}

// ---------- farm: crop fields behind fences, a red barn and silo, a windmill on the rim; hay trampolines ----------
function farm(W) {
  const { R, T, seed, rng } = W;
  const isl = sdBlob(0, 0, R, seed, 0.8);
  W.walkSd = isl; W.coastSd = isl; W.radiusAt = isl.radiusAt;
  W.ground(isl, { top: T.grass, side: T.cliff });
  W.extras = [];

  // crop fields: tilled soil with rows of wheat, cabbages or carrots, fenced with a gap towards the pedestal
  const fields = [];
  const inField = (x, z, pad = 0) => fields.some(f => Math.abs(x - f.x) < f.hx + pad && Math.abs(z - f.z) < f.hz + pad);
  scatterProps(W, R > 20 ? 3 : 2, (x, z) => !W.nearCentre(x, z, 4) && !W.spawnPath(x, z, 4.5) && isl(x, z) < -5.5
    && !fields.some(f => Math.hypot(f.x - x, f.z - z) < 10) && !W.crowded(x, z, 4), (x, z) => {
    const hx = 2.4 + rng() * 0.8, hz = 1.8 + rng() * 0.5, alongX = hx > hz, crop = Math.floor(rng() * 3);
    fields.push({ x, z, hx, hz });
    // tilled soil with a darker edge, mounded rows with furrows between them, and the crop: clumps of wheat, each
    // stalk nodding under a ripe ear of grains with whiskers, a leaf or two at its foot; cabbages, a pale head
    // wrapped in its outer leaves; or carrots, feathery tops with the carrot's shoulder showing. A scarecrow keeps
    // watch over the field (decoration only: the decoration source is drawn exactly as before, the new detail from
    // a source of its own)
    const d = W.drng, low = W.quality === 'low', e = seeded(((seed | 0) * 7919) ^ (Math.round(x * 97) * 131) ^ Math.round(z * 89) ^ 0xf1e1d);
    put(W, GEO.box(), 0x8a5a3c, x, 0.015, z, { sx: hx * 2 + 0.2, sy: 0.04, sz: hz * 2 + 0.2, kind: 'fx' });
    put(W, GEO.box(), 0x7d5236, x, 0.022, z, { sx: hx * 2 - 0.1, sy: 0.05, sz: hz * 2 - 0.1, kind: 'fx' });
    const across = alongX ? hz : hx, along = alongX ? hx : hz;
    // (one scarecrow an island, in its first field; none where the pumpkin patch has its own)
    const scx = x + (e() - 0.5) * 0.6, scz = z + (e() - 0.5) * 0.6, scare = fields.length === 1 && W.mood?.landmark !== 'pumpkins';
    for (let r = -across + 0.45; r < across - 0.2; r += 0.9) {
      putL(W, GEO.cyl(low ? 6 : 10), 0xa87450, alongX ? x : x + r, 0.0, alongX ? z + r : z, { sx: 0.1, sy: (alongX ? hx : hz) * 2 - 0.3, sz: 0.26, ry: alongX ? 0 : Math.PI / 2, rz: Math.PI / 2, kind: 'fx', tint: footTint(0.72, 1.06) });
      for (let t = -along + 0.4; t < along - 0.3; t += 0.55) {
        const px = (alongX ? x + t : x + r) + (d() - 0.5) * 0.06, pz = (alongX ? z + r : z + t) + (d() - 0.5) * 0.06;
        // (none where the scarecrow stands; the draws are made all the same)
        const show = !scare || Math.hypot(px - scx, pz - scz) > 0.4;
        if (crop === 0) {
          for (let k = 0; k < 3; k++) {
            const a = k * 2.1 + d(), h = 0.5 + d() * 0.16;
            if (show) wheat(px, pz, a, h, k);
          }
          if (show && !low) wheat(px, pz, 1 + e() * 6, 0.42 + e() * 0.14, 3);
          if (show && !low) putL(W, bladeGeo(), 0x9cab48, px, 0.04, pz, { sx: 0.9, sy: 0.3, sz: 0.25, ry: e() * 6.283, kind: 'fx' });
        } else if (crop === 1) {
          const lk = Math.floor(d() * 4), ry = d() * 6;
          const as = [0, 1, 2, 3].map(k => k * 1.57 + d());
          if (!show) continue;
          if (low) {
            put(W, GEO.lump(lk), 0x8fd96a, px, 0.15, pz, { sx: 0.17, sy: 0.14, sz: 0.17, ry, kind: 'fx' });
            for (let k = 0; k < 4; k++) { const a = as[k]; putL(W, GEO.mound(), k % 2 ? 0x6cc357 : 0x5cb04c, px + Math.cos(a) * 0.13, 0.07, pz + Math.sin(a) * 0.13, { sx: 0.14, sy: 0.1, sz: 0.1, ry: -a, rz: 0.9, kind: 'fx' }); }
            continue;
          }
          // the head, tight and paler, the outer leaves spread round its foot
          put(W, GEO.ball(1), 0x9fd872, px, 0.16, pz, { sx: 0.14, sy: 0.12, sz: 0.14, ry, kind: 'fx', tint: footTint(0.8, 1.08) });
          put(W, cabbageGeo(), shade(0x5cb04c, 0.92 + e() * 0.14), px, 0.06, pz, { sx: 0.3, sy: 0.26, sz: 0.3, ry: ry + as[0], kind: 'fx' });
        } else {
          const as = [d(), d(), d()];
          if (!show) continue;
          // feathery tops: stems splaying out, each with sprigs of leaflets
          for (let k = 0; k < (low ? 3 : 5); k++) {
            const a = k < 3 ? k * 2.1 + as[k] : e() * 6.283, lean = 0.3 + (k < 3 ? 0.1 : e() * 0.25), hh = 0.3 + (k % 2) * 0.06;
            putL(W, GEO.cyl(4), 0x5fae4a, px + Math.cos(a) * Math.sin(lean) * hh / 2, 0.07 + Math.cos(lean) * hh / 2, pz + Math.sin(a) * Math.sin(lean) * hh / 2, { sx: 0.012, sy: hh, sz: 0.012, ry: Math.PI / 2 - a, rz: -lean, kind: 'fx' });
            const tx = px + Math.cos(a) * Math.sin(lean) * hh, tz = pz + Math.sin(a) * Math.sin(lean) * hh, ty = 0.07 + Math.cos(lean) * hh;
            for (let j = 0; j < (low ? 1 : 3); j++) putL(W, ivyLeaf(), j % 2 ? 0x4f9a40 : 0x62b44e, tx - Math.cos(a) * j * 0.06, ty - j * 0.07, tz - Math.sin(a) * j * 0.06, { sx: 0.09, sy: 0.09, sz: 0.09, ry: -a + Math.PI / 2 + (j - 1) * 0.9, rx: -0.7, kind: 'fx' });
          }
          put(W, GEO.cone(6), 0xff8a3d, px, 0.07, pz, { sx: 0.075, sy: 0.1, sz: 0.075, rx: Math.PI, kind: 'fx' });
          if (!low) put(W, GEO.ball(1), 0xff9a4d, px, 0.115, pz, { sx: 0.075, sy: 0.03, sz: 0.075, kind: 'fx' });
        }
      }
    }
    // a stalk of wheat at (px, pz), leaning out towards a: a stem, a plump ear of grains nodding a little at its top,
    // golden, paler towards its tip
    function wheat(px, pz, a, h, k) {
      const lean = 0.16, ox = Math.cos(a) * 0.06, oz = Math.sin(a) * 0.06, cols = [0xe4b548, 0xf0c75a, 0xeabd52, 0xf3cf62, 0xe0ae44];
      if (low) {
        putL(W, GEO.cone(4), k ? 0xf0c75a : 0xe4b548, px + ox, 0.06 + h / 2, pz + oz, { sx: 0.035, sy: h, sz: 0.035, ry: -a, rz: -0.14, kind: 'fx' });
        putL(W, GEO.octa(), 0xf7d978, px + ox * 2.4, 0.06 + h, pz + oz * 2.4, { sx: 0.045, sy: 0.12, sz: 0.045, ry: -a, rz: -0.3, kind: 'fx' });
        return;
      }
      const sx = Math.cos(a) * Math.sin(lean), sz = Math.sin(a) * Math.sin(lean), cy = Math.cos(lean);
      putL(W, GEO.cyl(3), shade(cols[k % 5], 0.86), px + ox + sx * h / 2, 0.06 + cy * h / 2, pz + oz + sz * h / 2, { sx: 0.02, sy: h, sz: 0.02, ry: -a, rz: -lean, kind: 'fx', tint: footTint(0.75, 1.05) });
      const tx = px + ox + sx * h, ty = 0.06 + cy * h, tz = pz + oz + sz * h;
      putL(W, earGeo(), cols[(k + 1) % 5], tx, ty - 0.03, tz, { sx: 0.1, sy: 0.21, sz: 0.1, ry: -a, rz: -0.3, kind: 'fx', tint: footTint(0.82, 1.16) });
    }
    // the scarecrow: a post and a cross-bar dressed in a patched shirt, straw at its neck and cuffs, a sack head
    // with a stitched face under a straw hat; facing the pedestal, now and then a crow on its arm
    if (scare) {
      const fy = Math.atan2(-scx, -scz), c = Math.cos(fy), sn = Math.sin(fy);
      const P = (lx, ly, lz) => [scx + lx * c + lz * sn, ly, scz - lx * sn + lz * c];
      const shirt = [0xc0503a, 0x4f7fb8, 0x6f9a4a][Math.floor(e() * 3)], straw = 0xf0cf6a;
      put(W, GEO.cyl(6), 0x8a6a4a, ...P(0, 0.75, 0), { sx: 0.045, sy: 1.5, sz: 0.045, tint: footTint(0.7, 1.04) });
      putL(W, GEO.cyl(6), 0x8a6a4a, ...P(0, 1.13, 0), { sx: 0.035, sy: 1.05, sz: 0.035, ry: fy, rz: Math.PI / 2 });
      // the shirt: a body a little wider at the hem, sleeves along the bar, a patch
      put(W, GEO.taper(6, 0.82), shirt, ...P(0, 0.93, 0), { sx: 0.2, sy: 0.44, sz: 0.13, ry: fy + Math.PI / 6, tint: footTint(0.82, 1.04) });
      for (const sg of [-1, 1]) {
        putL(W, GEO.taper(6, 0.8), shirt, ...P(sg * 0.27, 1.12, 0), { sx: 0.075, sy: 0.36, sz: 0.075, ry: fy, rz: sg * Math.PI / 2 });
        for (let k = 0; k < 3; k++) putL(W, GEO.cone(4), shade(straw, 0.9 + k * 0.06), ...P(sg * (0.48 + 0.04), 1.12 + (k - 1) * 0.035, (k - 1) * 0.03), { sx: 0.025, sy: 0.12, sz: 0.025, ry: fy, rz: -sg * (Math.PI / 2 + (k - 1) * 0.35) });
      }
      put(W, GEO.box(), shade(shirt, 1.25), ...P(0.06, 0.86, 0.066), { sx: 0.08, sy: 0.08, sz: 0.01, ry: fy + 0.2 });
      for (let k = 0; k < 4; k++) putL(W, GEO.cone(4), shade(straw, 0.92 + k * 0.04), ...P((k - 1.5) * 0.04, 1.2, 0), { sx: 0.03, sy: 0.1, sz: 0.03, ry: fy, rz: (k - 1.5) * 0.4 });
      // the head: a sack, two button eyes and a stitched smile; the hat: a wide brim, a crown, a band
      put(W, GEO.ball(1), 0xe3cf9e, ...P(0, 1.37, 0), { sx: 0.13, sy: 0.14, sz: 0.12, tint: footTint(0.88, 1.04) });
      for (const sg of [-1, 1]) put(W, GEO.bead(), 0x3a2a22, ...P(sg * 0.045, 1.4, 0.11), { sx: 0.018, sy: 0.018, sz: 0.012 });
      putL(W, GEO.box(), 0x3a2a22, ...P(0, 1.32, 0.115), { sx: 0.08, sy: 0.01, sz: 0.01, ry: fy });
      put(W, GEO.cyl(12), straw, ...P(0, 1.47, 0), { sx: 0.25, sy: 0.02, sz: 0.25, rx: -0.12, tint: footTint(0.85, 1.05) });
      put(W, GEO.taper(10, 0.8), shade(straw, 0.95), ...P(0, 1.54, 0), { sx: 0.12, sy: 0.13, sz: 0.12 });
      put(W, GEO.cyl(10), 0xb8443a, ...P(0, 1.5, 0), { sx: 0.123, sy: 0.03, sz: 0.123 });
      if (e() < 0.5) {
        const sg = e() < 0.5 ? -1 : 1;
        put(W, GEO.bead(), 0x2b2b33, ...P(sg * 0.38, 1.21, 0), { sx: 0.05, sy: 0.045, sz: 0.07, ry: fy + 0.4 });
        put(W, GEO.bead(), 0x2b2b33, ...P(sg * 0.38, 1.27, 0.05), { sx: 0.032, sy: 0.032, sz: 0.032 });
        putL(W, GEO.cone(4), 0xf0b030, ...P(sg * 0.38, 1.27, 0.09), { sx: 0.012, sy: 0.04, sz: 0.012, ry: fy, rx: Math.PI / 2 });
        putL(W, GEO.box(), 0x2b2b33, ...P(sg * 0.38, 1.2, -0.07), { sx: 0.04, sy: 0.01, sz: 0.07, ry: fy, rx: 0.4 });
      }
    }
    // fence round it, open on the side that faces the pedestal
    const ex = hx + 0.4, ez = hz + 0.4, open = Math.abs(x) > Math.abs(z) ? (x > 0 ? 'w' : 'e') : (z > 0 ? 's' : 'n');
    const sideFence = (ax, az, bx, bz, gap) => {
      if (!gap) return fence(W, ax, az, bx, bz);
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az), k = 0.9 / L;
      fence(W, ax, az, mx - (bx - ax) * k, mz - (bz - az) * k);
      fence(W, mx + (bx - ax) * k, mz + (bz - az) * k, bx, bz);
    };
    sideFence(x - ex, z - ez, x + ex, z - ez, open === 'n');
    sideFence(x - ex, z + ez, x + ex, z + ez, open === 's');
    sideFence(x - ex, z - ez, x - ex, z + ez, open === 'w');
    sideFence(x + ex, z - ez, x + ex, z + ez, open === 'e');
    W.obstacles.push({ x, z, r: 0.1 });
  });
  W.noTuft = (x, z) => inField(x, z, 0.3);
  W.noBlocks = (x, z) => inField(x, z, 0.6);

  // the red barn with its silo
  const barn = W.sample((x, z) => !W.nearCentre(x, z, 5) && !W.spawnPath(x, z, 4) && isl(x, z) < -5.5 && !inField(x, z, 4.5)
    && W.flatAt(x, z, 4, 0.01) !== null && !W.blocked(x, z, 4.2, 0, 3) && !W.crowded(x, z, 4), 150);
  if (barn) {
    const { x, z } = barn, ry = Math.round(Math.atan2(-x, -z) / (Math.PI / 2)) * (Math.PI / 2);
    const fwd = [Math.sin(ry), Math.cos(ry)], side = [Math.cos(ry), -Math.sin(ry)];
    const Hs = house(W, x, z, ry, { w: 4.4, d: 3.6, h: 2.6, roofH: 1.6, wall: 0xd8524a, roof: 0x8a4a3a, door: null, glass: 0xf2cf6b, trim: 0xfff1dc, footing: 0xcfc8b8 });
    // board walls: a batten every half metre on the front and back
    for (const so of [-1, 1]) for (let t = -1.9; t <= 1.91; t += 0.475) put(W, GEO.box(), 0xc4453f, ...Hs.at(t, 1.35, so * 1.81), { sx: 0.05, sy: 2.3, sz: 0.03, ry });
    // (the barn's own parts: small ones bevelled, plain boxes on phones; a seeded source of the barn's own)
    const low = W.quality === 'low', red = 0xd8524a, deep = 0xb8433d, white = 0xfff1dc, iron = 0x3a3352, tile = 0x8a4a3a, straw = 0xf2cf6b, timber = 0x8a5a3c;
    const bit = (c, p, sx, sy, sz, rz = 0, b = 0.02) => low ? put(W, GEO.box(), c, ...p, { sx, sy, sz, ry, rz }) : block(W, c, ...p, sx, sy, sz, { b, ry, rz });
    const hr = seeded(((Math.round(x * 31) * 977) ^ (Math.round(z * 29) * 131)) + 41);
    // the roof's outer face over a point of the front wall's side (its tiles included), where the hood meets it
    const roofO = (up) => 2.14 * (1 - (up - 2.71) / 2.4);
    // big barn doors: two leaves in a white frame, each edged in white with a white X across it, iron straps and a
    // handle, a dark gap between them; loose straws at their foot
    bit(white, Hs.at(0, 1.07, 1.83), 1.8, 2.14, 0.08, 0, 0.025);
    put(W, GEO.box(), 0x2a1c1c, ...Hs.at(0, 1.0, 1.87), { sx: 1.62, sy: 1.96, sz: 0.02, ry });
    for (const e of [-1, 1]) {
      const a = e * 0.405, o = 1.9;
      bit(deep, Hs.at(a, 0.99, o), 0.79, 1.94, 0.06, 0, 0.015);
      for (const up of [0.08, 1.9]) bit(white, Hs.at(a, up, o + 0.035), 0.79, 0.13, 0.04, 0, 0.012);
      for (const s of [-1, 1]) bit(white, Hs.at(a + s * 0.335, 0.99, o + 0.035), 0.12, 1.94, 0.04, 0, 0.012);
      for (const s of [-1, 1]) bit(white, Hs.at(a, 0.99, o + 0.04 + (s + 1) * 0.004), 0.11, 1.94, 0.035, s * 0.353, 0.012);
      if (!low) for (const up of [0.42, 1.56]) put(W, GEO.box(), iron, ...Hs.at(e * 0.68, up, o + 0.065), { sx: 0.3, sy: 0.06, sz: 0.02, ry });
      put(W, GEO.box(), iron, ...Hs.at(e * 0.1, 1.0, o + 0.07), { sx: 0.04, sy: 0.32, sz: 0.04, ry });
    }
    if (!low) for (let k = 0; k < 9; k++) put(W, GEO.box(), k % 2 ? straw : 0xe0b752, ...Hs.at((hr() - 0.5) * 1.8, 0.025, 2.0 + hr() * 0.5), { sx: 0.24 + hr() * 0.2, sy: 0.02, sz: 0.03, ry: hr() * 3 });
    // the hay hood: a gable of its own standing out of the roof over the doors, its face a little proud of the eave
    // and tiled as the roof is; in it the loft's hay door stands open, its two leaves folded back flat, hay spilling
    // over the sill, and a hoist beam juts from its peak with a pulley, a rope and a hook
    const hb = 1.05, ub = 2.3, He = 3.45, of = 2.36, back = 0.5, pitch = Math.PI / 4, S = hb + 0.22, Hr = He + hb * Math.tan(pitch);
    {
      const sh = new THREE.Shape();
      sh.moveTo(-hb, 0); sh.lineTo(hb, 0); sh.lineTo(hb, He - ub); sh.lineTo(0, Hr - ub); sh.lineTo(-hb, He - ub); sh.closePath();
      own(W, new THREE.ExtrudeGeometry(sh, { depth: of - back, bevelEnabled: false }).translate(0, 0, back - of), red, ...Hs.at(0, ub, of), { ry, tint: footTint(0.92, 1.03) });
    }
    // boards on its face, a white band at its foot, white corner boards, two brackets under it
    for (const t of [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9]) {
      const top = He + (hb - Math.abs(t)) * Math.tan(pitch) - 0.05, foot = Math.abs(t) < 0.5 ? 3.6 : ub + 0.1;
      if (top > foot) put(W, GEO.box(), 0xc4453f, ...Hs.at(t, (top + foot) / 2, of + 0.015), { sx: 0.05, sy: top - foot, sz: 0.03, ry });
    }
    bit(white, Hs.at(0, ub + 0.06, of + 0.02), 2 * hb + 0.06, 0.12, 0.07, 0, 0.02);
    for (const s of [-1, 1]) bit(white, Hs.at(s * (hb - 0.03), (ub + He) / 2, of + 0.02), 0.1, He - ub, 0.07, 0, 0.02);
    if (!low) for (const s of [-1, 1]) putL(W, GEO.box(), white, ...Hs.at(s * 0.97, 2.1, 2.06), { sx: 0.07, sy: 0.07, sz: 0.6, ry, rx: -0.7 });
    // the open hay door: a white frame round a dark loft, its leaves folded flat beside it, each with a white X
    put(W, GEO.box(), 0x3a2420, ...Hs.at(0, 3.0, of + 0.02), { sx: 0.8, sy: 1.0, sz: 0.03, ry });
    bit(white, Hs.at(0, 3.55, of + 0.04), 1.0, 0.1, 0.06, 0, 0.015);
    for (const s of [-1, 1]) bit(white, Hs.at(s * 0.45, 3.0, of + 0.04), 0.1, 1.1, 0.06, 0, 0.015);
    bit(white, Hs.at(0, 2.46, of + 0.09), 1.04, 0.08, 0.2, 0, 0.015);
    for (const s of [-1, 1]) {
      const a = s * 0.68;
      bit(deep, Hs.at(a, 3.0, of + 0.05), 0.36, 0.98, 0.04, 0, 0.012);
      for (const up of [2.56, 3.44]) bit(white, Hs.at(a, up, of + 0.08), 0.36, 0.08, 0.03, 0, 0.01);
      if (!low) for (const r of [-1, 1]) put(W, GEO.box(), white, ...Hs.at(a, 3.0, of + 0.08 + (r + 1) * 0.003), { sx: 0.07, sy: 0.86, sz: 0.025, ry, rz: r * 0.27 });
    }
    // hay heaped in the doorway and spilling over the sill, straws sticking out all along it
    for (const [t, up, w, k] of low ? [[-0.08, 2.6, 0.34, 1], [-0.02, 2.5, 0.3, 0]] : [[-0.2, 2.6, 0.24, 1], [0.08, 2.62, 0.26, 2], [0.28, 2.58, 0.16, 3], [-0.02, 2.5, 0.3, 0]])
      put(W, GEO.lump(k), k ? straw : 0xe8c25e, ...Hs.at(t, up, of + (k ? 0.08 : 0.16)), { sx: w, sy: k ? 0.17 : 0.09, sz: k ? 0.12 : 0.1, ry, tint: footTint(0.86, 1.06) });
    for (let k = 0; k < (low ? 4 : 10); k++) {
      const t = (k / (low ? 3 : 9) - 0.5) * 0.66 + (hr() - 0.5) * 0.05;
      putL(W, GEO.box(), k % 3 ? straw : 0xe0b752, ...Hs.at(t, 2.5 + hr() * 0.22, of + 0.16 + hr() * 0.06), { sx: 0.022, sy: 0.22 + hr() * 0.1, sz: 0.022, ry, rz: -t * 2.2 + (hr() - 0.5) * 0.5, rx: 0.9 + hr() * 0.4 });
    }
    // the hoist: a beam out of the peak, a pulley on it, a rope with an iron hook
    bit(timber, Hs.at(0, Hr - 0.32, of + 0.3), 0.14, 0.14, 1.0, 0, 0.03);
    putL(W, GEO.cyl(low ? 8 : 12), 0x6b4a36, ...Hs.at(0, Hr - 0.48, of + 0.68), { sx: 0.11, sy: 0.05, sz: 0.11, ry, rz: Math.PI / 2 });
    put(W, GEO.cyl(5), 0xd9c49a, ...Hs.at(0, Hr - 1.0, of + 0.79), { sx: 0.018, sy: 1.0, sz: 0.018 });
    put(W, GEO.box(), iron, ...Hs.at(0, Hr - 1.52, of + 0.79), { sx: 0.05, sy: 0.08, sz: 0.05, ry });
    putL(W, GEO.cone(4), iron, ...Hs.at(0, Hr - 1.62, of + 0.82), { sx: 0.035, sy: 0.12, sz: 0.035, ry, rx: 2.6 });
    // its roof: three courses of tiles a side, each laid a touch shallower so it steps over the one below, every other
    // course's joints halfway, a shade each; each course runs back from the front until the barn's roof covers it.
    // Phones: one board a side
    {
      const N = low ? 1 : 3, th = 0.09, step = low ? 0 : 0.05, runD = S / Math.cos(pitch), front = of + 0.2;
      for (const sa of [-1, 1]) {
        for (let k = 0; k < N; k++) {
          const t0 = k / N, t1 = Math.min(1, (k + 1) / N + (N > 1 ? 0.07 : 0)), tc = (t0 + t1) / 2, L = runD * (t1 - t0), off = th / 2 + step / 2 - 0.01;
          const ca = sa * (S * tc + Math.sin(pitch) * off), cu = Hr - S * Math.tan(pitch) * tc + Math.cos(pitch) * off, roll = -sa * (pitch - Math.atan2(step, L));
          const hid = roofO(Hr - S * Math.tan(pitch) * t0) - 0.12, len = front - hid, nt = low ? 1 : Math.max(1, Math.round(len / 0.55)), tw = len / nt;
          const edges = [front];
          for (let e = front - (k % 2 && nt > 1 ? tw / 2 : tw); e > hid + 0.08; e -= tw) edges.push(e);
          edges.push(hid);
          for (let j = 0; j < edges.length - 1; j++) {
            const o1 = edges[j], o0 = edges[j + 1], sh = (k % 2 ? 0.9 : 1) * (nt > 1 ? 0.93 + hr() * 0.12 : 1);
            block(W, shade(tile, sh), ...Hs.at(ca, cu, (o0 + o1) / 2), L, th, o1 - o0, { b: 0.028, ry, rz: roll, tint: footTint(0.88, 1.05) });
          }
        }
        // bargeboards along its front
        const lift = (th / 2 + step / 2) / Math.cos(pitch);
        block(W, white, ...Hs.at(sa * S * 0.5, Hr - S * Math.tan(pitch) * 0.5 + lift, front + 0.01), runD + 0.06, 0.2, 0.08, { b: 0.025, ry, rz: -sa * pitch });
      }
      const r0 = roofO(Hr) - 0.1;
      putL(W, GEO.cyl(low ? 8 : 12), shade(tile, 0.82), ...Hs.at(0, Hr + th / Math.cos(pitch) - 0.03, (r0 + front + 0.04) / 2), { sx: 0.11, sy: front + 0.04 - r0, sz: 0.11, ry, rx: Math.PI / 2 });
    }
    // a cupola astride the ridge: louvred on all four sides, white posts at its corners, a pyramid roof; on it the
    // weathercock, a gold rooster over an arrow and the four points
    {
      const c0 = 4.55, cH = 1.05, cw = 0.86, top = c0 + cH, lv = 5.36;
      bit(red, Hs.at(0, c0 + cH / 2, 0), cw, cH, cw, 0, 0.03);
      for (const sa of [-1, 1]) for (const so of [-1, 1]) bit(white, Hs.at(sa * (cw / 2 - 0.02), c0 + cH / 2, so * (cw / 2 - 0.02)), 0.1, cH, 0.1, 0, 0.025);
      for (const [fa, fo, turn] of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1]]) {
        const r2 = ry + turn * Math.PI / 2, n = cw / 2;
        put(W, GEO.box(), 0x2a1c1c, ...Hs.at(fa * (n + 0.005), lv, fo * (n + 0.005)), { sx: 0.5, sy: 0.36, sz: 0.03, ry: r2 });
        for (let i = 0; i < (low ? 2 : 3); i++) {
          const up = lv - 0.12 + i * (low ? 0.24 : 0.12);
          putL(W, GEO.box(), white, ...Hs.at(fa * (n + 0.02), up, fo * (n + 0.02)), { sx: 0.52, sy: 0.05, sz: 0.04, ry: r2, rx: fo || fa ? -0.5 : 0 });
        }
      }
      bit(white, Hs.at(0, top + 0.03, 0), cw + 0.12, 0.08, cw + 0.12, 0, 0.025);
      put(W, GEO.cone(4), tile, ...Hs.at(0, top + 0.36, 0), { sx: 0.8, sy: 0.6, sz: 0.8, ry: ry + Math.PI / 4, tint: footTint(0.85, 1.08) });
      put(W, GEO.ico(), 0xffd23f, ...Hs.at(0, top + 0.67, 0), { sx: 0.07, sy: 0.07, sz: 0.07 });
      put(W, GEO.cyl(6), iron, ...Hs.at(0, top + 0.98, 0), { sx: 0.025, sy: 0.7, sz: 0.025 });
      put(W, GEO.box(), iron, ...Hs.at(0, top + 0.86, 0), { sx: 0.56, sy: 0.025, sz: 0.025, ry });
      put(W, GEO.box(), iron, ...Hs.at(0, top + 0.86, 0), { sx: 0.025, sy: 0.025, sz: 0.56, ry });
      // the arrow, and the rooster standing on it, both facing along the ridge
      const ar = top + 1.12;
      put(W, GEO.box(), iron, ...Hs.at(0, ar, 0), { sx: 0.72, sy: 0.03, sz: 0.03, ry });
      putL(W, GEO.cone(4), 0xffd23f, ...Hs.at(0.4, ar, 0), { sx: 0.07, sy: 0.14, sz: 0.025, ry, rz: -Math.PI / 2 });
      putL(W, GEO.box(), 0xffd23f, ...Hs.at(-0.36, ar, 0), { sx: 0.12, sy: 0.12, sz: 0.02, ry, rz: Math.PI / 4 });
      const rs = 1.25, bd = low ? 0 : 1, gold = 0xffd23f, rx0 = 0, ry0 = ar + 0.15;
      put(W, GEO.ball(bd), gold, ...Hs.at(rx0, ry0, 0), { sx: 0.15 * rs, sy: 0.11 * rs, sz: 0.06 * rs, ry, tint: footTint(0.85, 1.05) });
      putL(W, GEO.ball(bd), gold, ...Hs.at(rx0 + 0.11 * rs, ry0 + 0.08 * rs, 0), { sx: 0.06 * rs, sy: 0.1 * rs, sz: 0.05 * rs, ry, rz: -0.4 });
      put(W, GEO.ball(bd), gold, ...Hs.at(rx0 + 0.15 * rs, ry0 + 0.17 * rs, 0), { sx: 0.055 * rs, sy: 0.055 * rs, sz: 0.045 * rs, ry });
      putL(W, GEO.cone(4), 0xffb02e, ...Hs.at(rx0 + 0.215 * rs, ry0 + 0.16 * rs, 0), { sx: 0.025 * rs, sy: 0.06 * rs, sz: 0.02 * rs, ry, rz: -Math.PI / 2 });
      putL(W, GEO.box(), 0xd9443b, ...Hs.at(rx0 + 0.14 * rs, ry0 + 0.235 * rs, 0), { sx: 0.08 * rs, sy: 0.05 * rs, sz: 0.02 * rs, ry, rz: -0.2 });
      for (let i = 0; i < 3; i++) {
        const a = 0.35 + i * 0.4, L = (0.2 - i * 0.03) * rs;
        putL(W, GEO.ball(bd), i === 1 ? 0xf5c02c : gold, ...Hs.at(rx0 - 0.09 * rs - Math.sin(a) * L * 0.5, ry0 + 0.03 * rs + Math.cos(a) * L * 0.5, 0), { sx: 0.035 * rs, sy: L * 0.55, sz: 0.022 * rs, ry, rz: a });
      }
      put(W, GEO.box(), iron, ...Hs.at(rx0, ar + 0.06, 0), { sx: 0.03, sy: 0.1, sz: 0.03, ry });
    }
    const sx = x + side[0] * 3.3, sz = z + side[1] * 3.3;
    if (!W.blocked(sx, sz, 1.1, 0, 3)) {
      // the silo: staves between hoops, a ribbed dome with a finial, a ladder up its side, a hatch at the foot
      put(W, GEO.cyl(14), 0xd9d4e6, sx, 2.2, sz, { sx: 1.0, sy: 4.4, sz: 1.0, tint: footTint(0.86, 1.03) });
      for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; put(W, GEO.box(), 0xc6c1d4, sx + Math.cos(a) * 1.0, 2.2, sz + Math.sin(a) * 1.0, { sx: 0.03, sy: 4.38, sz: 0.05, ry: -a }); }
      for (const h of [0.5, 1.5, 2.5, 3.5, 4.3]) put(W, GEO.cyl(14), 0x9a95aa, sx, h, sz, { sx: 1.035, sy: 0.1, sz: 1.035 });
      put(W, GEO.dome(), 0x8fa0c0, sx, 4.4, sz, { sx: 1.07, sy: 0.82, sz: 1.07, tint: footTint(0.9, 1.08) });
      put(W, GEO.cyl(8), 0x6f80a0, sx, 5.24, sz, { sx: 0.13, sy: 0.1, sz: 0.13 });
      put(W, GEO.ico(), 0xffd23f, sx, 5.36, sz, { sx: 0.08, sy: 0.08, sz: 0.08 });
      // (the ladder and hatch face the same way as the barn's doors)
      const lx = sx + fwd[0] * 1.07, lz = sz + fwd[1] * 1.07;
      for (const e of [-1, 1]) put(W, GEO.box(), 0x5c5c6a, lx + side[0] * e * 0.2, 2.5, lz + side[1] * e * 0.2, { sx: 0.04, sy: 3.8, sz: 0.04, ry });
      for (let h = 0.8; h < 4.4; h += 0.4) put(W, GEO.box(), 0x5c5c6a, lx, h, lz, { sx: 0.4, sy: 0.035, sz: 0.035, ry });
      put(W, GEO.box(), 0x8a85a0, sx + fwd[0] * 1.0 + side[0] * 0.55, 0.45, sz + fwd[1] * 1.0 + side[1] * 0.55, { sx: 0.5, sy: 0.6, sz: 0.08, ry });
      W.box(sx - 1, 0, sz - 1, sx + 1, 5.1, sz + 1, { sound: 'stone' });
      W.obstacles.push({ x: sx, z: sz, r: 1.6 });
      W.skirts.push({ x: sx, z: sz, y: 0, r: 1.1 });
    }
  }

  // a windmill on the rim, its sails turning faster in the wind
  const mill = W.sample((x, z) => isl(x, z) < -2.4 && isl(x, z) > -5 && !W.spawnPath(x, z, 4) && !W.nearCentre(x, z, 7) && !inField(x, z, 3)
    && W.flatAt(x, z, 1.6, 0.01) !== null && !W.blocked(x, z, 1.8, 0, 3) && !W.crowded(x, z, 2.4), 150);
  if (mill) {
    const { x, z } = mill, a = Math.atan2(-x, -z);
    const fx = Math.sin(a), fz = Math.cos(a), wall = 0xf3e6cf, timber = 0x8a5a3c;
    // a tower that narrows upwards on a course of stones, a gallery half way up, a shingled cap; door and windows
    // face the pedestal
    for (let k = 0; k < 8; k++) { const sa = (k / 8) * Math.PI * 2 + 0.39; putL(W, GEO.bevel(0.1), k % 2 ? 0xcfc8b8 : 0xbdb5a4, x + Math.sin(sa) * 1.12, 0.2, z + Math.cos(sa) * 1.12, { sx: 0.9, sy: 0.4, sz: 0.34, ry: sa }); }
    put(W, GEO.taper(8, 0.74), wall, x, 2.1, z, { sx: 1.15, sy: 4.2, sz: 1.15, tint: footTint(0.9, 1.03) });
    put(W, GEO.cyl(8), timber, x, 2.25, z, { sx: 1.32, sy: 0.08, sz: 1.32 });
    for (let k = 0; k < 8; k++) {
      const sa = (k / 8) * Math.PI * 2 + 0.39, px = x + Math.sin(sa) * 1.27, pz = z + Math.cos(sa) * 1.27, sb = ((k + 1) / 8) * Math.PI * 2 + 0.39;
      put(W, GEO.box(), timber, px, 2.52, pz, { sx: 0.06, sy: 0.5, sz: 0.06 });
      putL(W, GEO.box(), shade(timber, 1.15), x + (Math.sin(sa) + Math.sin(sb)) * 0.635, 2.76, z + (Math.cos(sa) + Math.cos(sb)) * 0.635, { sx: 0.99, sy: 0.05, sz: 0.05, ry: (sa + sb) / 2 });
    }
    // the cap: a dome of five courses of shingles, each lipping out over the one below (a stepped lathe, eight-sided
    // as the tower is), on a timber curb, a gold finial; a boxed windshaft juts from its front for the sails, and a
    // fantail on a frame behind it keeps them to the wind (it turns only when the wind does). Phones: three courses
    const low = W.quality === 'low', capC = 0xb8433d, side = [Math.cos(a), -Math.sin(a)];
    const at = (s0, up, o) => [x + side[0] * s0 + fx * o, up, z + side[1] * s0 + fz * o];
    put(W, GEO.cyl(8), timber, x, 4.2, z, { sx: 0.98, sy: 0.12, sz: 0.98 });
    {
      const N = low ? 3 : 5, H = 1.3, Rb = 1.1, lip = 0.07, R = t => Rb * Math.pow(Math.cos(t * Math.PI / 2), 0.7), pts = [new THREE.Vector2(0.6, 0)];
      for (let k = 0; k < N; k++) {
        const t0 = k / N, t1 = (k + 1) / N;
        pts.push(new THREE.Vector2(R(t0) + lip, H * t0), new THREE.Vector2(Math.max(0.001, R(t1)), H * t1 - (k < N - 1 ? 0.001 : 0)));
      }
      own(W, new THREE.LatheGeometry(pts, 8), capC, x, 4.24, z, { tint: footTint(0.86, 1.08) });
      put(W, GEO.cyl(8), shade(timber, 0.85), x, 4.24 + H + 0.04, z, { sx: 0.07, sy: 0.12, sz: 0.07 });
      put(W, GEO.ball(low ? 0 : 1), 0xffd23f, x, 4.24 + H + 0.18, z, { sx: 0.11, sy: 0.11, sz: 0.11 });
    }
    // (the windshaft's box: red under a little roof, white-trimmed round its mouth)
    block(W, capC, ...at(0, 4.2, 1.05), 0.56, 0.5, 0.62, { b: 0.04, ry: a, tint: footTint(0.9, 1.04) });
    for (const e of [-1, 1]) block(W, shade(capC, 0.85), ...at(e * 0.17, 4.52, 1.1), 0.4, 0.06, 0.6, { b: 0.02, ry: a, rz: -e * 0.5 });
    block(W, 0xfff1dc, ...at(0, 4.2, 1.36), 0.4, 0.4, 0.05, { b: 0.015, ry: a });
    // (the fantail: two struts out from the back of the cap to a wheel of six blades turned across the sails)
    {
      const c = at(0, 4.75, -1.55);
      for (const e of [-1, 1]) {
        const p0 = at(e * 0.14, 4.4, -0.85), p1 = at(e * 0.14, c[1], -1.55), mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
        putL(W, GEO.box(), timber, ...mid, { sx: 0.06, sy: 0.06, sz: Math.hypot(0.7, c[1] - 4.4) + 0.06, ry: a, rx: -Math.atan2(c[1] - 4.4, -0.7) + Math.PI });
      }
      putL(W, GEO.cyl(8), shade(timber, 0.8), ...c, { sx: 0.05, sy: 0.36, sz: 0.05, ry: a, rz: Math.PI / 2 });
      for (let j = 0; j < 6; j++) {
        const th = j * Math.PI / 3 + 0.2, r = 0.25, p = [c[0] + fx * Math.sin(th) * r, c[1] + Math.cos(th) * r, c[2] + fz * Math.sin(th) * r];
        putL(W, GEO.box(), j % 2 ? 0xfff8ec : 0xf3e6cf, ...p, { sx: 0.03, sy: 0.36, sz: 0.15, ry: a, rx: th, tint: footTint(0.85, 1.05) });
      }
      putL(W, GEO.cyl(8), capC, ...c, { sx: 0.07, sy: 0.08, sz: 0.07, ry: a, rz: Math.PI / 2 });
    }
    put(W, GEO.box(), 0xfff8ec, x + fx * 1.12, 0.72, z + fz * 1.12, { sx: 0.86, sy: 1.44, sz: 0.1, ry: a });
    put(W, GEO.box(), 0x7a4e3a, x + fx * 1.16, 0.68, z + fz * 1.16, { sx: 0.66, sy: 1.3, sz: 0.06, ry: a });
    put(W, GEO.ico(), 0xffd23f, x + fx * 1.2 + fz * 0.22, 0.68, z + fz * 1.2 - fx * 0.22, { sx: 0.04, sy: 0.04, sz: 0.04 });
    for (const [sa, up] of [[a + 1.6, 1.5], [a - 1.6, 1.5], [a + 0.9, 3.2]]) {
      const rr = 1.15 * (1 - 0.26 * (up / 4.2)) + 0.01;
      put(W, GEO.box(), 0xfff8ec, x + Math.sin(sa) * rr, up, z + Math.cos(sa) * rr, { sx: 0.5, sy: 0.6, sz: 0.08, ry: sa });
      put(W, GEO.box(), 0x7ec8f0, x + Math.sin(sa) * (rr + 0.03), up, z + Math.cos(sa) * (rr + 0.03), { sx: 0.36, sy: 0.46, sz: 0.06, ry: sa });
    }
    W.box(x - 1.15, 0, z - 1.15, x + 1.15, 4.8, z + 1.15, { sound: 'wood' });
    W.obstacles.push({ x, z, r: 2 });
    W.skirts.push({ x, z, y: 0, r: 1.35 });
    W.extras.push(() => {
      const hub = new THREE.Group(), spin = new THREE.Group();
      hub.position.set(x + Math.sin(a) * 1.45, 4.2, z + Math.cos(a) * 1.45);
      hub.rotation.y = a;
      hub.add(spin);
      // the turning parts, one mesh in colours of its own: the axle's end, a boss with a gold cap, and four sails, each
      // a whip carrying a lattice of bars and a hemlath with the cloth spread under it, and a leading board on the
      // whip's other side. Phones: fewer bars
      const wood = 0x8a5a3c, cloth = 0xfff8ec, parts = [], q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), Sc = new THREE.Vector3();
      const box = new THREE.BoxGeometry(1, 1, 1), whip = bevelBox(0.15, 2.85, 0.11, 0.035), arm = new THREE.Matrix4();
      const sheet = new THREE.BoxGeometry(0.66, 2.15, 0.025);
      const add = (g, c, px, py, pz, sx = 1, sy = 1, sz = 1, rz = 0) => parts.push([g, c, arm.clone().multiply(new THREE.Matrix4().compose(V.set(px, py, pz), q.setFromEuler(E.set(0, 0, rz)), Sc.set(sx, sy, sz)))]);
      arm.identity();
      add(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 8).rotateX(Math.PI / 2), 0x6b4a36, 0, 0, -0.25);
      add(new THREE.CylinderGeometry(0.26, 0.28, 0.2, 10).rotateX(Math.PI / 2), wood, 0, 0, 0.02);
      add(new THREE.SphereGeometry(0.13, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), 0xffd23f, 0, 0, 0.11);
      for (let k = 0; k < 4; k++) {
        arm.makeRotationZ((k * Math.PI) / 2);
        add(whip, wood, 0, 1.45, 0.02);
        add(sheet, cloth, 0.43, 1.78, -0.02);
        add(box, 0xa8754c, -0.16, 1.78, -0.01, 0.16, 2.15, 0.035);
        add(box, wood, 0.78, 1.76, 0.0, 0.06, 2.28, 0.06);
        const nb = low ? 4 : 7;
        for (let j = 0; j < nb; j++) add(box, wood, 0.42, 0.74 + j * (2.08 / (nb - 1)), 0.012, 0.76, 0.05, 0.045);
      }
      const mesh = new THREE.Mesh(mergeColored(parts), toon(0xffffff, { vertexColors: true }));
      box.dispose(); whip.dispose(); sheet.dispose();
      spin.add(mesh);
      hub.traverse(o => { if (o.isMesh) o.castShadow = true; });
      W.group.add(hub);
      W.updaters.push(dt => { spin.rotation.z -= dt * 0.7; });
    });
  }

  // hay trampolines: bounce up onto tall stacks of hay bales (some blocks wait up there)
  const stacks = [];
  // (a trampoline's spring: a ribbed steel coil lying along its length)
  const coil = new THREE.LatheGeometry([0.02, 0.04, 0.02, 0.04, 0.02, 0.04, 0.02, 0.04, 0.02].map((r, i) => new THREE.Vector2(r, (i / 8 - 0.5) * 0.18)), 6);
  scatterProps(W, R > 20 ? 3 : 2, (x, z) => {
    if (W.nearCentre(x, z, 5) || W.spawnPath(x, z, 3) || isl(x, z) > -4 || inField(x, z, 3) || stacks.some(s => Math.hypot(s.x - x, s.z - z) < 8)) return false;
    if (W.flatAt(x, z, 1.8, 0.01) === null || W.blocked(x, z, 1.8, 0, 4) || W.crowded(x, z, 2.2)) return false;
    const d = Math.hypot(x, z), px = x - (x / d) * 3.3, pz = z - (z / d) * 3.3;
    return !W.spawnPath(px, pz, 1) && W.flatAt(px, pz, 1.1, 0.01) !== null && !W.blocked(px, pz, 1.2, 0, 2) && !inField(px, pz, 1.4);
  }, (x, z) => {
    const h = 3.2, w = 2.2, d = Math.hypot(x, z);
    // four layers of square bales, each layer two bales side by side turned across the one below: puffy, well rounded,
    // each a shade of its own (from a seeded source of the stack's own), its ends darker and warmer with a panel of cut
    // straw inset in each, two bands of twine round it
    const dr = W.drng, ts = seeded(((Math.round(x * 97) * 131) ^ (Math.round(z * 89) * 7919)) + 0x7a3);
    for (let k = 0; k < 4; k++) {
      const ww = w - k * 0.06, turn = (k % 2) * Math.PI / 2 + (dr() - 0.5) * 0.06, lx = Math.sin(turn), lz = Math.cos(turn);
      const ends = (p, n, c, box) => {
        c.multiplyScalar(0.9 + 0.14 * (p.y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y));
        if (Math.abs(n.x * lx + n.z * lz) > 0.7) { c.r *= 0.9; c.g *= 0.74; c.b *= 0.58; }
      };
      for (const e of [-1, 1]) {
        const ox = Math.cos(turn) * e * ww / 4, oz = -Math.sin(turn) * e * ww / 4, up = k * 0.8 + 0.4;
        block(W, shade(e > 0 ? 0xf2cf6b : 0xedc55e, 0.95 + ts() * 0.08), x + ox, up, z + oz, ww / 2 - 0.02, 0.77, ww, { b: 0.11, ry: turn, tint: ends });
        for (const t of [-0.28, 0.28]) putL(W, GEO.box(), 0xb07a3c, x + ox - lx * t * ww, up, z + oz - lz * t * ww, { sx: ww / 2 - 0.005, sy: 0.79, sz: 0.06, ry: turn });
        // (the cut straw of each end, a panel of darker straw inset in it)
        for (const sg of [-1, 1]) putL(W, GEO.box(), 0xd99a3a, x + ox + lx * sg * (ww / 2 + 0.005), up, z + oz + lz * sg * (ww / 2 + 0.005), { sx: ww / 2 - 0.26, sy: 0.53, sz: 0.03, ry: turn });
      }
    }
    // wisps of straw sticking out, and lying about its foot
    for (let k = 0; k < 9; k++) {
      const sa = dr() * 6.283, up = k < 4 ? 0.02 : 0.8 * (1 + Math.floor(dr() * 3)), rr = k < 4 ? w * 0.6 + dr() * 0.5 : w * 0.52;
      put(W, GEO.box(), k % 2 ? 0xf2cf6b : 0xd9aa48, x + Math.cos(sa) * rr, up, z + Math.sin(sa) * rr, { sx: 0.34 + dr() * 0.2, sy: 0.025, sz: 0.035, ry: dr() * 3, kind: 'fx' });
    }
    W.box(x - w / 2, 0, z - w / 2, x + w / 2, h, z + w / 2, { top: true, sound: 'grass' });
    stacks.push({ x, z });
    W.obstacles.push({ x, z, r: 1.8 });
    bouncePad(W, x - (x / d) * 3.3, 0, z - (z / d) * 3.3, { x, y: h, z }, 1, (bx, by, bz) => {
      // a low wooden frame with a post at each corner, and in it a puffy straw mattress held by steel springs from
      // every side, heaped in the middle, straws lying across it. Phones: fewer, plainer springs and posts
      const tpad = seeded(((Math.round(bx * 97) * 131) ^ (Math.round(bz * 89) * 7919)) + 0x2b1), low = W.quality === 'low';
      for (const e of [-1, 1]) {
        block(W, 0x8a5a3c, bx, 0.11, bz + e * 0.88, 1.9, 0.22, 0.16, { b: 0.04 });
        block(W, 0x7a4e32, bx + e * 0.88, 0.11, bz, 0.16, 0.22, 1.6, { b: 0.04 });
      }
      for (const sa of [-1, 1]) for (const so of [-1, 1]) {
        if (low) put(W, GEO.box(), 0x6b4a36, bx + sa * 0.86, 0.17, bz + so * 0.86, { sx: 0.18, sy: 0.34, sz: 0.18 });
        else block(W, 0x6b4a36, bx + sa * 0.86, 0.17, bz + so * 0.86, 0.18, 0.34, 0.18, { b: 0.05 });
      }
      block(W, 0x5c3c28, bx, 0.03, bz, 1.62, 0.06, 1.62, { b: 0.02 });
      block(W, 0xe9c75a, bx, 0.14, bz, 1.32, 0.16, 1.32, { b: 0.07, tint: footTint(0.8, 1.06) });
      put(W, GEO.lump(1), 0xf7dc84, bx, 0.2, bz, { sx: 0.6, sy: 0.1, sz: 0.6, tint: footTint(0.85, 1.06) });
      // (the springs: a steel coil each, from the mattress's edge to the frame)
      const ns = low ? 2 : 3;
      for (let side = 0; side < 4; side++) {
        const ax = side < 2 ? (side ? 1 : -1) : 0, az = side < 2 ? 0 : (side === 2 ? 1 : -1);
        for (let i = 0; i < ns; i++) {
          const t = (i + 0.5) / ns * 1.1 - 0.55, cx = bx + ax * 0.73 + (az ? t : 0), cz = bz + az * 0.73 + (ax ? t : 0);
          if (low) putL(W, GEO.cyl(4), 0x9aa0ae, cx, 0.18, cz, { sx: 0.035, sy: 0.18, sz: 0.035, ry: ax ? Math.PI / 2 : 0, rx: Math.PI / 2 });
          else putL(W, coil, 0x9aa0ae, cx, 0.18, cz, { ry: ax ? Math.PI / 2 : 0, rx: Math.PI / 2 });
        }
      }
      for (let k = 0; k < (low ? 3 : 7); k++) {
        const a = tpad() * 6.283, r = 0.15 + tpad() * 0.4;
        put(W, GEO.box(), k % 2 ? 0xe0b752 : 0xd9aa48, bx + Math.cos(a) * r, 0.235 + 0.02 * (1 - r / 0.55), bz + Math.sin(a) * r, { sx: 0.4, sy: 0.02, sz: 0.05, ry: tpad() * 3 });
      }
    });
  }, 40);
  coil.dispose();

  // grazing sheep and round hay bales to hop on
  scatterProps(W, Math.round(2 + R * 0.12), (x, z) => okTree(W, x, z, 2) && !inField(x, z, 1.5), (x, z) => {
    const ry = rng() * Math.PI * 2, fx = Math.sin(ry), fz = Math.cos(ry);
    sheep(W, x, z, ry);
    W.box(x - 0.5, 0, z - 0.5, x + 0.5, 0.8, z + 0.5, { sound: 'grass' });
    W.obstacles.push({ x, z, r: 0.9 });
  });
  scatterProps(W, Math.round(1 + R * 0.08), (x, z) => okTree(W, x, z, 2.5) && !inField(x, z, 2) && W.flatAt(x, z, 1.4, 0.01) !== null, (x, z) => {
    const r = 0.6, L = 1.2, alongX = rng() < 0.5;
    bale(W, x, 0, z, r, L, alongX);
    W.obstacles.push({ x, z, r: 1.2 });
  });
  W.landmark(); // before the trees and rocks, which grow around it
  scatterProps(W, W.more('trees', Math.round(R * 0.35)), (x, z) => okTree(W, x, z) && !inField(x, z, 2), (x, z) => tree(W, 'round', x, z, 0.75 + rng() * 0.45, 0));
  scatterProps(W, Math.round(R * 0.4), (x, z) => okTree(W, x, z, 1) && !inField(x, z, 1), (x, z) => {
    const s = 0.45 + rng() * 0.3;
    bush(W, x, 0, z, s, T.leaves[Math.floor(rng() * T.leaves.length)], rng() * 3);
    W.obstacles.push({ x, z, r: s + 0.4 });
  });
  Object.assign(W, SKIES.farm);
}

// ---------- frostwood: a snowy pine forest, a log cabin and a frozen stream; deep snowdrifts slow you ----------
function frostwood(W) {
  const { R, T, seed, rng, clearR } = W, late = [];
  const isl = sdBlob(0, 0, R, seed, 0.9);
  W.walkSd = isl; W.coastSd = isl; W.radiusAt = isl.radiusAt;
  W.seaY = -1.4;
  // a frozen stream winding across the island behind the pedestal
  const zc = -(clearR + 4.2 + rng() * 1.5), tilt = (rng() - 0.5) * 0.5;
  const pts = [];
  for (let i = 0; i <= 6; i++) { const x = -R - 2 + (i / 6) * (2 * R + 4); pts.push([x, zc + x * tilt + Math.sin(i * 1.7 + seed) * 1.4]); }
  const stream = sdUnion(...pts.slice(1).map((p, i) => sdCapsule(pts[i][0], pts[i][1], p[0], p[1], 1.25)));
  // deep snowdrifts
  const drifts = [];
  for (let i = 0; i < 60 && drifts.length < (R > 20 ? 5 : 3); i++) {
    const rd = 2 + rng() * 1.2, a = rng() * Math.PI * 2, d = clearR + 3 + rd + rng() * (R * 0.85 - (clearR + 3 + rd) - rd);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (W.spawnPath(x, z, rd + 1) || isl(x, z) > -(rd + 1.5) || stream(x, z) < rd + 1 || drifts.some(o => Math.hypot(o.x - x, o.z - z) < o.rd + rd + 2.5)) continue;
    drifts.push({ x, z, rd, sd: sdBlob(x, z, rd, seed + 40 + i, 0.5) });
  }
  const DRIFT = 0.18;
  const inDrift = (x, z) => drifts.some(o => o.sd(x, z) < 0);
  const onIce = (x, z) => stream(x, z) < 0 && isl(x, z) < 0;
  W.floorAt = (x, z) => (inDrift(x, z) ? DRIFT : 0);
  W.surfaceAt = (x, z, y) => {
    if (onIce(x, z)) return { friction: 0.14, slow: 1, sound: 'ice' };
    if (y < DRIFT + 0.08 && inDrift(x, z)) return { friction: 0.9, slow: 0.55, sound: 'snow' };
    return null;
  };
  W.noTuft = (x, z) => onIce(x, z) || inDrift(x, z);
  W.noBlocks = (x, z) => stream(x, z) < 0.5;

  W.ground(isl, { top: T.grass, side: T.cliff, depth: 5, hole: stream, holeDepth: 0.12, holeColor: T.iceSide });
  W.ground((x, z) => Math.max(stream(x, z), isl(x, z) + 0.2), { y: -0.04, top: T.ice, side: T.iceSide, depth: 0.3, lip: 0 });
  for (const o of drifts) {
    const b = o.rd * 1.4;
    W.ground(o.sd, { y: DRIFT, top: 0xffffff, side: 0xe3ecfa, depth: DRIFT + 0.02, lip: 0.12, lipDepth: 0.1, rect: [o.x - b, o.z - b, o.x + b, o.z + b], cliffKind: 'solid', step: 0.3 });
    for (let k = 0; k < 5; k++) {
      const a = rng() * Math.PI * 2, r = rng() * o.rd * 0.6;
      put(W, GEO.dome(), 0xffffff, o.x + Math.cos(a) * r, DRIFT - 0.02, o.z + Math.sin(a) * r, { sx: 0.8 + rng() * 0.6, sy: 0.18 + rng() * 0.1, sz: 0.7 + rng() * 0.5, ry: rng() * 3, kind: 'fx' });
    }
  }
  // ice cracks
  scatterProps(W, 14, (x, z) => stream(x, z) < -0.5 && isl(x, z) < -0.5, (x, z) => iceMark(W, x, z, -0.03, 0.6 + rng() * 0.9, rng() * 3));

  // the log cabin, lights on
  const cab = W.sample((x, z) => !W.nearCentre(x, z, 5) && !W.spawnPath(x, z, 4) && isl(x, z) < -5 && stream(x, z) > 4 && !inDrift(x, z)
    && drifts.every(o => Math.hypot(o.x - x, o.z - z) > o.rd + 4) && W.flatAt(x, z, 3.2, 0.01) !== null && !W.blocked(x, z, 3.2, 0, 3), 150);
  if (cab) {
    const { x, z } = cab, ry = Math.round(Math.atan2(-x, -z) / (Math.PI / 2)) * (Math.PI / 2);
    const fwd = [Math.sin(ry), Math.cos(ry)], side = [Math.cos(ry), -Math.sin(ry)];
    const Hs = house(W, x, z, ry, { w: 3.4, d: 2.8, h: 2.1, roofH: 1.2, wall: 0x8a5a3c, roof: 0xfafcff, door: 0x5c3a28, glass: 0xffd27a, trim: null, chimney: 0x8f8aa8, footing: 0x9a96ad,
      lit: true, icicles: true, smoke: true });
    // log walls: a groove between every two logs on all four sides, the logs' ends crossing at the corners
    for (let y = 0.42; y < 2.1; y += 0.42) {
      for (const so of [-1, 1]) {
        put(W, GEO.box(), 0x6b4a36, ...Hs.at(0, y, so * 1.412), { sx: 3.42, sy: 0.05, sz: 0.04, ry });
        put(W, GEO.box(), 0x6b4a36, ...Hs.at(so * 1.712, y, 0), { sx: 0.04, sy: 0.05, sz: 2.82, ry });
      }
    }
    for (const sa of [-1, 1]) for (const so of [-1, 1]) for (let k = 0; k < 5; k++) {
      const y = 0.22 + k * 0.42;
      putL(W, GEO.cyl(8), k % 2 ? 0xb07a50 : 0xa06e46, ...Hs.at(sa * 1.75, y, so * 1.5), { sx: 0.2, sy: 0.34, sz: 0.2, ry, rx: Math.PI / 2 });
      putL(W, GEO.cyl(8), 0xe2c08c, ...Hs.at(sa * 1.75, y, so * 1.675), { sx: 0.13, sy: 0.012, sz: 0.13, ry, rx: Math.PI / 2 });
      putL(W, GEO.cyl(8), k % 2 ? 0xa06e46 : 0xb07a50, ...Hs.at(sa * 1.85, y + 0.21, so * 1.4), { sx: 0.2, sy: 0.34, sz: 0.2, ry, rz: Math.PI / 2 });
      putL(W, GEO.cyl(8), 0xe2c08c, ...Hs.at(sa * 2.025, y + 0.21, so * 1.4), { sx: 0.13, sy: 0.012, sz: 0.13, ry, rz: Math.PI / 2 });
    }
    // a wreath on the door, a lantern beside it
    for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283; put(W, GEO.ico(), k % 4 ? 0x2f7a5a : 0xd9443b, ...Hs.at(Math.cos(a) * 0.15, 0.95 + Math.sin(a) * 0.15, 1.5), { sx: 0.07, sy: 0.07, sz: 0.05 }); }
    put(W, GEO.box(), 0x3a2a20, ...Hs.at(0.62, 1.52, 1.5), { sx: 0.05, sy: 0.05, sz: 0.2, ry });
    put(W, GEO.box(), 0xffd27a, ...Hs.at(0.62, 1.36, 1.58), { sx: 0.14, sy: 0.2, sz: 0.14, ry, kind: 'glow' });
    put(W, GEO.cone(4), 0x3a2a20, ...Hs.at(0.62, 1.52, 1.58), { sx: 0.13, sy: 0.1, sz: 0.13, ry: ry + Math.PI / 4 });
    // stacked firewood between two stakes, the cut ends showing; a chopping block with an axe in it
    const wx = x + side[0] * 2.4 + fwd[0] * 0.6, wz = z + side[1] * 2.4 + fwd[1] * 0.6;
    for (let k = 0; k < 9; k++) {
      const col = k % 3, row = Math.floor(k / 3), px = wx + side[0] * (col - 1) * 0.32 + (row % 2) * side[0] * 0.08, py = 0.17 + row * 0.29, pz = wz + side[1] * (col - 1) * 0.32 + (row % 2) * side[1] * 0.08;
      putL(W, GEO.cyl(7), k % 2 ? 0xb07a50 : 0x9a6b4f, px, py, pz, { sx: 0.16, sy: 1.0, sz: 0.16, ry, rx: Math.PI / 2 });
      for (const e of [-1, 1]) putL(W, GEO.cyl(7), 0xe2c08c, px + fwd[0] * e * 0.503, py, pz + fwd[1] * e * 0.503, { sx: 0.12, sy: 0.01, sz: 0.12, ry, rx: Math.PI / 2 });
    }
    for (const e of [-1, 1]) put(W, GEO.box(), 0x6b4a36, wx + side[0] * e * 0.55, 0.5, wz + side[1] * e * 0.55, { sx: 0.07, sy: 1.0, sz: 0.07, ry });
    put(W, GEO.mound(), 0xfafcff, wx, 0.98, wz, { sx: 0.5, sy: 0.12, sz: 0.5 });
    W.box(wx - 0.6, 0, wz - 0.6, wx + 0.6, 0.6, wz + 0.6, { sound: 'wood' });
    late.push(() => {
      // (close by the cabin, where no block lies: added last, so they move nothing)
      const [bx, , bz] = Hs.at(-2.15, 0, 0.5), [mx, , mz] = Hs.at(0.85, 0, 1.95);
      stump(W, bx, bz, 0, { r: 0.3, h: 0.42 });
      putL(W, GEO.box(), 0x8a5a3c, bx + 0.12, 0.72, bz, { sx: 0.045, sy: 0.6, sz: 0.045, rz: -0.5 });
      putL(W, GEO.box(), 0x8f8aa8, bx - 0.04, 0.5, bz, { sx: 0.2, sy: 0.12, sz: 0.04, rz: -0.5 });
      W.box(bx - 0.3, 0, bz - 0.3, bx + 0.3, 0.45, bz + 0.3, { sound: 'wood' });
      snowman(W, mx, mz, ry + 0.4);
      W.box(mx - 0.3, 0, mz - 0.3, mx + 0.3, 1.5, mz + 0.3, { sound: 'snow' });
    });
  }

  // the forest: tall pines, stumps and snowy rocks
  plateauField(W, Math.round(2 + R * 0.12), { body: 0x9fb8dc, cap: 0xffffff, step: 0xbfd0ea, sound: 'snow' }, (x, z, ext) => stream(x, z) > ext + 2.5 && !inDrift(x, z));
  W.landmark(); // before the trees and rocks, which grow around it
  scatterProps(W, W.more('trees', Math.round(R * 1.3)), (x, z) => okTree(W, x, z, 1.2) && stream(x, z) > 1.8 && !inDrift(x, z), (x, z) => tree(W, 'pine', x, z, 0.9 + rng() * 0.7, 0), 10);
  scatterProps(W, Math.round(R * 0.25), (x, z) => okTree(W, x, z, 1) && stream(x, z) > 1.2 && !inDrift(x, z), (x, z) => {
    stump(W, x, z, 0);
    W.box(x - 0.35, 0, z - 0.35, x + 0.35, 0.55, z + 0.35, { top: false, sound: 'wood' });
    W.obstacles.push({ x, z, r: 0.7 });
  });
  scatterProps(W, Math.round(R * 0.25), (x, z) => okTree(W, x, z, 1) && stream(x, z) > 1.2 && !inDrift(x, z), (x, z) => {
    const s = 0.45 + rng() * 0.5;
    rock(W, x, z, s, 0);
    put(W, GEO.dome(), 0xffffff, x, s * 0.55, z, { sx: s * 0.85, sy: s * 0.35, sz: s * 0.8, ry: rng() * 3 });
  });
  // snow heaped along the stream's banks
  for (let i = 0, k = 0; i < 400 && k < 30; i++) {
    const a = W.drng() * 6.283, r = Math.sqrt(W.drng()) * R, x = Math.cos(a) * r, z = Math.sin(a) * r, sd = stream(x, z);
    if (sd < 0.05 || sd > 0.45 || isl(x, z) > -0.8) continue;
    const ss = 0.3 + W.drng() * 0.35;
    put(W, GEO.mound(), 0xffffff, x, -0.03, z, { sx: ss * 1.3, sy: ss * 0.45, sz: ss, ry: W.drng() * 3, kind: 'fx' });
    k++;
  }
  late.forEach(f => f());
  Object.assign(W, SKIES.frostwood);
}

// ---------- cove: a rocky crescent around a deep bay with an old shipwreck; giant clams bounce you up the rocks ----------
function cove(W) {
  const { R, T, seed, rng, clearR } = W;
  const isl = sdBlob(0, 0, R, seed, 0.9);
  const bR = clamp(R * 0.45, 5, 11), zn = -(clearR + 3), bb = bR * 1.3;
  const bay = sdEllipse(0, zn - bb, bR, bb), bz = zn - bb * 0.6;
  const land = (x, z) => Math.max(isl(x, z), -bay(x, z));
  W.walkSd = land; W.coastSd = land; W.radiusAt = isl.radiusAt;
  W.ground(land, { top: T.grass, side: T.cliff, depth: 5, jag: 0.6 });

  // rock stacks to bounce up to, each with a giant clam in front
  const stacks = [];
  scatterProps(W, R > 20 ? 3 : 2, (x, z) => {
    if (W.nearCentre(x, z, 5) || W.spawnPath(x, z, 3) || land(x, z) > -4 || stacks.some(s => Math.hypot(s.x - x, s.z - z) < 9)) return false;
    if (W.flatAt(x, z, 1.8, 0.01) === null || W.blocked(x, z, 1.8, 0, 4) || W.crowded(x, z, 2.2)) return false;
    const d = Math.hypot(x, z), px = x - (x / d) * 3.3, pz = z - (z / d) * 3.3;
    return !W.spawnPath(px, pz, 1) && land(px, pz) < -1.5 && W.flatAt(px, pz, 1.1, 0.01) !== null && !W.blocked(px, pz, 1.2, 0, 2);
  }, (x, z) => {
    const h = 3.6 + rng() * 0.5, d = Math.hypot(x, z);
    rockStack(W, x, z, h);
    stacks.push({ x, z });
    W.obstacles.push({ x, z, r: 1.8 });
    const ry = Math.atan2(x, z);
    bouncePad(W, x - (x / d) * 3.3, 0, z - (z / d) * 3.3, { x, y: h, z }, 1, (bx, by, bz) => {
      clam(W, bx, 0, bz, ry);
    });
  }, 40);

  // the old shipwreck, half sunk in the bay
  {
    const wx = bR * 0.15, wz = bz - bR * 0.2, ry = 0.5 + rng() * 0.4;
    const plank = 0x8a5a3c, d = W.drng;
    // a ship lying over in the shallows, bow towards the open sea, half under water
    const M0 = new THREE.Matrix4().compose(new THREE.Vector3(wx, W.seaY - 0.55, wz), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.42, ry - Math.PI / 2, 0.07, 'YXZ')), new THREE.Vector3(1, 1, 1));
    coveWreck(W, M0, { L: 9, wood: 0x8a5a3c, dark: 0x5c3a28, sail: 0xe9dfcf });
    // flotsam: planks, a barrel bobbing, a crate
    // (planks adrift, some still nailed to a cross-piece; barrels bobbing, each riding a little over on its side)
    const fl = seeded(Math.round(wx * 31 - wz * 17) + 5);
    for (let k = 0; k < 6; k++) {
      const fx = wx + (rng() - 0.5) * bR, fz = wz + (rng() - 0.5) * bR * 1.5, len = 1 + rng(), ry = rng() * 3, c = k % 2 ? plank : 0x9a6b4f, tilt = (fl() - 0.5) * 0.12;
      putL(W, plankGeo(k), c, fx, W.seaY + 0.05, fz, { sx: len, sz: 0.6, ry: ry + Math.PI / 2, rz: tilt, kind: 'fx' });
      if (fl() < 0.5) {
        // (a piece of deck: a second plank beside it, shorter, and a batten nailed across the two)
        const ax = Math.sin(ry), az = Math.cos(ry), l2 = len * (0.55 + fl() * 0.3), sh = -(len - l2) / 2, bt = -len * 0.25;
        putL(W, plankGeo(k + 1), shade(c, 0.94), fx + az * 0.27 + ax * sh, W.seaY + 0.05, fz - ax * 0.27 + az * sh, { sx: l2, sz: 0.6, ry: ry + Math.PI / 2, rz: -tilt, kind: 'fx' });
        putL(W, plankGeo(k + 2), shade(c, 0.82), fx + az * 0.135 + ax * bt, W.seaY + 0.085, fz - ax * 0.135 + az * bt, { sx: 0.68, sz: 0.4, ry: ry + (fl() - 0.5) * 0.12, kind: 'fx' });
      }
    }
    for (let k = 0; k < 2; k++) {
      const a = d() * 6.283, r = 4.5 + d() * 2, fx = wx + Math.cos(a) * r, fz = wz + Math.sin(a) * r;
      if (land(fx, fz) < 0.6) continue;
      W.B.add(barrelGeo(W.quality === 'low'), 0xffffff, new THREE.Matrix4().compose(new THREE.Vector3(fx, W.seaY + 0.06, fz), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.2, a, 0.1, 'YXZ')), new THREE.Vector3(0.3, 0.8, 0.3)));
    }
  }

  // crates, barrels and lanterns along the beach
  scatterProps(W, Math.round(R * 0.3), (x, z) => land(x, z) < -1.5 && okTree(W, x, z, 1.5), (x, z) => {
    if (rng() < 0.5) {
      crate(W, x, 0, z, 0.8, rng());
      W.box(x - 0.45, 0, z - 0.45, x + 0.45, 0.8, z + 0.45, { top: true, sound: 'wood' });
    } else {
      barrel(W, x, 0, z);
      W.box(x - 0.38, 0, z - 0.38, x + 0.38, 0.9, z + 0.38, { sound: 'wood' });
    }
    W.skirts.push({ x, z, y: 0, r: 0.6 });
    W.obstacles.push({ x, z, r: 0.9 });
  });
  plateauField(W, Math.round(2 + R * 0.12), { body: T.cliff, cap: T.cap, step: T.dirt, sound: 'stone' }, (x, z, ext) => land(x, z) < -(ext + 2.2));
  W.landmark(); // before the trees and rocks, which grow around it
  scatterProps(W, W.more('trees', Math.round(R * 0.4)), (x, z) => okTree(W, x, z, 1.6), (x, z) => tree(W, 'palm', x, z, 0.8 + rng() * 0.4, 0), 10);
  scatterProps(W, W.more('rocks', Math.round(R * 0.45)), (x, z) => okTree(W, x, z, 1), (x, z) => rock(W, x, z, 0.35 + rng() * 0.55, 0));
  // tide pools with starfish (no grass grows in them)
  const pools = [];
  W.noTuft = (x, z) => pools.some(p => Math.hypot(p.x - x, p.z - z) < 1.15);
  scatterProps(W, Math.round(R * 0.25), (x, z) => land(x, z) < -1.5 && okTree(W, x, z, 1) && W.flatAt(x, z, 0.9, 0.01) !== null, (x, z) => {
    // a rock pool (tidePool): a starfish in it, sometimes a crab by it
    const px = 0.7 + rng() * 0.3, pz = 0.55 + rng() * 0.3, pry = rng() * 3, d = W.drng;
    pools.push({ x, z });
    tidePool(W, x, z, px, pz, pry);
    for (let k = 0; k < 20; k++) d(); // (the pebbles it had drew these)
    const ry = rng() * 3, c = [0xff7a6b, 0xffa94d][Math.floor(rng() * 2)];
    starfish(W, x, 0.022, z, c, ry, 1.1);
    if (d() < 0.5) crab(W, x + px + 0.3, 0, z + 0.2, d() * 6.283, 1.2);
  });
  // sea stacks out in the water
  scatterProps(W, 8, (x, z) => isl(x, z) > 4 && isl(x, z) < 24, (x, z) => {
    const h = 3 + rng() * 5, s = 1.4 + rng() * 1.6;
    put(W, GEO.cone(6), T.cliff, x, W.seaY + h / 2, z, { sx: s, sy: h, sz: s, ry: rng() * 3, tint: footTint(0.74, 1.12) });
    // a smaller spike beside it and rocks at the waterline
    const a = W.drng() * 6.283;
    put(W, GEO.cone(5), shade(T.cliff, 0.92), x + Math.cos(a) * s * 0.8, W.seaY + h * 0.22, z + Math.sin(a) * s * 0.8, { sx: s * 0.45, sy: h * 0.5, sz: s * 0.45, ry: a, tint: footTint(0.74, 1.1) });
    for (let k = 0; k < 3; k++) { const b = W.drng() * 6.283; put(W, GEO.rock(), T.cliff, x + Math.cos(b) * s * 1.05, W.seaY + 0.08, z + Math.sin(b) * s * 1.05, { sx: 0.6, sy: 0.4, sz: 0.5, ry: b }); }
  }, 6);
  Object.assign(W, SKIES.cove);
}

// ---------- moon: a grey cratered moon over the void, with a little moon base; very low gravity ----------
const MOON_G = 0.42;
function moon(W) {
  const { R, T, seed, rng, clearR } = W;
  const Rm = Math.max(13, clearR + 9, R * 0.95);
  const main = sdBlob(0, 0, Rm, seed, 0.8);
  W.walkSd = main; W.coastSd = main; W.radiusAt = main.radiusAt;
  W.hasSea = false; W.voidY = -7; W.gravityScale = MOON_G;
  W.bound = Rm * 1.12 + 1;
  W.topSound = 'stone';
  // craters: raised rims to bounce over, dark floors
  const craters = [];
  for (let i = 0; i < 60 && craters.length < (R > 20 ? 6 : 4); i++) {
    const rc = 1.8 + rng() * 2, a = rng() * Math.PI * 2, d0 = clearR + 3.5 + rc, d = d0 + rng() * Math.max(0, Rm - 2.5 - rc - d0);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (W.spawnPath(x, z, rc + 1.5) || main(x, z) > -(rc + 1.8) || craters.some(c => Math.hypot(c.x - x, c.z - z) < c.rc + rc + 2.5)) continue;
    craters.push({ x, z, rc, sd: (px, pz) => Math.abs(Math.hypot(px - x, pz - z) - rc) - 0.55 });
  }
  const RIM = 0.4;
  const onRim = (x, z) => craters.some(c => c.sd(x, z) < 0);
  W.floorAt = (x, z) => (main(x, z) > 0.05 ? null : onRim(x, z) ? RIM : 0);
  W.noTuft = onRim;
  W.tuftScale = 0.12;

  W.ground(main, { top: T.grass, side: T.cliff, depth: 3.2, taper: 1.0, jag: 0.6 });
  put(W, GEO.cone(9), T.dirt, 0, -3.15 - Rm * 0.55, 0, { sx: Rm - 1.1, sy: Rm * 1.1, sz: Rm - 1.1, rx: Math.PI });
  for (const c of craters) {
    // the rim raised and rounded, flaring into the ground, the bowl darker towards its middle (craterRim)
    const d = W.drng, rays = [];
    d(); d(); // (the rim's walls drew these)
    if (c.rc > 2.4) put(W, GEO.rock(), T.cliff, c.x + 0.1, 0.1, c.z - 0.1, { sx: 0.3, sy: 0.22, sz: 0.26, ry: d() * 6 });
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.283 + d() * 0.5, l = 0.7 + d() * 1.3, rr = c.rc + 0.75 + l / 2;
      const rx = c.x + Math.cos(a) * rr, rz = c.z + Math.sin(a) * rr;
      if (main(rx + Math.cos(a) * l / 2, rz + Math.sin(a) * l / 2) > -0.5 || craters.some(o => o !== c && Math.hypot(o.x - rx, o.z - rz) < o.rc + 1.2) || W.spawnPath(rx, rz, 0.3) || W.nearCentre(rx, rz, 0)) continue;
      // (a streak of pale dust, out from under the rim's flare and narrowing as it goes)
      const w = 0.11 + d() * 0.12, ca = Math.cos(a), sa = Math.sin(a);
      rays.push([rx - ca * l / 2, rz - sa * l / 2, rx + ca * l / 2, rz + sa * l / 2, w * 1.6, w * 0.25]);
    }
    craterRim(W, c.x, c.z, c.rc, RIM, rays);
    for (let k = 0; k < 5; k++) { const a = d() * 6.283; put(W, GEO.rock(), shade(T.rock, 0.9 + d() * 0.15), c.x + Math.cos(a) * c.rc, RIM + 0.06, c.z + Math.sin(a) * c.rc, { sx: 0.14 + d() * 0.1, sy: 0.1, sz: 0.13, ry: a }); }
    // boulders thrown out round it, knee high at most
    const e = seeded(Math.round(c.x * 13 - c.z * 29) + 3);
    for (let k = 0; k < (W.quality === 'low' ? 2 : 4); k++) {
      const a = e() * 6.283, u = c.rc + 1.4 + e() * 1.6, bx = c.x + Math.cos(a) * u, bz = c.z + Math.sin(a) * u, s = 0.16 + e() * 0.2;
      if (main(bx, bz) > -0.8 || craters.some(o => o !== c && Math.hypot(o.x - bx, o.z - bz) < o.rc + 1.6) || W.spawnPath(bx, bz, 0.5) || W.nearCentre(bx, bz, 0)) continue;
      put(W, GEO.softLump(k, 1), shade(T.rock, 0.86 + e() * 0.14), bx, s * 0.25, bz, { sx: s * 1.25, sy: s * 0.85, sz: s, ry: e() * 6, tint: footTint(0.78, 1.08) });
    }
  }

  // the moon base: two domes joined by a tunnel, a landing pad, solar panels and a dish
  const base = W.sample((x, z) => !W.nearCentre(x, z, 5) && !W.spawnPath(x, z, 4) && main(x, z) < -4.5 && !craters.some(c => Math.hypot(c.x - x, c.z - z) < c.rc + 4)
    && W.flatAt(x, z, 3.6, 0.01) !== null && !W.blocked(x, z, 3.8, 0, 3), 400);
  if (base) {
    const { x, z } = base, a = Math.atan2(-x, -z) + Math.PI / 2, ux = Math.sin(a), uz = Math.cos(a);
    const d = W.drng, hull = 0xf2f4fa, seam = 0xc9cede, fx = Math.sin(a - Math.PI / 2), fz = Math.cos(a - Math.PI / 2);
    for (const [s, r] of [[-1, 1.9], [1, 1.4]]) {
      const dx = x + ux * s * 2.1, dz = z + uz * s * 2.1;
      // a dome of panels on a ring wall: seams down and round it, a band of light, portholes, a cap with a vent
      put(W, GEO.cyl(16), 0xd9dce6, dx, 0.14, dz, { sx: r + 0.06, sy: 0.28, sz: r + 0.06 });
      put(W, GEO.dome(), hull, dx, 0, dz, { sx: r, sy: r * 0.85, sz: r, tint: footTint(0.9, 1.04) });
      put(W, GEO.cyl(16), 0x4cc9f0, dx, r * 0.42, dz, { sx: r * 0.915, sy: 0.12, sz: r * 0.915, kind: 'glow' });
      for (let k = 0; k < 8; k++) {
        const sa = (k / 8) * 6.283;
        for (const [t0, t1] of [[0.04, 0.42], [0.5, 0.86]]) {
          const y0 = r * 0.85 * t0, y1 = r * 0.85 * t1, r0 = r * Math.sqrt(1 - t0 * t0) + 0.01, r1 = r * Math.sqrt(1 - t1 * t1) + 0.01;
          putL(W, GEO.box(), seam, dx + Math.sin(sa) * (r0 + r1) / 2, (y0 + y1) / 2, dz + Math.cos(sa) * (r0 + r1) / 2, { sx: 0.05, sy: Math.hypot(y1 - y0, r0 - r1), sz: 0.03, ry: sa, rx: -Math.atan2(r0 - r1, y1 - y0) });
        }
        if (k % 2) put(W, GEO.cyl(8), 0x9fe0ff, dx + Math.sin(sa + 0.39) * r * 0.985, r * 0.2, dz + Math.cos(sa + 0.39) * r * 0.985, { sx: 0.13, sy: 0.05, sz: 0.13, rx: Math.PI / 2, ry: sa + 0.39, kind: 'glow' });
      }
      put(W, GEO.cyl(10), seam, dx, r * 0.85, dz, { sx: r * 0.2, sy: 0.08, sz: r * 0.2 });
      W.box(dx - r * 0.75, 0, dz - r * 0.75, dx + r * 0.75, r * 0.82, dz + r * 0.75, { sound: 'stone' });
    }
    // the tunnel between them, ribbed; an airlock on the big dome facing the pedestal, with a light over it
    putQ(W, GEO.cyl(10), 0xd9dce6, V.set(x, 0.5, z), Q.setFromEuler(E.set(Math.PI / 2, a, 0, 'YXZ')), new THREE.Vector3(0.5, 2.2, 0.5));
    for (const t of [-0.5, 0, 0.5]) putQ(W, GEO.cyl(10), seam, V.set(x + ux * t, 0.5, z + uz * t), Q.setFromEuler(E.set(Math.PI / 2, a, 0, 'YXZ')), new THREE.Vector3(0.54, 0.1, 0.54));
    const ax = x - ux * 2.1 + fx * 1.75, az = z - uz * 2.1 + fz * 1.75, ary = a - Math.PI / 2;
    putL(W, GEO.bevel(0.08), 0xd9dce6, ax, 0.6, az, { sx: 1.1, sy: 1.2, sz: 0.7, ry: ary });
    putL(W, GEO.box(), 0x3a4a6a, ax + fx * 0.36, 0.52, az + fz * 0.36, { sx: 0.6, sy: 0.92, sz: 0.04, ry: ary });
    putL(W, GEO.box(), 0xffd23f, ax + fx * 0.37, 1.08, az + fz * 0.37, { sx: 0.7, sy: 0.07, sz: 0.04, ry: ary });
    put(W, GEO.ico(), 0xff6b6b, ax + fx * 0.3, 1.28, az + fz * 0.3, { sx: 0.07, sy: 0.07, sz: 0.07, kind: 'glow' });
    // an aerial on the small dome
    const mx = x + ux * 2.1, mz = z + uz * 2.1;
    put(W, GEO.cyl(5), 0xa9a5ba, mx, 1.19 + 0.6, mz, { sx: 0.025, sy: 1.2, sz: 0.025 });
    put(W, GEO.ico(), 0xff6b6b, mx, 2.42, mz, { sx: 0.06, sy: 0.06, sz: 0.06, kind: 'glow' });
    for (const h of [1.6, 1.95]) put(W, GEO.box(), 0xa9a5ba, mx, h, mz, { sx: 0.4 - (h - 1.6) * 0.5, sy: 0.02, sz: 0.02, ry: a });
    W.obstacles.push({ x, z, r: 4.2 });
    // solar panels behind it: a frame, cells in a grid, on a stand
    const bx = x - Math.sin(a - Math.PI / 2) * 3.2, bz = z - Math.cos(a - Math.PI / 2) * 3.2;
    if (!W.blocked(bx, bz, 1.4, 0, 2)) for (const s of [-1, 1]) {
      const px = bx + ux * s * 1.1, pz = bz + uz * s * 1.1;
      put(W, GEO.cyl(6), 0x8f8aa3, px, 0.45, pz, { sx: 0.06, sy: 0.9, sz: 0.06 });
      put(W, GEO.cyl(8), 0x6f6a85, px, 0.04, pz, { sx: 0.2, sy: 0.08, sz: 0.2 });
      putL(W, GEO.box(), 0xcfcbe0, px, 0.94, pz, { sx: 0.98, sy: 0.04, sz: 1.38, ry: a, rx: 0.5 });
      putL(W, GEO.box(), 0x2d3f9e, px, 0.96, pz, { sx: 0.9, sy: 0.05, sz: 1.3, ry: a, rx: 0.5 });
      for (const t of [-0.325, 0, 0.325]) putL(W, GEO.box(), 0x6f86e0, px + Math.sin(a) * Math.cos(0.5) * t, 0.965 - Math.sin(0.5) * t, pz + Math.cos(a) * Math.cos(0.5) * t, { sx: 0.9, sy: 0.055, sz: 0.025, ry: a, rx: 0.5 });
      putL(W, GEO.box(), 0x6f86e0, px, 0.965, pz, { sx: 0.025, sy: 0.055, sz: 1.3, ry: a, rx: 0.5 });
    }
    // a rover parked in front of the tunnel (inside the base's own clearing; nothing collides with it)
    rover(W, x + fx * 1.9, z + fz * 1.9, a + 0.4);
  }
  const pad = W.sample((x, z) => !W.nearCentre(x, z, 4) && !W.spawnPath(x, z, 2.5) && main(x, z) < -4 && !onRim(x, z) && !craters.some(c => Math.hypot(c.x - x, c.z - z) < c.rc + 3)
    && W.flatAt(x, z, 2.4, 0.01) !== null && !W.blocked(x, z, 2.4, 0, 2) && !W.crowded(x, z, 2.6), 150);
  if (pad) {
    const { x, z } = pad;
    put(W, GEO.cyl(8), 0x5a5670, x, 0.03, z, { sx: 2.1, sy: 0.06, sz: 2.1, ry: Math.PI / 8, kind: 'fx' });
    // a ring painted round it, a light at each corner, a hazard stripe along each edge
    W.B.own(new THREE.RingGeometry(1.45, 1.56, 24).rotateX(-Math.PI / 2).translate(x, 0.066, z), 0xffd23f, null, 'fx');
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * 6.283 + Math.PI / 8;
      put(W, GEO.cyl(6), 0x3a3850, x + Math.sin(a0) * 2.05, 0.06, z + Math.cos(a0) * 2.05, { sx: 0.1, sy: 0.12, sz: 0.1 });
      put(W, GEO.mound(), k % 2 ? 0x4cc9f0 : 0xff6b6b, x + Math.sin(a0) * 2.05, 0.12, z + Math.cos(a0) * 2.05, { sx: 0.075, sy: 0.085, sz: 0.075, kind: 'glow' });
      const am = a0 + Math.PI / 8;
      for (let j = -2; j <= 2; j++) putL(W, GEO.box(), j % 2 ? 0x2a2438 : 0xffd23f, x + Math.sin(am) * 1.86 + Math.cos(am) * j * 0.29, 0.067, z + Math.cos(am) * 1.86 - Math.sin(am) * j * 0.29, { sx: 0.29, sy: 0.02, sz: 0.1, ry: am, kind: 'fx' });
    }
    put(W, GEO.box(), 0xffd23f, x - 0.45, 0.07, z, { sx: 0.18, sy: 0.02, sz: 1.3, kind: 'fx' });
    put(W, GEO.box(), 0xffd23f, x + 0.45, 0.07, z, { sx: 0.18, sy: 0.02, sz: 1.3, kind: 'fx' });
    put(W, GEO.box(), 0xffd23f, x, 0.07, z, { sx: 0.9, sy: 0.02, sz: 0.18, kind: 'fx' });
    W.obstacles.push({ x, z, r: 2.4 });
  }
  // tall mesas: one moon jump gets you on top
  scatterProps(W, R > 20 ? 4 : 3, (x, z) => !W.nearCentre(x, z, 3.5) && !W.spawnPath(x, z, 3) && main(x, z) < -2.5 && !onRim(x, z) && !craters.some(c => Math.hypot(c.x - x, c.z - z) < c.rc + 2.5)
    && W.flatAt(x, z, 1.8, 0.01) !== null && !W.blocked(x, z, 2, 0, 4) && !W.crowded(x, z, 2.4), (x, z) => {
    tower(W, x, z, 2.0 + rng() * 0.6, 2.0 + rng() * 0.6, 2.4 + rng() * 0.5, 0, 0, 0, 0, { body: T.cliff, cap: T.cap, lines: T.dirt, sound: 'stone' });
    W.obstacles.push({ x, z, r: 2 });
  }, 40);
  W.landmark(); // before the trees and rocks, which grow around it
  scatterProps(W, W.more('rocks', Math.round(R * 0.6)), (x, z) => okTree(W, x, z, 1) && !onRim(x, z), (x, z) => rock(W, x, z, 0.25 + rng() * 0.55, 0));
  scatterProps(W, 4, (x, z) => okTree(W, x, z, 1.4) && !onRim(x, z), (x, z) => {
    const c = [0x6ee7ff, 0xb693f5][Math.floor(rng() * 2)], h = 0.8 + rng() * 0.8;
    put(W, GEO.shard(), c, x, -0.04, z, { sx: 0.24, sy: h * 0.62, sz: 0.24, ry: rng() * 3, kind: 'glow', tint: footTint(0.72, 1.18) });
    put(W, GEO.shard(), 0xffffff, x + 0.22, -0.03, z + 0.1, { sx: 0.1, sy: h * 0.28, sz: 0.1, rz: -0.4, kind: 'glow' });
    for (let k = 0; k < 3; k++) { const a = W.drng() * 6.283; put(W, GEO.rock(), shade(T.rock, 0.9), x + Math.cos(a) * 0.32, 0.05, z + Math.sin(a) * 0.32, { sx: 0.13, sy: 0.09, sz: 0.11, ry: a }); }
    W.box(x - 0.25, 0, z - 0.25, x + 0.25, h * 0.8, z + 0.25, { sound: 'crystal' });
    W.obstacles.push({ x, z, r: 0.8 });
  });
  // a flag
  {
    const p = W.sample((x, z) => okTree(W, x, z, 2) && !onRim(x, z), 80);
    if (p) {
      // a flag held out on a rod (there is no wind to fly it), rippled; stones round the pole's foot, bootprints
      const d = W.drng;
      put(W, GEO.cyl(6), 0xd9dce6, p.x, 1.1, p.z, { sx: 0.035, sy: 2.2, sz: 0.035 });
      put(W, GEO.cyl(5), 0xd9dce6, p.x + 0.46, 2.2, p.z, { sx: 0.018, sy: 0.95, sz: 0.018, rz: Math.PI / 2 });
      put(W, GEO.ico(), 0xffd23f, p.x, 2.24, p.z, { sx: 0.05, sy: 0.05, sz: 0.05 });
      for (let k = 0; k < 3; k++) put(W, GEO.box(), k === 1 ? 0xffd45a : 0xffc93c, p.x + 0.16 + k * 0.3, 1.92, p.z + (k === 1 ? 0.03 : -0.01), { sx: 0.31, sy: 0.55, sz: 0.025, ry: k === 1 ? 0 : (k ? -0.22 : 0.22) });
      put(W, GEO.bevel(0.2), 0x2a1f3d, p.x + 0.46, 1.92, p.z + 0.045, { sx: 0.26, sy: 0.26, sz: 0.02 });
      for (const e of [-1, 1]) put(W, GEO.ico(), 0xffffff, p.x + 0.46 + e * 0.055, 1.95, p.z + 0.06, { sx: 0.022, sy: 0.03, sz: 0.01 });
      for (let k = 0; k < 4; k++) { const a = d() * 6.283; put(W, GEO.rock(), shade(T.rock, 0.92), p.x + Math.cos(a) * 0.2, 0.06, p.z + Math.sin(a) * 0.2, { sx: 0.13, sy: 0.09, sz: 0.11, ry: a }); }
      for (let k = 0; k < 6; k++) put(W, GEO.cyl(6), T.dirt, p.x + 0.5 + k * 0.42, 0.011, p.z + 0.75 + (k % 2) * 0.24, { sx: 0.09, sy: 0.02, sz: 0.15, ry: 0.5, kind: 'fx' });
      W.box(p.x - 0.1, 0, p.z - 0.1, p.x + 0.1, 2.2, p.z + 0.1);
    }
  }
  // distant moon rocks
  for (let i = 0; i < 12; i++) {
    const a = rng() * Math.PI * 2, d = W.bound + 14 + rng() * 45, r = 1 + rng() * 3;
    put(W, GEO.rock(), T.cliff, Math.cos(a) * d, -10 + rng() * 26, Math.sin(a) * d, { sx: r, sy: r * 0.8, sz: r, rx: rng() * 3, ry: rng() * 3 });
  }
  Object.assign(W, SKIES.moon);
}

// ---------- cliffs: chalk sea cliffs with terraced hills, dry stone walls and cottages, kites in the sky; wind gusts ----------
function cliffs(W) {
  const { R, T, seed, rng, clearR } = W;
  const isl = sdBlob(0, 0, R, seed, 1.2);
  W.walkSd = isl; W.coastSd = isl; W.radiusAt = isl.radiusAt;
  W.seaY = -12;
  W.windDir = rng() * Math.PI * 2;
  W.extras = [];
  // two terraced hills
  const STEP_H = 0.45, RING = 1.8, hills = [];
  const th0 = -Math.PI / 2 + (rng() - 0.5) * 0.8;
  for (const a of [th0 - 1.3 - rng() * 0.3, th0 + 1.3 + rng() * 0.3]) {
    const rh = Math.min(clamp(R * 0.3, 4.5, 8.5), (R * 0.92 - 2.6 - clearR - 2.4) / 2);
    if (rh < 3.4) continue;
    const dmin = clearR + 2.4 + rh, dmax = R * 0.92 - 2.6 - rh;
    const d = dmin + rng() * Math.max(0, dmax - dmin);
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    if (hills.some(h => Math.hypot(h.cx - cx, h.cz - cz) < h.rh + rh + 2)) continue;
    hills.push({ cx, cz, rh, sd: sdBlob(cx, cz, rh, seed + 3 + hills.length, 0.9), levels: rh > 6.2 ? 3 : 2 });
  }
  const levelAt = (h, x, z) => { const s = h.sd(x, z); return s < 0 ? Math.min(h.levels, 1 + Math.floor(-s / RING)) : 0; };
  W.floorAt = (x, z) => { let k = 0; for (const h of hills) k = Math.max(k, levelAt(h, x, z)); return k * STEP_H; };
  const onHill = (x, z, pad = 0) => hills.some(h => h.sd(x, z) < pad);

  W.ground(isl, { top: T.grass, side: T.cliff, depth: 22, jag: 0.5, taper: -0.25 });
  // each step of a terraced hill is a ledge of chalk under the turf's lip (chalkLedge), the earth behind it dark so
  // the joints between its blocks read
  const tops = [0x8fd977, 0x9fe087, 0xafe797], ce = seeded(((seed | 0) * 7919) ^ 0xc4a1c);
  for (const h of hills) {
    const rect = [h.cx - h.rh * 1.4, h.cz - h.rh * 1.4, h.cx + h.rh * 1.4, h.cz + h.rh * 1.4];
    for (let k = 1; k <= h.levels; k++) {
      const sdk = (x, z) => h.sd(x, z) + (k - 1) * RING;
      W.ground(sdk, { y: k * STEP_H, top: tops[k - 1], side: shade(0x9a8f7c, k % 2 ? 0.62 : 0.56), depth: STEP_H + 0.02, lip: 0.1, lipDepth: 0.12, rect, cliffKind: 'solid', step: 0.4 });
      chalkLedge(W, sdk, rect, (k - 1) * STEP_H, k * STEP_H, ce);
    }
  }
  // dry stone walls with gaps, criss-crossing the flat ground
  const walls = [];
  scatterProps(W, Math.round(2 + R * 0.1), (x, z) => !W.nearCentre(x, z, 3.5) && !W.spawnPath(x, z, 3) && isl(x, z) < -5 && !onHill(x, z, 4.5)
    && !walls.some(w => Math.hypot(w.x - x, w.z - z) < 7), (x, z) => {
    const alongX = rng() < 0.5, L = 4 + rng() * 3;
    const ax = alongX ? x - L / 2 : x, az = alongX ? z : z - L / 2, bx = alongX ? x + L / 2 : x, bz = alongX ? z : z + L / 2;
    if ([0, 0.5, 1].some(t => isl(ax + (bx - ax) * t, az + (bz - az) * t) > -2 || onHill(ax + (bx - ax) * t, az + (bz - az) * t, 2) || W.blocked(ax + (bx - ax) * t, az + (bz - az) * t, 0.6, 0, 1))) return;
    walls.push({ x, z });
    const draws = [];
    for (let t = 0; t <= L; t += 0.5) draws.push([rng(), rng(), rng(), rng(), rng()]);
    stoneWall(W, ax, az, bx, bz, draws);
    W.box(Math.min(ax, bx) - 0.3, 0, Math.min(az, bz) - 0.3, Math.max(ax, bx) + 0.3, 0.75, Math.max(az, bz) + 0.3, { top: true, sound: 'stone' });
    W.obstacles.push({ x, z, r: L / 2 + 0.6 });
  });
  // whitewashed cottages with slate roofs
  scatterProps(W, R > 20 ? 2 : 1, (x, z) => !W.nearCentre(x, z, 6) && !W.spawnPath(x, z, 3.5) && isl(x, z) < -4 && !onHill(x, z, 3.5)
    && W.flatAt(x, z, 2.8, 0.01) !== null && !W.blocked(x, z, 2.8, 0, 3) && !W.crowded(x, z, 3.2), (x, z) => {
    const ry = Math.round(Math.atan2(-x, -z) / (Math.PI / 2)) * (Math.PI / 2);
    const Hs = house(W, x, z, ry, { wall: 0xf7f3ea, roof: 0x4f5a6e, door: 0x2d6fb0, glass: 0x9fd4f2, shutters: 0x2d6fb0, chimney: 0xd8d2c4, smoke: true, footing: 0xb9b0a0 });
    // a bench under one window, a milk churn by the door, a climbing rose up the corner
    put(W, GEO.box(), 0x8a5a3c, ...Hs.at(-0.84, 0.36, 1.45), { sx: 0.9, sy: 0.06, sz: 0.3, ry });
    for (const e of [-1, 1]) put(W, GEO.box(), 0x6b4a36, ...Hs.at(-0.84 + e * 0.36, 0.18, 1.45), { sx: 0.07, sy: 0.36, sz: 0.26, ry });
    put(W, GEO.taper(8, 0.6), 0xcfd4dc, ...Hs.at(0.62, 0.3, 1.5), { sx: 0.16, sy: 0.6, sz: 0.16 });
    put(W, GEO.cyl(8), 0xaab0bc, ...Hs.at(0.62, 0.62, 1.5), { sx: 0.11, sy: 0.05, sz: 0.11 });
    for (let k = 0; k < 7; k++) {
      const up = 0.25 + k * 0.28, dr = W.drng;
      put(W, GEO.lump(k), 0x4e9a48, ...Hs.at(1.38 + (dr() - 0.5) * 0.14, up, 1.22 + (dr() - 0.5) * 0.08), { sx: 0.2, sy: 0.17, sz: 0.12, ry });
      if (k % 2) put(W, GEO.ico(), 0xff8fc7, ...Hs.at(1.36 + (dr() - 0.5) * 0.2, up + 0.05, 1.31), { sx: 0.06, sy: 0.06, sz: 0.05 });
    }
  });
  plateauField(W, Math.round(2 + R * 0.1), { body: 0xd9d2c2, cap: T.cap, step: T.cliff, sound: 'stone' }, (x, z, ext) => !onHill(x, z, ext + 2));
  W.landmark(); // before the trees and rocks, which grow around it
  scatterProps(W, W.more('trees', Math.round(R * 0.4)), (x, z) => okTree(W, x, z) && !onHill(x, z, 0.5), (x, z) => tree(W, 'bent', x, z, 0.7 + rng() * 0.4, 0));
  scatterProps(W, W.more('rocks', Math.round(R * 0.35)), (x, z) => okTree(W, x, z, 1), (x, z) => rock(W, x, z, 0.3 + rng() * 0.45, W.floorAt(x, z)));
  // kites dancing high above the island, each one mesh in colours of its own (kiteGeo)
  W.extras.push(() => {
    const kites = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const c = [[0xff6b6b, 0xffd23f], [0x4cc9f0, 0xfff8ec], [0x3ddc97, 0xff8fc7]][i];
      g.add(new THREE.Mesh(kiteGeo(c[0], c[1], i), toon(0xffffff, { vertexColors: true })));
      const a = rng() * Math.PI * 2, d = 8 + rng() * (R * 0.6);
      const anchor = new THREE.Vector3(Math.cos(a) * d * 0.6, 0, Math.sin(a) * d * 0.6);
      const home = new THREE.Vector3(Math.cos(a) * d, 11 + rng() * 5, Math.sin(a) * d);
      const sg = new THREE.BufferGeometry().setFromPoints([anchor, home]);
      const line = new THREE.Line(sg, new THREE.LineBasicMaterial({ color: 0xfffaf0, transparent: true, opacity: 0.75 }));
      line.layers.set(LAYER_FX);
      W.group.add(g, line);
      kites.push({ g, home, line, ph: rng() * 6 });
    }
    W.updaters.push((dt, t) => {
      const wx = W.wind?.x ?? 0, wz = W.wind?.z ?? 0;
      for (const k of kites) {
        k.g.position.set(k.home.x + Math.sin(t * 0.7 + k.ph) * 1.2 + wx * 2, k.home.y + Math.sin(t * 1.1 + k.ph) * 0.8, k.home.z + Math.cos(t * 0.6 + k.ph) * 1.2 + wz * 2);
        k.g.rotation.set(0, t * 0.2 + k.ph, Math.sin(t * 1.4 + k.ph) * 0.35);
        const p = k.line.geometry.attributes.position;
        p.setXYZ(1, k.g.position.x, k.g.position.y - 0.9, k.g.position.z);
        p.needsUpdate = true;
      }
    });
  });
  cliffFoot(W, isl);
  W.tuftScale = 1.2; W.sway = 1.6;
  gusts(W, { first: 6 + rng() * 3, len: 2.6, peak: 0.9, calm: [9, 7] });
  Object.assign(W, SKIES.cliffs);
  W.extras.push(() => leaves(W));
}

// A diamond kite, one shape in colours of its own: a sail of four panels in two colours, each filled a little by the
// wind between its spars and hemmed in a darker band, swept back from its spine to its sides (the cross-spar bowed);
// a spine and a bowed cross-spar of wood on its face, lashed where they cross; and from its foot a tail of string
// curving away in an S with five bows tied along it, the two colours in turn. Both sides of the sail are drawn.
// Centred as the old diamond was (its string ties on 0.9 below the middle). k: which kite (the bows' twist).
function kiteGeo(c0, c1, k = 0) {
  const pos = [], col = [], C = new THREE.Color(), hem = mix(c0, 0x2a2438, 0.4), wood = 0x7a4e34, cord = 0x4a3a34;
  const tri = (a, b, c, hex, s = 1) => { pos.push(...a, ...b, ...c); C.set(hex).multiplyScalar(s); for (let q = 0; q < 3; q++) col.push(C.r, C.g, C.b); };
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // the sail: top, right, foot, left round the crossing; the sides swept back, each panel's middle filled back
  const X = [0, 0.3, 0.035], T = [0, 1.02, 0], Rt = [0.76, 0.3, -0.2], B = [0, -1.18, 0], Lf = [-0.76, 0.3, -0.2];
  const panels = [[T, Rt, c1], [Rt, B, c0], [B, Lf, c1], [Lf, T, c0]], front = [];
  for (const [P1, P2, hex] of panels) {
    const I1 = lerp(P1, X, 0.09), I2 = lerp(P2, X, 0.09), G = [(X[0] + P1[0] + P2[0]) / 3, (X[1] + P1[1] + P2[1]) / 3, (X[2] + P1[2] + P2[2]) / 3 - 0.06];
    front.push([X, I1, G, hex], [I1, I2, G, hex], [I2, X, G, hex], [P1, P2, I2, hem], [P1, I2, I1, hem]);
  }
  // (winding: towards +z, the face the spars are on)
  for (const [a, b, c, hex] of front) tri(a, c, b, hex);
  const sail = new THREE.BufferGeometry();
  sail.setAttribute('position', new THREE.Float32BufferAttribute(pos.splice(0), 3));
  sail.setAttribute('color', new THREE.Float32BufferAttribute(col.splice(0), 3));
  smoothNormals(sail, 60);
  // the back of the sail: the same triangles the other way round, a little darker
  const sp = sail.attributes.position.array, sn = sail.attributes.normal.array, sc = sail.attributes.color.array, bp = [], bn = [], bc = [];
  for (let i = 0; i < sp.length; i += 9) for (const v of [0, 2, 1]) {
    bp.push(sp[i + v * 3], sp[i + v * 3 + 1], sp[i + v * 3 + 2] - 0.006); bn.push(-sn[i + v * 3], -sn[i + v * 3 + 1], -sn[i + v * 3 + 2]);
    bc.push(sc[i + v * 3] * 0.86, sc[i + v * 3 + 1] * 0.86, sc[i + v * 3 + 2] * 0.86);
  }
  // rods (spars, the tail's string): n-sided tubes from a to b, flat-shaded
  const rod = (a, b, r, hex, n = 5) => {
    const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A).normalize();
    const u = new THREE.Vector3(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0).cross(d).normalize(), v = d.clone().cross(u);
    const ring = (P, j) => { const t = (j / n) * Math.PI * 2; return P.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(v, Math.sin(t) * r).toArray(); };
    for (let j = 0; j < n; j++) { const a0 = ring(A, j), a1 = ring(A, j + 1), b0 = ring(Bv, j), b1 = ring(Bv, j + 1); tri(a0, a1, b1, hex); tri(a0, b1, b0, hex); }
  };
  const lift = p => [p[0], p[1], p[2] + 0.035];
  rod(lift(T), lift(B), 0.022, wood);
  rod(lift(Lf), lift(X), 0.02, wood); rod(lift(X), lift(Rt), 0.02, wood);
  // the lashing where they cross: a little dark knot
  for (let j = 0; j < 4; j++) { const t = j * Math.PI / 2, t1 = t + Math.PI / 2, q = [X[0], X[1], X[2] + 0.07]; tri(q, [Math.cos(t) * 0.055, X[1] + Math.sin(t) * 0.055, X[2] + 0.03], [Math.cos(t1) * 0.055, X[1] + Math.sin(t1) * 0.055, X[2] + 0.03], cord); }
  // the tail: string curving away in an S, bows tied along it
  const tail = s => [0.24 * Math.sin(s * Math.PI * 1.6), B[1] + 0.02 - s * 2.5, -0.06 - 0.35 * s * s];
  for (let j = 0; j < 8; j++) rod(tail(j / 8), tail((j + 1) / 8), 0.011, cord, 3);
  for (let j = 0; j < 5; j++) {
    const s = 0.16 + j * 0.19, p = tail(s), q = tail(s + 0.01), ang = Math.atan2(q[0] - p[0], p[1] - q[1]), w = 0.26 - j * 0.015, h = 0.13 - j * 0.008;
    const tw = (j % 2 ? 0.45 : -0.45) + k * 0.2, hex = j % 2 ? c0 : c1, cs = Math.cos(ang), sn2 = Math.sin(ang), ct = Math.cos(tw), st = Math.sin(tw);
    // a bow-tie: two wings either side of a knot, turned with the string and twisted a little out of the sail's plane
    const P = (x, y) => { const xr = x * cs - y * sn2, yr = x * sn2 + y * cs; return [p[0] + xr * ct, p[1] + yr, p[2] + xr * st]; };
    for (const e of [-1, 1]) {
      const a = P(e * 0.03, 0), b = P(e * w, h), c = P(e * (w - 0.05), 0), d = P(e * w, -h);
      for (const [u1, u2, u3] of [[a, b, c], [a, c, d]]) { if (e > 0) { tri(u1, u2, u3, hex); tri(u1, u3, u2, hex, 0.86); } else { tri(u1, u3, u2, hex); tri(u1, u2, u3, hex, 0.86); } }
    }
    for (const [x, y] of [[-0.04, 0.04], [0.04, -0.04]]) { tri(P(-0.04, -0.04), P(0.04, 0.04), P(x, y), cord); tri(P(-0.04, -0.04), P(x, y), P(0.04, 0.04), cord); }
  }
  const rest = new THREE.BufferGeometry();
  rest.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  rest.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  rest.computeVertexNormals();
  const out = new THREE.BufferGeometry(), parts = [sail, { attributes: { position: { array: bp }, normal: { array: bn }, color: { array: bc } } }, rest];
  for (const key of ['position', 'normal', 'color']) out.setAttribute(key, new THREE.Float32BufferAttribute(parts.flatMap(q => Array.from(q.attributes[key].array)), 3));
  sail.dispose(); rest.dispose();
  out.computeBoundingSphere();
  return out;
}

// A terrace step's face in chalk (Gale Cliffs): blocks of bedded chalk of uneven length (clintGeo) stood side by side
// round the step under the turf's lip, some split along a bedding plane into a thicker bed under a thinner one, some
// standing a little proud or sunk back, every one a shade of its own (a few greyer, some with lichen), darker towards
// the foot; no ink on them, so the dark joints part them and the step's own outline is the ledge's. At its foot chalk
// that has fallen from it lies in the grass, and cushions of sea pinks grow there and along the top of the ledge.
// sdk: the step's outline; y0, y1: the ground at its foot and its top. Draws only from e (a source of the cliffs' own).
function chalkLedge(W, sdk, rect, y0, y1, e) {
  const { T } = W, low = W.quality === 'low';
  const chalk = mix(T.cliff, 0xf0e2c2, 0.3), grey = mix(T.cliff, 0xa59f92, 0.45), lichen = mix(T.cliff, 0xc9cf8a, 0.4);
  const cushion = 0x5d9f4e, pinks = [0xff8fc7, 0xf27fb8, 0xffa3d1];
  const hgt = y1 - 0.08 - (y0 - 0.02);
  for (const loop of contours((x, z) => sdk(x, z) + 0.05, ...rect, 0.3)) {
    const n = loop.length, cum = [0];
    for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + loop[i % n].distanceTo(loop[i - 1]));
    const total = cum[n];
    const at = s => {
      s = ((s % total) + total) % total;
      let i = 1;
      while (cum[i] < s) i++;
      const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), a = loop[i - 1], b = loop[i % n];
      return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
    };
    // the outward normal at a point (the way the step's outline grows)
    const out = (x, z) => { const gx = sdk(x + 0.05, z) - sdk(x - 0.05, z), gz = sdk(x, z + 0.05) - sdk(x, z - 0.05), gl = Math.hypot(gx, gz) || 1; return [gx / gl, gz / gl]; };
    let s = e() * 0.4;
    const end = s + total;
    while (s < end - 0.2) {
      let len = low ? 0.8 + e() * 0.5 : 0.5 + e() * 0.7;
      if (end - s - len < 0.3) len = end - s;
      const [ax, az] = at(s), [bx, bz] = at(s + len);
      s += len;
      const chord = Math.hypot(bx - ax, bz - az);
      if (chord < 0.15) continue;
      let mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const [gx, gz] = out(mx, mz), ry = Math.atan2(gx, gz);
      // its face from just under the lip's edge to a little proud of it
      const D = 0.3, proud = (e() - 0.3) * 0.05, push = proud - D / 2 - sdk(mx, mz);
      mx += gx * push; mz += gz * push;
      const pick = () => { const q = e(); return q < 0.16 ? grey : q < 0.28 ? lichen : chalk; };
      const stone = (y, h, w, col, k, dz = 0) => putL(W, clintGeo(k, low), shade(col, 0.92 + e() * 0.14), mx + gx * dz, y, mz + gz * dz, {
        sx: w / 0.8, sy: h / 0.36, sz: 1, ry: ry + (e() - 0.5) * 0.08, rz: (e() - 0.5) * 0.05, kind: 'fx', tint: footTint(0.82, 1.04),
      });
      const w = chord - 0.045, k = Math.floor(e() * 4);
      if (!low && e() < 0.3) {
        // split along a bedding plane: a thicker bed under a thinner one, set a little apart
        const h0 = hgt * (0.52 + e() * 0.14);
        stone(y0 - 0.02, h0 - 0.012, w, pick(), k);
        stone(y0 - 0.02 + h0, hgt - h0, w * (0.86 + e() * 0.14), pick(), k + 1, (e() - 0.5) * 0.05);
      } else stone(y0 - 0.02, hgt * (0.9 + e() * 0.1), w, pick(), k);
    }
    // at its foot: fallen chalk, and cushions of sea pinks there and along the ledge's top
    for (let f = e() * 1.2; f < total - 0.4; f += (low ? 2.2 : 1.1) + e() * 1.6) {
      const [px, pz] = at(f), [gx, gz] = out(px, pz), q = e();
      if (q < 0.42) {
        const away = 0.22 + e() * 0.2, x = px + gx * away, z = pz + gz * away;
        for (let j = 0, m = low ? 1 : 2 + Math.floor(e() * 2); j < m; j++) {
          const ss = (j ? 0.05 : 0.08) + e() * 0.05, ja = e() * 6.283, jr = j ? 0.08 + e() * 0.12 : 0;
          put(W, GEO.rock(), shade(e() < 0.3 ? grey : chalk, 0.84 + e() * 0.14), x + Math.cos(ja) * jr, y0 + ss * 0.3, z + Math.sin(ja) * jr, { sx: ss * 1.3, sy: ss * 0.8, sz: ss, ry: e() * 6, rx: (e() - 0.5) * 0.6, kind: 'fx', tint: footTint(0.82, 1.04) });
        }
      } else {
        const top = q > 0.78, away = top ? -(0.32 + e() * 0.25) : 0.3 + e() * 0.15;
        thrift(W, px + gx * away, top ? y1 : y0, pz + gz * away, 0.7 + e() * 0.5, cushion, pinks, e, low);
      }
    }
  }
}

// a cushion of sea pinks (thrift): a low soft tussock of leaves (cushionGeo) with round pink heads standing over it on
// short stalks, s its size (1: about 0.4 m across)
function thrift(W, x, y, z, s, cushion, pinks, e, low) {
  const k = Math.floor(e() * 4);
  put(W, cushionGeo(), shade(cushion, 0.94 + e() * 0.12), x, y - 0.005, z, { sx: 0.19 * s, sy: 0.115 * s, sz: 0.17 * s, ry: e() * 6 + k, kind: 'fx', tint: leafTint(0.8) });
  const col = pinks[Math.floor(e() * pinks.length)], m = low ? 2 : 3 + Math.floor(e() * 2);
  for (let j = 0; j < m; j++) {
    const a = e() * 6.283, r = (0.04 + e() * 0.1) * s, hx = x + Math.cos(a) * r, hz = z + Math.sin(a) * r, hy = y + (low ? 0.1 : 0.13 + e() * 0.07) * s;
    if (!low) put(W, GEO.cyl(3), 0x5f9a4e, hx, (y + 0.02 + hy) / 2, hz, { sx: 0.009, sy: hy - y - 0.02, sz: 0.009, kind: 'fx' });
    put(W, pompomGeo(), shade(col, 0.9 + e() * 0.15), hx, hy, hz, { sx: 0.042 * s, sy: 0.038 * s, sz: 0.042 * s, ry: e() * 6, kind: 'fx', tint: leafTint(1.6) });
  }
}

// ---------- hub: the small middle island of a world's archipelago, with the portal to other worlds ----------
// Bridges (built by archipelago.js) leave from its west, north and east sides; the portal stands on its south side.
function hub(W) {
  const { R, T, seed, rng } = W;
  const isl = sdBlob(0, 0, R, seed, 0.5);
  W.walkSd = isl; W.coastSd = isl; W.radiusAt = isl.radiusAt;
  const lay = T.layout;
  W.out.quality = W.quality; // (for the bridges: js/archipelago.js)
  const floating = lay === 'starfall' || lay === 'moon';
  if (floating) {
    W.hasSea = false; W.voidY = -7; W.gravityScale = lay === 'moon' ? MOON_G : STAR_G;
    W.floorAt = (x, z) => (isl(x, z) < 0.05 ? 0 : null);
    W.ground(isl, { top: T.grass, side: T.cliff, depth: 3, taper: 1, jag: 0.5 });
    underside(W, R - 1, -2.9, R * 1.1, lay === 'starfall' ? T.leaves : null);
  } else W.ground(isl, { top: T.grass, side: T.cliff, depth: Math.max(5, -W.seaY + 4), jag: 0.4 });
  if (lay === 'storm' || lay === 'cliffs') { W.windDir = rng() * Math.PI * 2; gusts(W, { first: 6, len: 2.6, peak: lay === 'storm' ? 1.0 : 0.8, calm: [9, 7] }); }
  // a round plaza of flagstones
  for (let i = 0; i < 360; i++) rng(); // (the draws the old scattered flagstones made: what follows stays as it was)
  plaza(W, 0, 0, 5.1, [0xd9cfbd, 0xc9bea9]);
  W.noTuft = (x, z) => Math.hypot(x, z) < 5.05;
  compassRose(W, 1.55, T.pedestal);
  // the portal: a ring of stones in the world's colours on a stepped slab, a glowing keystone, and inside it the
  // way to the Keeper's Isle (js/portal.js)
  const pz = R - 3.2;
  W.portal = { x: 0, z: pz };
  portalRing(W, 0, pz, 0, [T.pedestal[0], T.pedestal[1]], T.pedestal[2]);
  block(W, T.pedestal[0], 0, 0.12, pz, 3.6, 0.24, 1.3, { b: 0.04, tint: footTint(0.88, 1.03) });
  for (const f of [-1, 1]) block(W, T.pedestal[1], 0, 0.06, pz + f * 0.95, 2.6, 0.12, 0.7, { b: 0.035, kind: 'ground', tint: footTint(0.84, 1.04) });
  for (const s of [-1, 1]) W.box(s * 1.55 - 0.35, 0, pz - 0.3, s * 1.55 + 0.35, 3.4, pz + 0.3, { sound: 'stone' });
  W.extras = W.extras || [];
  W.extras.push(() => {
    const P = makePortal({ view: paintView(T, { isle: true, seed }), color: T.pedestal[2] });
    P.group.position.set(0, 1.85, pz);
    W.group.add(P.group);
    W.updaters.push((dt, t) => P.update(t, document.body.classList.contains('reduce-motion')));
  });
  W.obstacles.push({ x: 0, z: pz, r: 2.4 });
  // lamps and the world's own trees round the rim
  for (const a of [-0.6, 0.6, Math.PI - 0.5, Math.PI + 0.5]) {
    const x = Math.sin(a) * 5.4, z = -Math.cos(a) * 5.4;
    lampPost(W, x, z, 2.08, 0xffd27a);
    W.box(x - 0.15, 0, z - 0.15, x + 0.15, 2.4, z + 0.15);
  }
  const trees = { meadow: 'round', farm: 'round', frost: 'pine', frostwood: 'pine', reef: 'palm', cove: 'palm', starfall: 'crystal', moon: 'crystal', cliffs: 'bent', storm: 'bent' }[lay] || 'round';
  scatterProps(W, Math.round(R * 0.6), (x, z) => isl(x, z) < -1.2 && isl(x, z) > -3.5 && Math.abs(x) > 2.6 && Math.abs(z) > 2.6 && !W.crowded(x, z, 2) && !W.blocked(x, z, 0.9, 0, 3), (x, z) => tree(W, trees, x, z, 0.7 + rng() * 0.4, 0), 12);
  scatterProps(W, Math.round(R * 0.4), (x, z) => isl(x, z) < -0.8 && Math.hypot(x, z) > 5.5 && Math.abs(x) > 2.2 && Math.abs(z) > 2.2 && !W.crowded(x, z, 1), (x, z) => rock(W, x, z, 0.3 + rng() * 0.4, 0));
  // the world's own clouds (the hub holds the whole archipelago's sky), their ring following you most of the way
  // round it so every island has them about as near as a lone island would
  Object.assign(W, SKIES[lay] || {}, { cloudFollow: 0.75 });
}

// One course of rock in a stack: a slab whose outline is a rounded square (p: how square, 2 a circle) of half-size r,
// its edge wandering a little, from y0 up to y1, its top edge bevelled by b and its foot drawn in a little (so each
// course overhangs the one below it), every face cut flat. d: the random source for its edge.
function strataGeo(r, y0, y1, p, b, d, n = 14, foot = 0.94) {
  const pos = [], ph = d() * 6.283, wob = [0, 1, 2].map(() => d() * 6.283);
  const ring = (k, rad, y) => {
    const a = ph + (k / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const sq = Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), -1 / p);
    const w = 1 + 0.05 * Math.sin(a * 3 + wob[0]) + 0.035 * Math.sin(a * 5 + wob[1]) + 0.025 * Math.sin(a * 7 + wob[2]);
    return [c * sq * w * rad, y, s * sq * w * rad];
  };
  const quad = (A, B, C, D) => pos.push(...A, ...B, ...C, ...A, ...C, ...D);
  for (let k = 0; k < n; k++) {
    const t0 = ring(k, r - b, y1), t1 = ring(k + 1, r - b, y1), e0 = ring(k, r, y1 - b), e1 = ring(k + 1, r, y1 - b), f0 = ring(k, r * foot, y0), f1 = ring(k + 1, r * foot, y0);
    pos.push(0, y1, 0, ...t1, ...t0);
    quad(t0, t1, e1, e0);
    quad(e0, e1, f1, f0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// A rock stack on the beach to bounce up to, its top at h over its square collider (2.36 m across, as tower's): a
// broad foot, courses of rock each a shade of its own and drawn in at its foot so the next overhangs it, a dark seam
// between two, and a cap of turf over the top that spills over its edge in soft drapes, boulders round its foot. Draws
// from W.drng as tower did (count and all), its shapes from a source of its own.
function rockStack(W, x, z, h) {
  const { T } = W, r = W.drng, d = seeded(Math.round(x * 73 + z * 31) + 11), lo = W.quality === 'low', n = lo ? 10 : 14, P = 5;
  for (let k = 0; k < 33; k++) r();
  const M = (y = 0, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
  const cliff = T.cliff, foot = footTint(0.74, 1.06);
  W.B.own(strataGeo(1.5, -0.1, 0.55, 4, 0.12, d, n + 2, 1.04), shade(cliff, 0.86), M(), 'solid', foot);
  // the courses between the foot and the turf, each its own height, shade and turn
  const top = h - 0.22, cuts = [0.55];
  for (let y = 0.55; y < top - 0.9;) { y += 0.62 + d() * 0.38; cuts.push(Math.min(y, top - 0.5)); }
  cuts.push(top);
  for (let i = 0; i < cuts.length - 1; i++) {
    const y0 = cuts[i], y1 = cuts[i + 1], rr = 1.24 + d() * 0.07;
    W.B.own(strataGeo(rr, y0, y1, P, 0.09, d, n, 0.94), shade(cliff, i % 2 ? 1.02 : 0.93 + d() * 0.05), M(0, (d() - 0.5) * 0.3), 'solid', footTint(0.86, 1.06));
    // a dark seam where one course sits on the next
    if (i > 0) W.B.own(strataGeo(rr * 0.9, y0 - 0.03, y0 + 0.04, P, 0.01, d, n, 1), T.dirt, M(), 'solid');
  }
  // the turf over the top (its top at h), spilling over the edge in soft drapes of darker green
  W.B.own(strataGeo(1.34, top, h, P, 0.06, d, n, 0.97), shade(T.cap, 0.84), M(), 'solid', capTint(T.cap, 0.55, 0.9));
  if (!lo) for (let k = 0; k < 13; k++) {
    const a = (k / 13) * 6.283 + d() * 0.3, c = Math.cos(a), s = Math.sin(a), sq = Math.pow(Math.pow(Math.abs(c), P) + Math.pow(Math.abs(s), P), -1 / P), L = 0.08 + d() * 0.12;
    putL(W, GEO.mound(), shade(T.cap, 0.8), x + c * sq * 1.28, top + 0.03 - L * 0.3, z + s * sq * 1.28, { sx: 0.34 + d() * 0.14, sy: 0.1, sz: L, ry: -a + Math.PI / 2, rx: Math.PI / 2, tint: footTint(0.82, 1.02) });
  }
  // boulders fallen round its foot
  for (let k = 0; k < (lo ? 2 : 4); k++) {
    const a = d() * 6.283, ss = 0.22 + d() * 0.22;
    put(W, GEO.rock(), shade(cliff, 0.84 + d() * 0.12), x + Math.cos(a) * 1.72, ss * 0.35, z + Math.sin(a) * 1.72, { sx: ss * 1.2, sy: ss * 0.75, sz: ss, ry: d() * 6, tint: footTint(0.8, 1.04) });
  }
  // the collider tower(W, x, z, 2.2, 2.2, h, …) gave it
  W.box(x - 1.18, 0, z - 1.18, x + 1.18, h, z + 1.18, { top: true, sound: 'stone' });
}

// The cove's old galleon, lying over in the shallows (M0 places its hull: bow +x, keel at y 0): a hull of
// overlapping planks smooth along their length, its sides drawn in again above the widest point, its sheer line
// sweeping up to a tall stern with a quarterdeck and a little to a forecastle at the bow; dark wales with an ochre
// band between them pierced by gunports, some with their lids hanging open and a cannon run out; stove in amidships
// on its upper side with the ribs and broken plank ends showing; weed dark along the waterline. A standing mainmast
// with a crow's nest, its topmast snapped, shrouds with ratlines up to it, a torn sail billowing from its yard and a
// lower yard hanging by one end; the foremast snapped with its top fallen over the bow, the mizzen a stump; gallery
// windows lit across the stern, a lantern, a wheel, a hatch. Draws W.drng as shipwreck did (17 times); its shapes
// come from a source of their own.
function coveWreck(W, M0, { L = 9, wood = 0x8a5a3c, dark = 0x5c3a28, sail = 0xe9dfcf } = {}) {
  const lo = W.quality === 'low', d = seeded(911), sm = x => smooth(clamp(x, 0, 1));
  for (let k = 0; k < 17; k++) W.drng();
  const B = L * 0.3, D = L * 0.2, N = lo ? 16 : 24, K = lo ? 6 : 8, A = Math.PI * 0.6, lap = 0.035;
  const half = t => (t > 0 ? Math.pow(Math.max(0, 1 - Math.pow(t, 2.1)), 0.55) : 0.66 + 0.34 * (1 - t * t)) * B / 2;
  const top = t => D * (1 + 0.2 * t * t + 0.5 * sm((-t - 0.4) / 0.16) + 0.14 * sm((t - 0.62) / 0.2));
  const keel = t => (t > 0.55 ? D * 0.75 * Math.pow((t - 0.55) / 0.45, 1.6) : 0);
  const deckY = t => top(t) - D * 0.12;
  // a point of the skin at (t: stern -1 … bow 1, s: keel 0 … rail 1) on side sg; inner: the inside skin
  const P = (t, s, sg, inner = false) => {
    const a = s * A, w = Math.pow(Math.sin(a), 0.7), v = (1 - Math.cos(a)) / (1 - Math.cos(A)), y0 = keel(t);
    return new THREE.Vector3(t * L / 2 * (inner ? 0.985 : 1), y0 + (top(t) - y0) * v + (inner ? 0.05 * (1 - s) : 0), sg * half(t) * w * (inner ? 0.9 : 1));
  };
  const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
  const ochre = 0xa58050, deckWood = 0xa77a55, weed = new THREE.Color(0x3d5a3c);
  // weed dark along the waterline and below it, whatever the part
  const wet = (p, n, c) => { const k = sm((W.seaY + 0.3 - p.y) / 0.45); if (k > 0) c.lerp(weed, k * 0.75); };
  const pos = [], nor = [], col = [], tN = new THREE.Vector3();
  const tri = (a, b, c, na, nb, nc, cl) => {
    for (const [p, n] of [[a, na], [b, nb], [c, nc]]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(cl.r, cl.g, cl.b); }
  };
  const flat = (a, b, c, dd, cl) => { const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize(); tri(a, b, c, n, n, n, cl); tri(a, c, dd, n, n, n, cl); };
  const h0 = Math.round(N * 0.42), hn = lo ? 3 : 5, hole = (i, j, sg) => sg > 0 && i >= h0 && i < h0 + hn && j >= 1 && j < K - 1 && !(i === h0 && j === 1);
  const st = i => -1 + (2 * i) / N;
  // the strakes: each a band of plank flat across and smooth along, its lower edge lapped out over the one below
  const strakeCol = (j, i) => {
    if (j === K - 4 || j === K - 2) return C(dark, 1.0 + d() * 0.06);
    if (j === K - 3) return C(ochre, 0.92 + d() * 0.08);
    return C(wood, [0.94, 1.0, 0.96, 1.03][j % 4] * (0.95 + d() * 0.08));
  };
  for (const sg of [-1, 1]) for (let j = 0; j < K; j++) {
    const s0 = j / K, s1 = (j + 1) / K, sMid = (s0 + s1) / 2;
    const edge = (i, s, out) => { const t = st(i), p = P(t, s, sg); if (out) p.z += sg * lap * Math.min(1, half(t) / 0.4); return p; };
    const nrm = i => {
      const along = P(st(Math.min(N, i + 1)), sMid, sg).sub(P(st(Math.max(0, i - 1)), sMid, sg));
      const across = edge(i, s1, false).sub(edge(i, s0, j > 0));
      return along.cross(across).normalize().multiplyScalar(sg);
    };
    let run = null;
    for (let i = 0; i < N; i++) {
      if ((i + j * 3) % 5 === 0 || !run) run = strakeCol(j, i);
      if (hole(i, j, sg)) continue;
      const a = edge(i, s0, j > 0), b = edge(i + 1, s0, j > 0), c = edge(i + 1, s1, false), e = edge(i, s1, false), na = nrm(i), nb = nrm(i + 1);
      if (sg > 0) { tri(a, b, c, na, nb, nb, run); tri(a, c, e, na, nb, na, run); } else { tri(a, e, c, na, na, nb, run); tri(a, c, b, na, nb, nb, run); }
      // the inside skin, darker
      const a2 = P(st(i), s0, sg, true), b2 = P(st(i + 1), s0, sg, true), c2 = P(st(i + 1), s1, sg, true), e2 = P(st(i), s1, sg, true), ic = C(wood, j % 2 ? 0.66 : 0.6);
      if (sg > 0) flat(a2, e2, c2, b2, ic); else flat(a2, b2, c2, e2, ic);
    }
  }
  // the rail along the top, the stern board, the decks
  for (const sg of [-1, 1]) for (let i = 0; i < N; i++) {
    const a = P(st(i), 1, sg), b = P(st(i + 1), 1, sg), c = P(st(i + 1), 1, sg, true), e = P(st(i), 1, sg, true), rc = C(wood, 1.12);
    if (sg > 0) flat(a, b, c, e, rc); else flat(a, e, c, b, rc);
  }
  for (let j = 0; j < K; j++) {
    const s0 = j / K, s1 = (j + 1) / K, tc = C(j === K - 3 ? ochre : j === K - 4 || j === K - 2 ? dark : wood, j === K - 3 ? 0.86 : 0.8);
    flat(P(-1, s0, -1), P(-1, s0, 1), P(-1, s1, 1), P(-1, s1, -1), tc);
    flat(P(-1, s0, -1, true), P(-1, s1, -1, true), P(-1, s1, 1, true), P(-1, s0, 1, true), C(wood, 0.6));
  }
  for (let i = 0; i < N; i++) {
    const t0 = st(i), t1 = st(i + 1), a = P(t0, 1, -1, true), b = P(t0, 1, 1, true), c = P(t1, 1, 1, true), e = P(t1, 1, -1, true);
    a.y = b.y = deckY(t0); c.y = e.y = deckY(t1);
    flat(a, b, c, e, C(deckWood, i % 2 ? 1.0 : 0.9));
  }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  W.B.own(hull, 0xffffff, M0, 'solid', wet);

  // parts in the hull's frame: p turned by Euler angles, q along a line from a to b
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const p = (geo, color, x, y, z, { sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, kind = 'solid' } = {}) => {
    m.compose(pv.set(x, y, z), q.setFromEuler(e3.set(rx, ry, rz, 'YXZ')), sc.set(sx, sy, sz)).premultiply(M0);
    W.B.add(geo, color, m, kind, kind === 'solid' ? wet : null);
  };
  const line = (geo, color, a, b, r) => {
    const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
    m.compose(pv.addVectors(a, b).multiplyScalar(0.5), q.setFromUnitVectors(Y, dir.divideScalar(len)), sc.set(r, len, r)).premultiply(M0);
    W.B.add(geo, color, m, 'solid', wet);
  };
  // the section's slope at s on side sg: up the skin (tau) and out of it (nu), in (y, z)
  const frameAt = (t, s, sg) => {
    const a = P(t, Math.max(0, s - 0.04), sg), b = P(t, Math.min(1, s + 0.04), sg), ty = b.y - a.y, tz = b.z - a.z, l = Math.hypot(ty, tz);
    return { ty: ty / l, tz: tz / l, ny: -sg * tz / l, nz: sg * ty / l };
  };
  // ribs where the planks are gone, broken plank ends round the hole
  for (let i = h0; i <= h0 + hn; i++) {
    const t = st(i), segs = lo ? 3 : 5;
    for (let k = 0; k < segs; k++) line(GEO.box(), dark, P(t, 0.06 + (k / segs) * 0.94, 1, true), P(t, 0.06 + ((k + 1) / segs) * 0.94, 1, true), 0.11);
  }
  if (!lo) for (let j = 1; j < K - 1; j++) for (const [i, dir] of [[h0, 1], [h0 + hn, -1]]) {
    if (j === 1 && i === h0) continue;
    const s = (j + 0.5) / K, t = st(i), len = 0.08 + d() * 0.26, f = frameAt(t, s, 1), a = P(t, s, 1);
    p(GEO.box(), j === K - 3 ? shade(ochre, 0.9) : j === K - 4 || j === K - 2 ? dark : wood, a.x + dir * len / 2, a.y - f.ny * 0.02, a.z - f.nz * 0.02, { sx: len, sy: (0.5 + d() * 0.4) * (1 / K) * D * 1.5, sz: 0.06, rx: Math.atan2(f.tz, f.ty) });
  }
  // the gunports in the ochre band: dark, a frame, now and then a lid hanging open and a cannon run out
  const sP = (K - 2.5) / K;
  for (const sg of [-1, 1]) for (const t of [-0.4, -0.14, 0.12, 0.38]) {
    if (sg > 0 && t > st(h0) - 0.1 && t < st(h0 + hn) + 0.05) continue;
    const a = P(t, sP, sg), f = frameAt(t, sP, sg), rx = Math.atan2(f.tz, f.ty), ps = D * 0.19;
    p(GEO.box(), 0x2a1f19, a.x, a.y + f.ny * 0.01, a.z + f.nz * 0.01, { sx: ps, sy: ps, sz: 0.06, rx });
    p(GEO.box(), shade(dark, 0.9), a.x, a.y + f.ny * 0.02 + f.ty * ps * 0.56, a.z + f.nz * 0.02 + f.tz * ps * 0.56, { sx: ps * 1.24, sy: 0.05, sz: 0.06, rx });
    p(GEO.box(), shade(dark, 0.9), a.x, a.y + f.ny * 0.02 - f.ty * ps * 0.56, a.z + f.nz * 0.02 - f.tz * ps * 0.56, { sx: ps * 1.24, sy: 0.05, sz: 0.06, rx });
    if (lo) continue;
    if (d() < 0.6) {
      const th = 0.9 + d() * 0.5, dy = f.ty * Math.cos(th) + f.ny * Math.sin(th), dz = f.tz * Math.cos(th) + f.nz * Math.sin(th);
      const hy = a.y + f.ty * ps / 2, hz = a.z + f.tz * ps / 2;
      p(GEO.box(), C(dark, 1.05).getHex(), a.x, hy + dy * ps / 2, hz + dz * ps / 2, { sx: ps * 1.05, sy: ps, sz: 0.05, rx: Math.atan2(dz, dy) });
    }
    if (d() < 0.65) {
      const rxn = Math.atan2(f.nz, f.ny);
      p(GEO.taper(8, 0.75), 0x3b3d42, a.x, a.y + f.ny * 0.22, a.z + f.nz * 0.22, { sx: ps * 0.24, sy: 0.6, sz: ps * 0.24, rx: rxn });
      p(GEO.cyl(8), 0x45474d, a.x, a.y + f.ny * 0.5, a.z + f.nz * 0.5, { sx: ps * 0.24, sy: 0.07, sz: ps * 0.24, rx: rxn });
    }
  }
  // the quarterdeck: a bulkhead with a door where the deck steps up, a rail of balusters round it, gallery windows
  // lit across the stern under a carved band, a lantern over them, the wheel
  const tq = -0.5, xq = tq * L / 2, yq0 = deckY(-0.3), yq1 = deckY(-0.62), wq = half(tq) * 1.65;
  p(GEO.bevel(0.04), shade(wood, 0.86), xq, (yq0 + yq1) / 2, 0, { sx: 0.12, sy: yq1 - yq0 + 0.1, sz: wq });
  p(GEO.box(), 0x2e231c, xq + 0.07, yq0 + (yq1 - yq0) * 0.42, 0, { sx: 0.04, sy: (yq1 - yq0) * 0.8, sz: wq * 0.26 });
  for (const sg of [-1, 1]) {
    const ts = [];
    for (let t = -0.98; t <= -0.54; t += lo ? 0.11 : 0.055) ts.push(t);
    for (const t of ts) { const a = P(t, 1, sg, true); p(GEO.box(), shade(wood, 1.08), a.x, deckY(t) + 0.2 + 0.12, a.z * 0.98, { sx: 0.05, sy: 0.4, sz: 0.05 }); }
    for (let k = 0; k < ts.length - 1; k++) {
      const a = P(ts[k], 1, sg, true), b = P(ts[k + 1], 1, sg, true);
      line(GEO.box(), shade(wood, 1.15), new THREE.Vector3(a.x - 0.03, deckY(ts[k]) + 0.54, a.z * 0.98), new THREE.Vector3(b.x + 0.03, deckY(ts[k + 1]) + 0.54, b.z * 0.98), 0.05);
    }
  }
  const xs = -L / 2, yt = top(-1), ws = half(-1) * 2 * 0.86;
  for (let k = 0; k < (lo ? 3 : 6); k++) p(GEO.box(), shade(wood, 1.08), xs + 0.04, deckY(-1) + 0.32, (k / ((lo ? 3 : 6) - 1) - 0.5) * ws, { sx: 0.05, sy: 0.4, sz: 0.05 });
  p(GEO.box(), shade(wood, 1.15), xs + 0.04, deckY(-1) + 0.54, 0, { sx: 0.06, sy: 0.05, sz: ws + 0.05 });
  p(GEO.bevel(0.03), shade(ochre, 0.92), xs - 0.03, yt - D * 0.16, 0, { sx: 0.08, sy: D * 0.12, sz: ws * 0.96 });
  for (const zz of [-0.32, 0, 0.32]) {
    p(GEO.box(), 0xf2cf6b, xs - 0.03, yt - D * 0.46, zz * ws, { sx: 0.04, sy: D * 0.26, sz: ws * 0.2, kind: 'glow' });
    p(GEO.box(), dark, xs - 0.05, yt - D * 0.46, zz * ws, { sx: 0.03, sy: D * 0.3, sz: 0.04 });
    p(GEO.box(), dark, xs - 0.05, yt - D * 0.46, zz * ws, { sx: 0.03, sy: 0.04, sz: ws * 0.22 });
    p(GEO.box(), dark, xs - 0.06, yt - D * 0.6, zz * ws, { sx: 0.1, sy: 0.05, sz: ws * 0.26 });
  }
  p(GEO.cyl(6), dark, xs + 0.1, deckY(-1) + 0.75, 0, { sx: 0.035, sy: 0.5, sz: 0.035 });
  p(GEO.box(), 0xf6d77a, xs + 0.1, deckY(-1) + 1.1, 0, { sx: 0.16, sy: 0.22, sz: 0.16, kind: 'glow' });
  p(GEO.cone(4), dark, xs + 0.1, deckY(-1) + 1.28, 0, { sx: 0.15, sy: 0.14, sz: 0.15, ry: Math.PI / 4 });
  const xw = -L * 0.36, yw = deckY(-0.72);
  p(GEO.cyl(5), dark, xw, yw + D * 0.25, 0, { sx: 0.05, sy: D * 0.5, sz: 0.05 });
  for (let k = 0; k < 4; k++) p(GEO.box(), shade(wood, 1.15), xw + 0.06, yw + D * 0.5, 0, { sx: 0.035, sy: D * 0.46, sz: 0.035, rx: (k * Math.PI) / 4 });
  p(GEO.cyl(10), dark, xw + 0.06, yw + D * 0.5, 0, { sx: D * 0.17, sy: 0.05, sz: D * 0.17, rz: Math.PI / 2 });
  // a hatch on the main deck
  p(GEO.box(), dark, L * 0.22, deckY(0.44) + 0.04, 0, { sx: L * 0.1, sy: 0.1, sz: B * 0.36 });
  for (let k = 0; k < 3; k++) p(GEO.box(), shade(wood, 0.8), L * 0.22, deckY(0.44) + 0.1, (k - 1) * B * 0.11, { sx: L * 0.1, sy: 0.03, sz: 0.04 });
  // the mainmast, standing: its topmast snapped over the crow's nest, a yard with a torn sail, a lower yard hanging
  // by one end, shrouds with ratlines up to it from both rails
  const mx = L * 0.04, my = deckY(0.08), mh = L * 0.5, mr = L * 0.014 + 0.05, nest = my + mh * 0.8;
  p(GEO.taper(8, 0.7), shade(wood, 1.1), mx, my + mh / 2, 0, { sx: mr, sy: mh, sz: mr });
  p(GEO.taper(7, 0.8), shade(wood, 1.12), mx, nest + 0.55, 0, { sx: mr * 0.6, sy: 0.9, sz: mr * 0.6 });
  p(GEO.cone(5), shade(wood, 1.2), mx + 0.02, nest + 1.05, 0, { sx: mr * 0.55, sy: 0.24, sz: mr * 0.55, rz: 0.5 });
  p(GEO.taper(10, 1.3), shade(wood, 0.9), mx, nest, 0, { sx: mr * 2.8, sy: mr * 2.6, sz: mr * 2.8 });
  p(GEO.cyl(10), dark, mx, nest + mr * 1.35, 0, { sx: mr * 3.7, sy: 0.07, sz: mr * 3.7 });
  const yy = my + mh * 0.66, yl = B * 1.5;
  p(GEO.cyl(6), dark, mx + mr, yy, 0, { sx: mr * 0.5, sy: yl, sz: mr * 0.5, rx: Math.PI / 2 });
  for (const sg of [-1, 1]) p(GEO.cone(5), dark, mx + mr, yy, sg * (yl / 2 + 0.06), { sx: mr * 0.5, sy: 0.14, sz: mr * 0.5, rx: sg * Math.PI / 2 });
  const sw = yl * 0.86, sh = mh * 0.42, nx = lo ? 5 : 9, ny = lo ? 4 : 7;
  const cloth = clothGeo(sw, sh, 0.55, nx, ny, d);
  p(cloth, sail, mx + mr * 1.6, yy - 0.04, 0, { ry: Math.PI / 2 });
  cloth.dispose();
  // (the lower yard: fallen from one end)
  const ya = new THREE.Vector3(mx + mr, my + mh * 0.32, -yl * 0.45), yb = new THREE.Vector3(mx + mr * 1.2, deckY(0.08) + 0.15, yl * 0.32);
  line(GEO.cyl(6), dark, ya, yb, mr * 0.45);
  const rope = 0x4a3a2c, top0 = new THREE.Vector3(mx, nest - 0.1, 0);
  for (const sg of [-1, 1]) {
    const nS = lo ? 2 : 4, feet = [], tops = [];
    for (let k = 0; k < nS; k++) {
      const t = (mx / (L / 2)) - 0.12 + (k / (nS - 1)) * 0.24, a = P(t, 1, sg);
      feet.push(new THREE.Vector3(a.x, a.y + 0.06, a.z + sg * 0.12)); tops.push(new THREE.Vector3(mx - 0.06 + k * 0.04, nest - 0.15, sg * mr * 0.9));
      line(GEO.box(), rope, feet[k], tops[k], 0.028);
    }
    if (!lo) for (let f = 0.1; f < 0.86; f += 0.1) for (let k = 0; k < nS - 1; k++) {
      line(GEO.box(), rope, feet[k].clone().lerp(tops[k], f), feet[k + 1].clone().lerp(tops[k + 1], f), 0.018);
    }
    // the stays fore and aft
    line(GEO.box(), rope, top0, P(sg > 0 ? 0.98 : -0.9, 1, 0).setY(top(sg > 0 ? 0.98 : -0.9)), 0.022);
  }
  // the foremast snapped low, its top fallen over the bow into the water; the mizzen a stump; the bowsprit
  const fx = L * 0.3, fy = deckY(0.6);
  p(GEO.taper(7, 0.8), shade(wood, 1.1), fx, fy + 0.6, 0, { sx: mr * 0.85, sy: 1.2, sz: mr * 0.85 });
  p(GEO.cone(5), shade(wood, 1.22), fx + 0.03, fy + 1.32, 0, { sx: mr * 0.75, sy: 0.3, sz: mr * 0.75, rz: -0.45 });
  const fall = L * 0.42;
  line(GEO.taper(7, 0.6), shade(wood, 1.1), new THREE.Vector3(fx + 0.2, fy + 1.0, 0.3), new THREE.Vector3(fx + fall * 0.45, fy - 1.4, B * 0.8 + fall * 0.32), mr * 0.6);
  p(GEO.taper(7, 0.8), shade(wood, 1.1), -L * 0.3, deckY(-0.6) + 0.5, 0, { sx: mr * 0.7, sy: 1.0, sz: mr * 0.7 });
  p(GEO.cone(5), shade(wood, 1.22), -L * 0.3, deckY(-0.6) + 1.1, 0, { sx: mr * 0.6, sy: 0.24, sz: mr * 0.6, rz: 0.5 });
  p(GEO.taper(7, 0.5), shade(wood, 1.12), L * 0.56, top(1) + D * 0.1, 0, { sx: mr * 0.8, sy: L * 0.24, sz: mr * 0.8, rz: -Math.PI / 2 + 0.3 });
  // the keel and stem, the rudder
  p(GEO.box(), dark, -L * 0.06, -0.04, 0, { sx: L * 0.84, sy: 0.2, sz: 0.18 });
  p(GEO.box(), dark, L * 0.455, D * 0.55, 0, { sx: L * 0.035, sy: D * 1.35, sz: 0.18, rz: -0.5 });
  p(GEO.box(), shade(wood, 0.82), -L * 0.52, D * 0.5, 0, { sx: L * 0.05, sy: D * 1.0, sz: 0.1 });
}
// a sail hanging from its yard: w across, h down, bellying out by belly (+z) most at the middle, its foot torn ragged
// and a rent near it, both sides; shades darken a little towards its foot. d: the random source for its tears.
function clothGeo(w, h, belly, nx, ny, d) {
  const foot = [], pos = [], nor = [], col = [];
  for (let i = 0; i <= nx; i++) foot.push(1 - (i % 2 ? 0.08 + d() * 0.22 : d() * 0.1));
  const rent = 1 + Math.floor(d() * (nx - 2));
  const at = (i, j) => { const u = i / nx, v = (j / ny) * foot[i]; return [(u - 0.5) * w, -v * h, belly * Math.sin(Math.PI * u) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, v * 1.15)))]; };
  const g = new THREE.BufferGeometry(), P = [], I = [], Cl = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { P.push(...at(i, j)); const k = 1 - 0.14 * (j / ny); Cl.push(k, k, k * 0.97); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (i === rent && j === ny - 2) continue;
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1;
    I.push(a, c, b, b, c, e);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  const f = g.toNonIndexed(), fp = f.attributes.position.array, fn = f.attributes.normal.array, ci = I;
  for (let k = 0; k < fp.length; k += 9) {
    for (const o of [0, 3, 6]) { pos.push(fp[k + o], fp[k + o + 1], fp[k + o + 2]); nor.push(fn[k + o], fn[k + o + 1], fn[k + o + 2]); }
    for (const o of [0, 6, 3]) { pos.push(fp[k + o], fp[k + o + 1], fp[k + o + 2]); nor.push(-fn[k + o], -fn[k + o + 1], -fn[k + o + 2]); }
  }
  for (let k = 0; k < ci.length; k += 3) {
    const tri = [ci[k], ci[k + 1], ci[k + 2]];
    for (const v of tri) col.push(Cl[v * 3], Cl[v * 3 + 1], Cl[v * 3 + 2]);
    for (const v of [tri[0], tri[2], tri[1]]) col.push(Cl[v * 3], Cl[v * 3 + 1], Cl[v * 3 + 2]);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

// A rock pool on the beach, its water about px by pz across, turned by pry: an outline that wanders, deep blue-green
// in the middle going pale towards its shallow rim, in a ring of wet sand that fades out into the dry; rounded rocks
// round its edge, some with weed on top, and pebbles; seaweed and now and then an anemone in it, shells on the sand.
// Its shapes come from a source of its own.
function tidePool(W, x, z, px, pz, pry) {
  const { T } = W, lo = W.quality === 'low', d = seeded(Math.round(x * 41 + z * 67) + 9), n = lo ? 14 : 24;
  const ph = [d() * 6.283, d() * 6.283], cs = Math.cos(pry), sn = Math.sin(pry);
  const at = (a, k = 1, add = 0, y = 0) => {
    const w = 1 + 0.1 * Math.sin(2 * a + ph[0]) + 0.07 * Math.sin(3 * a + ph[1]), lx = Math.cos(a) * (px * w * k + add), lz = Math.sin(a) * (pz * w * k + add);
    return new THREE.Vector3(x + lx * cs + lz * sn, y, z - lx * sn + lz * cs);
  };
  const pos = [], col = [], up = [];
  const tri = (a, b, c, ca, cb, cc) => {
    if ((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x) > 0) { [b, c] = [c, b]; [cb, cc] = [cc, cb]; }
    for (const [p, q] of [[a, ca], [b, cb], [c, cc]]) { pos.push(p.x, p.y, p.z); col.push(q.r, q.g, q.b); up.push(0, 1, 0); }
  };
  const ring = (k0, a0, k1, a1, y, c0, c1) => {
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * 6.283, t1 = ((i + 1) / n) * 6.283, p0 = at(t0, k0, a0, y), p1 = at(t1, k0, a0, y), q0 = at(t0, k1, a1, y), q1 = at(t1, k1, a1, y);
      tri(p0, p1, q1, c0, c0, c1); tri(p0, q1, q0, c0, c1, c1);
    }
  };
  const C = h => new THREE.Color(h);
  // the wet sand round it, fading into the dry; the water, deep in the middle and pale at its rim
  ring(1, -0.04, 1, 0.36, 0.008, C(shade(T.grass, 0.8)), C(shade(T.grass, 0.97)));
  const stops = [[0, 0x2a9fba], [0.5, 0x3fc4d2], [0.84, 0x7fe0e0], [1, 0xaaece4]];
  for (let s = 0; s < stops.length - 1; s++) ring(stops[s][0], 0, stops[s + 1][0], 0, 0.02, C(stops[s][1]), C(stops[s + 1][1]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  W.B.own(g, 0xffffff, null, 'fx');
  // rocks round the edge, half in the water; pebbles between them
  const nr = lo ? 3 : 9;
  for (let k = 0; k < nr; k++) {
    const a = (k / nr) * 6.283 + d() * 0.5, s = 0.08 + d() * 0.13, p = at(a, 1, 0.02 + s * 0.3);
    put(W, GEO.softLump(k, 1), shade(T.rock, 0.94 + d() * 0.16), p.x, s * 0.18, p.z, { sx: s * 1.3, sy: s * 0.8, sz: s, ry: d() * 6, tint: d() < 0.35 ? capTint(0x6f9a4e, 0.55, 0.8) : footTint(0.78, 1.08) });
  }
  for (let k = 0; k < (lo ? 2 : 5); k++) {
    const a = d() * 6.283, p = at(a, 1, 0.08 + d() * 0.14), s = 0.04 + d() * 0.04;
    put(W, GEO.rock(), shade(T.rock, 0.9 + d() * 0.2), p.x, 0.02, p.z, { sx: s * 1.2, sy: s * 0.7, sz: s, ry: d() * 6 });
  }
  if (lo) return;
  // seaweed standing in the shallows, an anemone, shells on the wet sand
  for (let k = 0, m = 2 + Math.floor(d() * 3); k < m; k++) {
    const a = d() * 6.283, p = at(a, 0.72), h = 0.22 + d() * 0.2;
    put(W, bladeGeo(), k % 2 ? 0x4f8a4a : 0x6a9a3e, p.x, 0.01, p.z, { sx: h * 1.6, sy: h, sz: h, ry: d() * 6.283 });
  }
  if (d() < 0.6) {
    const a = d() * 6.283, p = at(a, 0.55), pink = d() < 0.5;
    put(W, GEO.cyl(8), pink ? 0xe0708c : 0x5fb09a, p.x, 0.05, p.z, { sx: 0.05, sy: 0.07, sz: 0.05 });
    for (let k = 0; k < 9; k++) {
      const b = (k / 9) * 6.283;
      putL(W, GEO.cone(4), pink ? 0xf6a7bb : 0x9adbbf, p.x + Math.cos(b) * 0.035, 0.11, p.z + Math.sin(b) * 0.035, { sx: 0.012, sy: 0.07, sz: 0.012, ry: -b + Math.PI / 2, rx: 0.55 });
    }
  }
  for (let k = 0; k < 2; k++) {
    const a = d() * 6.283, p = at(a, 1, 0.12 + d() * 0.12);
    put(W, GEO.mound(), [0xf4e4d0, 0xf2b9a5, 0xe9d3b0][Math.floor(d() * 3)], p.x, 0.012, p.z, { sx: 0.06, sy: 0.03, sz: 0.07, ry: d() * 6, kind: 'fx' });
  }
}
// a barrel on its side (axis y, unit radius and height; the caller scales it): bulging staves, each a shade of its
// own, iron hoops standing a little proud, its heads darker; its colours its own (put it in white)
const barrelCache = {};
function barrelGeo(lo = false) {
  if (barrelCache[lo]) return barrelCache[lo];
  const ys = [-0.5, -0.45, -0.4, -0.3, -0.25, -0.08, 0.08, 0.25, 0.3, 0.4, 0.45, 0.5], hoop = b => b === 1 || b === 3 || b === 7 || b === 9;
  const r = y => 0.84 + 0.16 * Math.cos(y * Math.PI * 0.9);
  const pts = ys.map((y, i) => new THREE.Vector2(r(y) * (hoop(i) || hoop(i - 1) ? 1.04 : 1), y));
  const seg = lo ? 8 : 12, lg = new THREE.LatheGeometry(pts, seg).toNonIndexed();
  const p = lg.attributes.position, col = new Float32Array(p.count * 3), wood = new THREE.Color(0x9a6b4f), iron = new THREE.Color(0x5c5c6a), c = new THREE.Color(), d = seeded(77);
  const stave = Array.from({ length: seg }, (_, j) => (j % 2 ? 0.93 : 1.03) * (0.95 + d() * 0.08));
  for (let i = 0; i < p.count; i += 3) {
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    let b = 0; while (b < ys.length - 2 && cy > ys[b + 1]) b++;
    const j = Math.floor(((Math.atan2(cx, cz) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * seg) % seg;
    if (hoop(b)) c.copy(iron); else c.copy(wood).multiplyScalar(stave[j]);
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const heads = [];
  for (const sgn of [-1, 1]) {
    const h = new THREE.CircleGeometry(r(0.5) * 0.98, seg).toNonIndexed();
    h.rotateX(-sgn * Math.PI / 2); h.translate(0, sgn * 0.5, 0);
    const hc = new Float32Array(h.attributes.position.count * 3);
    for (let i = 0; i < hc.length; i += 3) wood.clone().multiplyScalar(0.78).toArray(hc, i);
    h.setAttribute('color', new THREE.BufferAttribute(hc, 3));
    heads.push(h);
  }
  const out = mergeGeometriesSimple([lg, ...heads]);
  return (barrelCache[lo] = out);
}
// non-indexed geometries with position, normal and color, as one
function mergeGeometriesSimple(list) {
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) {
    const arrs = list.map(g => g.attributes[k].array), n = arrs.reduce((s, a) => s + a.length, 0), a = new Float32Array(n);
    let o = 0; for (const x of arrs) { a.set(x, o); o += x.length; }
    out.setAttribute(k, new THREE.BufferAttribute(a, 3));
  }
  return out;
}

// A floating islet over the void: a cushion of turf, its top flat at `top` and its outline wandering a little round
// radius r, its lip rounded over and tucked in underneath; the jagged rock of its underside (underside); turf
// dripping over the lip and vines hanging from it with a glowing bud at each tip (buds: their colours). far: one of
// the distant rocks, plainest of all. Its shapes come from a source of their own.
function floatIslet(W, x, z, r, top, cap, buds = null, far = false) {
  const lo = W.quality === 'low', d = seeded(Math.round(x * 53 + z * 29 + top * 7) + 21), n = far ? 8 : lo ? 12 : 18;
  const ph = [d() * 6.283, d() * 6.283], w = a => 1 + 0.045 * Math.sin(3 * a + ph[0]) + 0.03 * Math.sin(5 * a + ph[1]);
  // (the cushion's profile: radius, drop under the top, shade)
  const prof = far ? [[0, 0, 1], [0.9, 0, 1], [1, -0.16, 0.92], [0.94, -0.34, 0.8]]
    : [[0, 0, 1], [0.88, 0, 1], [0.96, -0.035, 0.98], [1, -0.12, 0.93], [0.99, -0.23, 0.86], [0.95, -0.33, 0.8]];
  const P = [], C = [], I = [];
  for (const [k, dy, sh] of prof) for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283, rr = r * k * w(a);
    P.push(x + Math.cos(a) * rr, top + dy, z + Math.sin(a) * rr);
    C.push(sh, sh, sh);
  }
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + ((i + 1) % n), c = a + n, e = b + n;
    I.push(a, b, c, b, e, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  W.B.own(g, cap, null, 'solid');
  underside(W, r * 0.94, top - 0.45, (far ? 0.4 : 1.0) + r * 1.45, null, far ? 2 : true, x, z);
  if (far || lo) return;
  // turf dripping over the lip; vines hanging from it, each with a glowing bud at its tip
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * 6.283 + d() * 0.5, L = 0.14 + d() * 0.18, rr = r * 0.975 * w(a);
    putL(W, GEO.mound(), shade(cap, 0.8), x + Math.cos(a) * rr, top - 0.27 - L * 0.3, z + Math.sin(a) * rr, { sx: 0.4 + d() * 0.25, sy: 0.1, sz: L, ry: -a + Math.PI / 2, rx: Math.PI / 2 });
  }
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), v = new THREE.Vector3(), s3 = new THREE.Vector3();
  for (let k = 0; k < 2; k++) {
    const a = k * 3.1 + d() * 1.6, rr = r * 0.95 * w(a), L = 0.6 + d() * 0.8, sw = d() * 6.283;
    let px = x + Math.cos(a) * rr, py = top - 0.3, pz = z + Math.sin(a) * rr;
    for (let s = 1; s <= 3; s++) {
      const nx = x + Math.cos(a) * (rr + 0.06 * s) + Math.cos(sw) * Math.sin(s * 1.3) * 0.08, ny = top - 0.3 - (L * s) / 3, nz = z + Math.sin(a) * (rr + 0.06 * s) + Math.sin(sw) * Math.sin(s * 1.3) * 0.08;
      v.set(nx - px, ny - py, nz - pz);
      const len = v.length();
      putQ(W, GEO.box(), shade(cap, 0.66), new THREE.Vector3((px + nx) / 2, (py + ny) / 2, (pz + nz) / 2), q.setFromUnitVectors(up, v.divideScalar(len)), s3.set(0.035, len + 0.02, 0.035));
      if (s === 2 && d() < 0.7) put(W, GEO.mound(), shade(cap, 0.75), nx, ny, nz, { sx: 0.07, sy: 0.05, sz: 0.07, rx: Math.PI / 2, ry: a });
      px = nx; py = ny; pz = nz;
    }
    // (the bud glows; kept in its islet's own tile of the batch, so it makes no new draw)
    const same = Math.floor(px / 14) === Math.floor(x / 14) && Math.floor(pz / 14) === Math.floor(z / 14);
    put(W, GEO.octa(), buds ? buds[k % buds.length] : 0xffc2f2, px, py - 0.05, pz, { sx: 0.07, sy: 0.1, sz: 0.07, kind: same ? 'glow' : 'solid' });
  }
}

// A jump pad of Starfall Peak standing at (x, y, z), as wide as it was round the launch spot: a low round dais of
// dark stone, its foot flaring onto the grass and its rim rounded, a ring of gold inlaid round its top with seven
// gems set in gold cups; a step down to the disc of light, paler in the middle and deepening to its edge, and on it
// a five-pointed star, white at its heart, in a fine ring.
function starPad(W, x, y, z) {
  const lo = W.quality === 'low', n = lo ? 16 : 28, M = new THREE.Matrix4().makeTranslation(x, y, z);
  const prof = [[1.16, -0.02], [1.15, 0.035], [1.1, 0.095], [1.04, 0.122], [0.96, 0.126], [0.9, 0.11], [0.86, 0.09]];
  W.B.own(new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), n), 0x3a2f6a, M, 'solid', footTint(0.72, 1.2));
  const ring = new THREE.RingGeometry(0.975, 1.015, n).rotateX(-Math.PI / 2).translate(0, 0.127, 0);
  W.B.own(ring, 0xe2b860, M, 'solid');
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * 6.283 + 0.45, cx = x + Math.cos(a) * 1.0, cz = z + Math.sin(a) * 1.0;
    put(W, GEO.cyl(8), 0xd9ae58, cx, y + 0.135, cz, { sx: 0.075, sy: 0.04, sz: 0.075 });
    put(W, GEO.octa(), 0x6ee7ff, cx, y + 0.175, cz, { sx: 0.07, sy: 0.08, sz: 0.07, ry: a, kind: 'glow' });
  }
  // the disc of light and what is drawn on it (one shape, in its own colours)
  const pos = [], col = [], nor = [], C = h => new THREE.Color(h);
  const tri = (a, b, c, ca, cb, cc) => {
    for (const [p, q] of [[a, ca], [b, cb], [c, cc]]) { pos.push(p[0], p[1], p[2]); col.push(q.r, q.g, q.b); nor.push(0, 1, 0); }
  };
  const at = (r, a, h) => [Math.cos(a) * r, h, -Math.sin(a) * r];
  const stops = [[0, C(0xffb2ee)], [0.4, C(0xff96e8)], [0.87, C(0xff6cda)]];
  for (let s = 0; s < stops.length - 1; s++) for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 6.283, a1 = ((i + 1) / n) * 6.283, [r0, c0] = stops[s], [r1, c1] = stops[s + 1];
    if (r0 === 0) tri(at(0, 0, 0.1), at(r1, a0, 0.1), at(r1, a1, 0.1), c0, c1, c1);
    else { tri(at(r0, a0, 0.1), at(r1, a0, 0.1), at(r1, a1, 0.1), c0, c1, c1); tri(at(r0, a0, 0.1), at(r1, a1, 0.1), at(r0, a1, 0.1), c0, c1, c0); }
  }
  const pale = C(0xffd2f6), white = C(0xfff6fd);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 6.283, a1 = ((i + 1) / n) * 6.283;
    tri(at(0.6, a0, 0.105), at(0.635, a0, 0.105), at(0.635, a1, 0.105), pale, pale, pale);
    tri(at(0.6, a0, 0.105), at(0.635, a1, 0.105), at(0.6, a1, 0.105), pale, pale, pale);
  }
  for (let k = 0; k < 5; k++) {
    const a = Math.PI / 2 + (k / 5) * 6.283, b = a + Math.PI / 5, c = a - Math.PI / 5, tip = C(0xffc4f2);
    tri(at(0, 0, 0.112), at(0.5, a, 0.112), at(0.21, b, 0.112), white, tip, white);
    tri(at(0, 0, 0.112), at(0.21, c, 0.112), at(0.5, a, 0.112), white, white, tip);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  W.B.own(g, 0xffffff, M, 'glow');
}
// the pads' pulse: a soft ring of light (a canvas, bright at its middle radius and fading either side)
function pulseTexture() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), im = c.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const r = Math.hypot(i + 0.5 - S / 2, j + 0.5 - S / 2) / (S / 2), a = Math.exp(-(((r - 0.76) / 0.12) ** 2)) + 0.22 * Math.exp(-(((r - 0.5) / 0.22) ** 2));
    const o = (j * S + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = Math.min(255, a * 255 * (r < 1 ? 1 : 0));
  }
  c.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function dotTexture() {
  const S = 32, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), gr = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gr; c.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(cv);
}

// A crystal of Starfall Peak: a six-sided column a little narrower at its shoulder than at its foot, its point cut in
// six facets; unit radius and height, standing on y 0 (cached, every face flat)
let crystalCache = null;
function crystalGeo() {
  if (crystalCache) return crystalCache;
  const pos = [], ring = (r, y) => Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * 6.283) * r, y, Math.sin((i / 6) * 6.283) * r]);
  const r0 = ring(1, 0), r1 = ring(0.84, 0.74), tip = [0, 1, 0];
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    pos.push(...r0[i], ...r1[i], ...r1[j], ...r0[i], ...r1[j], ...r0[j]);
    pos.push(...r1[i], ...tip, ...r1[j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // (outward: any face whose normal points in towards the axis is turned round)
  const p = g.attributes.position.array, n = g.attributes.normal.array;
  for (let i = 0; i < p.length; i += 9) {
    const mx = (p[i] + p[i + 3] + p[i + 6]) / 3, mz = (p[i + 2] + p[i + 5] + p[i + 8]) / 3;
    if (n[i] * mx + n[i + 2] * mz < 0) for (let k = 0; k < 3; k++) { [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]]; }
  }
  g.computeVertexNormals();
  return (crystalCache = g);
}
// A crystal spire at the rim of Starfall Peak, its tip at about h over its collider (1.2 m square): a mound of dark
// rock, out of it one great crystal, deep at its foot and pale towards its point, three smaller ones leaning out from
// its foot (all within the collider's reach but their tips) and little ones round the mound, knee high at most.
// Its shapes come from a source of their own.
function crystalSpire(W, x, z, h, c, turn) {
  const { T } = W, lo = W.quality === 'low', d = seeded(Math.round(x * 71 + z * 43) + 17), pale = mix(c, 0xffffff, 0.4);
  const M = (px, py, pz, s, l, ry, lean) => new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, lean, 'YXZ')), new THREE.Vector3(s, l, s));
  const glow = (px, py, pz, s, l, ry, lean, col, lo0 = 0.6, hi = 1.25) => W.B.add(crystalGeo(), col, M(px, py, pz, s, l, ry, lean), 'glow', footTint(lo0, hi));
  // the rock it grows out of
  for (let k = 0; k < (lo ? 2 : 3); k++) {
    const a = turn + k * 2.1 + d() * 0.6, rr = k ? 0.32 : 0.1, s = k ? 0.42 + d() * 0.12 : 0.66;
    put(W, GEO.softLump(k, lo ? 1 : 2), shade(T.rock, 0.82 + d() * 0.12), x + Math.cos(a) * rr, 0.02, z + Math.sin(a) * rr, { sx: s * 1.15, sy: k ? 0.36 : 0.4, sz: s, ry: d() * 6, tint: footTint(0.7, 1.06) });
  }
  // the great crystal and three leaning from its foot
  glow(x, -0.1, z, 0.58, h + 0.1, turn, 0, c);
  for (let k = 0; k < 3; k++) {
    const a = turn + 0.6 + k * 2.09 + (d() - 0.5) * 0.5, lean = 0.14 + d() * 0.1, l = h * (0.26 + d() * 0.18), s = 0.25 + d() * 0.07;
    glow(x + Math.cos(a) * 0.3, 0.05, z + Math.sin(a) * 0.3, s, l, -a, -lean, k === 1 ? pale : c);
  }
  // little ones round the mound
  for (let k = 0; k < (lo ? 2 : 5); k++) {
    const a = d() * 6.283, rr = 0.6 + d() * 0.3, l = 0.18 + d() * 0.26, s = 0.06 + d() * 0.05;
    glow(x + Math.cos(a) * rr, 0, z + Math.sin(a) * rr, s, l, -a, -(0.35 + d() * 0.3), [c, pale, 0xffffff][k % 3], 0.75, 1.2);
  }
}

// A crater's rim and bowl on the moon, round (cx, cz) with its rim's middle line rc out, where floorAt has the
// walkable ring |d - rc| < 0.55 at RIM: the rim raised and rounded over the top of that ring, flaring out into the
// ground round it and falling more steeply into the bowl, pale on top and blending into the ground at its foot;
// the bowl darker towards its middle, and rays of pale dust out from under the flare ([x0, z0, x1, z1, w0, w1]).
// One smooth ground shape, and the bowl and the rays in one piece (so they stay in the crater's tile); from a
// source of its own.
function craterRim(W, cx, cz, rc, RIM, rays) {
  const { T } = W, lo = W.quality === 'low', n = Math.ceil((6.283 * (rc + 0.6)) / (lo ? 0.55 : 0.3)), d = seeded(Math.round(cx * 31 + cz * 77) + 5);
  const ph = d() * 6.283, wob = a => 0.025 * Math.sin(3 * a + ph) + 0.015 * Math.sin(5 * a + ph * 2);
  const cap = new THREE.Color(T.cap), out = new THREE.Color(T.grass), wall = new THREE.Color(0x8c87a2), bowl = new THREE.Color(0x8a85a0), deep = new THREE.Color(0x6c6884);
  // (two strips, so the crest between the top and the inside draws a line: the inside, falling steeply to the bowl
  // and darkening; the top and the outside, rolling over at the ring's edge and down to the ground within a
  // quarter of a metre, then flaring into it a few centimetres high and blending into it. [out from the rim's middle
  // line, height, colour])
  const tw = (a, b, k) => a.clone().lerp(b, k);
  const inner = lo ? [[-1.2, 0.005, bowl], [-0.9, 0.04, tw(wall, bowl, 0.5)], [-0.7, 0.19, wall], [-0.5, RIM, cap.clone().multiplyScalar(0.9)]]
    : [[-1.2, 0.005, bowl], [-0.92, 0.035, tw(wall, bowl, 0.55)], [-0.77, 0.12, wall], [-0.64, 0.27, tw(wall, cap, 0.35)], [-0.55, 0.36, tw(wall, cap, 0.7)], [-0.5, RIM, cap.clone().multiplyScalar(0.9)]];
  const outer = lo ? [[-0.5, RIM, cap], [0.45, RIM, cap], [0.6, 0.31, tw(cap, out, 0.15)], [0.72, 0.1, tw(cap, out, 0.5)], [0.85, 0.03, tw(cap, out, 0.8)], [1.1, 0.005, out]]
    : [[-0.5, RIM, cap], [0, RIM + 0.015, cap], [0.42, RIM + 0.006, cap], [0.51, RIM - 0.01, cap], [0.59, 0.33, tw(cap, out, 0.12)],
      [0.66, 0.22, tw(cap, out, 0.32)], [0.73, 0.11, tw(cap, out, 0.55)], [0.8, 0.05, tw(cap, out, 0.75)], [0.95, 0.018, tw(cap, out, 0.92)], [1.1, 0.005, out]];
  for (const prof of [inner, outer]) {
    const P = [], C = [], I = [];
    for (const [u, y, col] of prof) for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283, r = rc + u + wob(a);
      P.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
      C.push(col.r, col.g, col.b);
    }
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) {
      const a = j * n + i, b = j * n + ((i + 1) % n);
      I.push(a, b, a + n, b, b + n, a + n);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    W.B.own(g, 0xffffff, null, 'ground');
  }
  // the bowl: dust darkening towards its middle
  const pos = [], col = [], nor = [], rb = a => rc - 1.2 + wob(a);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 6.283, a1 = ((i + 1) / n) * 6.283;
    for (const [r0, r1, c0, c1] of [[0, 0.55, deep, deep.clone().lerp(bowl, 0.55)], [0.55, 1.0, deep.clone().lerp(bowl, 0.55), bowl]]) {
      const p = (r, a) => [cx + Math.cos(a) * rb(a) * r, 0.01, cz + Math.sin(a) * rb(a) * r];
      const q = [[p(r0, a0), c0], [p(r1, a0), c1], [p(r1, a1), c1], [p(r0, a1), c0]];
      for (const t of r0 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]) for (const v of t) { pos.push(...q[v][0]); col.push(q[v][1].r, q[v][1].g, q[v][1].b); nor.push(0, 1, 0); }
    }
  }
  const dust = new THREE.Color(T.cap);
  for (const r of rays) streak(pos, col, nor, ...r, 0.012, dust);
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  b.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  W.B.own(b, 0xffffff, null, 'fx');
}
// a flat streak on the ground from (x0, z0) to (x1, z1), w0 wide at its start narrowing to w1, in colour col (a
// THREE.Color), added to the arrays pos, col and nor
function streak(pos, col, nor, x0, z0, x1, z1, w0, w1, y, c) {
  const l = Math.hypot(x1 - x0, z1 - z0), px = -(z1 - z0) / l, pz = (x1 - x0) / l;
  const q = [[x0 + px * w0 / 2, z0 + pz * w0 / 2], [x0 - px * w0 / 2, z0 - pz * w0 / 2], [x1 - px * w1 / 2, z1 - pz * w1 / 2], [x1 + px * w1 / 2, z1 + pz * w1 / 2]];
  for (const t of [[0, 1, 2], [0, 2, 3]]) {
    let [a, b2, e] = t.map(i => q[i]);
    if ((b2[0] - a[0]) * (e[1] - a[1]) - (b2[1] - a[1]) * (e[0] - a[0]) > 0) [b2, e] = [e, b2];
    for (const v of [a, b2, e]) { pos.push(v[0], y, v[1]); col.push(c.r, c.g, c.b); nor.push(0, 1, 0); }
  }
}

// where the ways across the hub meet, in the middle of its plaza: a compass rose of stone inlaid a little proud of the
// flagstones, in the portal's colours. Its long points lie along the ways (to the portal in the south and the
// bridges west, north and east), each ridged down its middle so one half catches the light; short points between
// them; a ring round it with a bead at each long point, and a round stone of the portal's light in the middle.
function compassRose(W, R, [c1, c2, light]) {
  const lo = W.quality === 'low', y0 = 0.05, ridge = lo ? 0 : 0.035, pos = [], col = [];
  const C = new THREE.Color();
  const tri = (a, b, c, hex, k = 1) => { pos.push(...a, ...b, ...c); C.set(hex).multiplyScalar(k); for (let i = 0; i < 3; i++) col.push(C.r, C.g, C.b); };
  const at = (r, a, y = y0) => [Math.cos(a) * r, y, Math.sin(a) * r];
  // the points: two faces each, meeting along a ridge from the middle out to the tip
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, long = k % 2 === 0, L = long ? R * 0.9 : R * 0.58, w = long ? 0.2 : 0.14;
    const tip = at(L, a), mid = at(0, a, y0 + ridge), side = s => at(w / Math.cos(Math.PI / 4.6), a + s * (Math.PI / 4.6));
    tri(mid, side(1), tip, long ? c2 : c1, long ? 1.06 : 0.95);
    tri(mid, tip, side(-1), long ? c1 : c2, long ? 0.92 : 0.84);
  }
  // the ring, a darker band, with a bead of the light colour at each long point
  const n = lo ? 24 : 40, r0 = R * 0.62, r1 = R * 0.7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
    tri(at(r0, a, y0 - 0.01), at(r1, a, y0 - 0.01), at(r1, b, y0 - 0.01), c1, 0.72);
    tri(at(r0, a, y0 - 0.01), at(r1, b, y0 - 0.01), at(r0, b, y0 - 0.01), c1, 0.72);
  }
  // the disc under it all, of the paler stone, and its rim
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
    tri(at(0, 0, y0 - 0.022), at(R, a, y0 - 0.022), at(R, b, y0 - 0.022), c2, 1.1);
    tri(at(R, a, y0 - 0.02), at(R + 0.12, a, y0 - 0.02), at(R + 0.12, b, y0 - 0.02), c1, 0.8);
    tri(at(R, a, y0 - 0.02), at(R + 0.12, b, y0 - 0.02), at(R, b, y0 - 0.02), c1, 0.8);
  }
  const g = new THREE.BufferGeometry();
  // (face up: the winding of each triangle is put right, then flat-shaded)
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i + 3] - pos[i], az = pos[i + 5] - pos[i + 2], bx = pos[i + 6] - pos[i], bz = pos[i + 8] - pos[i + 2];
    if (az * bx - ax * bz < 0) for (let k = 0; k < 3; k++) { [pos[i + 3 + k], pos[i + 6 + k]] = [pos[i + 6 + k], pos[i + 3 + k]]; [col[i + 3 + k], col[i + 6 + k]] = [col[i + 6 + k], col[i + 3 + k]]; }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  W.B.own(g, 0xffffff, null, 'ground');
  // (the beads, one shape, so that they make no more draws than one)
  const M = (x, y, z, s, h) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, h, s));
  const beads = [[GEO.cyl(lo ? 8 : 16), light, M(0, y0 + ridge * 0.5, 0, 0.15, 0.03)]];
  for (let k = 0; k < 4; k++) beads.push([GEO.cyl(8), light, M(...at((r0 + r1) / 2, (k * Math.PI) / 2 + Math.PI / 4, y0 - 0.005), 0.07, 0.02)]);
  W.B.own(mergeColored(beads), 0xffffff, null, 'glow');
  put(W, GEO.cyl(lo ? 8 : 16), shade(c1, 0.7), 0, y0 + ridge * 0.4, 0, { sx: 0.2, sy: 0.026, sz: 0.2, kind: 'ground' });
}

// the rock under a floating island: an upside-down cone of its own earth from radius r at height top, h deep, in
// jagged bands of rock each a shade of its own, darker towards its point, with smaller crags hanging off it (and,
// given crystal colours, shards of crystal growing down out of it). Decoration only, from its own random source.
// (cx, cz): where its axis stands; small: fewer bands and crags (2: a far one, plainest of all)
function underside(W, r, top, h, crystals = null, small = false, cx = 0, cz = 0) {
  const d = seeded(Math.round(r * 97 + W.seed * 13 + cx * 31 + cz * 57) + 3), lo = W.quality === 'low' || small === 2, pos = [], col = [];
  const crag = (cx, cz, r0, y0, H, n, rings) => {
    const pts = [], from = pos.length;
    for (let j = 0; j <= rings; j++) {
      const t = j / rings, row = [];
      for (let i = 0; i < n; i++) {
        const a = ((i + (j % 2) * 0.5) / n) * Math.PI * 2 + (d() - 0.5) * 0.25, rr = j === rings ? 0 : r0 * (1 - t) ** 0.9 * (0.88 + d() * 0.24);
        row.push([cx + Math.cos(a) * rr + (j === rings ? (d() - 0.5) * r0 * 0.2 : 0), y0 - H * t + (j && j < rings ? (d() - 0.5) * H * 0.06 : 0), cz + Math.sin(a) * rr]);
      }
      pts.push(row);
    }
    for (let j = 0; j < rings; j++) {
      const k = (0.92 + d() * 0.14) * (1 - 0.32 * (j / rings));
      for (let i = 0; i < n; i++) {
        const a = pts[j][i], b = pts[j][(i + 1) % n], c = pts[j + 1][i], e = pts[j + 1][(i + 1) % n];
        const quad = j + 1 === rings ? [[a, b, c]] : [[a, b, e], [a, e, c]];
        for (const tr of quad) { pos.push(...tr[0], ...tr[1], ...tr[2]); for (let v = 0; v < 3; v++) col.push(k, k, k); }
      }
    }
    // (outward: a triangle whose normal points in towards the crag's axis is turned round)
    for (let i = from; i < pos.length; i += 9) {
      const ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], uz = pos[i + 5] - pos[i + 2], vx = pos[i + 6] - pos[i], vy = pos[i + 7] - pos[i + 1], vz = pos[i + 8] - pos[i + 2];
      const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx, mx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3 - cx, mz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3 - cz;
      if (nx * mx + nz * mz < 0) for (let k = 0; k < 3; k++) [pos[i + 3 + k], pos[i + 6 + k]] = [pos[i + 6 + k], pos[i + 3 + k]];
    }
  };
  crag(cx, cz, r, top + 0.15, h, small === 2 ? 7 : lo ? 9 : small ? 12 : 16, lo ? 2 : small ? 4 : 5);
  if (!lo) for (let k = 0; k < (small ? 3 : 4); k++) {
    const a = k * 1.7 + d() * 0.8, t = 0.25 + d() * 0.2, rr = r * (1 - t) * 0.72;
    crag(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, r * (0.22 + d() * 0.12), top - h * t + 0.4, h * (0.3 + d() * 0.15), small ? 7 : 9, 3);
  }
  // (all one shape, so it makes no more draws than the plain cone did)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  W.B.own(g, W.T.dirt, null, 'solid');
  if (lo) return;
  // (clusters of two or three, each growing down and out from the rock's face, the first the biggest)
  if (crystals) for (let c = 0; c < 4; c++) {
    const a0 = c * 1.57 + d() * 0.9, t = 0.3 + d() * 0.35, col = crystals[c % crystals.length];
    for (let k = 0; k < 3 - (c > 0); k++) {
      const a = a0 + (k ? (d() - 0.5) * 0.3 : 0), rr = r * (1 - t) ** 0.9 * 0.93, s = (k ? 0.2 : 0.32) + d() * 0.1, tilt = 0.45 + k * 0.25;
      put(W, GEO.shard(), col, cx + Math.cos(a) * rr, top + 0.15 - h * t + (k ? 0.25 : 0), cz + Math.sin(a) * rr, { sx: s, sy: s * 2.4, sz: s, rx: Math.PI - Math.sin(a) * tilt, rz: -Math.cos(a) * tilt, kind: 'glow' });
    }
  }
}

// ---------- the Keeper's Isle (js/nexus.js): a floating plaza with a bridge out to every world's portal ----------
// opts.spokes: the bridges' directions (unit vectors { x, z }); trees keep clear of them, and a sign stands beside
// each one where it leaves the plaza (out.signs, filled in by nexus.js)
function floatingGround(W, isl) {
  const { R, T } = W;
  W.walkSd = isl; W.coastSd = isl; W.radiusAt = isl.radiusAt;
  W.hasSea = false; W.voidY = -9;
  W.floorAt = (x, z) => (isl(x, z) < 0.05 ? 0 : null);
  W.ground(isl, { top: T.grass, side: T.cliff, depth: 3, taper: 1, jag: 0.5 });
  underside(W, R - 1, -2.9, R * 1.1, T.layout === 'starfall' ? T.leaves : null, R < 8);
}
function keeper(W) {
  const { R, T, seed, rng } = W;
  const spokes = W.opts.spokes || [];
  const isl = sdBlob(0, 0, R, seed, 0.3);
  floatingGround(W, isl);
  const nearSpoke = (x, z, w) => spokes.some(u => x * u.x + z * u.z > 0 && Math.abs(x * u.z - z * u.x) < w);
  const stone = () => (rng() < 0.5 ? 0xe6dccb : 0xd6cab4);
  // a ring of flagstones round the Keeper's Lantern, and a path of them out to each bridge
  for (let i = 0; i < 480; i++) rng(); // (the draws the old scattered flagstones made: what follows stays as it was)
  plaza(W, 0, 0, 4.85, [0xe6dccb, 0xd6cab4], { inner: 2.72 });
  W.noTuft = (x, z) => Math.hypot(x, z) < 4.85;
  for (const u of spokes) {
    for (let r = 4.9; r < R + 0.5; r += 0.62) {
      const s = (rng() - 0.5) * 0.9, x = u.x * r + u.z * s, z = u.z * r - u.x * s;
      // stepping stones of uneven shape out to each bridge
      if (isl(x, z) < -0.3) put(W, GEO.cyl(Math.round(r * 3) % 2 ? 6 : 5), stone(), x, 0.015, z, { sx: (0.55 + rng() * 0.3) * 0.62, sy: 0.04, sz: (0.5 + rng() * 0.3) * 0.62, ry: rng() * 3, kind: 'fx' });
    }
  }
  // in the middle, under the Keeper's Lantern (its crystal and the worlds' orbs are added by nexus.js): the flowery
  // hedge arch into Kubo's Garden on a round flower bed, facing the south where you first arrive (its portal: nexus.js)
  const G = gather(W);
  gardenBed(W, G, T.flowers);
  portalRing(W, 0, 0, 0, [0x4f9e52, 0x63b862], 0xff8fc7);
  archFlowers(W, G, T.flowers);
  G.done('ground', 0.01, 0.01); // (where the bed's plain slabs were)
  for (const s of [-1, 1]) W.box(s * 1.55 - 0.35, 0, -0.3, s * 1.55 + 0.35, 3.4, 0.3, { sound: 'stone' });
  W.obstacles.push({ x: 0, z: 0, r: 2.8 });
  // a sign beside each bridge head, facing the plaza
  W.out.signs = spokes.map(u => {
    const a = R - 2.2, s = 2.1, x = u.x * a + u.z * s, z = u.z * a - u.x * s;
    W.box(x - 0.4, 0, z - 0.4, x + 0.4, 1.4, z + 0.4);
    W.obstacles.push({ x, z, r: 1.0 });
    return { x, z, ry: Math.atan2(-u.x, -u.z) };
  });
  scatterProps(W, 9, (x, z) => { const r = Math.hypot(x, z); return r > 5.4 && isl(x, z) < -1.8 && !nearSpoke(x, z, 2.1) && !W.crowded(x, z, 1.9); },
    (x, z) => tree(W, 'round', x, z, 0.6 + rng() * 0.3, 0), 14);
  W.extraFlowers = [];
  for (let i = 0; i < 70; i++) {
    const a = rng() * Math.PI * 2, r = 4.8 + rng() * (R - 5.5), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (isl(x, z) < -0.8 && !nearSpoke(x, z, 1.5) && !W.crowded(x, z, 0.3)) W.extraFlowers.push({ x, y: 0, z, c: T.flowers[i % T.flowers.length], s: 1.4 });
  }
  W.clouds = 20; W.cloudR = 55; W.cloudY = -14; W.cloudScale = 1.3;
}

// the round bed under the Garden's arch: a kerb of sixteen dressed stones, each a shade of its own, round a low disc
// of grass with a darker rim of earth inside the kerb, and clumps of flowers in leaves round its edge, clear of the way
// through; with the arch's flowers, one shape (decoration only, from its own random source)
function gardenBed(W, G, flowers) {
  const d = seeded(4471), lo = W.quality === 'low', N = 16, span = (Math.PI * 2) / N;
  for (let k = 0; k < N; k++) G.put(wedgeGeo(2.28, 2.62, span, 0.16, 0.035, 0.025), shade(0xc4b8a2, 0.92 + d() * 0.1), 0, 0.06, 0, { rx: -Math.PI / 2, rz: k * span + (d() - 0.5) * 0.02 });
  G.put(GEO.cyl(lo ? 16 : 32), 0x8a6a4c, 0, 0.06, 0, { sx: 2.3, sy: 0.1, sz: 2.3 });
  G.put(GEO.cyl(lo ? 16 : 32), 0x7ccf6a, 0, 0.09, 0, { sx: 2.18, sy: 0.08, sz: 2.18 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.45) continue; // the way in and out stays clear
    const x = Math.sin(a) * 1.98, z = Math.cos(a) * 1.98;
    if (Math.abs(z) < 0.6) continue; // (nor in the arch's plinths)
    // a tuft of leaves fanned out round the clump, then flowers over it in a little dome, the middle one the biggest
    const nl = lo ? 4 : 7, nf = lo ? 2 : 4;
    for (let j = 0; j < nl; j++) {
      const b = (j / nl) * Math.PI * 2 + d() * 0.6;
      G.putL(GEO.leaf(), shade(0x5fae4f, 0.88 + d() * 0.24), x + Math.cos(b) * 0.12, 0.2, z + Math.sin(b) * 0.12, { sx: 0.13, sy: 0.3, ry: -Math.PI / 2 - b, rx: -0.75 - d() * 0.4 });
    }
    for (let j = 0; j < nf; j++) {
      const b = (j / (nf - 1)) * Math.PI * 2 + d(), rr = j ? 0.15 : 0, s = j ? 0.1 + d() * 0.025 : 0.15, c = flowers[(i + j * 2) % flowers.length];
      const n = new THREE.Vector3(Math.cos(b) * rr * 2.5, 1, Math.sin(b) * rr * 2.5).normalize();
      bloom(G, c, new THREE.Vector3(x + Math.cos(b) * rr, j ? 0.25 + d() * 0.05 : 0.33, z + Math.sin(b) * rr), n, s, d() * 6, lo);
    }
  }
}
// shapes gathered to be merged into one (small things in one place: one part of the world's batch, no draws of their
// own): put and putL as in world-props.js, putQ by a quaternion; done() adds them to the world as `kind`, its middle
// put at (x, z) by a point of no size (the batch files a shape by its middle: so it joins the part already there)
function gather(W) {
  const parts = [], E = new THREE.Euler(), M = (x, y, z, q, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  const at = order => (geo, color, x, y, z, { sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0 } = {}) => parts.push([geo, color, M(x, y, z, new THREE.Quaternion().setFromEuler(E.set(rx, ry, rz, order)), sx, sy, sz)]);
  return {
    put: at('XYZ'), putL: at('YXZ'),
    putQ: (geo, color, p, q, s) => parts.push([geo, color, new THREE.Matrix4().compose(p, q, s)]),
    done(kind, x = null, z = null) {
      if (!parts.length) return;
      const g = mergeColored(parts);
      if (x !== null) {
        g.computeBoundingBox();
        const { min, max } = g.boundingBox, px = 2 * x - min.x > max.x ? 2 * x - min.x : 2 * x - max.x, pz = 2 * z - min.z > max.z ? 2 * z - min.z : 2 * z - max.z;
        const grow = (a, v) => { const o = new Float32Array(a.array.length + 9); o.set(a.array); for (let i = 0; i < 3; i++) o.set(v, a.array.length + i * 3); return new THREE.BufferAttribute(o, 3); };
        g.setAttribute('position', grow(g.attributes.position, [px, min.y, pz]));
        g.setAttribute('normal', grow(g.attributes.normal, [0, 1, 0]));
        g.setAttribute('color', grow(g.attributes.color, [1, 1, 1]));
      }
      W.B.own(g, 0xffffff, null, kind);
    },
  };
}
// a flower (flowerGeo) at p, its face towards the unit direction n, r across, turned `spin` about its middle, with a
// round heart of a colour to suit it (G: gather())
const _bq = new THREE.Quaternion(), _bs = new THREE.Quaternion(), _bz = new THREE.Vector3(0, 0, 1);
function bloom(G, color, p, n, r, spin, lo = false) {
  _bq.setFromUnitVectors(_bz, n).multiply(_bs.setFromAxisAngle(_bz, spin));
  G.putQ(flowerGeo(5, lo ? 3 : 4), color, p.clone(), _bq.clone(), new THREE.Vector3(r, r, r));
  const heart = color === 0xffd23f ? 0xe8743b : color === 0xffffff ? 0xffd23f : 0xfff2a8;
  G.put(GEO.bead(), heart, p.x + n.x * r * 0.12, p.y + n.y * r * 0.12, p.z + n.z * r * 0.12, { sx: r * 0.28, sy: r * 0.28, sz: r * 0.28 });
}
// the flowers of the Garden's hedge arch: a garland of them, each in a pair of leaves, round the ring's outer edge on
// both faces, leaning out (clear of the gems and the beads of light)
function archFlowers(W, G, flowers) {
  const d = seeded(4473), CY = 1.85, lo = W.quality === 'low';
  [22.5, 45, 67.5, 112.5, 135, 157.5].forEach((deg, i) => {
    const a = (deg * Math.PI) / 180, long = deg % 45 === 0, r = long ? 1.84 : 1.72, out = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    for (const f of [-1, 1]) {
      const p = new THREE.Vector3(out.x * r, CY + out.y * r, f * (long ? 0.29 : 0.28));
      const n = out.clone().multiplyScalar(0.8).add(new THREE.Vector3(0, 0, f)).normalize();
      for (const s of [-1, 1]) {
        const b = a + Math.PI / 2 + s * (0.5 + d() * 0.4);
        G.putL(GEO.leaf(), shade(0x6fbf5a, 0.9 + d() * 0.2), p.x + Math.cos(b) * 0.12, p.y + Math.sin(b) * 0.12, p.z, { sx: 0.12, sy: 0.22, ry: f > 0 ? 0 : Math.PI, rz: (f > 0 ? 1 : -1) * (b - Math.PI / 2) });
      }
      bloom(G, flowers[(i + (f > 0 ? 0 : 2)) % flowers.length], p.addScaledVector(n, 0.03), n, long ? 0.2 : 0.17, d() * 6, lo);
    }
  });
}

// a portal's ring of stones standing at (x, z) across ry: sixteen wedge-shaped stones fitted into a true arch, long
// and short in turn and in two colours, every edge chamfered and each stone a shade of its own, set a little unevenly;
// a rounded lip of the second colour lines the opening, and what faces the opening (and the stones' faces near it)
// takes the portal's light. The keystone stands deeper, holding a gem of the portal's light in a setting on each face
// (you see the portal from either side), the stones at its sides hold smaller ones, a bead of light is set into
// each short stone, and the ring rests on a stepped plinth at each side. (Decoration only: its own random source.)
export function portalRing(W, x, z, ry, cols, light) {
  const c = Math.cos(ry), s = Math.sin(ry), CY = 1.85;
  const at = (lx, y, lz = 0) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
  const d = seeded(Math.round(x * 31 + z * 17) + 5);
  const N = 16, span = (Math.PI * 2) / N, RI = 1.33, RO = 1.98, RS = 1.86;
  const ctr = new THREE.Vector3(...at(0, CY)), ax = new THREE.Vector3(s, 0, c), lit = new THREE.Color(light);
  const v = new THREE.Vector3(), lo = W.quality === 'low';
  const tint = (p, n, col) => {
    v.copy(p).sub(ctr);
    v.addScaledVector(ax, -v.dot(ax));
    const rad = v.length() || 1, inward = -n.dot(v) / rad;
    if (inward > 0.5) col.lerp(lit, 0.38);
    else if (Math.abs(n.dot(ax)) > 0.7) { const k = Math.max(0, 1 - (rad - RI) / 0.55); col.lerp(lit, 0.16 * k * k); }
    if (n.y > 0.6 && inward < 0.5) col.multiplyScalar(1.05);
    if (p.y < 0.9) col.multiplyScalar(0.8 + 0.2 * Math.max(0, p.y) / 0.9);
  };
  for (let k = 0; k < N; k++) {
    const a = Math.PI / 2 + k * span, long = k % 2 === 0, side = k === N / 4 || k === (3 * N) / 4;
    const dd = k === 0 ? 0.68 : side ? 0.6 : 0.52;
    putL(W, wedgeGeo(RI, long ? RO : RS, span, dd, 0.05, 0.035), shade(cols[k % 2], 0.95 + d() * 0.08), ...at(0, CY, (d() - 0.5) * 0.024), { ry, rz: a - Math.PI / 2 + (d() - 0.5) * 0.016, tint });
    // a bead of the portal's light in each short stone, on both faces
    if (!long) for (const f of [-1, 1]) putL(W, GEO.octa(), light, ...at(Math.cos(a) * 1.6, CY + Math.sin(a) * 1.6, f * 0.265), { sx: 0.055, sy: 0.095, sz: 0.03, ry, rz: a - Math.PI / 2, kind: 'glow' });
  }
  // the rounded lip lining the opening
  putL(W, torusGeo(1.3, 0.075, lo ? 5 : 6, lo ? 36 : 44), shade(cols[1], 0.86), ...at(0, CY), { ry, sz: 1.75, tint });
  // gems in their settings: the keystone's, and smaller ones at the ring's sides
  for (const f of [-1, 1]) {
    for (const [gx, gy, gs, gz] of [[0, CY + 1.66, 1, 0.34], [-1.66, CY, 0.7, 0.3], [1.66, CY, 0.7, 0.3]]) {
      putL(W, GEO.octa(), light, ...at(gx, gy, f * (gz + 0.02)), { sx: 0.15 * gs, sy: 0.24 * gs, sz: 0.08 * gs, ry, kind: 'glow' });
      putL(W, GEO.cyl(8), shade(cols[1], 0.72), ...at(gx, gy, f * (gz - 0.01)), { sx: 0.2 * gs, sy: 0.06, sz: 0.25 * gs, rx: Math.PI / 2, ry });
    }
  }
  // a stepped plinth under each side of the ring
  for (const side of [-1, 1]) {
    block(W, shade(cols[0], 0.84), ...at(side * 1.62, 0.16), 1.04, 0.32, 0.84, { b: 0.05, ry, tint: footTint(0.85, 1.02) });
    block(W, cols[0], ...at(side * 1.62, 0.45), 0.82, 0.28, 0.68, { b: 0.05, ry, tint: footTint(0.9, 1.04) });
  }
}

// a world's islet off the Keeper's Isle: its own ground and trees, its portal on the far side facing the plaza,
// lamps in the world's colour where the bridge lands and four spots for little pedestals (out.minis: nexus.js
// stands the world's rebuilt figures on them). opts.dir points away from the plaza; opts.garden makes it the
// flowery hedge arch into Kubo's Garden
function gate(W) {
  const { R, T, seed, rng } = W;
  const { dir: u = { x: 0, z: 1 }, garden = false } = W.opts;
  const isl = sdBlob(0, 0, R, seed, 0.45);
  floatingGround(W, isl);
  const at = (a, s) => [u.x * a + u.z * s, u.z * a - u.x * s]; // along the bridge's line, across it
  const ry = Math.atan2(u.x, u.z);
  // the portal: a ring of stones (a hedge for the Garden) on a low slab
  const pa = R - 2.3, [px, pz] = at(pa, 0);
  W.out.portal = { x: px, z: pz, ry };
  const ring = garden ? [0x4f9e52, 0x63b862] : [T.pedestal[0], T.pedestal[1]];
  portalRing(W, px, pz, ry, ring, garden ? 0xff8fc7 : T.pedestal[2]);
  if (garden) {
    for (let k = 1; k < 14; k += 2) {
      const a = (k / 14) * Math.PI * 2, r = 1.55, [x, z] = at(pa, Math.cos(a) * r), y = 1.85 + Math.sin(a) * r;
      put(W, GEO.blob(), T.flowers[k % T.flowers.length], x - u.x * 0.3, y + 0.2, z - u.z * 0.3, { sx: 0.13, sy: 0.13, sz: 0.13 });
    }
  }
  block(W, garden ? 0xb07a50 : T.pedestal[0], px, 0.12, pz, 3.6, 0.24, 1.3, { b: 0.04, ry, tint: footTint(0.88, 1.03) });
  for (const f of [-1, 1]) { const [x, z] = at(pa + f * 0.95, 0); block(W, garden ? 0xc99a6a : mix(T.pedestal[0], T.pedestal[1], 0.45), x, 0.06, z, 2.6, 0.12, 0.7, { b: 0.035, ry, tint: footTint(0.84, 1.04) }); }
  for (const s of [-1, 1]) {
    const [x, z] = at(pa, s * 1.55);
    W.box(x - 0.35, 0, z - 0.35, x + 0.35, 3.4, z + 0.35, { sound: 'stone' });
    put(W, GEO.octa(), T.pedestal[2], x, 3.55, z, { sx: 0.16, sy: 0.3, sz: 0.16, kind: 'glow' });
  }
  W.obstacles.push({ x: px, z: pz, r: 2.4 });
  // lamps in the world's colour where the bridge lands
  for (const s of [-1, 1]) {
    const [x, z] = at(-R + 1.2, s * 1.75);
    lampPost(W, x, z, 1.9, T.pedestal[2]);
    W.box(x - 0.15, 0, z - 0.15, x + 0.15, 2.3, z + 0.15);
    W.obstacles.push({ x, z, r: 0.8 });
  }
  // a clear path from the bridge to the portal, and stepping stones along it from where the bridge lands to the
  // portal's steps, each its own shape and shade (decoration only, from its own random source)
  const onPath = (x, z) => Math.abs(x * u.z - z * u.x) < 2 && x * u.x + z * u.z < pa;
  const sd = seeded(Math.round(seed * 131) + 9), stone = mix(T.pedestal[1], 0xd8cfc0, 0.5);
  for (let a = -R + 1.35, i = 0; a < pa - 1.5; a += 0.6, i++) {
    const [x, z] = at(a, (sd() - 0.5) * 0.2 + (i % 2 ? 0.17 : -0.17));
    // (set in the ground like the Keeper's Isle's own stepping stones: no outline, with the cover the islet has)
    put(W, GEO.cyl(6), shade(stone, 0.9 + sd() * 0.14), x, 0.02, z, { sx: 0.3 + sd() * 0.07, sy: 0.05, sz: 0.25 + sd() * 0.06, ry: sd() * 3, kind: 'fx' });
  }
  W.out.minis = [];
  if (!garden) {
    for (const deg of [-115, -64, 64, 115]) {
      const th = (deg * Math.PI) / 180, r = R - 1.95, [x, z] = at(Math.cos(th) * r, Math.sin(th) * r);
      W.box(x - 0.5, 0, z - 0.5, x + 0.5, 0.55, z + 0.5, { sound: 'stone' });
      W.obstacles.push({ x, z, r: 0.75 });
      W.out.minis.push({ x, z, ry: Math.atan2(-x, -z) });
    }
  }
  const kind = garden ? 'round' : T.trees;
  scatterProps(W, garden ? 6 : 5, (x, z) => isl(x, z) < -0.9 && !onPath(x, z) && !W.crowded(x, z, 0.9),
    (x, z) => tree(W, kind, x, z, (kind === 'palm' ? 0.5 : 0.55) + rng() * 0.25, 0), 16);
  scatterProps(W, 3, (x, z) => isl(x, z) < -0.7 && !onPath(x, z) && !W.crowded(x, z, 0.8), (x, z) => rock(W, x, z, 0.25 + rng() * 0.25, 0, T.rockShape, false));
  W.extraFlowers = [];
  if (garden) {
    for (let i = 0; i < 60; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * (R - 0.8), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (isl(x, z) < -0.6 && !onPath(x, z) && !W.crowded(x, z, 0.2)) W.extraFlowers.push({ x, y: 0, z, c: T.flowers[i % T.flowers.length], s: 1.5 });
    }
  }
  W.tuftScale = 0.35;
}

export const LAYOUTS = { hub, keeper, gate, classic, meadow, farm, frost, frostwood, reef, cove, starfall, moon, cliffs, storm };
