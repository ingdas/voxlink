// Kubo as a companion on the islands: the yellow Keeper cube floats beside you and does the talking himself.
// His lines and the tutorial coach appear in a speech bubble above his head; when he has something to say
// he drifts into view in front of you, otherwise he trails at your side. (Kubo's Garden keeps its own Kubo.)
// The bubble stays inside the screen (its tail still points at him); when he's out of view, or with reduced
// motion, it docks just above the backpack. Touches pass through the bubble (the thumb stick and buttons under it
// keep working); clicking the little Kubo in a docked bubble keeps the line up for another read (not on touch
// screens: there he sits right where the left thumb goes down for the stick). The bubble never covers what the
// player is looking for (the open bubbles on the figure, a nearby block that fits, the toast, the results card): it
// tries above his head, beside him on either side (up in the sky, or level with him) and docked, and takes the
// first spot that's clear. He hops on the first figure's links, after a finished figure he leads the way on along
// the bridges, and on a first play he flies over to the first block if you can't find it.
import { toon } from '../render.js';

let ctx, THREE;
let kubo = null; // { group, body, eyes, mouth, pos, ... }
let bubble, box, bubbleText, live;
let bark = '', barkLeft = 0, barkAge = 9, coachHtml = '', nudgeT = 0, hold = false, lastLevel = null, lastCoach = '';
let shown = false, lastSeq = -1, cheerT = 0, liftT = 0, leadAt = null, lastPick = '';
let route = [], leadOpts = {}; // the points still ahead when he leads you somewhere
const LIFT = 0.3; // seconds he spends under your feet for a lift
const queue = []; // lines waiting their turn (each gets a fair read before the next)

// how long a line stays up: dense scripts (CJK, Thai) carry more per character
function readTime(msg) {
  let n = 0;
  for (const ch of msg.replace(/<[^>]+>/g, '')) n += ch.codePointAt(0) > 0x2e7f ? 2.6 : 1;
  return Math.min(13, 3.4 + n * 0.05);
}

