// The sound effects: short synthesised one-shots, called by the game as audio.<name>(…). The methods are copied
// onto Audio (js/audio.js), so `this` is the game's Audio: this.tone, this.noise, this.midi, this.sfx, this.surface.
import { PENTA, MUSIC } from './audio-music.js';

// small per-play variation, so sounds heard often never repeat exactly: a factor within ±p, a level within ±dB
const jit = p => 1 + (Math.random() * 2 - 1) * p;
const lvl = dB => Math.pow(10, (Math.random() * 2 - 1) * dB / 20);

// The effects' own building blocks, like the core's tone() and noise() but rising linearly from silence over the
// attack (an exponential rise from near silence ends in a sharp corner, which splatters a faint click across the
// spectrum) and with a pitch or filter glide that can be shorter than the sound. Each ends in the core's send(): to
// `out` if given (a bus shared by a sound's voices, see bus), else to the effects with its own pan, echo (wet) and
// reverb (verb). Silent while there is no running context.
function finish(a, g, { out, pan, wet, verb }) {
  if (out) g.connect(out); else a.send(g, { pan, wet, verb, lifted: true });
}
function osc(a, { f, f2 = 0, glide = 0, type = 'sine', t = 0, dur = 0.2, vol = 0.1, attack = 0.004, out = null, pan = 0, wet = 0, verb = 0 }) {
  const c = a.ctx; if (!c || c.state !== 'running') return;
  const t0 = c.currentTime + t;
  const o = c.createOscillator(), g = c.createGain();
  if (!out) vol *= a.panLift(pan);
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + (glide || dur));
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  finish(a, g, { out, pan, wet, verb });
  o.start(t0); o.stop(t0 + dur + 0.02);
}
function hiss(a, { t = 0, dur = 0.08, vol = 0.05, freq = 1200, f2 = 0, glide = 0, q = 1, type = 'bandpass', attack = 0.004, out = null, pan = 0, wet = 0, verb = 0 }) {
  const c = a.ctx; if (!c || c.state !== 'running') return;
  const t0 = c.currentTime + t;
  const s = c.createBufferSource(); s.buffer = a.noiseBuf;
  const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(freq, t0);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + (glide || dur));
  const g = c.createGain();
  if (!out) vol *= a.panLift(pan);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(fl).connect(g);
  finish(a, g, { out, pan, wet, verb });
  s.start(t0, Math.random() * 0.3); s.stop(t0 + dur + 0.02);
}
// A struck tone: a sine whose pitch is wobbled by another sine `ratio` times as fast, the wobble (its depth, `index`)
// dying away within `idur`, so the note starts bright with overtones and mellows to a pure tone: a pluck or a bell.
function fm(a, { f, f2 = 0, glide = 0, ratio = 3, index = 1, idur = 0.15, t = 0, dur = 0.5, vol = 0.1, attack = 0.004, out = null, pan = 0, wet = 0, verb = 0 }) {
  const c = a.ctx; if (!c || c.state !== 'running') return;
  const t0 = c.currentTime + t, dev = index * f * ratio;
  const o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), g = c.createGain();
  if (!out) vol *= a.panLift(pan);
  o.frequency.setValueAtTime(f, t0); m.frequency.setValueAtTime(f * ratio, t0);
  if (f2) { o.frequency.exponentialRampToValueAtTime(f2, t0 + (glide || dur)); m.frequency.exponentialRampToValueAtTime(f2 * ratio, t0 + (glide || dur)); }
  mg.gain.setValueAtTime(dev, t0);
  mg.gain.exponentialRampToValueAtTime(dev * 0.001, t0 + idur);
  m.connect(mg).connect(o.frequency);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  finish(a, g, { out, pan, wet, verb });
  m.start(t0); o.start(t0); m.stop(t0 + Math.min(idur, dur) + 0.02); o.stop(t0 + dur + 0.02);
}
// A breath of wind: noise through a resonant lowpass (or a band) that swells to its loudest at `peak` (a fraction of
// the length) and then dies away slowly, its cutoff rising from f0 to `top` as it swells and sinking to `end` as it
// fades, so the air opens up and closes again. A lowpass leaves no hiss above it.
function blow(a, { t = 0, dur = 2, peak = 0.35, vol = 0.05, f0 = 300, top = 800, end = 400, q = 1.5, type = 'lowpass', out = null, pan = 0, wet = 0, verb = 0 }) {
  const c = a.ctx; if (!c || c.state !== 'running') return;
  const t0 = c.currentTime + t, N = 64, gc = new Float32Array(N), fc = new Float32Array(N);
  if (!out) vol *= a.panLift(pan);
  for (let i = 0; i < N; i++) {
    const x = i / (N - 1), rise = x < peak, u = rise ? x / peak : (1 - x) / (1 - peak), s = u * u * (3 - 2 * u);
    gc[i] = vol * (rise ? s : Math.pow(u, 1.6));
    fc[i] = rise ? f0 * Math.pow(top / f0, s) : end * Math.pow(top / end, s);
  }
  const s = c.createBufferSource(); s.buffer = a.noiseBuf; s.loop = true;
  const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q;
  fl.frequency.setValueCurveAtTime(fc, t0, dur);
  const g = c.createGain(); g.gain.value = 0; g.gain.setValueCurveAtTime(gc, t0, dur); // (no other event at t0: some browsers refuse one)
  s.connect(fl).connect(g);
  finish(a, g, { out, pan, wet, verb });
  s.start(t0, Math.random() * 2); s.stop(t0 + dur + 0.02);
}
// a bus whose pan travels from `from` (through `via`, halfway) to `to` over dur: wind passing by, or swirling round you
function drift(a, { t = 0, dur = 2, from = 0, via = null, to = 0, wet = 0, verb = 0 }) {
  const c = a.ctx; if (!c || c.state !== 'running') return null;
  const g = c.createGain();
  if (!c.createStereoPanner) { a.send(g, { wet, verb }); return g; }
  const p = c.createStereoPanner(), t0 = c.currentTime + t;
  g.gain.value = Math.SQRT2;
  p.pan.setValueAtTime(from, t0);
  if (via !== null) p.pan.linearRampToValueAtTime(via, t0 + dur / 2);
  p.pan.linearRampToValueAtTime(to, t0 + dur);
  g.connect(p);
  a.send(p, { wet, verb });
  return g;
}
// One voice playing a quick run of notes ([t, f, vol] each, t rising): an FM pluck (see fm) whose pitch steps and whose
// level and brightness are struck again at every note, each note fading to a quarter by the next so they join without
// a click; the last one dies away over `tail`. Four nodes for the whole run, where a voice per note would take
// four each.
function run(a, notes, { ratio = 2, index = 1, idur = 0.05, attack = 0.004, tail = 0.6, out = null, pan = 0, wet = 0, verb = 0 }) {
  const c = a.ctx; if (!c || c.state !== 'running' || !notes.length) return;
  const now = c.currentTime, o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), g = c.createGain();
  const k = out ? 1 : a.panLift(pan);
  g.gain.setValueAtTime(0, now + notes[0][0]);
  notes.forEach(([t, f, vol], i) => {
    const t0 = now + t, next = notes[i + 1] ? now + notes[i + 1][0] : t0 + tail, dev = index * f * ratio;
    o.frequency.setValueAtTime(f, t0); m.frequency.setValueAtTime(f * ratio, t0);
    mg.gain.setValueAtTime(dev, t0); mg.gain.exponentialRampToValueAtTime(dev * 0.01, t0 + Math.min(idur, next - t0 - 0.002));
    g.gain.linearRampToValueAtTime(vol * k, t0 + attack);
    g.gain.exponentialRampToValueAtTime(notes[i + 1] ? vol * k * 0.25 : 0.0001, next);
  });
  m.connect(mg).connect(o.frequency); o.connect(g);
  finish(a, g, { out, pan, wet, verb });
  const end = now + notes[notes.length - 1][0] + tail + 0.02;
  m.start(now + notes[0][0]); o.start(now + notes[0][0]); m.stop(end); o.stop(end);
}
// the chord the music is playing at time T (the context's clock), or null when it is silent: its bars are scheduled
// one ahead, the last from nextNote - 8 beats to nextNote with chordIdx - 1
function musicChord(a, T) {
  const P = MUSIC[a.world];
  if (!P || !(a.musicVol > 0) || !(a.chordIdx > 0) || typeof a.nextNote !== 'number') return null;
  const bar = P.beat * 8, n = P.chords.length, i = a.chordIdx - 1 + Math.floor((T - (a.nextNote - bar)) / bar);
  return P.chords[((i % n) + n) % n];
}
// Where a phrase that ends on a chord lands, at time T (the context's clock): the chord (its pitch classes) the music
// plays then, or over a minor one its relative major, a minor third up (Am → C: the two share two notes, so it sits
// over the music as a seventh chord, without a clash, and stays bright), else the key's own; the top note, the
// chord's note nearest the key's root around C6 (one of the scale's if it can be); and the scale's notes around it.
function landing(a, T) {
  const deg = linkScale(a.world), r = rootOf(deg);
  let ch = (musicChord(a, T) || [deg(r), deg(r + 2), deg(r + 3)]).slice(0, 3).map(n => n % 12);
  if ((ch[1] - ch[0] + 12) % 12 === 3 && (ch[2] - ch[0] + 12) % 12 === 7) ch = [3, 7, 10].map(i => (ch[0] + i) % 12);
  const pent = [];
  for (let i = r - 10; i < r + 17; i++) pent.push(deg(i));
  const home = deg(r + 5) + 12 * Math.round((84 - deg(r + 5)) / 12), near = []; // (C6 or within a fifth of it)
  for (let n = home - 6; n <= home + 6; n++) if (ch.includes(n % 12)) near.push(n);
  near.sort((x, y) => (pent.includes(y) - pent.includes(x)) || Math.abs(x - home) - Math.abs(y - home));
  return { ch, top: near[0] ?? home, pent };
}
// pitch class p in the octave from MIDI note `from` up
const place = (p, base) => base + ((p - base) % 12 + 12) % 12;
// one bus for a sound's voices, so they share one pan and one set of sends (a node or three, not that per voice)
function bus(a, { pan = 0, wet = 0, verb = 0 } = {}) {
  const c = a.ctx; if (!c || c.state !== 'running') return null;
  const g = c.createGain(); g.gain.value = a.panLift(pan);
  a.send(g, { pan, wet, verb, lifted: true });
  return g;
}

