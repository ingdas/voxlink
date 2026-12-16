// The ambience: each world's bed and its little events. Copied onto Audio (js/audio.js), so `this` is the game's Audio.
// A bed is a few layers of soft stereo noise whose filters and levels move with the world's weather (wind that gusts
// and dies down); the events are the world's creatures and things heard now and then (birds of several kinds, a moo,
// a sheep, a hen, the windmill), each a single little voice placed a little left or right.
// Worlds not yet redone keep the first bed (looped filtered noise with slow swells) and events (an owl, creaks and
// gulls, beeps, shimmers, chimes).
import { PENTA } from './audio-music.js';

const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
const side = () => (Math.random() < 0.5 ? -1 : 1);

// ---------- building blocks (functions of the game's Audio `a`) ----------

// The beds' own noise: a 4.3 s stereo loop of pink noise, each ear its own, so a bed is wide and soft rather than a
// hiss in the middle of the head; pink (3 dB less per octave than white) so wind needs little filtering, with the
// rumble below about 90 Hz taken out (phone speakers can't play it and it only works the compressor). The noise runs
// on past the loop's end and that continuation fades into its start, so the loop has no seam.
function bedNoise(a) {
  if (a.bedBuf) return a.bedBuf;
  const c = a.ctx, n = Math.round(c.sampleRate * 4.3), m = Math.round(c.sampleRate * 0.05);
  const hp = Math.exp(-2 * Math.PI * 90 / c.sampleRate);
  const buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch), tail = new Float32Array(m);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, x1 = 0, y1 = 0, x2 = 0, y2 = 0, q = 0;
    for (let i = -m; i < n + m; i++) { // a short run-in first, so the filters have settled
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      const p = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
      y1 = hp * (y1 + p - x1); x1 = p; y2 = hp * (y2 + y1 - x2); x2 = y1; // two one-pole high-passes
      if (i < 0) continue;
      if (i < n) { d[i] = y2; q += y2 * y2; } else tail[i - n] = y2;
    }
    for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * Math.sqrt(k) + tail[i] * Math.sqrt(1 - k); }
    const s = 0.25 / Math.sqrt(q / n); // every bed layer starts from the same level: an RMS of 0.25
    for (let i = 0; i < n; i++) d[i] *= s;
  }
  return (a.bedBuf = buf);
}

// one bed layer: the noise (from its own place in the loop) through a filter and a gain into the bed; returns the
// knobs its weather turns
function layer(a, B, type, freq, q, vol) {
  const c = a.ctx;
  const s = c.createBufferSource(); s.buffer = bedNoise(a); s.loop = true;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain(); g.gain.value = vol;
  s.connect(f).connect(g).connect(B.out);
  s.start(c.currentTime, Math.random() * 4);
  B.stop.push(s);
  return { f: f.frequency, g: g.gain };
}

// A bed's weather: every few seconds its knobs head for a new strength x, 0 (still) … 1 (a full gust). A gust comes
// up in about a second (up: its time constant) and is followed by a lull that dies down slower (down); between gusts
// the air wanders about a little. set: [param, at 0, at 1, curve] with curve 'log' for a frequency, else the power
// x is raised to (2: that knob only really stirs in the gusts). p: the chance that the next change is a gust.
function weather(B, set, o) {
  const m = { set, at: 0, gust: false, p: 0.4, lo: [0.05, 0.35], hi: [0.6, 1], up: 0.9, down: 2.2, hold: [1.2, 3], gap: [2, 5], ...o };
  B.moves.push(m);
  for (const [p, lo, hi, k] of set) p.value = knob(lo, hi, k, 0.2);
}
const knob = (lo, hi, k = 1, x) => (k === 'log' ? lo * (hi / lo) ** x : lo + (hi - lo) * x ** k);
function blow(a, B) {
  const now = a.ctx.currentTime;
  for (const m of B.moves) {
    if (now < m.at) continue;
    const gust = !m.gust && Math.random() < m.p;
    m.gust = gust;
    const x = gust ? rnd(...m.hi) : rnd(...m.lo), tau = (gust ? m.up : m.down) * rnd(0.7, 1.3);
    for (const [p, lo, hi, k] of m.set) p.setTargetAtTime(knob(lo, hi, k, x), now, tau);
    m.at = now + (gust ? rnd(...m.hold) : rnd(...m.gap));
  }
}

