#!/usr/bin/env node
// A fingerprint of every island's layout, for proving that a change to how things look moved nothing you play on:
// for each figure's island, its colliders, where loose blocks may lie and where you can stand (a half-metre grid),
// where its blocks lie at the start of a run and its sparks. Two checkouts, two fingerprints: any island whose
// fingerprint differs is listed with what differs. Compare runs over the same islands (where a run's blocks fall
// can depend on the island played before it).
//
//   PLAYWRIGHT_DIR=<folder with node_modules/playwright> node tools/layout-print.mjs [--root=<checkout>] --out=<file.json>
//       [--compare=<other file.json>] [--only=sprout,tulip]
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, posix, resolve } from 'node:path';
import { ROOT, launch, fullSave } from './art/lib.mjs';
import { LEVELS, CHAPTERS } from '../js/levels.js';

const ARGS = process.argv.slice(2);
const opt = k => ARGS.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const SITE = resolve(opt('root') || ROOT);
const OUT = opt('out');
const only = opt('only')?.split(',');
if (!OUT) { console.error('usage: node tools/layout-print.mjs [--root=dir] --out=file.json [--compare=file.json] [--only=a,b]'); process.exit(2); }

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

// unfinished islands: the run's loose blocks lie where they would for a player
const save = fullSave(LEVELS.map(l => l.id), CHAPTERS.map(c => c.id), { undone: LEVELS.map(l => l.id) });
save.unlocked = LEVELS.length;
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 480, height: 270 } });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', e => errors.push(e.message));
await p.addInitScript(([k, s]) => {
  localStorage.setItem(k, s);
  let a = 1234567;
  window.__reseed = () => { a = 1234567; };
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}, ['voxlink.v2', JSON.stringify(save)]);
await p.clock.install({ time: new Date('2026-10-26T10:00:00') });
await p.goto(url);
const until = async (fn, arg, limit = 90000) => {
  for (let t = 0; t < limit; t += 100) {
    if (await p.evaluate(fn, arg).catch(() => false)) return;
    await p.clock.runFor(100);
    await new Promise(r => setTimeout(r, 10));
  }
  throw new Error(`timed out waiting for ${fn}`);
};
await until(() => window.__voxlink?.ctx.app === 'title');
await p.evaluate(() => { const r = window.__voxlink.ctx.renderer; r.adapt = () => {}; r.scale = 0.25; r.setSize(r.w, r.h); });

const prints = {};
const t0 = Date.now();
for (const [i, l] of LEVELS.entries()) {
  if (only && !only.includes(l.id)) continue;
  // Math.random afresh for each island: where its loose blocks fall doesn't depend on the islands before it
  await p.evaluate(i => { window.__reseed(); window.__voxlink.startLevel(i, false, 'island'); }, i);
  await until(id => window.__voxlink.ctx.app === 'playing' && window.__voxlink.game.level.id === id && window.__voxlink.game.mode === 'play', l.id);
  prints[l.id] = await p.evaluate(() => {
    const g = window.__voxlink.game, w = g.world, r3 = v => Math.round(v * 1000) / 1000;
    // a short stable hash of a string
    const hash = s => { let h = 2166136261; for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
    const cols = w.colliders.map(b => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map(r3).join(',')).sort();
    const R = Math.ceil(g.footR ? Math.max(g.footR + 30, 40) : 40);
    let free = '', floor = '';
    for (let x = -R; x <= R; x += 0.5) for (let z = -R; z <= R; z += 0.5) {
      free += w.isFreeGround(x, z, 0) ? '1' : '0';
      const f = w.floorAt(x, z); floor += f === null ? 'n' : Math.round(f * 100); floor += ';';
    }
    const blocks = g.voxels.filter(v => v.state !== 'placed').map(v => [v.rest.pos.x, v.rest.pos.y, v.rest.pos.z].map(r3).join(',')).join('|');
    const sparks = (g.sparks?.spots || []).map(s => [s.pos?.x ?? s.x, s.pos?.y ?? s.y, s.pos?.z ?? s.z].map(v => r3(v ?? 0)).join(',')).join('|');
    return { colliders: `${cols.length}:${hash(cols.join('|'))}`, free: hash(free), freeN: (free.match(/1/g) || []).length, floor: hash(floor), blocks: hash(blocks), sparks: hash(sparks) };
  });
  process.stdout.write(`  ${l.id} `);
}
await browser.close();
server.close();
writeFileSync(OUT, JSON.stringify(prints, null, 1) + '\n');
console.log(`\n${Object.keys(prints).length} islands in ${Math.round((Date.now() - t0) / 1000)} s → ${OUT}${errors.length ? `\npage errors: ${errors.slice(0, 3).join(' | ')}` : ''}`);
const other = opt('compare');
if (other) {
  const b = JSON.parse(readFileSync(other, 'utf8'));
  const diff = [];
  for (const [id, a] of Object.entries(prints)) {
    if (!b[id]) continue;
    const keys = Object.keys(a).filter(k => a[k] !== b[id][k]);
    if (keys.length) diff.push(`${id}: ${keys.map(k => `${k} ${b[id][k]} → ${a[k]}`).join(', ')}`);
  }
  console.log(diff.length ? `DIFFERENT on ${diff.length} islands:\n  ${diff.join('\n  ')}` : `same layout on all ${Object.keys(prints).length} islands`);
  process.exitCode = diff.length || errors.length ? 1 : 0;
} else process.exitCode = errors.length ? 1 : 0;
