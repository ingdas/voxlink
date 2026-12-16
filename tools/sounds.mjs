#!/usr/bin/env node
// Offline recordings of the game's sounds, for judging a change to how something sounds: the same clips rendered from
// two checkouts (before and after) line up sample for sample, because js/audio.js plays into an OfflineAudioContext
// whose clock is ours and Math.random is seeded.
//
//   PLAYWRIGHT_DIR=<folder with node_modules/playwright> node tools/sounds.mjs <clips.json> [--root=<checkout>]
//       [--out=<dir>] [--only=a,b] [--compare=<before dir>]
//
// --root: the checkout whose js/audio.js is played (default: this one; a `git archive` of HEAD gives the "before").
// --out: where <name>.wav, <name>.m4a (to listen to), <name>.png (a spectrogram) and <name>.json go (default ./sounds):
//        peak and loudness, audio nodes made, and how fast it rendered (a rough measure of what it costs to play).
// --compare: also prints, per clip, the change from that folder's <name>.json, and whether the samples are identical.
//
// clips.json is a list of clips:
//   { "name": "link-chain",          file name
//     "world": "meadow",              the world it plays in (setWorld: its footsteps, echo, ambience and music)
//     "dur": 4,                       seconds recorded
//     "events": [[0, "link", 0.2], [0.5, "link", 0.4, 1]],
//                                     [seconds, method of Audio, ...arguments]: called at that moment
//     "eval": [[1, "a => a.setMusic(0.2)"]],
//                                     [seconds, js source of a function of the Audio]: for anything else
//     "music": false,                 the music and ambient events play (updateMusic every 0.1 s, as the game's frames
//                                     call it, about); default false: only the events
//     "bed": false,                   the ambient bed (a looped noise layer per world) is heard; default: as "music"
//     "sfx": 0.8, "musicVol": 0.5,    the player's two volumes (the game's defaults)
//     "seed": 1                       the seed for Math.random
//   }
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, posix, resolve } from 'node:path';
import { ROOT, launch } from './art/lib.mjs';