// One voice of an event, made of as few nodes as can be: an oscillator (a wave type, or a PeriodicWave of our own),
// through an optional filter and a gain envelope into the ambience, placed with the core's send (a panner, and a send
// into the world's reverb). f, env and cut (the filter's frequency) are lists of [seconds, value], ramped between
// (exponentially for frequencies, linearly for the gain) or a number for a steady one; vib: [rate Hz, depth Hz];
// pan: where it is (-1 … 1), or [from, to] for something passing by (a panner of its own). The levels are what is
// heard after the pan (lifted: no √2 gain added). Dropped while the context isn't running, like tone().
function voice(a, { wave = 'sine', f, env, cut, q = 0.7, ftype = 'lowpass', vib, pan = 0, verb = 0, at = 0 }) {
  const c = a.ctx; if (!c || c.state !== 'running') return;
  const t0 = c.currentTime + 0.02 + at, end = t0 + env[env.length - 1][0] + 0.03;
  const o = c.createOscillator();
  if (typeof wave === 'string') o.type = wave; else o.setPeriodicWave(wave);
  ramps(o.frequency, t0, f, true);
  const g = c.createGain(); ramps(g.gain, t0, env, false);
  let n = o;
  if (cut) { const fl = c.createBiquadFilter(); fl.type = ftype; fl.Q.value = q; ramps(fl.frequency, t0, cut, true); n = n.connect(fl); }
  n = n.connect(g);
  if (Array.isArray(pan)) {
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.setValueAtTime(pan[0], t0); p.pan.linearRampToValueAtTime(pan[1], end); n = n.connect(p); }
    pan = 0;
  }
  a.send(n, { out: a.amb, pan, verb: Math.min(0.6, verb), lifted: true });
  if (vib) {
    const l = c.createOscillator(), d = c.createGain(); l.frequency.value = vib[0]; d.gain.value = vib[1];
    l.connect(d).connect(o.frequency); l.start(t0); l.stop(end);
  }
  o.start(t0); o.stop(end);
}
function ramps(p, t0, pts, exp) {
  if (typeof pts === 'number') { p.value = pts; return; }
  p.setValueAtTime(pts[0][1], t0 + pts[0][0]);
  for (let i = 1; i < pts.length; i++) {
    if (exp) p.exponentialRampToValueAtTime(pts[i][1], t0 + pts[i][0]); else p.linearRampToValueAtTime(pts[i][1], t0 + pts[i][0]);
  }
}

// A run of notes for one voice: each [start, length, pitch path ([0 … 1 through the note, Hz] …), level]. Each note
// rises in `att` seconds, eases off a little and ends in a short fade, so nothing clicks; between notes it is silent
// while the pitch moves on to the next.
function notes(list, att = 0.006) {
  const f = [], env = [[0, 0]];
  for (const [s, d, path, v] of list) {
    const up = Math.min(att, d * 0.3), r = Math.min(0.025, d * 0.35);
    env.push([s, 0], [s + up, v], [s + d - r, v * 0.75], [s + d, 0]);
    for (const [k, hz] of path) f.push([s + k * d, hz]);
  }
  return { f, env };
}

// a hollow, slightly breathy tone for coos and the cuckoo (a sine with a little of its 2nd and 3rd partials)
function hoot(a) {
  return (a.hootWave ||= a.ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0]), new Float32Array([0, 1, 0.12, 0.05])));
}

// ---------- the creatures and things ----------
// Each is (a, pan, near, pitch): near 0 … 1 scales its level (the same bird close by or across the field), pitch its
// notes (a neighbour answering a little higher or lower).

