// Kubo's Garden: a walkable hub island where every rebuilt campaign figure stands on its own pedestal.
// Unfinished figures wait as dim ink silhouettes under a "?" so the collection goal stays visible.
import { buildWorld, THEMES, PEDESTAL_TOP } from '../world.js';
import { Player } from '../player.js';
import { S, INK, voxelMaterial, mulberry32, mergeFigure } from '../voxels.js';
import { toon, LAYER_OVERLAY } from '../render.js';
import { t } from '../i18n.js';
import { setLookTheme, LK } from '../looks.js';
import { makePortal, paintView } from '../portal.js';
import { makeLife, idleHop } from '../life.js';
import { kuboModel } from './companion.js';
import { Batch, bevelBox, prismGeo, mergeColored, GEO } from '../world-kit.js';
import { portalRing } from '../world-layouts.js';
import { block, footTint, mix } from '../world-props.js';

const gardenName = () => t('museum.name');
export const FONTS = "Fredoka, 'M PLUS Rounded 1c', Jua, Mitr, 'Baloo Bhaijaan 2', sans-serif";
// .one / .other key for n (English uses the same text for both)
const plural = (key, n) => `${key}.${n === 1 ? 'one' : 'other'}`;
const K = 0.65; // figures stand at two-thirds size
const PED_H = 0.6; // pedestal top
const GAP = 1.3; // space between neighbouring pedestals
const PATH = 4.5; // open path between two chapter galleries
// Chapter galleries are arcs on two rings around the plaza: the first four chapters inside, the rest outside.
// Every ring leaves a path open to the south, where you arrive.
const RINGS = [[0, 1, 2, 3], [4, 5, 6, 7, 8, 9]];
const INNER_R = 16, RING_STEP = 11;
const NEAR = 2.4; // how close (beyond the pedestal edge) before the info card shows
const EXIT_Z = 11.5; // the portal out (to the Keeper's Isle), on the south path just behind where you arrive

let ctx, THREE, $;
let G = null; // live garden session
let from = 'title';

export function init(c) {
  ctx = c; THREE = c.THREE; $ = c.$;
  buildDom();
  ctx.modes.museum = dt => G?.update(dt);
  ctx.museum = { enter, exit, get active() { return !!G; }, get session() { return G; } };

  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && G && ctx.app === 'museum' && ctx.input.enabled && !ctx.mobile) pauseGarden();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G && ctx.app === 'museum') pauseGarden(); });
  $('btn-pause').addEventListener('click', () => { if (G && ctx.app === 'museum') pauseGarden(); });
}

const doneCount = () => ctx.LEVELS.filter(l => ctx.save.stars[l.id]?.done).length;

// ---------- DOM ----------
function buildDom() {
  // the title screen's way in (the other is the flowery arch on the Keeper's Isle)
  const tb = document.createElement('button');
  tb.className = 'btn';
  tb.id = 'btn-garden';
  tb.innerHTML = `<svg><use href="#i-garden"/></svg>${t('museum.garden')}<span class="garden-count" id="garden-count"></span>`;
  tb.onclick = () => enter('title');
  $('title-extra').appendChild(tb);
  const refresh = () => { $('garden-count').textContent = t('museum.count', { n: doneCount(), total: ctx.LEVELS.length }); };
  refresh();
  new MutationObserver(refresh).observe($('screen-title'), { attributes: true, attributeFilter: ['class'] });

  // HUD extras (only visible while body has .museum)
  const card = document.createElement('div');
  card.className = 'garden-card garden-only';
  card.id = 'garden-card';
  $('hud').appendChild(card);

  const hint = document.createElement('div');
  hint.className = 'garden-keys garden-only';
  hint.id = 'garden-keys';
  hint.innerHTML = ['museum.keys.walk', 'museum.keys.jump', 'museum.keys.menu'].map(k => `<span>${t(k)}</span>`).join('');
  $('hud').appendChild(hint);

  // pause screen for the garden
  const ps = document.createElement('div');
  ps.id = 'screen-garden-pause';
  ps.className = 'screen dim';
  ps.innerHTML = `
    <div class="panel narrow">
      <h2 class="center">${gardenName()}</h2>
      <div class="pause-figure tag" id="garden-pause-info"></div>
      <div class="stack">
        <button class="btn huge mint" id="btn-garden-resume"><svg><use href="#i-play"/></svg>${t('museum.pause.resume')}</button>
        <button class="btn" id="btn-garden-settings"><svg><use href="#i-gear"/></svg>${t('museum.pause.settings')}</button>
        <button class="btn" id="btn-garden-leave"><svg><use href="#i-home"/></svg>${t('museum.pause.leave')}</button>
      </div>
    </div>`;
  document.body.appendChild(ps);
  $('btn-garden-resume').onclick = () => resumeGarden();
  $('btn-garden-settings').onclick = () => ctx.pushOverlay('screen-settings');
  $('btn-garden-leave').onclick = () => exit();
}