export function init(c) {
  ctx = c; THREE = c.THREE;
  bubble = document.createElement('div');
  bubble.id = 'kubo-speech';
  bubble.className = 'kubo-speech';
  bubble.innerHTML = '<div class="ks-box"><div class="kubo mini"><i class="eye l"></i><i class="eye r"></i><i class="mouth"></i></div><div class="ks-text"></div></div>';
  box = bubble.querySelector('.ks-box');
  bubbleText = bubble.querySelector('.ks-text');
  document.getElementById('hud').appendChild(bubble);
  // tap the little Kubo (docked bubble) to keep the line up for another full read; queued lines wait for it
  const face = box.querySelector('.kubo.mini');
  face.addEventListener('pointerdown', e => { e.stopPropagation(); if (bark && (barkLeft > 0 || barkAge < 6)) { barkLeft = readTime(bark); barkAge = 0; hold = true; } });
  // screen readers hear Kubo's lines too
  live = document.createElement('div');
  live.className = 'sr-only';
  live.setAttribute('aria-live', 'polite');
  document.body.appendChild(live);
  ctx.companion = {
    // only on an island, playing (not in menus, cutscenes, the Garden, the Keeper's Isle or the workshop); he hides
    // on his next frame there, but these places don't run his frames, so check now
    active: () => { if (shown && !wanted(ctx.game)) hide(); return shown; },
    // nothing being said and nothing waiting (a tip that can wait its turn asks first)
    quiet: () => barkLeft <= 0 && !queue.length,
    // clear the current line (it no longer applies)
    hush() { barkLeft = 0; hold = false; },
    // a fresh start (a figure was just finished): drop whatever was waiting
    reset() { barkLeft = 0; hold = false; queue.length = 0; },
    // several lines in a row (a world's welcome): each gets its full read, none goes stale while it waits
    sayAll(lines) {
      for (const msg of lines) queue.push({ msg, at: performance.now(), keep: true });
      if (barkLeft <= 0) speak(queue.shift().msg);
    },
    say(msg, urgent = false) {
      if (!urgent && barkLeft > 0 && barkAge < Math.min(4, readTime(bark) * 0.8)) {
        if (queue.length < 3 && !queue.some(q => q.msg === msg) && msg !== bark) queue.push({ msg, at: performance.now() });
        return;
      }
      speak(msg);
    },
    coach(html) {
      coachHtml = html;
      // screen readers hear the tutorial steps too (once per step, not every progress tick)
      const plain = html.replace(/<span class="coach-bar">.*?<\/span>/g, '').replace(/<[^>]+>/g, '').trim();
      if (plain && plain !== lastCoach) { lastCoach = plain; live.textContent = plain; ctx.audio.babble?.(plain); }
    },
    // a control that isn't unlocked yet: shake the bubble, wiggle Kubo
    nudge() { nudgeT = 0.45; box.classList.remove('nudge'); void box.offsetWidth; box.classList.add('nudge'); },
    // a hop and a spin (a link on the first figure)
    cheer() { cheerT = 0.7; },
    // his lift: he darts under your feet for the hop in mid-air, and springs back to your side
    lift() { liftT = LIFT; },
    // fly ahead and wait there until you come close, then on to the next point (a point or a list: the way on
    // along the bridges after a finished figure, the first block for a player who's stuck); he goes there even
    // while he talks (his bubble comes along). above: float that much higher (over a block); near: how close counts
    // as caught up (4 m); reached(i): you got to point i. null: back to your side
    lead(pts, opts = {}) {
      route = (Array.isArray(pts) ? pts : pts ? [pts] : []).map(p => p.clone());
      leadOpts = opts;
      leadAt = route.shift() || null;
      leadOpts.k = 0;
    },
    // where he's waiting for you (null: at your side), and where he is
    leading: () => leadAt,
    where: () => (kubo?.placed ? kubo.pos.clone() : null),
  };
  ctx.hooks.frame.push((g, dt) => update(g, dt));
}

function speak(msg) { bark = msg; barkLeft = readTime(msg); barkAge = 0; hold = false; live.textContent = msg.replace(/<[^>]+>/g, ''); ctx.audio.babble?.(msg); }