// how much of the effects is heard in the world's room (the shared reverb) and in its echo
const LINK_WET = 0.1, LINK_VERB = 0.22, BLOCK_VERB = 0.08;

// The links play the major pentatonic that sits best over the world's chords (the one with the fewest of its notes a
// semitone from a chord note), from the note of it nearest G4 among its root, third and fifth. degree(i) is the MIDI
// note i steps up from there.
const SCALES = {};
function linkScale(world) {
  if (SCALES[world]) return SCALES[world];
  const chords = (MUSIC[world] || MUSIC.meadow).chords;
  let best = null;
  for (let r = 0; r < 12; r++) {
    const set = PENTA.map(p => (r + p) % 12);
    let score = r === chords[0][0] % 12 ? -0.5 : 0;
    for (const ch of chords) for (const n of ch) {
      if (set.includes(n % 12)) score--;
      for (const p of set) { const d = (p - n % 12 + 12) % 12; if (d === 1 || d === 11) score += 10; }
    }
    if (!best || score < best.score) best = { r, score };
  }
  const deg = i => 60 + best.r + 12 * Math.floor(i / 5) + PENTA[((i % 5) + 5) % 5];
  let start = 0;
  for (let i = -5; i < 10; i++) if ([0, 2, 3].includes(((i % 5) + 5) % 5) && Math.abs(deg(i) - 67) < Math.abs(deg(start) - 67)) start = i;
  return (SCALES[world] = i => deg(start + i));
}
// where the scale's root is: the step i (0…4) from which it rises two whole tones (only the root of a major pentatonic
// does), so deg(rootOf(deg) + 2) is the major third, + 3 the fifth, + 5 the octave
const rootOf = deg => [0, 1, 2, 3, 4].find(i => deg(i + 1) - deg(i) === 2 && deg(i + 2) - deg(i + 1) === 2) ?? 0;