// ---------- enter / exit ----------
function enter(origin = 'title') {
  if (G) return;
  from = origin;
  const { audio, input, game } = ctx;
  audio.unlock();
  audio.suspend(false);
  game.unload();
  game.mode = 'idle'; // so enterTitle() reloads a showcase island afterwards
  G = new Garden();
  input.enabled = false;
  input.reset();
  const body = document.body;
  body.classList.remove('celebrating', 'playing');
  body.classList.add('museum');
  $('kubo-bark').classList.remove('show');
  $('crosshair').className = '';
  $('tooltip').classList.remove('show');
  $('coach').classList.remove('show');
  $('toast').classList.remove('show');
  const n = doneCount(), total = ctx.LEVELS.length;
  $('lvl-name').textContent = gardenName();
  $('count').textContent = t('museum.hudCount', { n, total });
  $('stage').textContent = '';
  $('bar-fill').style.width = `${(n / total) * 100}%`;
  $('garden-keys').classList.remove('fade');
  $('hud').classList.remove('off');
  ctx.setBase(null);
  ctx.app = 'museum';
  if (ctx.mobile && ctx.save.settings.full) ctx.goFullscreen(true);
  const first = !ctx.save.seen.garden;
  if (first) {
    ctx.save.seen.garden = true;
    ctx.persist();
    ctx.talk([
      t('museum.talk.welcome', { name: gardenName() }),
      n ? t(plural('museum.talk.some', n), { n, total }) : t('museum.talk.empty'),
      t('museum.talk.near'),
      t('museum.talk.exit'),
    ], () => {
      if (!G) return;
      G.talkDone = true;
      if (!ctx.mobile) ctx.input.requestLock(); // the click / key that closed the dialogue allows it
    });
  } else {
    G.talkDone = true;
    G.greet = n === total ? t('museum.greet.all')
      : n === 0 ? t('museum.greet.none')
        : t(plural('museum.greet.some', n), { n, total });
    if (!ctx.mobile) input.requestLock(); // still inside the click that brought us here
  }
}

// walked through the Garden's portal: out to the Keeper's Isle, whichever way you came in
function leaveGarden() {
  from = 'nexus';
  ctx.input.enabled = false;
  exit();
}

function exit() {
  if (!G) return;
  const leave = () => {
    G.dispose();
    G = null;
    const body = document.body;
    body.classList.remove('museum', 'playing');
    $('garden-card').classList.remove('show');
    $('kubo-bark').classList.remove('show');
    ctx.input.enabled = false;
    ctx.input.reset();
  };
  // back out through the arch you came in by, or to the title
  if (from === 'nexus') ctx.nexus.enter({ from: 'garden', before: leave });
  else { leave(); ctx.enterTitle(); }
}

function startControl() {
  ctx.input.enabled = true;
  ctx.input.reset();
  document.body.classList.add('playing');
}

function pauseGarden() {
  // not during Kubo's welcome: setBase would drop the dialogue unfinished and control would never start
  if (!G || ctx.app !== 'museum' || ctx.overlays.includes('screen-talk')) return;
  ctx.app = 'paused'; // the main loop stops rendering behind the pause panel
  ctx.input.enabled = false;
  ctx.input.reset();
  ctx.input.exitLock();
  const n = doneCount();
  $('garden-pause-info').innerHTML = `<svg><use href="#i-garden"/></svg>${t(plural('museum.restored', n), { n, total: ctx.LEVELS.length })}`;
  $('garden-card').classList.remove('show');
  ctx.setBase('screen-garden-pause');
}

function resumeGarden() {
  if (!G) return;
  ctx.setBase(null);
  ctx.app = 'museum';
  $('hud').classList.remove('off');
  G.nearKey = ''; // pause hid the info card: show it again if still near a pedestal
  if (G.ready) startControl();
  if (!ctx.mobile) ctx.input.requestLock();
}

