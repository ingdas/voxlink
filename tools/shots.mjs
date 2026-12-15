#!/usr/bin/env node
// Fixed-camera stills of the game, for judging a change to how something looks: the same shots rendered from two
// checkouts (before and after) line up pixel for pixel, because the camera is scripted, the page's clock is ours
// and Math.random is seeded.
//
//   PLAYWRIGHT_DIR=<folder with node_modules/playwright> node tools/shots.mjs <shots.json> [--root=<checkout>]
//       [--out=<dir>] [--only=a,b] [--compare=<before dir>]
//
// --root: the checkout whose game is rendered (default: this one; a `git archive` of HEAD gives the "before");
//         the staging script (tools/art/stage.js) always comes from this checkout, so an older one works too.
// --out: where <name>.png goes (default ./shots), with <name>.json: the frame's triangles and draw calls over all
//         its passes. --compare: also writes <name>-vs.png, the shot from that folder on the left and this one on
//         the right, and prints the change in triangles.
//
// shots.json is a list of shots:
//   { "name": "pine-close",           file name
//     "fig": "owl",                   whose island (finished, standing; "fresh": true for unbuilt); or
//     "place": "isle" | "garden" | "opening" | "finale",
//     "cam": { "pos": [x,y,z], "look": [x,y,z], "fov": 50 },
//                                     metres from the island's middle (the figure on its pedestal is the origin);
//     "local": true,                  in the island's own coordinates, as its layout code places things (it may
//                                     stand turned in its archipelago); without it, in the scene's;
//     "rel": "portal" | "<level id>", the camera is relative to the world's portal or that figure's island instead;
//     "at": 1.5,                      seconds of game time before the still (cutscenes: seconds into them);
//     "kubo": false,                  Kubo out of the shot (default), or a pose { pos, face?, ground? };
//     "hud": false, "size": [1280, 720], "scale": 2 (rendered at twice the size and scaled down),
//     "eval": "js source"             run in the page just before the still (the scene is set up); what it returns
//                                     is printed (handy for finding where things are: window.__voxlink.game.world …)
//   }
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, posix, resolve } from 'node:path';
import { ROOT, launch, fullSave } from './art/lib.mjs';
import { LEVELS, CHAPTERS } from '../js/levels.js';