// a blackbird: a few fluty notes, slurred up or down or over a hump, often ending in a quiet twitter
function blackbird(a, pan, near = 1, k = 1) {
  const L = [], v = 0.02 * near; let t = 0;
  for (let i = 0, n = 3 + Math.floor(Math.random() * 3); i < n; i++) {
    const d = rnd(0.1, 0.22), f = k * rnd(1500, 2500), s = Math.random();
    const path = s < 0.35 ? [[0, f * 0.86], [1, f * 1.1]] : s < 0.7 ? [[0, f * 1.12], [1, f * 0.88]] : [[0, f * 0.9], [0.4, f * 1.08], [1, f * 0.94]];
    L.push([t, d, path, v * rnd(0.7, 1)]); t += d + rnd(0.04, 0.12);
  }
  if (Math.random() < 0.6) {
    for (let i = 0, n = 3 + Math.floor(Math.random() * 4), f = k * rnd(3600, 4400); i < n; i++, t += 0.065) L.push([t, 0.04, [[0, f], [1, f * 0.78]], v * 0.4]);
  }
  voice(a, { ...notes(L), pan, verb: 0.12 / near });
}
// a sparrow: a few chirps, each flicking up and falling away
function sparrow(a, pan, near = 1, k = 1) {
  const L = [], v = 0.018 * near, base = k * rnd(3000, 3700); let t = 0;
  for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) {
    const f = base * rnd(0.94, 1.06);
    L.push([t, rnd(0.05, 0.075), [[0, f * 0.85], [0.3, f * 1.3], [1, f * 0.9]], v * rnd(0.7, 1)]); t += rnd(0.13, 0.28);
  }
  voice(a, { ...notes(L), pan, verb: 0.1 / near });
}
// a chickadee's "fee-bee": two clear whistles, the second a step lower
function feebee(a, pan, near = 1, k = 1) {
  const f = k * rnd(3500, 3900), v = 0.015 * near;
  voice(a, { ...notes([[0, 0.3, [[0, f], [1, f * 0.97]], v], [0.4, 0.34, [[0, f * 0.85], [0.2, f * 0.82], [1, f * 0.84]], v * 0.85]], 0.02), pan, verb: 0.12 / near });
}
// a finch's trill: a quick run of falling flicks, swelling and fading, with a slur to end it
function trill(a, pan, near = 1, k = 1) {
  const L = [], v = 0.014 * near, f = k * rnd(3900, 4800), n = 8 + Math.floor(Math.random() * 8), step = rnd(0.045, 0.06);
  for (let i = 0; i < n; i++) L.push([i * step, step * 0.55, [[0, f * 1.08], [1, f * 0.9]], v * (0.5 + 0.5 * Math.sin(Math.PI * (i + 0.5) / n))]);
  L.push([n * step + 0.03, 0.12, [[0, f * 0.75], [1, f * 0.95]], v * 0.7]);
  voice(a, { ...notes(L, 0.004), pan, verb: 0.1 / near });
}
// a cuckoo far away, calling two or three times: a falling major third, E to C (the meadow is in C)
function cuckoo(a, pan, near = 1) {
  const L = [], v = 0.016 * near, lo = 523.25, hi = 659.25;
  for (let i = 0, n = 2 + Math.floor(Math.random() * 2); i < n; i++) {
    const t = i * rnd(0.82, 0.9);
    L.push([t, 0.16, [[0, hi], [1, hi * 0.97]], v], [t + 0.25, 0.3, [[0, lo * 1.01], [1, lo * 0.96]], v * 0.9]);
  }
  voice(a, { ...notes(L, 0.03), wave: hoot(a), pan, verb: 0.25 / near });
}
// a bumblebee buzzing past from one side to the other, its note dropping a little as it goes by
function bee(a, pan, near = 1) {
  const s = Math.sign(pan) || 1, v = 0.02 * near, f = rnd(150, 185), d = rnd(2.2, 3.2);
  voice(a, {
    wave: 'sawtooth', f: [[0, f * 1.04], [d, f * 0.95]], vib: [rnd(9, 13), f * 0.02],
    cut: [[0, 450], [d * 0.5, 850], [d, 450]], q: 1,
    env: [[0, 0], [d * 0.3, v * 0.35], [d * 0.5, v], [d * 0.7, v * 0.35], [d, 0]], pan: [0.8 * s, -0.8 * s],
  });
}
// a collared dove: "coo-COOO-coo" two or three times, on A, B and G (the farm is in G)
function dove(a, pan, near = 1) {
  const L = [], v = 0.014 * near;
  for (let i = 0, n = 2 + Math.floor(Math.random() * 2); i < n; i++) {
    const t = i * 1.35;
    L.push([t, 0.2, [[0, 430], [1, 440]], v * 0.7], [t + 0.28, 0.48, [[0, 480], [0.3, 500], [1, 486]], v], [t + 0.84, 0.26, [[0, 400], [1, 388]], v * 0.6]);
  }
  voice(a, { ...notes(L, 0.04), wave: hoot(a), pan, verb: 0.12 / near });
}
// a cow, far off: a low buzzing voice that opens from "mm" to "oo" and closes again, its pitch rising then sinking
function moo(a, pan, near = 1) {
  const d = rnd(1.1, 1.6), f = rnd(100, 125), v = 0.024 * near;
  voice(a, {
    wave: 'sawtooth', f: [[0, f * 0.85], [d * 0.25, f * 1.12], [d * 0.7, f], [d, f * 0.78]], vib: [5, 1.2],
    cut: [[0, 260], [d * 0.35, 760], [d * 0.75, 600], [d, 250]], q: 3,
    env: [[0, 0], [0.2, v * 0.7], [d * 0.4, v], [d * 0.8, v * 0.8], [d, 0]], pan, verb: 0.2 / near,
  });
}
// a sheep: "baa", the bleat's quaver a fast wobble of its pitch through a nasal "aa" (a lamb: higher and shorter)
function baa(a, pan, near = 1, k = 1) {
  const d = rnd(0.55, 0.8) / Math.sqrt(k), f = rnd(250, 310) * k, v = 0.045 * near;
  voice(a, {
    wave: 'sawtooth', f: [[0, f * 0.9], [0.06, f * 1.04], [d, f * 0.92]], vib: [rnd(6.5, 8.5), f * 0.045],
    ftype: 'bandpass', q: 1.4, cut: [[0, 500], [0.07, 1100], [d * 0.7, 950], [d, 600]],
    env: [[0, 0], [0.04, v], [d * 0.75, v * 0.8], [d, 0]], pan, verb: 0.2 / near,
  });
}
// a hen: a few soft clucks, unevenly spaced
function hen(a, pan, near = 1) {
  const L = [], v = 0.045 * near; let t = 0;
  for (let i = 0, n = 3 + Math.floor(Math.random() * 4); i < n; i++) {
    const f = rnd(300, 360);
    L.push([t, rnd(0.06, 0.09), [[0, f * 1.15], [1, f * 0.85]], v * rnd(0.6, 1)]); t += rnd(0.14, 0.42);
  }
  voice(a, { wave: 'sawtooth', ...notes(L, 0.008), ftype: 'bandpass', q: 1.6, cut: 950, pan, verb: 0.12 / near });
}
// the windmill's wooden creak as its sails come round, twice: a slow buzz of little slips, rising as the wood
// takes the strain, ringing in the timber
function creak(a, pan, near = 1) {
  const L = [], v = 0.12 * near, g = rnd(1.7, 2.2);
  for (const t of [0, g]) { const f = rnd(26, 32); L.push([t, rnd(0.45, 0.6), [[0, f], [0.7, f * 1.7], [1, f * 1.5]], v * (t ? 0.8 : 1)]); }
  voice(a, { wave: 'sawtooth', ...notes(L, 0.08), ftype: 'bandpass', q: 5, cut: rnd(560, 700), pan, verb: 0.15 / near });
}
const lamb = (a, pan, near = 1) => baa(a, pan, near * 0.75, 1.5);