// ---------- the island ----------
class Garden {
  constructor() {
    const { renderer, scene, camera, save, LEVELS, CHAPTERS, expandLevel } = ctx;
    this.t = 0;
    this.disposables = [];
    // measure every gallery first: the rings grow to fit them
    const galleries = CHAPTERS.map(ch => {
      const items = ch.levels.map(l => {
        const { cells, height } = expandLevel(l);
        const reach = Math.max(...cells.map(cc => Math.hypot(cc.x, cc.z))) * S * K + S * K * 0.72;
        return { level: l, cells, height, r: Math.max(1.0, (reach + 0.3) / 0.924) };
      });
      return { items, L: items.reduce((n, it) => n + it.r * 2, 0) + GAP * (items.length - 1) };
    });
    let ringR = 0;
    RINGS.forEach((chs, ri) => {
      const need = chs.reduce((n, c) => n + (galleries[c]?.L ?? 0) + PATH, 0) / (Math.PI * 2);
      const R = Math.max(ri ? ringR + RING_STEP : INNER_R, need);
      let a = Math.PI / 2 + PATH / 2 / R; // just past the south path
      for (const c of chs) {
        if (!galleries[c]) continue;
        Object.assign(galleries[c], { R, start: a, mid: a + galleries[c].L / 2 / R });
        a += (galleries[c].L + PATH) / R;
      }
      ringR = R;
    });
    this.outerR = ringR;
    this.world = buildWorld({
      rng: mulberry32(424242), radius: ringR + 16, seed: 11, quality: renderer.mobile ? 'low' : 'high',
      theme: 'meadow', clearR: ringR + 3.4, plain: true,
    });
    scene.add(this.world.group);
    // butterflies, birds and fish here too
    this.life = makeLife(scene, this.world, 'meadow', renderer.mobile ? 'low' : 'high');
    scene.fog.color.setHex(this.world.theme.skyHorizon);
    scene.fog.density = this.world.theme.fogDensity * 0.8;
    setLookTheme('meadow'); LK.b.z = LK.b.w = 0;
    ctx.audio.setWorld?.('meadow');
    this.group = new THREE.Group();
    scene.add(this.group);
    this.colliders = [];
    this.items = [];
    this.sprites = [];

    const vmat = voxelMaterial(renderer.gl); // shares the global number atlas: dispose the material only
    const silMat = toon(0x4a3f63);
    this.disposables.push(vmat, silMat);
    const mats = new Map();
    const mat = c => { if (!mats.has(c)) { const m = toon(c); mats.set(c, m); this.disposables.push(m); } return mats.get(c); };
    const lo = !!renderer.mobile;
    const qTex = badgeTexture('?');
    this.disposables.push(qTex);

    const stoneMat = toon(0xffffff, { vertexColors: true });
    this.disposables.push(stoneMat);
    CHAPTERS.forEach((ch, c) => {
      const T = THEMES[ch.theme];
      const { items, R: RING, start: a } = galleries[c];
      // (the gallery's pedestals: one mesh for close by and one for far off, swapped by how far the camera is)
      const near = { pos: [], nor: [], col: [] }, far = { pos: [], nor: [], col: [] };
      let gx = 0, gz = 0;
      let cum = 0;
      items.forEach(it => {
        const th = a + (cum + it.r) / RING;
        cum += it.r * 2 + GAP;
        const px = Math.cos(th) * RING, pz = Math.sin(th) * RING;
        const done = !!save.stars[it.level.id]?.done;
        const gold = done && save.stars[it.level.id].fast && save.stars[it.level.id].clean;
        // pedestal: a round turned plinth in two tiers in the chapter's colours (gold for all three stars), with a
        // little disc on top where the figure is still to come
        const ped = [px, pz, it.r, gold ? 0xe0a21a : T.pedestal[0], gold ? 0xffc93c : done ? T.pedestal[1] : 0xd8ccb6, done ? null : 0xbfb29b,
          gold ? 0xd08a16 : done ? mix(T.pedestal[1], T.pedestal[2], 0.55) : 0xc9bda8];
        pedestal(near, ...ped, true, lo);
        pedestal(far, ...ped, false, lo);
        gx += px / items.length; gz += pz / items.length;
        // the figure, merged into one mesh (one draw call)
        const geo = mergeFigure(it.cells);
        this.disposables.push(geo);
        const fig = new THREE.Mesh(geo, done ? vmat : silMat);
        fig.scale.setScalar(K);
        fig.position.set(px, PED_H + (done ? 0 : 0.06), pz);
        fig.rotation.y = Math.atan2(-Math.cos(th), -Math.sin(th)); // face the plaza
        this.group.add(fig);
        const figH = it.height * S * K;
        const topY = PED_H + figH;
        if (!done) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: qTex, depthWrite: false, transparent: true }));
          this.disposables.push(sp.material);
          sp.layers.set(LAYER_OVERLAY);
          sp.renderOrder = 5;
          sp.scale.setScalar(0.85);
          sp.position.set(px, topY + 0.75, pz);
          sp.userData = { y: topY + 0.75, ph: th * 3 };
          this.group.add(sp);
          this.sprites.push(sp);
        }
        // octagon-ish collider: two crossed slabs and a core, tall enough that the figure can't be climbed
        const hy = Math.max(1.4, topY);
        for (const [hx, hz] of [[0.92, 0.38], [0.38, 0.92], [0.68, 0.68]]) {
          this.colliders.push(new THREE.Box3(new THREE.Vector3(px - hx * it.r, 0, pz - hz * it.r), new THREE.Vector3(px + hx * it.r, hy, pz + hz * it.r)));
        }
        this.items.push({ kind: 'figure', ...it, done, th, x: px, z: pz, figH, center: new THREE.Vector3(px, PED_H + figH * 0.5, pz), fig, k: K, hop: {} });
      });
      const lod = new THREE.LOD();
      lod.position.set(gx, 0, gz);
      for (const [buf, d] of [[near, 0], [far, galleries[c].L / 2 + 6]]) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nor, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
        g.translate(-gx, 0, -gz);
        this.disposables.push(g);
        const m = new THREE.Mesh(g, stoneMat);
        m.userData.noShadow = d > 0; // (far off, its shadow is too small to see: the far ones cast none)
        lod.addLevel(m, d, 0.1);
      }
      this.group.add(lod);
      // a little sign in front of each chapter gallery
      const nDone = ch.levels.filter(l => save.stars[l.id]?.done).length;
      this.addSign(ch, c, nDone, T, mat, galleries[c]);
    });

    this.addKubo();
    this.addExit(mat);
    this.group.traverse(o => { if (o.isMesh) { o.castShadow = !o.userData.noShadow; o.receiveShadow = true; } });
    this.allColliders = this.world.colliders.concat(this.colliders);

    // player starts on the south path, looking at Kubo in the middle of the plaza
    this.player = new Player();
    this.player.onStep = () => ctx.audio.step();
    this.player.onLand = v => ctx.audio.land(v);
    this.player.onJump = () => ctx.audio.jump();
    this.player.canHop = ctx.canHop();
    this.player.canGlide = ctx.canGlide();
    this.player.onHop = () => ctx.audio.hop();
    this.player.spawn(0, 8.5, 0);
    this.player.pitch = -0.08;
    // intro: glide down from above the plaza
    this.introT = 0;
    this.camFrom = { pos: new THREE.Vector3(0, 15, 24), quat: new THREE.Quaternion() };
    const m = new THREE.Matrix4().lookAt(this.camFrom.pos, new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(0, 1, 0));
    this.camFrom.quat.setFromRotationMatrix(m);
    camera.position.copy(this.camFrom.pos);
    camera.quaternion.copy(this.camFrom.quat);
    this.ready = false;
    this.talkDone = false;
    this.near = null;
    this.nearKey = '';
    renderer.gl.compile(scene, camera);
  }

  // a chapter's sign: a bevelled board in the chapter's cliff colour with a wooden frame round its face, on two
  // chamfered posts behind it with pointed caps (the wood one mesh in vertex colours, the face its own)
  addSign(ch, c, nDone, T, mat, gallery) {
    const th = gallery.mid, r = gallery.R - 4.6;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(-Math.cos(th), -Math.sin(th));
    const P = (px, py, pz, sx = 1, sy = 1, sz = 1, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
    const board = bevelBox(2.44, 1.1, 0.12, 0.035), wood = 0x9a6b4f, frame = 0x8a5e44;
    const parts = [[board, T.cliff, P(0, 1.0, 0)]];
    for (const y of [-0.435, 0.435]) parts.push([GEO.box(), frame, P(0, 1.0 + y, 0.06, 2.3, 0.08, 0.05)]);
    for (const sx of [-1.11, 1.11]) parts.push([GEO.box(), frame, P(sx, 1.0, 0.06, 0.08, 0.79, 0.05)]);
    for (const sx of [-0.8, 0.8]) {
      parts.push([prismGeo(0.2, 'post'), wood, P(sx, 0.8, -0.13, 0.15, 1.6, 0.15)]);
      parts.push([GEO.cone(4), 0x7f563e, P(sx, 1.68, -0.13, 0.115, 0.16, 0.115, Math.PI / 4)]);
    }
    const geo = mergeColored(parts), woodMat = toon(0xffffff, { vertexColors: true });
    board.dispose();
    this.disposables.push(geo, woodMat);
    g.add(new THREE.Mesh(geo, woodMat));
    const tex = signTexture(c + 1, ch.name, nDone, ch.levels.length, T);
    const faceGeo = new THREE.PlaneGeometry(2.14, 0.8);
    const faceMat = new THREE.MeshBasicMaterial({ map: tex, color: 0xf4f0ea });
    this.disposables.push(tex, faceGeo, faceMat);
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, 1.0, 0.065);
    g.add(face);
    this.group.add(g);
    // (the sign is rotated, so collide with a small square around it)
    this.colliders.push(new THREE.Box3(new THREE.Vector3(x - 0.75, 0, z - 0.75), new THREE.Vector3(x + 0.75, 1.5, z + 0.75)));
  }

  // the way out: a portal on the south path behind where you arrive, in the Keeper's Isle's warm stone, showing the
  // Isle through it, with a sign over it; walking in takes you there (out of the Garden's arch)
  addExit(mat) {
    const g = new THREE.Group();
    g.position.set(0, 0, EXIT_Z);
    // the ring of stones on its stepped slab, as every portal's (portalRing in js/world-layouts.js), merged
    const W = { B: new Batch(), quality: ctx.renderer?.mobile ? 'low' : 'high' };
    portalRing(W, 0, 0, 0, [0xd9c49c, 0xf0e2c4], 0xffd23f);
    block(W, 0xd9c49c, 0, 0.12, 0, 3.6, 0.24, 1.3, { b: 0.04, tint: footTint(0.88, 1.03) });
    for (const f of [-1, 1]) block(W, mix(0xd9c49c, 0xf0e2c4, 0.45), 0, 0.06, f * 0.95, 2.6, 0.12, 0.7, { b: 0.035, kind: 'ground', tint: footTint(0.84, 1.04) });
    // two iron brackets up from the keystone to the sign
    const iron = 0x4a4350;
    for (const sx of [-0.62, 0.62]) block(W, iron, sx, 3.86, 0, 0.07, 0.24, 0.07, { b: 0.015 });
    for (const m of W.B.build(g, [])) this.disposables.push(m.geometry, m.material);
    // the sign over it: where it goes
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const c2 = cv.getContext('2d');
    c2.fillStyle = '#fff6e6'; c2.fillRect(0, 0, 512, 128);
    c2.fillStyle = '#2a1f3d'; c2.textAlign = 'center'; c2.textBaseline = 'middle';
    fitText(c2, t('nexus.name'), 256, 66, 64, 470);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const boardGeo = bevelBox(2.4, 0.66, 0.1, 0.03), faceGeo = new THREE.PlaneGeometry(2.28, 0.57);
    const faceMat = new THREE.MeshBasicMaterial({ map: tex });
    this.disposables.push(tex, boardGeo, faceGeo, faceMat);
    const board = new THREE.Mesh(boardGeo, mat(0x9a6b4f));
    board.position.y = 4.25;
    g.add(board);
    for (const f of [-1, 1]) { const face = new THREE.Mesh(faceGeo, faceMat); face.position.set(0, 4.25, f * 0.056); if (f < 0) face.rotation.y = Math.PI; g.add(face); }
    this.exitHeart = makePortal({ view: paintView(null, { isle: true, seed: 5 }), color: 0xffd23f });
    this.exitHeart.group.position.y = 1.85;
    g.add(this.exitHeart.group);
    this.disposables.push(this.exitHeart);
    this.group.add(g);
    for (const sx of [-1, 1]) this.colliders.push(new THREE.Box3(new THREE.Vector3(sx * 1.55 - 0.35, 0, EXIT_Z - 0.3), new THREE.Vector3(sx * 1.55 + 0.35, 3.4, EXIT_Z + 0.3)));
  }

  addKubo() {
    const k = new THREE.Group();
    const s = 1.35;
    // the same Kubo as on the islands, at his Garden size
    const { body, eyes, own } = kuboModel(s, { low: !!ctx.renderer?.mobile });
    this.disposables.push(...own);
    k.add(body);
    this.kuboEyes = eyes; this.kuboBlink = 1.5;
    // the hat he's earned with your stars (as on the islands)
    const hat = ctx.kuboHat?.();
    this.kuboHat = null;
    if (hat && ctx.makeKuboHat) { const h = ctx.makeKuboHat(hat.id, s); h.position.y = s / 2 - 0.012 * s / 0.56; k.add(h); this.kuboHat = h; this.disposables.push(...(h.userData.own || [])); }
    k.position.set(0, PEDESTAL_TOP + s / 2, 0);
    k.rotation.z = -0.07;
    this.kubo = k;
    this.kuboBaseY = k.position.y;
    this.group.add(k);
    // roomy enough that walking into him never puts the camera inside him
    this.colliders.push(new THREE.Box3(new THREE.Vector3(-1.25, 0, -1.25), new THREE.Vector3(1.25, PEDESTAL_TOP + s + 0.1, 1.25)));
    this.items.push({ kind: 'kubo', x: 0, z: 0, r: 1.6, center: new THREE.Vector3(0, 1.2, 0) });
  }

  // world animation (scenery, sprites, Kubo)
  updateScenery(dt) {
    this.t += dt;
    const cam = ctx.camera;
    this.world.update(dt, this.t, cam.position);
    this.life?.update(dt, this.t, cam.position, cam);
    // the rebuilt figures give a little jump now and then (and when you walk up to one)
    if (!document.body.classList.contains('reduce-motion')) for (const it of this.items) if (it.done && it.fig) idleHop(it.fig, it.hop, dt, PED_H, it.k);
    for (const sp of this.sprites) sp.position.y = sp.userData.y + Math.sin(this.t * 2 + sp.userData.ph) * 0.12;
    this.exitHeart.update(this.t, document.body.classList.contains('reduce-motion'));
    // Kubo turns to watch you and bobs a little
    const p = this.player.pos;
    const want = Math.atan2(p.x, p.z);
    let d = want - this.kubo.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.kubo.rotation.y += d * Math.min(1, dt * 3);
    this.kubo.position.y = this.kuboBaseY + Math.abs(Math.sin(this.t * 2.2)) * 0.08;
    // and blinks now and then, like the Kubo at your side
    this.kuboBlink -= dt;
    const shut = this.kuboBlink < 0.2 ? Math.sin(Math.PI * Math.min(1, (0.2 - this.kuboBlink) / 0.2)) : 0;
    if (this.kuboBlink < 0) this.kuboBlink = 2.5 + Math.random() * 3;
    for (const e of this.kuboEyes) e.scale.y = 1 - shut * 0.88;
    // his hat moves as it does on the islands (the seedling sways, the star rocks)
    this.kuboHat?.userData.move?.(document.body.classList.contains('reduce-motion') ? 0 : this.t);
  }

  update(dt) {
    const { camera, input } = ctx;
    this.updateScenery(dt);
    if (this.introT < 1) {
      this.introT = Math.min(1, this.introT + dt / 1.7);
      const k = 1 - Math.pow(1 - this.introT, 3);
      this.player.applyCamera(camera);
      const toP = camera.position.clone(), toQ = camera.quaternion.clone();
      camera.position.lerpVectors(this.camFrom.pos, toP, k);
      camera.quaternion.slerpQuaternions(this.camFrom.quat, toQ, k);
    } else {
      if (!this.ready && this.talkDone) {
        this.ready = true;
        startControl();
        if (this.greet) { ctx.kuboSays(this.greet); this.greet = null; }
      }
      if (input.enabled) {
        const look = input.poll();
        for (const a of input.takeActions()) {
          if (a.type === 'jump') this.player.jumpBuffer = 0.14;
          else if (a.type === 'pause') pauseGarden();
          else if (a.type === 'interact') this.interact();
        }
        this.player.update(dt, input, look, this.allColliders, this.world);
        // through the portal out
        if (Math.abs(this.player.pos.x) < 1.05 && Math.abs(this.player.pos.z - EXIT_Z) < 0.55) { leaveGarden(); return; }
        if (Math.hypot(this.player.pos.x, this.player.pos.z - 8.5) > 3 || this.t > 16) $('garden-keys').classList.add('fade');
      }
      this.player.applyCamera(camera);
    }
    camera.updateMatrixWorld();
    this.updateNear();
  }

  interact() {
    if (this.near?.kind === 'kubo') { ctx.kuboSays(kuboLine()); return; }
    if (this.near?.kind === 'figure' && !this.near.done) ctx.audio.wrong();
  }

  updateNear() {
    const p = this.player.pos;
    let best = null, bd = NEAR;
    if (this.ready) {
      for (const it of this.items) {
        const d = Math.hypot(p.x - it.x, p.z - it.z) - it.r;
        if (d < bd) { bd = d; best = it; }
      }
    }
    this.near = best;
    const key = best ? (best.level?.id || best.kind) : '';
    if (key === this.nearKey) return;
    this.nearKey = key;
    if (best?.done && best.hop && best.hop.u === undefined) best.hop.u = 0; // hello
    const card = $('garden-card');
    if (!best) { card.classList.remove('show'); return; }
    card.innerHTML = cardHtml(best);
    card.classList.remove('show');
    void card.offsetWidth;
    card.classList.add('show');
    if (best.kind === 'figure') ctx.audio.hover();
  }

  dispose() {
    const { scene } = ctx;
    scene.remove(this.world.group);
    this.world.dispose();
    this.life?.dispose();
    scene.remove(this.group);
    for (const d of this.disposables) d.dispose();
  }
}