const ARGS = process.argv.slice(2);
const opt = k => ARGS.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const file = ARGS.find(a => !a.startsWith('--'));
if (!file) { console.error('usage: node tools/sounds.mjs <clips.json> [--root=dir] [--out=dir] [--only=a,b] [--compare=dir]'); process.exit(2); }
const SITE = resolve(opt('root') || ROOT);
const OUTD = resolve(opt('out') || 'sounds');
const only = opt('only')?.split(',');
const against = opt('compare') && resolve(opt('compare'));
const CLIPS = JSON.parse(readFileSync(file, 'utf8')).filter(c => !only || only.includes(c.name));
mkdirSync(OUTD, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const path = posix.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path === '/' || path === '/blank.html') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!DOCTYPE html><title>sounds</title>'); return; }
  try {
    const body = await readFile(join(SITE, path));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await launch();
const page = await browser.newPage();
page.on('pageerror', e => console.error('  page error:', e.message));


const SR = 48000;
let failed = 0;
for (const clip of CLIPS) {
  await page.goto(url); // a fresh page each clip: the audio modules may keep state (the chord it is on, caches)
  const res = await page.evaluate(async ({ clip, SR }) => {
    let s = (clip.seed ?? 1) >>> 0;
    Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const { Audio } = await import('/js/audio.js');
    const dur = clip.dur ?? 3;
    const ctx = new OfflineAudioContext({ numberOfChannels: 2, length: Math.ceil(dur * SR), sampleRate: SR });
    Object.defineProperty(ctx, 'state', { get: () => 'running' }); // the game drops sounds while its context is not running
    const resume = ctx.resume.bind(ctx), pause = ctx.suspend.bind(ctx);
    ctx.resume = async () => {}; ctx.suspend = async () => {}; // the game's own suspend/resume: no say over our render
    const made = {};
    for (const k of Object.getOwnPropertyNames(BaseAudioContext.prototype)) {
      if (!k.startsWith('create') || typeof ctx[k] !== 'function') continue;
      const f = ctx[k].bind(ctx);
      ctx[k] = (...a) => { made[k] = (made[k] || 0) + 1; return f(...a); };
    }
    const AC = function () { return ctx; };
    window.AudioContext = AC; window.webkitAudioContext = AC;
    const realTimeout = window.setTimeout;
    window.setTimeout = (fn, ms, ...a) => realTimeout(fn, 0, ...a); // the game's clean-ups after a world change: run them at once
    const a = new Audio();
    a.setSfx(clip.sfx ?? 0.8);
    a.setMusic(clip.musicVol ?? 0.5);
    const music = !!clip.music, bed = clip.bed ?? music;
    if (clip.world) a.world = clip.world;
    a.unlock();
    a.setWorld?.(clip.world || a.world);
    if (!bed && a.ambNodes?.out) a.ambNodes.out.gain.cancelScheduledValues(0), a.ambNodes.out.gain.value = 0;
    const errs = [];
    const run = (fn, what) => { try { fn(); } catch (e) { errs.push(`${what}: ${e.message}`); } };
    const calls = [...(clip.events || []).map(([t, m, ...args]) => [t, () => {
      if (typeof a[m] !== 'function') throw new Error(`no method ${m}`);
      a[m](...args);
    }, m]), ...(clip.eval || []).map(([t, src]) => [t, () => (0, eval)(src)(a), 'eval'])];
    // moments at which to stop the render and call into the game: the events, and every 0.1 s for the music
    const Q = 128 / SR;
    const at = new Map();
    const add = (t, fn) => { const k = Math.round(t / Q); if (k * Q >= dur) return; (at.get(k) || at.set(k, []).get(k)).push(fn); };
    for (const [t, fn, what] of calls) add(t, () => run(fn, what));
    if (music) for (let t = 0; t < dur; t += 0.1) add(t, () => run(() => a.updateMusic(), 'updateMusic'));
    const nodesBefore = Object.values(made).reduce((x, y) => x + y, 0);
    for (const [k, fns] of [...at].sort((x, y) => x[0] - y[0])) {
      if (k === 0) { fns.forEach(f => f()); continue; }
      pause(k * Q).then(() => { fns.forEach(f => f()); resume(); });
    }
    const t0 = performance.now();
    const buf = await ctx.startRendering();
    const ms = performance.now() - t0;
    window.setTimeout = realTimeout;
    // 16-bit stereo WAV
    const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length;
    let peak = 0, sum = 0;
    for (let i = 0; i < n; i++) { const x = Math.abs(L[i]), y = Math.abs(R[i]); peak = Math.max(peak, x, y); sum += L[i] * L[i] + R[i] * R[i]; }
    // loudness while it is sounding: the RMS over the 50 ms windows above -60 dB
    const W = Math.round(0.05 * SR), wins = [];
    for (let i = 0; i + W <= n; i += W) { let q = 0; for (let j = i; j < i + W; j++) q += L[j] * L[j] + R[j] * R[j]; wins.push(Math.sqrt(q / (2 * W))); }
    const loud = wins.filter(w => w > 0.001);
    const active = loud.length ? Math.sqrt(loud.reduce((x, w) => x + w * w, 0) / loud.length) : 0;
    let side = 0; for (let i = 0; i < n; i++) side += (L[i] - R[i]) ** 2;
    const bytes = new Uint8Array(44 + n * 4), dv = new DataView(bytes.buffer);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i); };
    str(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, SR, true);
    dv.setUint32(28, SR * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 4, true);
    for (let i = 0, o = 44; i < n; i++, o += 4) {
      dv.setInt16(o, Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), true);
      dv.setInt16(o + 2, Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), true);
    }
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const db = v => v > 0 ? Math.round(200 * Math.log10(v)) / 10 : -Infinity;
    const total = Object.values(made).reduce((x, y) => x + y, 0);
    return {
      wav: btoa(bin),
      stats: {
        peakDb: db(peak), rmsDb: db(Math.sqrt(sum / (2 * n))), activeRmsDb: db(active), soundingS: Math.round(loud.length * 0.05 * 10) / 10,
        stereo: sum ? Math.round(100 * side / (2 * sum)) / 100 : 0,
        nodes: total - nodesBefore, setupNodes: nodesBefore, made,
        renderMs: Math.round(ms), speed: Math.round(dur * 1000 / Math.max(1, ms)),
      },
      errs,
    };
  }, { clip, SR });
  const base = join(OUTD, clip.name);
  writeFileSync(`${base}.wav`, Buffer.from(res.wav, 'base64'));
  writeFileSync(`${base}.json`, JSON.stringify({ name: clip.name, ...res.stats }, null, 1));
  const ff = (...a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);
  ff('-i', `${base}.wav`, '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', `${base}.m4a`);
  ff('-i', `${base}.wav`, '-lavfi', 'showspectrumpic=s=960x300:legend=0:fscale=log:scale=log:color=magma:start=40:stop=16000:drange=75', `${base}.png`);
  const s = res.stats;
  let line = `${clip.name}: peak ${s.peakDb} dB, loudness ${s.activeRmsDb} dB over ${s.soundingS} s, ${s.nodes} nodes, ${s.speed}× real time`;
  if (s.stereo) line += `, stereo ${s.stereo}`;
  if (against) {
    const pj = join(against, `${clip.name}.json`), pw = join(against, `${clip.name}.wav`);
    if (existsSync(pj)) {
      const p = JSON.parse(readFileSync(pj, 'utf8'));
      // the same sound: every sample within 2 steps of 16 bits (the compressor's float sums can wobble by one)
      let off = Infinity;
      if (existsSync(pw)) {
        const x = readFileSync(pw), y = readFileSync(`${base}.wav`);
        if (x.length === y.length) { off = 0; for (let i = 44; i < x.length; i += 2) off = Math.max(off, Math.abs(x.readInt16LE(i) - y.readInt16LE(i))); }
      }
      line += off <= 2 ? `  [same sound${off ? `, within ${off} of 32768` : ', identical samples'}]` : `  [was peak ${p.peakDb} dB, loudness ${p.activeRmsDb} dB, ${p.nodes} nodes, ${p.speed}×]`;
    } else line += '  [new]';
  }
  console.log(line);
  for (const e of res.errs) { console.error(`  error: ${e}`); failed++; }
  if (s.peakDb > -0.1) console.error(`  warning: ${clip.name} clips (peak ${s.peakDb} dB)`);
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