// ---------- the worlds ----------

// Each redone world: its bed (layers and their weather) and its events: [weight, what, nearest, farthest] picked at
// random every `gap` seconds (not the same twice running); a bird sometimes gets an answer from the other side.
const BIRDS = new Set([blackbird, sparrow, feebee, trill]);
const WORLDS = {
  // a warm breeze that comes and goes over the grass, the leaves stirring in the gusts; songbirds all round, near and
  // far, now and then a cuckoo far off or a bumblebee going by
  meadow: {
    bed(a, B) {
      const air = layer(a, B, 'bandpass', 600, 0.5, 0.01);
      const leaves = layer(a, B, 'bandpass', 2300, 0.9, 0.001);
      weather(B, [[air.f, 420, 1100, 'log'], [air.g, 0.006, 0.032, 1.4], [leaves.g, 0.0008, 0.009, 2]], { p: 0.45 });
    },
    gap: [2, 5],
    events: [[3, blackbird, 1, 0.5], [2, sparrow, 1, 0.5], [1.4, feebee, 1, 0.6], [1.2, trill, 1, 0.6], [0.35, cuckoo, 1, 0.7], [0.3, bee, 1, 0.8]],
  },
  // the same breeze, a little calmer and darker; sparrows and a dove about the yard, and across the fields a cow, a
  // sheep (a lamb answering), a hen, the windmill creaking round
  farm: {
    bed(a, B) {
      const air = layer(a, B, 'bandpass', 520, 0.5, 0.009);
      const leaves = layer(a, B, 'bandpass', 2000, 0.9, 0.001);
      weather(B, [[air.f, 380, 950, 'log'], [air.g, 0.006, 0.029, 1.4], [leaves.g, 0.0007, 0.0068, 2]], { p: 0.35 });
    },
    gap: [2, 4.5],
    events: [[2.5, sparrow, 1, 0.5], [1.4, blackbird, 1, 0.5], [0.8, dove, 1, 0.7], [0.6, moo, 1, 0.7], [0.9, baa, 1, 0.7], [0.8, hen, 1, 0.7], [0.8, creak, 1, 0.8]],
  },
};