// Kubo himself, shared by the companion and the Garden's big Kubo (s: his size, 0.56 m on the islands): a soft
// cube with rounded edges and corners (smooth-shaded, so the toon steps run round them), a shade warmer and deeper
// towards the bottom; big glossy eyes (two catchlights each), rosy cheeks, a little open smile with a tongue in it,
// all set a touch proud of his face so the ink line rings them. Four meshes in vertex colours (body and cheeks,
// each eye with its catchlights, the mouth with its tongue): the eyes blink by squashing in y and the mouth opens
// downwards from its top edge as he talks. own: the geometries and material made, for whoever disposes of them.
export function kuboModel(s = 0.56, { low = false } = {}) {
  const k = s / 0.56; // the face is laid out at the companion's size
  const mat = toon(0xffffff, { vertexColors: true });
  const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x * k, y * k, z * k);
  const oval = (rx, ry, rz, n) => new THREE.SphereGeometry(1, n, Math.round(n * 0.6)).scale(rx * k, ry * k, rz * k);
  const front = s / 2 / k;
  const cheeks = [-1, 1].map(sx => [oval(0.046, 0.026, 0.009, low ? 10 : 14), 0xff8f8f, at(sx * 0.168, -0.062, front + 0.001)]);
  const body = new THREE.Mesh(paint([[roundCube(s, 0.17 * s, low ? 3 : 4), 0xffc93c], ...cheeks]), mat);
  body.castShadow = true;
  const INK = 0x2a1f3d;
  const eyeGeo = paint([[oval(0.047, 0.068, 0.024, low ? 10 : 16), INK],
    [oval(0.018, 0.022, 0.012, 10), 0xffffff, at(-0.016, 0.03, 0.019)], [oval(0.009, 0.009, 0.008, 8), 0xffffff, at(0.019, -0.026, 0.019)]]);
  const eyes = [-1, 1].map(sx => { const e = new THREE.Mesh(eyeGeo, mat); e.position.set(sx * 0.108 * k, 0.03 * k, s / 2); body.add(e); return e; });
  // the smile: a half oval hanging from a straight top edge (its origin), the tongue in its lower half
  const mw = 0.062 * k, mh = 0.05 * k;
  const smile = new THREE.Shape();
  smile.moveTo(-mw, 0); smile.lineTo(mw, 0);
  smile.absellipse(0, 0, mw, mh, 0, -Math.PI, true);
  const ti = 0.78, ta = Math.asin(0.5 / ti); // the tongue fills the bottom of the smile, its top a gentle hump
  const tShape = new THREE.Shape();
  tShape.moveTo(-ti * mw * Math.cos(ta), -0.5 * mh);
  tShape.absellipse(0, 0, ti * mw, ti * mh, Math.PI + ta, -ta, false);
  tShape.quadraticCurveTo(0, -0.28 * mh, -ti * mw * Math.cos(ta), -0.5 * mh);
  const mouth = new THREE.Mesh(paint([
    [new THREE.ExtrudeGeometry(smile, { depth: 0.012 * k, bevelEnabled: true, bevelSize: 0.006 * k, bevelThickness: 0.006 * k, bevelSegments: 2, curveSegments: low ? 8 : 14 }), INK],
    [new THREE.ShapeGeometry(tShape, low ? 6 : 10), 0xff6f7d, at(0, 0, 0.0185)]]), mat);
  mouth.position.set(0, -0.072 * k, s / 2 - 0.006 * k); body.add(mouth);
  return { body, eyes, mouth, own: [body.geometry, eyeGeo, mouth.geometry, mat] };
}