// ---------- helpers ----------
// a turned shape round (x, z) in n sides: runs of points [r, y] up its profile, each { p, c, k }: a run is smooth
// (its normals follow the curve through its points, so it shades round with no ink inside it), and crisp where it
// meets the next. Each band between two points is one colour: c (a colour, or one for each band) times k (a shade, or
// one for each band). Smooth round the axis. Into { pos, nor, col }, as triangles.
function lathe(into, x, z, n, runs) {
  const C = new THREE.Color(), { pos, nor, col } = into, cs = [], sn = [];
  for (let i = 0; i <= n; i++) { cs.push(Math.cos((i / n) * Math.PI * 2)); sn.push(Math.sin((i / n) * Math.PI * 2)); }
  const nrm = (a, b) => { const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
  for (const { p, c, k = 1 } of runs) {
    const m = p.length, at = j => nrm(p[Math.max(0, j - 1)], p[Math.min(m - 1, j + 1)]);
    for (let j = 0; j < m - 1; j++) {
      const [r0, y0] = p[j], [r1, y1] = p[j + 1], [nr0, ny0] = at(j), [nr1, ny1] = at(j + 1);
      const cc = C.set(Array.isArray(c) ? c[j] : c).multiplyScalar(Array.isArray(k) ? k[j] : k).toArray();
      const v = (rr, y, s, nr, ny) => { pos.push(x + cs[s] * rr, y, z + sn[s] * rr); nor.push(cs[s] * nr, ny, sn[s] * nr); col.push(...cc); };
      for (let i = 0; i < n; i++) {
        // this point at sides i (A) and i + 1 (B), the next point at sides i + 1 (C) and i (D)
        const A = () => v(r0, y0, i, nr0, ny0), B = () => v(r0, y0, i + 1, nr0, ny0), Cc = () => v(r1, y1, i + 1, nr1, ny1), D = () => v(r1, y1, i, nr1, ny1);
        if (r1 > 0.001) { A(); D(); Cc(); A(); Cc(); B(); } else { A(); D(); B(); }
      }
    }
  }
}

// a gallery pedestal at (x, z), r across, its top at PED_H, turned round like stone on a lathe and smooth all over.
// c0: its lower tier: a round torus at its foot, a body that narrows a little up to a lip that rolls over onto a
// ledge; c1: its upper tier: a bead round its foot, a band of c3 inlaid round it and a rounded rim to the top. c2: a
// little disc on top where the figure is still to come (null: none). Shaded darker at the foot and lighter on the
// lips and the top. near: the detailed one (22 sides, the inlay) for galleries close by; otherwise the far one (10
// sides, fewer points round the curves), the same outline. Into { pos, nor, col }.
function pedestal(into, x, z, r, c0, c1, c2, c3, near, lo) {
  const runs = near ? [
    { p: [[r + 0.02, 0], [r + 0.035, 0.055], [r + 0.01, 0.12], [r - 0.06, 0.155], [r - 0.08, 0.29], [r - 0.012, 0.335], [r - 0.06, 0.384], [r - 0.17, 0.388]],
      c: c0, k: [0.74, 0.86, 0.94, 0.96, 1.02, 1.06, 1.06] },
    { p: [[r - 0.17, 0.388], [r - 0.15, 0.41], [r - 0.2, 0.445], [r - 0.2, 0.47], [r - 0.2, 0.5], [r - 0.208, 0.565], [r - 0.27, PED_H]],
      c: [c1, c1, c1, c3, c1, c1], k: [0.9, 0.96, 0.96, 0.96, 1, 1.07] },
    { p: [[r - 0.27, PED_H], [0, PED_H]], c: c1, k: 1.08 },
  ] : [
    { p: [[r + 0.03, 0], [r + 0.03, 0.12], [r - 0.07, 0.16], [r - 0.08, 0.29], [r - 0.01, 0.345], [r - 0.17, 0.388]], c: c0, k: [0.8, 0.95, 1, 1.04, 1.06] },
    { p: [[r - 0.17, 0.388], [r - 0.2, 0.47], [r - 0.27, PED_H]], c: c1, k: [0.96, 1.06] },
    { p: [[r - 0.27, PED_H], [0, PED_H]], c: c1, k: 1.08 },
  ];
  if (c2 !== null) { const t = (r - 0.16) * 0.35; runs.push({ p: [[t, PED_H], [t, PED_H + 0.06]], c: c2, k: 0.95 }, { p: [[t, PED_H + 0.06], [0, PED_H + 0.06]], c: c2, k: 1.05 }); }
  lathe(into, x, z, near ? (lo ? 14 : 22) : (lo ? 8 : 12), runs);
}


function cardHtml(it) {
  if (it.kind === 'kubo') {
    return `<div class="gc-thumb kubo-thumb"><div class="kubo mini"><i class="eye l"></i><i class="eye r"></i><i class="mouth"></i></div></div>
      <div class="gc-body"><small>${t('museum.card.keeper')}</small><b>${t('museum.card.kubo')}</b><div class="gc-row"><span class="gc-act">${t(ctx.mobile ? 'museum.card.chat.touch' : 'museum.card.chat.mouse')}</span></div></div>`;
  }
  const l = it.level, ch = ctx.CHAPTERS[l.chapter];
  const s = ctx.save.stars[l.id] || {};
  const thumb = ctx.thumbs[l.index] || '';
  const where = t('museum.card.figureIndex', { chapter: ch.name, n: l.indexInChapter + 1 });
  if (!it.done) {
    const locked = l.index >= ctx.save.unlocked;
    return `<div class="gc-thumb mystery"><img src="${thumb}" alt=""><span class="q">?</span></div>
      <div class="gc-body"><small>${where}</small><b>${t('museum.card.mystery')}</b>
      <div class="gc-row"><span class="gc-act">${locked ? `<svg><use href="#i-lock"/></svg>${t('museum.card.notFound')}` : t('museum.card.hint', { tag: l.tag })}</span></div></div>`;
  }
  const stars = [s.done, s.fast, s.clean].map(on => `<svg class="${on ? 'on' : ''}"><use href="#i-star"/></svg>`).join('');
  const best = ctx.save.best[l.id];
  return `<div class="gc-thumb"><img src="${thumb}" alt=""></div>
    <div class="gc-body"><small>${where}</small><b>${l.name}</b>
    <div class="gc-row"><span class="gc-stars">${stars}</span>${best ? `<span class="gc-time"><svg><use href="#i-clock"/></svg>${ctx.fmt(best)}</span>` : ''}</div></div>`;
}

function kuboLine() {
  const n = doneCount(), total = ctx.LEVELS.length;
  const next = ctx.LEVELS.find(l => l.index < ctx.save.unlocked && !ctx.save.stars[l.id]?.done);
  const pool = [
    t(plural('museum.line.home', n), { n, total }),
    t('museum.line.hum'),
  ];
  if (next) pool.push(t('museum.line.hint', { tag: next.tag }));
  // every figure home: go for the stars, until they're all collected too
  const stars = ctx.LEVELS.reduce((k, l) => { const s = ctx.save.stars[l.id] || {}; return k + !!s.done + !!s.fast + !!s.clean; }, 0);
  if (n === total) pool.push(t(stars < total * 3 ? 'museum.line.allStars' : 'museum.line.everyStar'));
  return pool[Math.floor(Math.random() * pool.length)];
}

function badgeTexture(txt) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = INK;
  g.beginPath(); g.arc(64, 70, 54, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff4e0';
  g.beginPath(); g.arc(64, 62, 50, 0, Math.PI * 2); g.fill();
  g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
  g.fillStyle = INK;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 70px ${FONTS}`;
  g.fillText(txt, 64, 66);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Text drawn at `size` px, shrunk until it fits in `maxW`.
export function fitText(g, text, x, y, size, maxW, weight = 700) {
  let fs = size;
  g.font = `${weight} ${fs}px ${FONTS}`;
  const w = g.measureText(text).width;
  if (w > maxW) { fs = Math.max(10, Math.floor(size * maxW / w)); g.font = `${weight} ${fs}px ${FONTS}`; }
  g.fillText(text, x, y, maxW);
}

function signTexture(num, name, done, total, T) {
  const W = 512, H = 192, MAX_W = W - 56;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const hex = c => `#${c.toString(16).padStart(6, '0')}`;
  const head = t('museum.sign.chapter', { n: num });
  const foot = t(plural('museum.restored', done), { n: done, total });
  const paint = () => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#fff4e0';
    g.fillRect(0, 0, W, H);
    g.lineWidth = 10; g.strokeStyle = INK;
    g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = hex(T.pedestal[2]);
    g.fillRect(10, 10, W - 20, 18);
    g.fillStyle = INK;
    g.fillRect(10, 28, W - 20, 5);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.direction = document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr';
    g.fillStyle = '#5b4f73';
    fitText(g, head, W / 2, 60, 26, MAX_W);
    g.fillStyle = INK;
    fitText(g, name, W / 2, 110, 58, MAX_W);
    g.fillStyle = done === total ? '#1f9e66' : '#5b4f73';
    fitText(g, foot, W / 2, 160, 28, MAX_W, 600);
  };
  paint();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // the texture is built synchronously: repaint once the (possibly non-Latin) glyphs have loaded
  if (document.fonts?.load) {
    Promise.all([
      document.fonts.load(`700 40px ${FONTS}`, head + name),
      document.fonts.load(`600 28px ${FONTS}`, foot),
    ]).then(() => { paint(); tex.needsUpdate = true; }).catch(() => {});
  }
  return tex;
}