export class Ambience {
  // --- the ambient bed: each world's layers and weather (or, for the first worlds' kind, filtered noise with slow
  // swells); the old bed fades out and its nodes are stopped ---
  startAmbience() {
    const c = this.ctx;
    if (!c) return;
    if (this.ambNodes) {
      const old = this.ambNodes;
      old.out.gain.setTargetAtTime(0.0001, c.currentTime, 0.4);
      setTimeout(() => { old.stop.forEach(n => { try { n.stop(); } catch { /* already stopped */ } }); old.out.disconnect(); }, 2000);
    }
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, c.currentTime);
    out.gain.setTargetAtTime(1, c.currentTime + 0.2, 0.8);
    out.connect(this.amb);
    const stop = [];
    const B = { out, stop, moves: [], later: [], last: null };
    this.ambNodes = B;
    const w = this.world;
    if (WORLDS[w]) { WORLDS[w].bed(this, B); return; }
    // one noise layer: filter type/freq, level, and an optional slow swell (lfo Hz, depth) on level or cutoff
    const layer = (type, freq, q, vol, lfo = 0, depth = 0, onFreq = false) => {
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.value = vol;
      s.connect(f).connect(g).connect(out);
      s.start(c.currentTime, Math.random() * 2);
      stop.push(s);
      if (lfo) {
        const o = c.createOscillator(); o.frequency.value = lfo;
        const d = c.createGain(); d.gain.value = depth;
        o.connect(d).connect(onFreq ? f.frequency : g.gain);
        o.start(); stop.push(o);
      }
    };
    if (w === 'frostwood') layer('bandpass', 380, 1.5, 0.03, 0.06, 160, true);
    else if (w === 'cove') { layer('lowpass', 520, 0.5, 0.06, 0.09, 0.05); layer('highpass', 3200, 0.4, 0.006, 0.09, 0.005); }
    else if (w === 'moon') {
      for (const f of [55, 82.5]) {
        const o = c.createOscillator(); o.frequency.value = f; o.type = 'sine';
        const g = c.createGain(); g.gain.value = 0.012;
        o.connect(g).connect(out); o.start(); stop.push(o);
      }
    } else if (w === 'cliffs') { layer('highpass', 2400, 0.5, 0.02, 0.12, 0.012); layer('bandpass', 420, 1.0, 0.025, 0.05, 0.015); }
    else if (w === 'frost') { layer('bandpass', 420, 3, 0.05, 0.09, 260, true); layer('bandpass', 900, 5, 0.012, 0.13, 400, true); }
    else if (w === 'reef') { layer('lowpass', 650, 0.5, 0.05, 0.11, 0.045); layer('highpass', 3500, 0.4, 0.006, 0.11, 0.005); }
    else if (w === 'starfall') {
      for (const f of [880, 883.5, 1318.5]) {
        const o = c.createOscillator(); o.frequency.value = f; o.type = 'sine';
        const g = c.createGain(); g.gain.value = 0.0035;
        o.connect(g).connect(out); o.start(); stop.push(o);
      }
      layer('bandpass', 1800, 0.8, 0.006, 0.05, 0.004);
    } else if (w === 'storm') { layer('highpass', 2800, 0.5, 0.035, 0.2, 0.008); layer('bandpass', 320, 1.2, 0.04, 0.06, 0.025); }
    else if (w === 'nexus') layer('bandpass', 760, 0.5, 0.014, 0.05, 0.008);
  }

  // called every frame (from updateMusic, while the context runs): the bed's weather, answers that are due, and now
  // and then one of the world's events
  ambientEvents(dt) {
    const B = this.ambNodes;
    if (B?.moves.length) blow(this, B);
    if (B?.later.length) {
      const now = this.ctx.currentTime;
      for (const e of B.later.filter(e => e[0] <= now)) { B.later.splice(B.later.indexOf(e), 1); e[1](); }
    }
    this.ambEventT -= dt;
    if (this.ambEventT > 0) return;
    const r = Math.random;
    const w = this.world;
    const W = WORLDS[w];
    if (W && B) {
      // pick an event by weight, not the same creature twice running, somewhere between its nearest and farthest
      let e;
      for (let tries = 0; tries < 2 && (!e || e[1] === B.last); tries++) {
        let x = r() * W.events.reduce((s, e) => s + e[0], 0);
        e = W.events.find(e => (x -= e[0]) < 0) || W.events[0];
      }
      const [, ev, near, far] = e;
      B.last = ev;
      const pan = side() * rnd(0.2, 0.75);
      ev(this, pan, rnd(far, near));
      // a bird nearby sometimes answers from the other side, a little higher or lower; a lamb sometimes answers a sheep
      const now = this.ctx.currentTime;
      if (BIRDS.has(ev) && r() < 0.3) B.later.push([now + rnd(1, 2.2), () => ev(this, -pan * 0.8, rnd(far, near), rnd(0.92, 1.08))]);
      if (ev === baa && r() < 0.4) B.later.push([now + rnd(0.9, 1.6), () => lamb(this, -pan * 0.6, rnd(far, near))]);
      this.ambEventT = rnd(...W.gap);
      return;
    }
    const o = this.amb;
    if (w === 'frostwood') {
      // an owl: hoo-hoo
      for (let i = 0; i < 2; i++) this.tone({ f: 410, f2: 380, type: 'sine', t: i * 0.42, dur: 0.32, vol: 0.02, attack: 0.05, wet: 0.5, out: o });
      this.ambEventT = 8 + r() * 9;
    } else if (w === 'cove') {
      // creaking timbers, sometimes a gull
      if (r() < 0.5) this.noise({ dur: 0.5, vol: 0.02, freq: 240 + r() * 120, f2: 180, q: 6, out: o });
      else { const f = 1300 + r() * 300; for (let i = 0; i < 2; i++) this.tone({ f, f2: f * 0.7, type: 'triangle', t: i * 0.28, dur: 0.22, vol: 0.02, out: o }); }
      this.ambEventT = 5 + r() * 7;
    } else if (w === 'moon') {
      // the base beeps now and then
      for (let i = 0; i < 2; i++) this.tone({ f: 1760, type: 'sine', t: i * 0.16, dur: 0.06, vol: 0.008, out: o });
      this.ambEventT = 7 + r() * 8;
    } else if (w === 'cliffs') {
      const f = 1400 + r() * 300;
      for (let i = 0; i < 2 + Math.floor(r() * 2); i++) this.tone({ f, f2: f * 0.7, type: 'triangle', t: i * 0.26, dur: 0.2, vol: 0.02, out: o });
      this.ambEventT = 6 + r() * 7;
    } else if (w === 'frost') {
      [0, 7, 12].forEach((nn, i) => this.tone({ f: this.midi(88 + nn + (r() < 0.5 ? 2 : 0)), type: 'sine', t: i * 0.09, dur: 0.6, vol: 0.012, wet: 0.6, out: o }));
      this.ambEventT = 5 + r() * 6;
    } else if (w === 'reef') {
      // a gull far away
      const f = 1300 + r() * 300;
      for (let i = 0; i < 2 + Math.floor(r() * 2); i++) this.tone({ f, f2: f * 0.7, type: 'triangle', t: i * 0.28, dur: 0.22, vol: 0.02, out: o });
      this.ambEventT = 6 + r() * 8;
    } else if (w === 'starfall') {
      this.tone({ f: this.midi(91 + PENTA[Math.floor(r() * 5)]), type: 'sine', dur: 1.2, vol: 0.015, attack: 0.05, wet: 0.8, out: o });
      this.ambEventT = 2 + r() * 4;
    } else if (w === 'nexus') {
      // wind chimes: a few high notes tumbling together
      const n = 2 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) this.tone({ f: this.midi(84 + PENTA[Math.floor(r() * 5)] + (r() < 0.3 ? 12 : 0)), type: 'sine', t: i * (0.12 + r() * 0.1), dur: 1.4, vol: 0.012, attack: 0.01, wet: 0.7, out: o });
      this.ambEventT = 4 + r() * 6;
    } else this.ambEventT = 5;
  }
}