// Footsteps. Each surface is a texture (white noise, or crackle: sparse grains of all sizes, for crunch and grit) through
// a filter whose cutoff falls a little, with a heel and then a toe (two rises in one envelope), and a tone under it:
// the soft thump of a heel on soft ground, a knock on hard ground, a droplet in water, a glassy ring on crystal.
// Levels are set so every surface is about as loud to the ear, grass a little softer; foot plays them 2.5 times over
// (and the jump's breath is as much louder), so a step reads clearly over each world's music and ambience.
const CRACKLE = new WeakMap();
function crackle(a) {
  let b = CRACKLE.get(a.ctx); if (b) return b;
  const sr = a.ctx.sampleRate, n = Math.round(1.5 * sr);
  b = a.ctx.createBuffer(1, n, sr);
  const d = b.getChannelData(0);
  // a fixed sequence of its own (the game's Math.random is not drawn on): grains bunch up and thin out like real crunch
  let s = 0x2545f491, y = 0, dens = 0.05, e = 0;
  const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  for (let i = 0; i < n; i++) {
    if (i % 480 === 0) dens = Math.min(0.1, Math.max(0.015, dens * (0.75 + rnd() * 0.5)));
    const x = rnd() < dens ? (rnd() < 0.5 ? -1 : 1) * Math.pow(rnd(), 3) : 0;
    y = x + 0.5 * y; d[i] = y; e += y * y;
  }
  const k = 0.45 / Math.sqrt(e / n);
  for (let i = 0; i < n; i++) d[i] *= k;
  CRACKLE.set(a.ctx, b);
  return b;
}
const FOOT = {
  grass: { tex: { crk: 1, f: 1700, fall: 0.7, q: 0.6, attack: 0.008, dur: 0.085, toe: 0.55, gap: 0.035, vol: 0.036 },
    body: { f: 140, f2: 100, glide: 0.04, dur: 0.06, vol: 0.028 } },
  snow: { tex: { crk: 1, f: 2200, fall: 0.7, q: 0.9, attack: 0.012, dur: 0.13, toe: 0.8, gap: 0.05, vol: 0.041 },
    body: { f: 130, f2: 95, glide: 0.05, dur: 0.07, vol: 0.02 } },
  sand: { tex: { type: 'lowpass', f: 1600, fall: 0.45, q: 0.5, attack: 0.018, dur: 0.11, toe: 0.5, gap: 0.045, vol: 0.05 },
    body: { f: 130, f2: 95, glide: 0.05, dur: 0.06, vol: 0.025 } },
  ice: { hard: 1, tex: { crk: 1, f: 3000, fall: 0.8, q: 1.4, attack: 0.003, dur: 0.03, vol: 0.033 },
    body: { f: 1050, f2: 880, glide: 0.015, dur: 0.04, vol: 0.019 } },
  water: { tex: { f: 700, fall: 2, q: 0.8, attack: 0.02, dur: 0.18, toe: 0.7, gap: 0.06, vol: 0.064 },
    body: { f: 1300, f2: 2100, glide: 0.04, t: 0.07, dur: 0.05, vol: 0.011 } },
  wood: { hard: 1, tex: { f: 1200, fall: 0.8, q: 1.2, attack: 0.004, dur: 0.05, toe: 0.4, gap: 0.03, vol: 0.035 },
    body: { type: 'triangle', f: 230, f2: 190, glide: 0.03, dur: 0.08, vol: 0.053 } },
  stone: { hard: 1, tex: { crk: 1, f: 2400, fall: 0.8, q: 1, attack: 0.004, dur: 0.05, toe: 0.45, gap: 0.03, vol: 0.025 },
    body: { f: 320, f2: 260, glide: 0.02, dur: 0.04, vol: 0.02 } },
  crystal: { hard: 1, tex: { crk: 1, f: 3000, fall: 0.85, q: 1.5, attack: 0.003, dur: 0.035, vol: 0.04 },
    body: { ring: 1, dur: 0.3, vol: 0.012 } },
};
// one footfall on a surface: land makes it a landing, both feet in one hit, heavier the harder you land (h 0…1: louder,
// longer, darker, a bigger thump); push makes it the push-off of a jump (a light toe only); pan by a hair
function foot(a, kind, { land = false, h = 0, push = false, pan = 0 } = {}) {
  const c = a.ctx; if (!c || c.state !== 'running') return;
  const F = FOOT[kind] || FOOT.grass, T = F.tex, B = F.body;
  const j = jit(0.08), g = 2.5 * lvl(1.5) * (push ? 0.8 : land ? 1.2 + h : 1), t0 = c.currentTime;
  const dur = T.dur * jit(0.12) * (1 + 0.5 * h), f = T.f * j * (1 - 0.2 * h);
  const s = c.createBufferSource(); s.buffer = T.crk ? crackle(a) : a.noiseBuf;
  const fl = c.createBiquadFilter(); fl.type = T.type || 'bandpass'; fl.Q.value = T.q;
  fl.frequency.setValueAtTime(f, t0);
  fl.frequency.exponentialRampToValueAtTime(f * T.fall, t0 + dur);
  const gn = c.createGain(), v = T.vol * g * a.panLift(pan), toe = !land && T.toe;
  gn.gain.setValueAtTime(0, t0);
  if (push) gn.gain.linearRampToValueAtTime(v, t0 + 0.012);
  else {
    gn.gain.linearRampToValueAtTime(v, t0 + T.attack * (1 + h));
    if (toe) {
      const gap = Math.min(T.gap * jit(0.25), dur - 0.03); // the toe always lands well before the step dies away
      gn.gain.exponentialRampToValueAtTime(v * 0.25, t0 + gap);
      gn.gain.linearRampToValueAtTime(v * toe * jit(0.25), t0 + gap + 0.012);
    }
  }
  gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(fl).connect(gn);
  a.send(gn, { pan, lifted: true });
  s.start(t0, Math.random() * 1.2); s.stop(t0 + dur + 0.02);
  if (push) return;
  if (B.ring) {
    const deg = linkScale(a.world);
    osc(a, { f: a.midi(deg(9 + Math.floor(Math.random() * 4))), dur: B.dur, vol: B.vol * g, attack: 0.004 });
  } else {
    osc(a, { type: B.type || 'sine', f: B.f * j, f2: B.f2 * j * (1 - 0.1 * h), glide: B.glide, t: B.t || 0, dur: B.dur * (1 + 0.6 * h), vol: B.vol * g * (land ? 1 + (F.hard ? 0.3 : 1.5) * h : 1), attack: 0.004 });
  }
}