const ARGS = process.argv.slice(2);
const opt = k => ARGS.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const file = ARGS.find(a => !a.startsWith('--'));
if (!file) { console.error('usage: node tools/shots.mjs <shots.json> [--root=dir] [--out=dir] [--only=a,b] [--compare=dir]'); process.exit(2); }
const SITE = resolve(opt('root') || ROOT);
const OUTD = resolve(opt('out') || 'shots');
const only = opt('only')?.split(',');
const against = opt('compare') && resolve(opt('compare'));
const SHOTS = JSON.parse(readFileSync(file, 'utf8')).filter(s => !only || only.includes(s.name));
mkdirSync(OUTD, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const path = posix.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  try {
    const f = path.endsWith('/') ? `${path}index.html` : path;
    const body = await readFile(join(SITE, f));
    res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const save = fullSave(LEVELS.map(l => l.id), CHAPTERS.map(c => c.id));
save.seen.garden = true;
const browser = await launch();
const t0 = Date.now();

// one page per size, reused shot to shot
const pages = new Map();
async function pageFor(w, h, scale) {
  const key = `${w}x${h}@${scale}`;
  if (pages.has(key)) return pages.get(key);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(([k, s]) => {
    localStorage.setItem(k, s);
    let a = 1234567; // a seeded Math.random: life, sparkles and the like come out the same every run
    Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }, ['voxlink.v2', JSON.stringify(save)]);
  await p.clock.install({ time: new Date('2026-10-26T10:00:00') });
  await p.goto(url);
  const tick = ms => p.clock.runFor(ms);
  const until = async (fn, arg, limit = 90000) => {
    for (let t = 0; t < limit; t += 100) {
      if (await p.evaluate(fn, arg).catch(() => false)) return;
      await tick(100);
      await new Promise(r => setTimeout(r, 20));
    }
    throw new Error(`timed out waiting for ${fn}`);
  };
  await until(() => window.__voxlink?.ctx.app === 'title');
  await p.addScriptTag({ path: join(ROOT, 'tools/art/stage.js') });
  // small frames while the scene settles (software rendering is slow), full size for the still
  await p.evaluate(() => {
    const r = window.__voxlink.ctx.renderer;
    r.adapt = () => {};
    window.__shotScale = s => { if (r.scale !== s) { r.scale = s; r.setSize(r.w, r.h); } };
    window.__shotScale(0.15);
  });
  const P = { page: p, tick, until, errors, ctx };
  pages.set(key, P);
  return P;
}

async function stage(P, s) {
  const { page: p, tick, until } = P;
  await p.evaluate(() => { window.__art.camera(null); window.__shotScale(0.15); });
  const place = s.place || 'island';
  if (place === 'isle') {
    await p.evaluate(() => { if (window.__voxlink.ctx.app !== 'nexus') window.__voxlink.ctx.openNexus(); });
    await until(() => window.__voxlink.ctx.app === 'nexus' && window.__voxlink.ctx.nexus.session?.ready);
  } else if (place === 'garden') {
    await p.evaluate(() => { const c = window.__voxlink.ctx; if (c.app !== 'museum') { if (c.app === 'nexus') c.nexus.exit?.(); c.museum.enter('title'); } });
    await until(() => window.__voxlink.ctx.app === 'museum');
  } else if (place === 'opening' || place === 'finale') {
    await p.evaluate(pl => { const c = window.__voxlink.ctx; if (pl === 'opening') c.playPrologue(); else c.showEnding(); }, place);
    await until(() => window.__voxlink.ctx.app === 'cinema');
  } else {
    const i = LEVELS.findIndex(l => l.id === s.fig);
    if (i < 0) throw new Error(`no figure ${s.fig}`);
    await p.evaluate(([i, fresh]) => {
      const c = window.__voxlink.ctx;
      if (c.app === 'museum') c.museum.exit?.();
      window.__voxlink.startLevel(i, !fresh, 'island');
    }, [i, !!s.fresh]);
    await until(id => window.__voxlink.ctx.app === 'playing' && window.__voxlink.game.level.id === id && window.__voxlink.game.mode === 'play', s.fig);
  }
  const cine = place === 'opening' || place === 'finale';
  // settle: arrivals glide in, blocks land, shaders compile (cutscenes: run to the moment asked for)
  const settle = Math.round((s.at ?? (cine ? 3 : 1.5)) * 1000);
  for (let t = 0; t < settle; t += 250) { await tick(Math.min(250, settle - t)); await new Promise(r => setTimeout(r, 5)); }
  await p.evaluate(([hud, kubo]) => {
    const A = window.__art;
    A.hud(hud);
    window.__voxlink.ctx.hideDoneCard?.();
    window.__voxlink.ctx.companion?.reset?.();
    A.kubo(kubo === false ? { pos: [0, -400, 0] } : kubo === true ? null : kubo);
    const b = document.getElementById('kubo-bark'); if (b) b.style.display = 'none';
    for (const id of ['cine-skip', 'cine-motion', 'cine-caption']) { const e = document.getElementById(id); if (e) e.style.visibility = hud ? '' : 'hidden'; }
  }, [!!s.hud, s.kubo ?? false]);
  if (s.cam) {
    let off = [0, 0, 0];
    if (s.rel === 'portal') off = await p.evaluate(() => window.__art.portal());
    else if (s.rel) off = await p.evaluate(id => window.__art.island(id), s.rel);
    if (!off) throw new Error(`no offset for ${s.rel}`);
    // local: the coordinates are the island's own, as its layout code places things (islands stand turned by
    // quarter turns in their archipelago; the active one's turn is game.world.spin)
    const spin = s.local ? await p.evaluate(() => window.__voxlink.game.world.spin || 0) : 0;
    const c = Math.round(Math.cos(spin)), sn = Math.round(Math.sin(spin));
    const add = ([x, y, z]) => [x * c + z * sn + off[0], y + off[1], -x * sn + z * c + off[2]];
    await p.evaluate(c => window.__art.camera(c), { pos: add(s.cam.pos), look: add(s.cam.look), fov: s.cam.fov ?? 50 });
  } else if (!cine) throw new Error(`${s.name}: no cam`);
  if (s.eval) {
    const r = await p.evaluate(src => (0, eval)(src), s.eval);
    if (r !== undefined) console.log(`    eval: ${JSON.stringify(r)}`);
  }
  await p.evaluate(() => window.__shotScale(1));
  await tick(17);
  // the cost of the frame: triangles and draw calls over all its passes (shadows, normals, colour), for comparing
  await p.evaluate(() => {
    const R = window.__voxlink.ctx.renderer, i = R.gl.info;
    if (!window.__frames) { window.__frames = 0; const r = R.render.bind(R); R.render = (sc, cam, target, size) => { if (!target) window.__frames++; return r(sc, cam, target, size); }; }
    window.__frames0 = window.__frames; i.autoReset = false; i.reset();
  });
  await tick(17); // (two frames at full size: the glow and the anti-aliasing read the last one)
  await new Promise(r => setTimeout(r, 30));
  return p.evaluate(() => {
    const i = window.__voxlink.ctx.renderer.gl.info, f = Math.max(1, window.__frames - window.__frames0);
    i.autoReset = true;
    return { triangles: Math.round(i.render.triangles / f), calls: Math.round(i.render.calls / f) };
  });
}

let n = 0;
try {
  for (const s of SHOTS) {
    const [w, h] = s.size || [1280, 720], scale = s.scale ?? 2;
    const P = await pageFor(w, h, scale);
    let cost;
    try {
      cost = await stage(P, s);
    } catch (e) {
      console.log(`  ✗ ${s.name}: ${e.message.split('\n')[0]}`);
      continue;
    }
    const big = join(OUTD, `.${s.name}.big.png`), out = join(OUTD, `${s.name}.png`);
    await P.page.screenshot({ path: big });
    execFileSync('magick', [big, '-filter', 'Lanczos', '-resize', `${w}x${h}`, '-strip', out]);
    execFileSync('rm', [big]);
    if (against && existsSync(join(against, `${s.name}.png`))) {
      execFileSync('magick', [join(against, `${s.name}.png`), out, '+append', '-resize', `${w * 2}x`, join(OUTD, `${s.name}-vs.png`)]);
    }
    n++;
    writeFileSync(join(OUTD, `${s.name}.json`), JSON.stringify(cost) + '\n');
    let was = '';
    if (against && existsSync(join(against, `${s.name}.json`))) {
      const b = JSON.parse(readFileSync(join(against, `${s.name}.json`), 'utf8'));
      was = ` (before: ${b.triangles} triangles, ${b.calls} calls; ${cost.triangles >= b.triangles ? '+' : ''}${Math.round((cost.triangles / b.triangles - 1) * 100)} %)`;
    }
    console.log(`  ${s.name}: ${cost.triangles} triangles, ${cost.calls} calls${was} (${Math.round((Date.now() - t0) / 1000)} s)`);
    if (P.errors.length) { console.log(`    page errors: ${P.errors.slice(0, 3).join(' | ')}`); P.errors.length = 0; }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`${n}/${SHOTS.length} shots in ${OUTD} (${Math.round((Date.now() - t0) / 1000)} s)`);
process.exitCode = n === SHOTS.length ? 0 : 1;