// several shapes as one geometry in vertex colours: [geometry, colour, matrix?] each (a shape's own colours, if it
// has them, multiply its colour); the shapes given are disposed of (Kubo's hats are built with it too)
export function paint(parts) {
  const list = parts.map(([g, c, m]) => { const q = g.index ? g.toNonIndexed() : g.clone(); g.dispose(); if (m) q.applyMatrix4(m); return [q, new THREE.Color(c)]; });
  const n = list.reduce((a, [q]) => a + q.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const [q, c] of list) {
    const cnt = q.attributes.position.count, own = q.attributes.color;
    pos.set(q.attributes.position.array, o * 3);
    nor.set(q.attributes.normal.array, o * 3);
    for (let i = 0; i < cnt; i++) {
      col[(o + i) * 3] = c.r * (own ? own.getX(i) : 1);
      col[(o + i) * 3 + 1] = c.g * (own ? own.getY(i) : 1);
      col[(o + i) * 3 + 2] = c.b * (own ? own.getZ(i) : 1);
    }
    o += cnt;
    q.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// a cube of size s whose edges and corners are rounded by r (q steps to each half of a rounding), with normals
// straight from the rounding (smooth all over, flat on the faces) and vertex colours warmer towards the bottom
function roundCube(s, r, q) {
  const h = s / 2, inr = h - r, ticks = [];
  for (let k = q; k >= 0; k--) ticks.push(-(inr + r * Math.tan((k / q) * Math.PI / 4)));
  for (let k = 0; k <= q; k++) ticks.push(inr + r * Math.tan((k / q) * Math.PI / 4));
  const n = ticks.length, pos = [], nor = [], col = [], idx = [];
  const P = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3();
  const foot = new THREE.Color(0.93, 0.76, 0.6), top = new THREE.Color(1, 1, 1), c = new THREE.Color();
  for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) {
    const ua = (a + 1) % 3, va = (a + 2) % 3, base = pos.length / 3;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      P.setComponent(a, sg * h).setComponent(ua, ticks[i]).setComponent(va, ticks[j]);
      C.set(Math.max(-inr, Math.min(inr, P.x)), Math.max(-inr, Math.min(inr, P.y)), Math.max(-inr, Math.min(inr, P.z)));
      D.subVectors(P, C).normalize();
      pos.push(C.x + D.x * r, C.y + D.y * r, C.z + D.z * r);
      nor.push(D.x, D.y, D.z);
      const t = THREE.MathUtils.smoothstep(C.y + D.y * r, -h, h * 0.35);
      c.copy(foot).lerp(top, t);
      col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const p0 = base + j * n + i, p1 = p0 + 1, p2 = p0 + n, p3 = p2 + 1;
      if (sg > 0) idx.push(p0, p1, p3, p0, p3, p2); else idx.push(p0, p3, p1, p0, p2, p3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// his shadow: soft at the edge, darkest under him
let shadowTex = null;
function softShadow() {
  if (shadowTex) return shadowTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g2 = cv.getContext('2d'), grd = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.55, 'rgba(255,255,255,0.75)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = grd; g2.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(cv);
  return shadowTex;
}

function build() {
  const g = new THREE.Group();
  g.userData.kubo = true; // (the art scripts find him by this)
  const s = 0.56;
  const { body, eyes, mouth } = kuboModel(s, { low: !!ctx.renderer?.mobile });
  g.add(body);
  // a soft shadow under him (he hovers)
  const ring = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), new THREE.MeshBasicMaterial({ color: 0x2a1f3d, map: softShadow(), transparent: true, opacity: 0.26, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  g.add(ring);
  // optional cosmetics (star rewards) hang off the body
  const hats = new THREE.Group(); hats.position.y = s / 2 - 0.012; body.add(hats); // (sunk a little: his top is rounded at the edges)
  return { group: g, body, eyes, mouth, ring, hats, hat: null, pos: new THREE.Vector3(), yaw: 0, blinkT: 2, t: 0, talk: 0, lean: 0, placed: false };
}

const forward = (yaw, out) => out.set(-Math.sin(yaw), 0, -Math.cos(yaw));

const wanted = g => !!g.world && (g.mode === 'play' || g.mode === 'intro') && ['playing', 'intro', 'paused'].includes(ctx.app);

function update(g, dt) {
  if (!wanted(g)) { hide(); return; }
  if (!kubo) kubo = build();
  if (kubo.group.parent !== g.scene) { g.scene.add(kubo.group); kubo.placed = false; }
  ctx.dressKubo?.(kubo);
  kubo.group.visible = true;
  shown = true;
  document.body.classList.add('companion');
  const still = document.body.classList.contains('reduce-motion');

  barkLeft -= dt; barkAge += dt;
  // another island's lines don't carry over; waiting lines also go stale after a while (you've walked on)
  if (g.level !== lastLevel) { lastLevel = g.level; queue.splice(0, queue.length, ...queue.filter(q => q.keep)); leadAt = null; route = []; }
  while (queue.length && !queue[0].keep && performance.now() - queue[0].at > 9000) queue.shift();
  if (queue.length && (barkLeft <= 0 || (!hold && barkAge >= Math.min(4, readTime(bark) * 0.8)))) speak(queue.shift().msg);
  const pl = g.player;
  const talking = !!coachHtml || barkLeft > 0;
  // the scene shifted under us (walked onto another island): move along
  if (g.shiftSeq !== lastSeq) { if (g.shift && kubo.placed) kubo.pos.add(g.shift); lastSeq = g.shiftSeq; }
  // where to be: ahead of you and to the right while talking (well inside the view, which is narrow on a
  // phone held upright), beside you otherwise
  const fwd = forward(pl.yaw, new THREE.Vector3()), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const halfW = Math.tan(THREE.MathUtils.degToRad(g.camera.fov / 2)) * g.camera.aspect; // tan of half the horizontal view
  // you caught up: on to the next point, if there is one
  if (leadAt && Math.hypot(pl.pos.x - leadAt.x, pl.pos.z - leadAt.z) < (leadOpts.near ?? 4)) { leadOpts.reached?.(leadOpts.k++); leadAt = route.shift() || null; }
  const desired = leadAt ? leadAt.clone()
    : pl.pos.clone().addScaledVector(fwd, talking ? 4.2 : 0.6).addScaledVector(right, talking ? Math.min(2.7, 4.2 * halfW * 0.62) : 2.3);
  // stay clear of the figure on its pedestal
  const fr = (g.footR || 3) + 0.8, dh = Math.hypot(desired.x, desired.z);
  if (dh < fr && Math.hypot(pl.pos.x, pl.pos.z) > fr) desired.multiplyScalar(fr / Math.max(dh, 0.01));
  const floor = g.world.floorAt?.(desired.x, desired.z);
  desired.y = Math.max(floor ?? pl.pos.y, pl.pos.y - 1) + 1.05 + (leadAt ? leadOpts.above || 0 : 0);
  // (far off: he jumps there, unless he's flying ahead along a long boardwalk)
  if (!kubo.placed || (!leadAt && kubo.pos.distanceTo(desired) > 18)) { kubo.pos.copy(desired); kubo.placed = true; }
  const k = 1 - Math.exp(-dt * (talking ? 3.2 : 2.4));
  const before = kubo.pos.clone();
  kubo.pos.lerp(desired, k);
  // never right in your face (or inside the camera)
  const ax = kubo.pos.x - pl.pos.x, az = kubo.pos.z - pl.pos.z, ad = Math.hypot(ax, az);
  if (ad < 1.8) { const s = 1.8 / Math.max(ad, 0.01); kubo.pos.x = pl.pos.x + ax * s; kubo.pos.z = pl.pos.z + az * s; }
  // giving you a lift: right under your feet for a moment, squashed by the push
  // (and carrying you: he stays there for the whole glide)
  liftT = Math.max(0, liftT - dt);
  if (liftT > 0 || pl.gliding) kubo.pos.set(pl.pos.x, pl.pos.y - 0.42, pl.pos.z);
  const squash = liftT > 0 ? Math.sin((liftT / LIFT) * Math.PI) : pl.gliding ? 0.25 : 0;
  const speed = before.distanceTo(kubo.pos) / Math.max(dt, 1e-3);

  // bob, lean into the motion, look at you (calm with reduced motion); the lean follows his speed smoothly, and he
  // breathes with the bob (a little taller at the top of it, a little squatter at the bottom)
  kubo.t += dt;
  nudgeT = Math.max(0, nudgeT - dt);
  cheerT = Math.max(0, cheerT - dt);
  const hopK = still ? 0 : cheerT / 0.7;
  const wave = still ? 0 : Math.sin(kubo.t * 2.4);
  const bob = wave * 0.08 + Math.sin(hopK * Math.PI) * 0.45;
  kubo.group.position.set(kubo.pos.x, kubo.pos.y + bob, kubo.pos.z);
  const breathe = 1 + wave * 0.022;
  kubo.body.scale.set((1 + squash * 0.3) / Math.sqrt(breathe), (1 - squash * 0.4) * breathe, (1 + squash * 0.3) / Math.sqrt(breathe));
  const look = Math.atan2(pl.pos.x - kubo.pos.x, pl.pos.z - kubo.pos.z);
  let d = look - kubo.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
  kubo.yaw += d * Math.min(1, dt * 5);
  kubo.lean += ((still ? 0 : Math.min(0.35, speed * 0.04)) - kubo.lean) * Math.min(1, dt * 6);
  const wiggle = nudgeT > 0 ? Math.sin(nudgeT * 40) * 0.25 * (nudgeT / 0.45) : 0;
  const u = 1 - hopK, spin = hopK > 0 ? u * u * (3 - 2 * u) * Math.PI * 2 : 0; // the cheer's spin eases in and out
  kubo.body.rotation.set(kubo.lean, kubo.yaw + wiggle + spin, still ? 0 : Math.sin(kubo.t * 1.3) * 0.05);
  kubo.ring.position.y = (floor ?? kubo.pos.y - 1.05) - kubo.pos.y - bob + 0.03;
  kubo.ring.visible = floor !== null && floor !== undefined;
  // blink now and then (the lids close and open in a soft curve), chatter while a line is fresh (the mouth eases
  // into and out of it)
  kubo.blinkT -= dt;
  const B = 0.18, shut = kubo.blinkT < B ? Math.sin(Math.PI * Math.min(1, (B - kubo.blinkT) / B)) : 0;
  if (kubo.blinkT < 0) kubo.blinkT = 2.5 + Math.random() * 3;
  for (const e of kubo.eyes) e.scale.y = 1 - shut * 0.88;
  const chatting = barkAge < 1.6 || (coachHtml && kubo.t % 4 < 1.2);
  kubo.talk += ((chatting ? 1 : 0) - kubo.talk) * Math.min(1, dt * 10);
  const chatter = kubo.talk * Math.abs(Math.sin(kubo.t * 14));
  kubo.mouth.scale.set(1 - chatter * 0.12, 1 + chatter * 1.3, 1);

  placeBubble(g, talking ? (barkLeft > 0 ? bark : coachHtml) : '', still);
}

// what his bubble mustn't cover: the open bubbles on the figure, the blocks that fit nearby (what he's usually
// talking about), the toast and the results card
const _v = {};
function keepClear(g, W, H) {
  const pts = [], rects = [];
  const v = _v.v || (_v.v = new THREE.Vector3());
  const add = (pos, r) => {
    v.copy(pos).applyMatrix4(g.camera.matrixWorldInverse);
    if (v.z > -0.1) return; // behind you
    v.copy(pos).project(g.camera);
    if (Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return;
    pts.push({ x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, r });
  };
  const cam = g.camera.position;
  for (const sk of g.sockets?.values() || []) if (sk.sprite.position.distanceToSquared(cam) < 900) add(sk.sprite.position, 26);
  for (const vx of g.voxels || []) if (vx.state === 'loose' && g.sockets.has(vx.i) && vx.mesh.position.distanceToSquared(cam) < 81) add(vx.mesh.position, 36);
  for (const id of ['toast', 'done-card']) {
    const el = document.getElementById(id);
    if (el?.classList.contains('show')) { const r = el.getBoundingClientRect(); if (r.width) rects.push(r); }
  }
  return { pts, rects };
}
const covers = (c, k) => k.pts.filter(p => p.x > c.l - p.r && p.x < c.r + p.r && p.y > c.t - p.r && p.y < c.b + p.r).length
  + k.rects.filter(r => r.left < c.r && r.right > c.l && r.top < c.b && r.bottom > c.t).length;

function placeBubble(g, html, still) {
  if (!html) { bubble.classList.remove('show'); lastPick = ''; return; }
  if (bubbleText.innerHTML !== html) bubbleText.innerHTML = html;
  bubble.classList.add('show');
  const W = innerWidth, H = innerHeight;
  const head = new THREE.Vector3(kubo.group.position.x, kubo.group.position.y + 0.5, kubo.group.position.z);
  const view = head.clone().applyMatrix4(g.camera.matrixWorldInverse);
  const p = head.project(g.camera);
  const x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * H;
  const r = box.getBoundingClientRect(), bw = r.width || 300, bh = r.height || 60;
  const topLimit = (document.getElementById('needs')?.getBoundingClientRect().bottom || 108) + 8; // clear of the top HUD
  const pack = document.querySelector('.pack-wrap')?.getBoundingClientRect();
  const reb = document.getElementById('btn-rebuild');
  const under = reb?.classList.contains('show') ? reb.getBoundingClientRect() : pack;
  const dockBottom = Math.round(under && under.height ? H - under.top + 12 : H < 520 ? 18 : 150);
  const floorY = pack?.height ? pack.top - 8 : H - 60;
  // the spots he can talk from, in order of preference: above his head when the whole box fits there; beside
  // him, on the side with more room first, up in the sky or level with him (landscape phones: the top HUD leaves
  // no room above); docked above the backpack
  const spots = [];
  const onScreen = !still && view.z < 0 && x > 20 && x < W - 20;
  if (onScreen && y - bh - 18 > topLimit && y < H - 40) {
    const cx = Math.min(W - bw / 2 - 10, Math.max(bw / 2 + 10, x));
    spots.push({ key: 'above', cx, y, l: cx - bw / 2, r: cx + bw / 2, t: y - 16 - bh, b: y - 16 });
  }
  if (onScreen) {
    const mid = new THREE.Vector3(kubo.group.position.x, kubo.group.position.y, kubo.group.position.z).project(g.camera);
    const half = Math.abs(new THREE.Vector3(0.36, 0, 0).applyQuaternion(g.camera.quaternion).add(kubo.group.position).project(g.camera).x - mid.x) * 0.5 * W;
    const mx = (mid.x * 0.5 + 0.5) * W, my = (-mid.y * 0.5 + 0.5) * H;
    const first = mx > W / 2 ? -1 : 1;
    for (const level of [topLimit + bh / 2, Math.min(floorY - bh / 2, Math.max(topLimit + bh / 2, my))]) {
      for (const side of [first, -first]) {
        const sx = mx + side * (half + 14);
        const room = side < 0 ? sx - 10 : W - 10 - sx;
        if (room < bw || level + bh / 2 > floorY) continue;
        const key = `side${side}:${Math.round(level)}`;
        if (spots.some(s => s.key === key)) continue;
        spots.push({ key, side, sx, sy: level, l: side < 0 ? sx - bw : sx, r: side < 0 ? sx : sx + bw, t: level - bh / 2, b: level + bh / 2 });
      }
    }
  }
  // docked: in the middle, or at either edge (with his little face, so it's still him talking)
  for (const [key, l] of [['dock', W / 2 - bw / 2], ['dock-l', 12], ['dock-r', W - 12 - bw]]) spots.push({ key, l, r: l + bw, t: H - dockBottom - bh, b: H - dockBottom });
  // the first spot that covers nothing (staying put while the current one does, so it doesn't hop about);
  // if every spot covers something, the one that covers least
  const clear = keepClear(g, W, H);
  for (const s of spots) s.hits = covers(s, clear);
  const keep = spots.find(s => s.key === lastPick && !s.hits);
  const pick = keep || spots.find(s => !s.hits) || spots.reduce((a, b) => (b.hits < a.hits ? b : a));
  lastPick = pick.key;
  const side = pick.side || 0, fits = pick.key === 'above';
  bubble.classList.toggle('docked', pick.key.startsWith('dock'));
  bubble.classList.toggle('dock-l', pick.key === 'dock-l');
  bubble.classList.toggle('dock-r', pick.key === 'dock-r');
  bubble.classList.toggle('side-l', side < 0);
  bubble.classList.toggle('side-r', side > 0);
  if (side) {
    bubble.style.transform = `translate(${Math.round(pick.sx)}px, ${Math.round(pick.sy)}px)`;
    box.style.setProperty('--tail', '0px');
  } else if (fits) {
    bubble.style.transform = `translate(${Math.round(pick.cx)}px, ${Math.round(pick.y)}px)`;
    box.style.setProperty('--tail', `${Math.round(Math.max(-bw / 2 + 22, Math.min(bw / 2 - 22, x - pick.cx)))}px`);
  } else {
    // just above the backpack (or the Rebuild button while roaming)
    bubble.style.transform = '';
    box.style.setProperty('--tail', '0px');
    bubble.style.setProperty('--dock-bottom', `${dockBottom}px`);
  }
}

function hide() {
  if (!shown && !kubo?.group.visible) return;
  shown = false;
  queue.length = 0;
  document.body.classList.remove('companion');
  bubble.classList.remove('show');
  if (kubo) { kubo.group.visible = false; kubo.placed = false; }
  leadAt = null; route = [];
}