export class Sfx {
  // a button: a soft rounded "tok", like pressing a wooden button, a little higher and lighter than a block's knock
  click() {
    const p = jit(0.02), g = lvl(1), f = 760 * p;
    osc(this, { f: f * 1.18, f2: f, glide: 0.02, dur: 0.07, vol: 0.085 * g, attack: 0.003 });
    osc(this, { f: f * 2.4, f2: f * 2.3, dur: 0.025, vol: 0.018 * g, attack: 0.002 });
  }
  // a block in reach under your eye (or a carried block picked out): a tiny light "tik", as if tapped with a fingernail
  hover() {
    const p = jit(0.04), f = 1500 * p;
    osc(this, { f: f * 1.1, f2: f, glide: 0.01, dur: 0.035, vol: 0.034 * lvl(1), attack: 0.002 });
  }
  // The blocks are wooden toys. A knock is a sine that drops a little in pitch as it dies away fast, a fainter
  // overtone at an inharmonic ratio (the way a wooden bar rings, not a string) and a soft tap of filtered noise. The
  // main knock of each (and the toss's air) is heard faintly in the room too.
  // grabbing a block: a low knock and a higher one a fifth above as it lifts off ("tok-tik")
  pickup() {
    const p = jit(0.03), g = lvl(1), f = 540 * p;
    hiss(this, { dur: 0.03, vol: 0.05 * g, freq: 1500 * p, q: 1.4, attack: 0.002 });
    osc(this, { f: f * 1.12, f2: f, glide: 0.03, dur: 0.075, vol: 0.14 * g, attack: 0.003, verb: BLOCK_VERB });
    osc(this, { f: f * 2.63, f2: f * 2.55, dur: 0.035, vol: 0.03 * g, attack: 0.003 });
    osc(this, { f: f * 1.5 * 1.06, f2: f * 1.5, glide: 0.03, t: 0.05, dur: 0.09, vol: 0.11 * g, attack: 0.003 });
    osc(this, { f: f * 1.5 * 2.6, t: 0.05, dur: 0.03, vol: 0.02 * g, attack: 0.003 });
  }
  // letting go of it: a breath of air as it is tossed over a soft falling "fwoop" (the knock comes when it lands: thud)
  drop() {
    const p = jit(0.03), g = lvl(1);
    hiss(this, { dur: 0.17, vol: 0.05 * g, freq: 1500 * p, f2: 450, q: 1.1, attack: 0.03, verb: BLOCK_VERB });
    osc(this, { f: 480 * p, f2: 280 * p, dur: 0.14, vol: 0.1 * g, attack: 0.012 });
  }
  // a block landing: a soft thump of the ground under a wooden knock, and on firm ground a little bounce after it;
  // on snow and sand the knock is muffled and there is no bounce
  thud() {
    const p = jit(0.04), g = lvl(1), f = 430 * p;
    const soft = this.surface === 'snow' || this.surface === 'sand';
    osc(this, { f: 200 * p, f2: 90, glide: 0.07, dur: 0.13, vol: 0.2 * g, attack: 0.003 });
    osc(this, { f: f * 1.1, f2: f, glide: 0.03, dur: 0.085, vol: (soft ? 0.07 : 0.12) * g, attack: 0.003, verb: BLOCK_VERB });
    osc(this, { f: f * 2.71, f2: f * 2.62, dur: 0.04, vol: (soft ? 0.012 : 0.03) * g, attack: 0.003 });
    hiss(this, { dur: 0.05, vol: 0.07 * g, freq: soft ? 600 : 1000, q: 0.8, attack: 0.002 });
    if (!soft) {
      const b = 0.065 + Math.random() * 0.03;
      osc(this, { f: f * 1.06 * 1.1, f2: f * 1.06, glide: 0.02, t: b, dur: 0.05, vol: 0.04 * g, attack: 0.003 });
    }
  }
  // A link: the block seats with a soft tap and a small thump, and a struck note rings, bright at first and mellowing
  // (an FM pluck), with a softer second note a third to a fifth above it in the same scale; both ring into the room
  // and echo a little, so their tail blooms a little in the big rooms (frost, starfall, the moon). The
  // note climbs the world's pentatonic as the figure fills (ten steps over the figure, from about G4), a chain climbs
  // further, and links coming quick on each other (a chain flying in) always step up from the one before. High notes
  // are played softer and less bright, so the top of a long chain sparkles without piercing; a chain's notes step from
  // one side to the other. On the first figure a bell an octave up rings out as the numbers merge.
  link(progress, chain = 0, big = false) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const deg = linkScale(this.world), now = c.currentTime;
    let i = Math.floor(Math.min(1, Math.max(0, progress)) * 9.99) + chain;
    const run = now - (this.sfxLinkT ?? -9) < 0.6;
    if (run) i = Math.max(i, this.sfxLinkI + 1);
    i = Math.min(i, 12);
    this.sfxLinkT = now; this.sfxLinkI = i;
    const f = this.midi(deg(i)), g = lvl(1);
    const soft = x => Math.min(1, Math.pow(520 / x, 0.25)), bright = Math.min(1, Math.pow(600 / f, 0.8));
    hiss(this, { dur: 0.025, vol: 0.04 * g, freq: 1700 * jit(0.06), q: 1.5, attack: 0.002 });
    osc(this, { f: 170 * jit(0.03), f2: 110, glide: 0.05, dur: 0.09, vol: 0.12 * g, attack: 0.003 });
    const out = bus(this, { pan: run ? (i % 2 ? 0.2 : -0.2) : 0, wet: LINK_WET, verb: LINK_VERB });
    fm(this, { f, ratio: 3, index: 1.1 * bright * jit(0.1), idur: 0.16, t: 0.008, dur: 0.6, vol: 0.16 * g * soft(f), out });
    const f2 = this.midi(deg(i + (Math.random() < 0.5 ? 2 : 3)));
    osc(this, { f: f2, t: 0.06, dur: 0.45, vol: 0.065 * g * soft(f2), attack: 0.006, out });
    if (big) fm(this, { f: f * 2, ratio: 3.5, index: 0.8 * bright, idur: 0.35, t: 0.16, dur: 1.5, vol: 0.075 * soft(f * 2), attack: 0.006, out });
  }
  // can't do that: a soft, friendly "uh-uh", two muted notes falling a third in the world's scale (so it never clashes
  // with the music), each sagging a little in pitch as it fades; where it was two square-wave buzzes
  wrong() {
    const deg = linkScale(this.world), g = lvl(1);
    const f = this.midi(deg(0)), f2 = this.midi(deg(-1));
    fm(this, { f, f2: f * 0.98, ratio: 1, index: 0.7, idur: 0.07, dur: 0.2, vol: 0.058 * g, attack: 0.006 });
    fm(this, { f: f2, f2: f2 * 0.97, t: 0.13, ratio: 1, index: 0.6, idur: 0.07, dur: 0.26, vol: 0.052 * g, attack: 0.006 });
  }
  // jumping: the push-off from whatever you last stepped on, a soft breath of air rising and under it a faint "hup"
  jump() {
    const g = lvl(1);
    foot(this, this.lastFoot(), { push: true });
    hiss(this, { t: 0.02, dur: 0.16, vol: 0.11 * g, freq: 550, f2: 1500, q: 0.9, attack: 0.04 });
    osc(this, { f: 330 * jit(0.03), f2: 520, glide: 0.09, t: 0.01, dur: 0.12, vol: 0.07 * g, attack: 0.012 });
  }
  // landing from a fall at v m/s (6 and up): both feet on whatever you last stepped on, heavier the harder you land
  land(v) {
    foot(this, this.lastFoot(), { land: true, h: Math.min(1, Math.max(0, (v - 6) / 12)) });
  }
  // the surface of the last step in this world (else the world's own)
  lastFoot() { return this.sfxFootWorld === this.world ? this.sfxFoot : this.surface; }
  // a step on a surface (grass, snow, sand, ice, water, wood, stone, crystal; the world's own by default), each foot a
  // hair to its side
  step(kind = this.surface) {
    this.sfxFoot = kind; this.sfxFootWorld = this.world;
    this.sfxSide = this.sfxSide > 0 ? -1 : 1;
    foot(this, kind, { pan: 0.05 * this.sfxSide });
  }
  // A bounce pad throws you high: the pad's own sound, then the air of the launch rising. The farm's straw mattress on
  // steel springs (and any other pad) gives a soft thump and a springy "boing" that leaps up and wobbles as it settles
  // (a sine whose pitch is shaken by a slower one that dies away); the cove's giant clam a hollow shell "clop" and a
  // watery "bloop"; starfall's glowing pads a soft rising tone and two little bells in the music's key.
  boing() {
    const g = lvl(1), p = jit(0.03), out = bus(this, { verb: 0.12 });
    if (!out) return;
    hiss(this, { t: 0.03, dur: 0.4, vol: 0.05 * g, freq: 450, f2: 1500, q: 0.8, attack: 0.08, out });
    if (this.world === 'cove') {
      osc(this, { f: 620 * p, f2: 470 * p, glide: 0.02, dur: 0.06, vol: 0.095 * g, attack: 0.003, out });
      fm(this, { f: 240 * p, f2: 560 * p, glide: 0.12, ratio: 9 / 240, index: 30 / 9, idur: 0.6, dur: 0.3, vol: 0.12 * g, attack: 0.006, out });
    } else if (this.world === 'starfall') {
      const deg = linkScale(this.world);
      osc(this, { f: 260 * p, f2: 620 * p, glide: 0.3, dur: 0.4, vol: 0.12 * g, attack: 0.02, out });
      osc(this, { f: this.midi(deg(7)), t: 0.12, dur: 0.5, vol: 0.04 * g, attack: 0.004, out });
      osc(this, { f: this.midi(deg(9)), t: 0.2, dur: 0.6, vol: 0.035 * g, attack: 0.004, out });
    } else {
      hiss(this, { dur: 0.07, vol: 0.11 * g, freq: 700, f2: 300, q: 0.7, type: 'lowpass', attack: 0.004, out });
      fm(this, { f: 185 * p, f2: 300 * p, glide: 0.07, ratio: 13 / 185, index: 45 / 13, idur: 1, dur: 0.45, vol: 0.17 * g, attack: 0.006, out });
    }
  }
  // A gust of wind passes you, from one side to the other: air swelling and opening up, with a faint whistle in it,
  // then dying away slowly. soft: the gentle updraft that floats you back after a fall, and three soft notes rising
  // in the music's key.
  whoosh(soft = 0) {
    const g = lvl(1.5), p = jit(0.08);
    if (soft) {
      const deg = linkScale(this.world), out = bus(this, { wet: 0.1, verb: 0.25 });
      if (!out) return;
      blow(this, { dur: 1.7, peak: 0.32, vol: 0.09 * g, f0: 280 * p, top: 950 * p, end: 450 * p, q: 2, out });
      [2, 4, 5].forEach((d, i) => osc(this, { f: this.midi(deg(d)), t: 0.2 + i * 0.13, dur: 0.6, vol: 0.042 * g, attack: 0.012, out }));
      return;
    }
    const dur = 2.6 * jit(0.1), side = Math.random() < 0.5 ? -1 : 1;
    const out = drift(this, { dur, from: 0.45 * side, to: -0.35 * side, verb: 0.08 });
    if (!out) return;
    blow(this, { dur, peak: 0.36, vol: 0.075 * g, f0: 240 * p, top: 720 * p, end: 300 * p, q: 1.6, out });
    blow(this, { t: 0.1, dur: dur - 0.15, peak: 0.4, vol: 0.022 * g, f0: 620 * p, top: 1100 * p, end: 700 * p, q: 6, type: 'bandpass', out });
  }
  // A hint (the beam points at a block or its bubble): a little twinkle that says "look!", a soft note leaping a sixth
  // up to a glassy bell in the music's key, and a flick of air rising as the beam shoots out
  hint() {
    const deg = linkScale(this.world), g = lvl(1), out = bus(this, { wet: 0.08, verb: 0.2 });
    if (!out) return;
    blow(this, { dur: 0.4, peak: 0.35, vol: 0.02 * g, f0: 1100, top: 2400, end: 1800, q: 3, type: 'bandpass', out });
    osc(this, { f: this.midi(deg(5)), dur: 0.25, vol: 0.06 * g, attack: 0.004, out });
    fm(this, { f: this.midi(deg(9)), t: 0.08, ratio: 3.5, index: 0.6, idur: 0.15, dur: 0.65, vol: 0.065 * g, attack: 0.004, out });
  }
  // A fish breaking the water d metres away, or diving back in: a little "plip", the ring of the bubble it leaves
  // rising in pitch as it closes, and a small splash; fainter with distance, the splash duller and more of it in the
  // room the further off it is.
  plop(d = 10) {
    const far = Math.min(1, Math.max(0, d / 30)), v = 1 - far;
    if (v < 0.06) return;
    const g = v * lvl(1.5), p = jit(0.08);
    osc(this, { f: 480 * p, f2: 1100 * p, glide: 0.035, dur: 0.09, vol: 0.052 * g, attack: 0.003 });
    hiss(this, { dur: 0.13, vol: 0.05 * g, freq: 2400 * (1 - 0.5 * far) * p, f2: 800, q: 0.9, attack: 0.004, verb: 0.05 + 0.2 * far });
  }
  // Kubo's lift: he darts under your feet, squashes and springs you on: a soft little "bmf", a cute springy "pwip" and a
  // tiny bell in the music's key
  hop() {
    const g = lvl(1), out = bus(this, { verb: 0.1 });
    if (!out) return;
    hiss(this, { dur: 0.06, vol: 0.09 * g, freq: 600, f2: 280, q: 0.7, type: 'lowpass', attack: 0.004, out });
    osc(this, { f: 390 * jit(0.03), f2: 780, glide: 0.07, t: 0.02, dur: 0.13, vol: 0.105 * g, attack: 0.005, out });
    osc(this, { f: this.midi(linkScale(this.world)(8)), t: 0.07, dur: 0.35, vol: 0.025 * g, attack: 0.004, out });
  }
  // Kubo carries you: a breath of wind as the glide begins, and under it a soft warm fifth fading in and rising a step
  glide() {
    const deg = linkScale(this.world), g = lvl(1), out = bus(this, { verb: 0.15 });
    if (!out) return;
    hiss(this, { dur: 0.8, vol: 0.042 * g, freq: 450, f2: 1000, q: 0.7, attack: 0.18, out });
    osc(this, { f: this.midi(deg(3)), f2: this.midi(deg(4)), glide: 0.5, dur: 0.75, vol: 0.025 * g, attack: 0.12, out });
    osc(this, { f: this.midi(deg(5)), f2: this.midi(deg(6)), glide: 0.5, t: 0.05, dur: 0.7, vol: 0.018 * g, attack: 0.12, out });
  }
  // A spark's breeze picking you up: a swirl of warm air sweeping round you from one side to the other and back,
  // rising and opening as it lifts you, with a lighter breath of air above it.
  breeze() {
    const g = lvl(1), p = jit(0.05), side = Math.random() < 0.5 ? -1 : 1;
    const out = drift(this, { t: 0.05, dur: 1.5, from: -0.5 * side, via: 0.5 * side, to: -0.1 * side, verb: 0.1 });
    if (!out) return;
    blow(this, { t: 0.05, dur: 1.5, peak: 0.3, vol: 0.034 * g, f0: 330 * p, top: 1050 * p, end: 450 * p, q: 1.8, out });
    blow(this, { t: 0.1, dur: 1.35, peak: 0.35, vol: 0.012 * g, f0: 900 * p, top: 1800 * p, end: 1100 * p, q: 4, type: 'bandpass', out });
  }
  // A spark caught: a quick sparkle of three soft notes running up the music's scale onto a shimmering bell that rings
  // on in the room, all a step higher for each spark of the island you hold (n: 1…3)
  spark(n = 1) {
    const deg = linkScale(this.world), r = rootOf(deg) + 2 + Math.min(3, Math.max(1, n)), g = lvl(1);
    const out = bus(this, { verb: 0.25 });
    if (!out) return;
    [0, 2, 4].forEach((d, i) => osc(this, { f: this.midi(deg(r + d)), t: i * 0.055, dur: 0.3, vol: 0.069 * g, attack: 0.005, out }));
    fm(this, { f: this.midi(deg(r + 5)), t: 0.165, ratio: 1.4, index: 0.9, idur: 0.3, dur: 1.1, vol: 0.069 * g, attack: 0.004, out });
  }
  // A star (on the results card one by one, k = 0, 1, 2; and for a district done, an unlock, a figure saved): a warm
  // chime, bright as it is struck and mellowing to a pure tone, its octave blooming above it; the three are the third,
  // the fifth and the octave of the music's key, so the stars of a card ring a major chord, and the last one blooms
  // a little more
  star(k) {
    const deg = linkScale(this.world), r = rootOf(deg), f = this.midi(deg(r + ([2, 3, 5][k] ?? 5)));
    const out = bus(this, { wet: 0.08, verb: 0.2 });
    if (!out) return;
    fm(this, { f, ratio: 2, index: 1.1, idur: 0.12, dur: 0.9, vol: 0.098, attack: 0.006, out });
    osc(this, { f: f * 2, t: 0.03, dur: k >= 2 ? 0.9 : 0.6, vol: k >= 2 ? 0.029 : 0.021, attack: 0.015, out });
  }
  // Thunder after a flash, the sooner the nearer (0.3 to 1.1 s): a soft crack, louder and brighter the nearer it
  // struck, then the roll, a low crackle of grains swelling and fading in two or three rumbles over three seconds or
  // more, with a body of low noise under it, from one side of the sky, in the room. Below 70 Hz is taken out: phone
  // speakers can't play it, and cosy thunder needs no sub-bass.
  thunder() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const delay = 0.3 + Math.random() * 0.8, near = 1 - (delay - 0.3) / 0.8, pan = (Math.random() * 2 - 1) * 0.35;
    const g = lvl(1.5) * this.panLift(pan), t0 = c.currentTime + delay, dur = 3.2 + Math.random() * 1.2;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 70; hp.Q.value = 0.7;
    this.send(hp, { pan, verb: 0.22, lifted: true });
    hiss(this, { t: delay, dur: 0.25 + 0.25 * near, vol: (0.0035 + 0.0055 * near) * g, freq: 1200 + 1600 * near, f2: 400, q: 0.6, type: 'lowpass', attack: 0.006, out: hp });
    // the roll's level: a quick rise, a slow fall, and two or three swells at random within it
    const N = 128, env = new Float32Array(N), bumps = Array.from({ length: 2 + (Math.random() < 0.5) }, () => [0.08 + Math.random() * 0.45, 0.4 + Math.random() * 0.6]);
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1), base = Math.min(1, x / 0.04) * Math.exp(-x * 2.2) * (1 - x);
      env[i] = base * (0.45 + bumps.reduce((s, [at, h]) => s + h * Math.exp(-(((x - at) / 0.07) ** 2)), 0));
    }
    const top = Math.max(...env);
    for (let i = 0; i < N; i++) env[i] /= top; // (its loudest swell as loud whatever the swells drawn)
    const layer = (src, type, f0, f1, q, vol) => {
      const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q;
      fl.frequency.setValueAtTime(f0, t0); fl.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      const k = c.createGain(); k.gain.value = 0; k.gain.setValueCurveAtTime(env.map(e => e * vol * g), t0, dur);
      src.connect(fl).connect(k).connect(hp);
      src.start(t0, Math.random() * 1); src.stop(t0 + dur + 0.02);
    };
    // the roll: the footsteps' crackle slowed to a third, so its grains rumble
    const r = c.createBufferSource(); r.buffer = crackle(this); r.loop = true; r.playbackRate.value = 0.3 + 0.08 * near;
    layer(r, 'lowpass', 650 + 200 * near, 260, 0.8, 0.07);
    const b = c.createBufferSource(); b.buffer = this.noiseBuf; b.loop = true;
    layer(b, 'bandpass', 130, 100, 0.8, 0.063);
  }
  // The figure finished, the biggest moment: a quick joyful run up the music's scale that lands on a warm chord, a
  // soft puff of air as the confetti bursts, and two little glints above it. The chord is the one the music is
  // playing as it lands (so it never clashes with it; over a minor one, its relative major), else the key's own; the
  // run climbs to a note of it (see landing).
  win() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const land = 0.33, g = 1.2 * lvl(0.5), { ch, top, pent } = landing(this, c.currentTime + land);
    const up = pent.filter(n => n < top).slice(-5).concat(top);
    const out = bus(this, { wet: 0.06, verb: 0.28 });
    if (!out) return;
    run(this, up.map((n, i) => [i * 0.066, this.midi(n), (0.072 + i * 0.009) * g]).concat(
      ch.map(p => place(p, top + 1)).sort((x, y) => x - y).slice(0, 2)
        .map((n, i) => [land + 0.17 + i * 0.12, this.midi(n), 0.042 * g])), { ratio: 2, index: 1.2, idur: 0.05, tail: 0.7, out });
    // (the glints: the chord's next two notes above the top) the chord under the top note, from an octave below it,
    // and its root an octave lower still
    ch.forEach((p, i) => osc(this, { f: this.midi(place(p, top - 12)), type: 'triangle', t: land + i * 0.012, dur: 1.9, vol: 0.072 * g, attack: 0.01, out }));
    osc(this, { f: this.midi(place(ch[0], top - 24)), t: land, dur: 1.6, vol: 0.085 * g, attack: 0.02, out });
    blow(this, { t: land - 0.02, dur: 0.6, peak: 0.12, vol: 0.04 * g, f0: 700, top: 1800, end: 900, q: 1, out });
  }

  // The results card's milestones, after its stars, all in the music's key and under the win. A world done ('done',
  // the biggest): "ta-ta-ta-taaa", three quick notes up the scale onto a top note over a warm chord (see landing);
  // a world's last star, its crown ('crown'): the chord's notes climbing quickly up to the top, which rings on as a
  // shimmering bell; all 150 stars ('all'): that climb over the warm chord.
  worldDone(kind = 'done') {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const big = kind !== 'crown', land = kind === 'done' ? 0.36 : 0.21, g = (big ? 1.12 : 1) * lvl(0.5);
    const { ch, top, pent } = landing(this, c.currentTime + land);
    const out = bus(this, { verb: 0.3 });
    if (!out) return;
    const up = kind === 'done' ? pent.filter(n => n < top).slice(-3) : ch.map(p => place(p, top - 12)).sort((x, y) => x - y);
    const step = kind === 'done' ? 0.12 : 0.07;
    run(this, up.map((n, i) => [i * step, this.midi(n), (0.05 + i * 0.006) * g]).concat([[land, this.midi(top), 0.07 * g]]),
      { ratio: 2, index: big ? 0.9 : 0.7, idur: 0.06, tail: big ? 1.1 : 0.25, out });
    if (big) ch.forEach((p, i) => osc(this, { f: this.midi(place(p, top - 12)), type: 'triangle', t: land + i * 0.015, dur: 2, vol: 0.05 * g, attack: 0.012, out }));
    else fm(this, { f: this.midi(top), t: land + 0.02, ratio: 1.4, index: 0.9, idur: 0.5, dur: 1.5, vol: 0.06 * g, attack: 0.006, out });
  }
  // "New best" on the results card, the smallest of its moments: a stopwatch's tiny "tik" and a bright "ti-ding!" a
  // fifth up, in the music's key
  newBest() {
    const deg = linkScale(this.world), r = rootOf(deg), g = 0.8 * lvl(0.5), out = bus(this, { verb: 0.15 });
    if (!out) return;
    osc(this, { f: 1900, dur: 0.03, vol: 0.022 * g, attack: 0.003, out });
    osc(this, { f: this.midi(deg(r + 5)), t: 0.07, dur: 0.16, vol: 0.04 * g, attack: 0.004, out });
    fm(this, { f: this.midi(deg(r + 8)), t: 0.15, ratio: 3.5, index: 0.5, idur: 0.12, dur: 0.6, vol: 0.045 * g, attack: 0.004, out });
  }
  // The prologue's wake-up, as your eyes peek open, blink and open on the morning island: very soft, a breath of
  // morning air and a low note, sleepy as it fades in, then as they open two notes rising a third and a sixth above it
  // in the music's key, like a yawn turning into a smile
  wakeUp() {
    const deg = linkScale(this.world), r = rootOf(deg), out = bus(this, { verb: 0.3 });
    if (!out) return;
    blow(this, { dur: 1.8, peak: 0.45, vol: 0.02, f0: 300, top: 900, end: 450, q: 1, out });
    osc(this, { f: this.midi(deg(r)), dur: 1.3, vol: 0.022, attack: 0.18, out });
    osc(this, { f: this.midi(deg(r + 2)), t: 0.6, dur: 1.1, vol: 0.018, attack: 0.06, out });
    osc(this, { f: this.midi(deg(r + 4)), t: 0.78, dur: 1.4, vol: 0.016, attack: 0.06, out });
  }
  // The ending's grid of all the figures popping in one after another (n of them, gap seconds apart): one gentle
  // phrase over the whole cascade rather than a sound each, the links' soft pluck climbing the music's scale in a
  // zigzag, a note for every few figures, onto a warm chord as the last one lands (see landing)
  figureGrid(n = 50, gap = 0.06) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const span = Math.max(0.6, n * gap), land = span + 0.06, { ch, top, pent } = landing(this, c.currentTime + land);
    const out = bus(this, { verb: 0.3 });
    if (!out) return;
    const at = pent.findIndex(n => n >= top), zig = [-6, -4, -5, -3, -4, -2, -3, -1, -2, 0, -1, 1], step = (span - 0.3) / (zig.length - 1);
    run(this, zig.map((d, i) => [i * step, this.midi(pent[at + d] ?? top), 0.024 + i * 0.0015]).concat([[land, this.midi(top), 0.034]]),
      { ratio: 3, index: 0.8, idur: 0.08, tail: 1.4, out });
    ch.forEach((p, i) => osc(this, { f: this.midi(place(p, top - 12)), type: 'triangle', t: land + i * 0.02, dur: 2.4, vol: 0.021, attack: 0.03, out }));
  }
  // A new hat for Kubo (at 25, 60, 100 and 150 stars), just before he says so: the soft pop of it landing on his head
  // and a little music-box "ta-daa!" up a fourth in the music's key
  newHat() {
    const deg = linkScale(this.world), r = rootOf(deg), g = lvl(0.5), out = bus(this, { verb: 0.18 });
    if (!out) return;
    hiss(this, { dur: 0.08, vol: 0.07 * g, freq: 900, f2: 350, q: 0.8, type: 'lowpass', attack: 0.004, out });
    osc(this, { f: 320, f2: 760, glide: 0.06, dur: 0.1, vol: 0.05 * g, attack: 0.004, out });
    run(this, [[0.13, this.midi(deg(r + 3)), 0.05 * g], [0.27, this.midi(deg(r + 5)), 0.06 * g]], { ratio: 3.5, index: 0.7, idur: 0.1, tail: 0.7, out });
  }
}
