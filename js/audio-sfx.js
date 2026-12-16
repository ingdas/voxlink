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
  m.start(t0); o.start(t0); m.stop(t0 + idur + 0.02); o.stop(t0 + dur + 0.02);
}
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
  jump() { this.tone({ f: 260, f2: 420, type: 'sine', dur: 0.1, vol: 0.06 }); }
  land(v) { this.noise({ dur: 0.07, vol: Math.min(0.25, v * 0.02), freq: 400, q: 0.7 }); }
  step(kind = this.surface) {
    const r = Math.random();
    switch (kind) {
      case 'snow': this.noise({ dur: 0.07, vol: 0.06, freq: 2600 + r * 800, q: 0.6, type: 'highpass' }); break;
      case 'sand': this.noise({ dur: 0.06, vol: 0.045, freq: 1800 + r * 500, q: 0.5 }); break;
      case 'ice':
        this.noise({ dur: 0.05, vol: 0.035, freq: 5200 + r * 1500, q: 0.8, type: 'highpass' });
        this.tone({ f: 2300 + r * 600, type: 'sine', dur: 0.04, vol: 0.012 });
        break;
      case 'water':
        this.noise({ dur: 0.2, vol: 0.08, freq: 900 + r * 300, q: 0.7, type: 'lowpass', f2: 300 });
        this.noise({ t: 0.02, dur: 0.12, vol: 0.05, freq: 2600 + r * 900, q: 1.2 });
        break;
      case 'wood':
        this.tone({ f: 190 + r * 30, f2: 140, type: 'triangle', dur: 0.06, vol: 0.06 });
        this.noise({ dur: 0.04, vol: 0.04, freq: 900, q: 1.5 });
        break;
      case 'stone': this.noise({ dur: 0.04, vol: 0.06, freq: 1300 + r * 500, q: 1.6 }); break;
      case 'crystal':
        this.noise({ dur: 0.04, vol: 0.04, freq: 1500, q: 1 });
        this.tone({ f: this.midi(84 + PENTA[Math.floor(r * 5)]), type: 'sine', dur: 0.25, vol: 0.018, wet: 0.5 });
        break;
      default: this.noise({ dur: 0.045, vol: 0.05, freq: 700 + r * 400, q: 0.8 });
    }
  }
  // jump pad
  boing() {
    this.tone({ f: 170, f2: 720, type: 'sine', dur: 0.35, vol: 0.22 });
    this.tone({ f: 340, f2: 1440, type: 'triangle', dur: 0.3, vol: 0.05 });
    [0, 4, 7, 12].forEach((n, i) => this.tone({ f: this.midi(84 + n), type: 'sine', t: 0.05 + i * 0.05, dur: 0.25, vol: 0.04, wet: 0.5 }));
  }
  // wind gust (and the gentle float back after a fall)
  whoosh(soft = 0) {
    this.noise({ dur: 1.8, vol: soft ? 0.09 : 0.13, freq: 260, f2: 1100, q: 1.4, attack: 0.6 });
    this.noise({ t: 0.3, dur: 1.6, vol: soft ? 0.05 : 0.08, freq: 900, f2: 380, q: 1.1, attack: 0.5 });
    if (soft) [0, 4, 7, 11, 14].forEach((n, i) => this.tone({ f: this.midi(79 + n), type: 'sine', t: 0.2 + i * 0.12, dur: 0.5, vol: 0.04, wet: 0.6 }));
  }
  hint() {
    [0, 4, 7, 12].forEach((n, i) => this.tone({ f: this.midi(76 + n), type: 'sine', t: i * 0.06, dur: 0.3, vol: 0.08, wet: 0.6 }));
  }
  // a fish breaking the water d metres away: a small plop, fainter with distance
  plop(d = 10) {
    const v = 0.07 * Math.max(0, 1 - d / 30);
    if (v < 0.005) return;
    this.tone({ f: 520, f2: 180, type: 'sine', dur: 0.09, vol: v });
    this.noise({ dur: 0.12, vol: v * 0.6, freq: 1800, f2: 700, q: 0.8 });
  }
  // Kubo's lift: a soft springy note under your feet
  hop() {
    this.tone({ f: 420, f2: 840, type: 'triangle', dur: 0.14, vol: 0.14 });
    this.tone({ f: 1260, type: 'sine', t: 0.04, dur: 0.12, vol: 0.05, wet: 0.4 });
  }
  // Kubo carries you: a breath of wind as the glide begins
  glide() {
    this.noise({ dur: 0.5, vol: 0.05, freq: 500, f2: 1400, q: 0.6, attack: 0.12 });
    this.tone({ f: 660, f2: 990, type: 'sine', dur: 0.25, vol: 0.04, wet: 0.5 });
  }
  // a spark's breeze picking you up
  breeze() { this.noise({ t: 0.1, dur: 1.3, vol: 0.07, freq: 300, f2: 1300, q: 1.2, attack: 0.35 }); }
  // a spark caught: a quick run of bells, a step higher for each one you hold
  spark(n = 1) {
    const base = 79 + Math.min(3, n) * 2;
    [0, 5, 9, 12].forEach((d, i) => this.tone({ f: this.midi(base + d), type: 'sine', t: i * 0.055, dur: 0.28, vol: 0.1, wet: 0.6 }));
    this.tone({ f: this.midi(base + 24), type: 'triangle', t: 0.2, dur: 0.4, vol: 0.05, wet: 0.7 });
  }
  star(k) {
    const n = [76, 79, 84][k] ?? 84;
    this.tone({ f: this.midi(n), type: 'triangle', dur: 0.35, vol: 0.18, wet: 0.5 });
    this.tone({ f: this.midi(n + 12), type: 'sine', t: 0.03, dur: 0.3, vol: 0.07, wet: 0.5 });
  }
  thunder() {
    const delay = 0.3 + Math.random() * 0.8;
    this.noise({ t: delay, dur: 2.2, vol: 0.35, freq: 140, q: 0.4, type: 'lowpass' });
    this.noise({ t: delay + 0.05, dur: 0.5, vol: 0.2, freq: 900, q: 0.3, type: 'lowpass' });
  }
  win() {
    const seq = [60, 64, 67, 72, 76, 79, 84];
    seq.forEach((n, i) => this.tone({ f: this.midi(n), type: 'triangle', t: i * 0.08, dur: 0.5, vol: 0.18, wet: 0.5 }));
    [72, 76, 79].forEach(n => this.tone({ f: this.midi(n), type: 'sine', t: 0.62, dur: 1.6, vol: 0.12, attack: 0.03, wet: 0.6 }));
    this.noise({ t: 0.6, dur: 0.6, vol: 0.05, freq: 6000, q: 0.5, type: 'highpass' });
  }
}
