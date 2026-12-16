// The ambience: each world's bed and its little events. Copied onto Audio (js/audio.js), so `this` is the game's Audio.
// A bed is a few layers of soft stereo noise whose filters and levels move with the world's weather (wind that gusts
// and dies down, howls that swell and sink, waves that break and wash back, rain), and sometimes soft tones (crystals
// singing, the void's hum); the events are the world's creatures and things heard now and then (birds of several
// kinds, a moo, a sheep, a hen, the windmill, the ice singing, an owl, snow falling off a branch, gulls, a wreck's
// timbers, a bell buoy, stars twinkling, a shooting star, the moon base's beeps and radio, a skylark, a kite, crows,
// the lightning rod, wind chimes), each a single little voice placed a little left or right.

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

// the same pink noise in one channel, for a layer heard from one place
function monoNoise(a) {
  if (a.bedMono) return a.bedMono;
  const b = bedNoise(a), m = a.ctx.createBuffer(1, b.length, b.sampleRate);
  m.copyToChannel(b.getChannelData(0), 0);
  return (a.bedMono = m);
}

// The storm's rain: a 6.4 s stereo loop of drops, each ear its own, written round the loop so it has no seam: a dense
// patter of tiny ticks on stone (damped sines of 1.2 to 4.2 kHz dying away within a few milliseconds, most of them
// soft) and now and then a bigger, lower drop. Nothing in it lies much above 5 kHz, so it patters rather than hisses
// and needs no filter. Made once, the first time the storm is heard.
function rainNoise(a) {
  if (a.rainBuf) return a.rainBuf;
  const c = a.ctx, sr = c.sampleRate, n = Math.round(sr * 6.4), buf = c.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const drop = (f, tau, amp) => { // amp·r^m·sin(m·w) by its recurrence, from a random place
      const w = 2 * Math.PI * f / sr, r = Math.exp(-1 / (tau * sr)), k = 2 * r * Math.cos(w), r2 = r * r;
      let i = Math.floor(Math.random() * n), p = 0, q = amp * r * Math.sin(w);
      for (let m = 1, len = Math.ceil(tau * sr * 5); m < len; m++) { if (++i === n) i = 0; d[i] += q; const y = k * q - r2 * p; p = q; q = y; }
    };
    for (let j = 0; j < 6.4 * 1800; j++) drop(rnd(1200, 4200), rnd(0.0006, 0.0018), Math.random() ** 2);
    for (let j = 0; j < 6.4 * 30; j++) drop(rnd(500, 1300), rnd(0.003, 0.008), rnd(0.8, 2));
    let q = 0; for (let i = 0; i < n; i++) q += d[i] * d[i];
    const k = 0.25 / Math.sqrt(q / n); // an RMS of 0.25, as the beds' noise
    for (let i = 0; i < n; i++) d[i] *= k;
  }
  return (a.rainBuf = buf);
}

// one bed layer: the noise (from its own place in the loop) through a filter and a gain into the bed; returns the
// knobs its weather turns. With a pan it comes from one place instead (a howl, a wave breaking along the shore),
// placed by a panner (at 0, none: the middle), at half a stereo layer's cost: the core's white noise (in a narrow
// band white and pink sound alike), or with pink, the beds' pink noise in one channel.
function layer(a, B, type, freq, q, vol, pan, pink = false) {
  const c = a.ctx, mono = pan !== undefined;
  const s = c.createBufferSource(); s.buffer = mono ? (pink ? monoNoise(a) : a.noiseBuf) : bedNoise(a); s.loop = true;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  // the weather moves the cutoff over seconds, so the filter is worked out once per 128 samples, not for every one
  try { f.frequency.automationRate = 'k-rate'; } catch (e) { /* older browsers: every sample */ }
  const g = c.createGain(); g.gain.value = vol;
  let n = s.connect(f).connect(g);
  if (mono && pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; n = n.connect(p); }
  n.connect(B.out);
  s.start(c.currentTime, Math.random() * (mono && !pink ? 2 : 4));
  B.stop.push(s);
  return { f: f.frequency, g: g.gain };
}

// A bed's weather: every few seconds its knobs head for a new strength x, 0 (still) … 1 (a full gust). A gust comes
// up in about a second (up: its time constant) and is followed by a lull that dies down slower (down); between gusts
// the air wanders about a little. set: [param, at 0, at 1, curve, slow] with curve 'log' for a frequency, else the
// power x is raised to (2: that knob only really stirs in the gusts), and slow scaling that knob's time constants
// (a wave's wash lingers after its brightness has gone). p: the chance that the next change is a gust (1: every
// lull is followed by one, as waves are); after: seconds before the first change; onGust: called as a gust comes up
// (the Keeper's Isle's chimes), three times in four.
function weather(B, set, o) {
  const m = { set, gust: false, p: 0.4, lo: [0.05, 0.35], hi: [0.6, 1], up: 0.9, down: 2.2, hold: [1.2, 3], gap: [2, 5], ...o };
  m.at = B.out.context.currentTime + (o.after || 0);
  B.moves.push(m);
  for (const [p, lo, hi, k] of set) p.value = knob(lo, hi, k, 0.2);
}
const knob = (lo, hi, k = 1, x) => (k === 'log' ? lo * (hi / lo) ** x : lo + (hi - lo) * x ** k);
function blow(a, B) {
  const now = a.ctx.currentTime;
  for (const m of B.moves) {
    if (now < m.at) continue;
    if (m.fn) { m.at = now + m.fn(now); continue; } // a move of its own (a glow): returns the seconds to its next turn
    const gust = !m.gust && Math.random() < m.p;
    m.gust = gust;
    if (gust && m.onGust && Math.random() < 0.75) m.onGust();
    const x = gust ? rnd(...m.hi) : rnd(...m.lo), tau = (gust ? m.up : m.down) * rnd(0.7, 1.3);
    for (const [p, lo, hi, k, slow = 1] of m.set) p.setTargetAtTime(knob(lo, hi, k, x), now, tau * slow);
    m.at = now + (gust ? rnd(...m.hold) : rnd(...m.gap));
  }
}

// A glow in a bed: a soft tone that swells in slowly, rings a while and fades away, then rests and comes back on
// another note of `keys` (midi) on the other side (pan, then -pan). A second tone a little above it (`beat` Hz, at
// half its level) makes it shimmer, as a glass does. No filter: two oscillators, two gains and a panner, which move
// only while it is silent (it rests four time constants of its fading or more).
function glow(a, B, keys, vol, pan, { after = 0, beat = [0.5, 1.4], on = [4, 8], off = [6, 10], up = [1.2, 2.2], down = [1, 1.5] } = {}) {
  const c = a.ctx, o = c.createOscillator(), o2 = c.createOscillator(), h = c.createGain(), g = c.createGain();
  h.gain.value = 0.5; g.gain.value = 0;
  o.connect(g); o2.connect(h).connect(g);
  const p = c.createStereoPanner?.();
  (p ? g.connect(p) : g).connect(B.out);
  o.start(); o2.start(); B.stop.push(o, o2);
  let lit = false;
  B.moves.push({ at: c.currentTime + after, fn(now) {
    lit = !lit;
    if (!lit) { g.gain.setTargetAtTime(0, now, rnd(...down)); return rnd(...off); }
    const f = a.midi(keys[Math.floor(Math.random() * keys.length)]);
    o.frequency.setValueAtTime(f, now); o2.frequency.setValueAtTime(f + rnd(...beat), now);
    p?.pan.setValueAtTime(pan, now); pan = -pan;
    g.gain.setTargetAtTime(vol * rnd(0.6, 1), now, rnd(...up));
    return rnd(...on);
  } });
}

// One voice of an event, made of as few nodes as can be: an oscillator (a wave type, or a PeriodicWave of our own;
// 'noise' for the core's white noise, from a place of its own, which f leaves alone), through an optional filter
// and a gain envelope into the ambience, placed with the core's send (a panner, and a send into the world's reverb).
// f, env and cut (the filter's frequency) are lists of [seconds, value], ramped between (exponentially for
// frequencies, linearly for the gain) or a number for a steady one; vib: [rate Hz, depth Hz] (not for noise); pan:
// where it is (-1 … 1), or [from, to] for something passing by (a panner of its own). The levels are what is heard
// after the pan (lifted: no √2 gain added). Dropped while the context isn't running, like tone().
function voice(a, { wave = 'sine', f, env, cut, q = 0.7, ftype = 'lowpass', vib, pan = 0, verb = 0, at = 0 }) {
  const c = a.ctx; if (!c || c.state !== 'running') return;
  const t0 = c.currentTime + 0.02 + at, end = t0 + env[env.length - 1][0] + 0.03;
  const o = wave === 'noise' ? c.createBufferSource() : c.createOscillator();
  if (wave === 'noise') { o.buffer = a.noiseBuf; o.loop = true; } else {
    if (typeof wave === 'string') o.type = wave; else o.setPeriodicWave(wave);
    ramps(o.frequency, t0, f, true);
  }
  // silent until t0: a noise's first sample can come one sample before its envelope does
  const g = c.createGain(); g.gain.value = 0; ramps(g.gain, t0, env, false);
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
  if (wave === 'noise') o.start(t0, Math.random() * 2); else o.start(t0);
  o.stop(end);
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

// Struck or plucked notes for one voice: each [start, length, Hz at the start, Hz at the end, level], hit in 4 ms and
// dying away roughly exponentially (three straight segments) by the end of its length, before the next one begins.
function pings(list) {
  const f = [], env = [[0, 0]];
  for (const [s, d, f0, f1, v] of list) {
    env.push([s, 0], [s + 0.004, v], [s + d * 0.2, v * 0.45], [s + d * 0.5, v * 0.15], [s + d, 0]);
    f.push([s, f0], [s + d, f1]);
  }
  return { f, env };
}

// Struck notes that ring on, each [start, end, Hz, level]: hit in 3 ms, dying away with one time constant (tau, s)
// until the next is struck, with a quick 15 ms damp before it.
function rings(list, tau) {
  const f = [], env = [[0, 0]];
  for (const [s, e, hz, v] of list) {
    env.push([s, 0], [s + 0.003, v]);
    for (const x of [0.1, 0.3, 0.7, 1.4, 2.5]) if (s + x < e - 0.015) env.push([s + x, v * Math.exp(-x / tau)]);
    env.push([e - 0.015, v * Math.exp(-(e - 0.015 - s) / tau)], [e, 0]);
    f.push([s, hz], [e, hz]);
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

// the lake's ice singing as it settles: a pure note that falls in a long glide, the way a sound runs through a sheet
// of ice (its high part arriving first), once or two or three times, ringing out over the ice
function singing(a, pan, near = 1) {
  const L = []; let t = 0;
  for (let i = 0, n = 1 + Math.floor(Math.random() * 3); i < n; i++) {
    const d = rnd(0.35, 0.7), f = rnd(1300, 2000);
    L.push([t, d, f, f * rnd(0.13, 0.2), 0.024 * near * (i ? 0.7 : 1)]); t += d + rnd(0.1, 0.5);
  }
  voice(a, { ...pings(L), pan, verb: 0.45 / near });
}
// ice crystals tinkling in the wind: a few tiny high notes of the frost's key (D major's pentatonic), tumbling
function tinkle(a, pan, near = 1) {
  const L = [], key = [74, 76, 78, 81, 83]; let t = 0;
  for (let i = 0, n = 3 + Math.floor(Math.random() * 4); i < n; i++) {
    const f = a.midi(key[Math.floor(Math.random() * 5)] + (Math.random() < 0.4 ? 24 : 12)), d = rnd(0.07, 0.16);
    L.push([t, d, f, f, 0.018 * near * rnd(0.6, 1)]); t += d;
  }
  voice(a, { ...pings(L), pan, verb: 0.5 / near });
}
// the ice far off giving with a soft crack and a deep, muffled boom that rolls away over the islands
function crack(a, pan, near = 1) {
  a.noise({ dur: 0.05, vol: 0.008 * near, freq: rnd(1100, 1600), q: 0.8, attack: 0.003, lin: true, out: a.amb, pan, verb: 0.5 });
  a.tone({ f: rnd(150, 180), f2: rnd(70, 85), dur: rnd(0.6, 0.9), vol: 0.018 * near, attack: 0.015, lin: true, out: a.amb, pan: pan * 0.5, verb: 0.5 });
}
// an owl in the pines: "hooo … hu-hu … hooo, hooo" on about G, soft and hollow, ringing among the trunks
function owl(a, pan, near = 1, k = 1) {
  const v = 0.017 * near, f = 395 * k, L = [];
  for (const [t, d, f0, f1, w] of [[0, 0.45, 0.98, 1.02, 1], [0.8, 0.12, 1.03, 1.03, 0.7], [1, 0.12, 1.03, 1.02, 0.7], [1.22, 0.5, 1.01, 0.96, 0.9], [2.02, 0.45, 1, 0.95, 0.8]]) {
    L.push([t, d, [[0, f * f0], [0.3, f * Math.max(f0, f1) * 1.01], [1, f * f1]], v * w]);
  }
  voice(a, { ...notes(L, 0.05), wave: hoot(a), pan, verb: 0.35 / near });
}
// a woodpecker drumming far off: a quick roll of knocks on a hollow trunk, fading as it ends
function woodpecker(a, pan, near = 1) {
  const L = [], f = rnd(700, 1000), rate = rnd(15, 20), n = 12 + Math.floor(Math.random() * 8);
  for (let i = 0; i < n; i++) L.push([i / rate, 0.9 / rate, f * 1.04, f * 0.96, 0.04 * near * (1 - 0.6 * i / n)]);
  voice(a, { wave: 'triangle', ...pings(L), pan, verb: 0.4 / near });
}
// a bullfinch's soft, low piping, two or three times: a plain falling whistle
function bullfinch(a, pan, near = 1, k = 1) {
  const L = [], f = k * rnd(1050, 1200); let t = 0;
  for (let i = 0, n = 2 + Math.floor(Math.random() * 2); i < n; i++) { L.push([t, 0.16, [[0, f], [0.3, f * 1.02], [1, f * 0.82]], 0.014 * near]); t += rnd(0.8, 1.3); }
  voice(a, { ...notes(L, 0.02), pan, verb: 0.2 / near });
}
// a coal tit's thin "see-chu, see-chu"
function tit(a, pan, near = 1, k = 1) {
  const L = [], f = k * rnd(3800, 4300); let t = 0;
  for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) {
    L.push([t, 0.07, [[0, f], [1, f * 0.94]], 0.01 * near], [t + 0.1, 0.06, [[0, f * 0.78], [1, f * 0.7]], 0.008 * near]); t += 0.32;
  }
  voice(a, { ...notes(L, 0.008), pan, verb: 0.15 / near });
}
// snow sliding off a branch: a soft "flumpf" and the powder sifting down after it
function snowfall(a, pan, near = 1) {
  a.noise({ dur: 0.4, vol: 0.06 * near, freq: 550, f2: 220, q: 0.7, type: 'lowpass', attack: 0.05, lin: true, out: a.amb, pan, verb: 0.2 });
  a.noise({ t: 0.08, dur: rnd(0.7, 1.1), vol: 0.005 * near, freq: 2400, f2: 1800, q: 0.8, attack: 0.15, lin: true, out: a.amb, pan: pan * 0.8 });
}
// a pine trunk creaking in the cold: slower and deeper than the windmill
function trunk(a, pan, near = 1) {
  const f = rnd(16, 20), d = rnd(0.7, 1);
  voice(a, { wave: 'sawtooth', ...notes([[0, d, [[0, f], [0.6, f * 1.5], [1, f * 1.3]], 0.09 * near]], 0.12), ftype: 'bandpass', q: 4, cut: rnd(330, 420), pan, verb: 0.25 / near });
}

// a gull: its long call, a few "kyow"s each rising then falling away, sometimes running into a laugh, or one long
// mewing "kyeeew" (a nasal voice: a buzzing tone through a band round 1.7 kHz)
function gull(a, pan, near = 1, k = 1) {
  const L = [], v = 0.04 * near, f = k * rnd(850, 1050); let t = 0;
  if (Math.random() < 0.35) L.push([0, rnd(0.5, 0.7), [[0, f * 0.8], [0.15, f * 1.15], [1, f * 0.72]], v]);
  else {
    for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) { const d = rnd(0.16, 0.24); L.push([t, d, [[0, f * 0.75], [0.35, f * 1.05], [1, f * 0.7]], v * rnd(0.8, 1)]); t += d + rnd(0.1, 0.16); }
    if (Math.random() < 0.4) for (let i = 0; i < 3 + Math.floor(Math.random() * 2); i++, t += 0.13) L.push([t, 0.08, [[0, f * 0.95], [1, f * 0.8]], v * 0.7]);
  }
  voice(a, { wave: 'sawtooth', ...notes(L, 0.02), ftype: 'bandpass', q: 1.3, cut: 1700, pan, verb: 0.25 / near });
}
// a sandpiper running along the shore: a quick run of thin "peep"s
function sandpiper(a, pan, near = 1, k = 1) {
  const L = [], f = k * rnd(3100, 3700); let t = 0;
  for (let i = 0, n = 3 + Math.floor(Math.random() * 5); i < n; i++) { L.push([t, rnd(0.05, 0.07), [[0, f * 0.9], [0.4, f * 1.08], [1, f]], 0.011 * near * rnd(0.7, 1)]); t += rnd(0.11, 0.16); }
  voice(a, { ...notes(L, 0.006), pan, verb: 0.12 / near });
}
// a fish jumping in the lagoon: a little splash and the "plip" of the water closing, then a drop or two
function splash(a, pan, near = 1) {
  a.noise({ dur: 0.14, vol: 0.016 * near, freq: rnd(1800, 2600), q: 0.9, attack: 0.004, lin: true, out: a.amb, pan, verb: 0.2 });
  const f = rnd(600, 800), L = [[0.03, 0.06, f, f * 2.2, 0.028 * near]];
  for (let t = 0.3, i = 0; i < 1 + Math.floor(Math.random() * 2); i++, t += rnd(0.15, 0.3)) { const g = rnd(1100, 1500); L.push([t, 0.04, g, g * 1.8, 0.011 * near]); }
  voice(a, { ...pings(L), pan, verb: 0.2 });
}
// the wreck's old timbers groaning as the swell rocks it: a long, low creak that rises and sinks again, sometimes
// with a shorter one after
function hull(a, pan, near = 1) {
  const L = [], d = rnd(0.9, 1.5), f = rnd(14, 19);
  L.push([0, d, [[0, f], [0.4, f * 1.6], [0.7, f * 1.3], [1, f * 1.1]], 0.16 * near]);
  if (Math.random() < 0.5) { const e = rnd(0.35, 0.6); L.push([d + rnd(0.3, 0.7), e, [[0, f * 1.2], [1, f * 1.7]], 0.1 * near]); }
  voice(a, { wave: 'sawtooth', ...notes(L, 0.15), ftype: 'bandpass', q: 4, cut: rnd(260, 380), pan, verb: 0.15 / near });
}
// a bell on a buoy out in the bay, rung once to three times as the swell rocks it (each stroke damping the last): on D (the cove is in D minor),
// with a bell's partials (the hum an octave down, the minor third, the fifth and the octave up, all whole multiples
// of a tenth of the note, so one wave holds them) and its brightness dying away faster than its hum
function bell(a, pan, near = 1) {
  const f = 587.33 / 10, L = [], n = 1 + Math.floor(Math.random() * 3); let t = 0;
  for (let i = 0; i < n; i++) { const d = i < n - 1 ? rnd(1.1, 2) : 2.6; L.push([t, d, f, f, 0.05 * near * (i ? rnd(0.4, 0.8) : 1)]); t += d; }
  const im = new Float32Array(21); im[5] = 0.5; im[10] = 1; im[12] = 0.45; im[15] = 0.3; im[20] = 0.35;
  const wave = (a.bellWave ||= a.ctx.createPeriodicWave(new Float32Array(21), im));
  const cut = []; for (const [s, d] of L) cut.push([s, 4500], [s + d * 0.45, 1100]);
  voice(a, { wave, ...pings(L), cut, q: 0.5, pan, verb: 0.3 / near });
}
// water sloshing in the wreck's hull: two to four hollow "glug"s
function slosh(a, pan, near = 1) {
  const L = []; let t = 0;
  for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) { const f = rnd(230, 330); L.push([t, rnd(0.06, 0.1), [[0, f], [1, f * rnd(1.6, 2.1)]], 0.035 * near * rnd(0.6, 1)]); t += rnd(0.14, 0.3); }
  voice(a, { ...notes(L, 0.01), pan, verb: 0.15 });
}
// a drip into a tide pool under the rocks, once or twice
function drip(a, pan, near = 1) {
  const L = []; let t = 0;
  for (let i = 0, n = 1 + Math.floor(Math.random() * 2); i < n; i++) { const f = rnd(900, 1300); L.push([t, 0.05, f, f * 2, 0.025 * near]); t += rnd(0.5, 1.2); }
  voice(a, { ...pings(L), pan, verb: 0.3 });
}

// --- the sky: Starfall (G major's pentatonic, as its music) and the moon (C major) ---

const STAR = [86, 88, 91, 93, 95, 98, 100]; // D6 … E7
const CHIME = [79, 81, 83, 86, 88, 91, 93]; // G5 … A6
// a glass's ring: a sine with a little of its octave and twelfth, a touch of the fifth harmonic
function glassWave(a) {
  return (a.glassWave ||= a.ctx.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, 0.05, 0.1, 0, 0.04])));
}
// a soft square, as a little speaker beeps (odd harmonics, falling fast)
function beepWave(a) {
  return (a.beepWave ||= a.ctx.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, 0, 0.2, 0, 0.06])));
}
// a deep hum: a low note with enough of its overtones that a phone can suggest it
function humWave(a) {
  return (a.humWave ||= a.ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 0.5, 0.8, 0.6, 0.35, 0.2, 0.1])));
}

// the stars twinkling: one to three tiny glints high up and far off in the big sky
function twinkle(a, pan, near = 1) {
  const L = []; let t = 0;
  for (let i = 0, n = 1 + Math.floor(Math.random() * 3); i < n; i++) {
    const f = a.midi(STAR[Math.floor(Math.random() * STAR.length)]), d = rnd(0.15, 0.35);
    L.push([t, d, f, f, 0.03 * near * rnd(0.6, 1)]); t += d + rnd(0, 0.25);
  }
  voice(a, { ...pings(L), pan, verb: 0.6 });
}
// the glowing shards that hang under the islets, touched by the air: a few soft glassy clinks, tumbling
function shards(a, pan, near = 1) {
  const L = []; let t = 0, k = Math.floor(Math.random() * CHIME.length);
  for (let i = 0, n = 3 + Math.floor(Math.random() * 3); i < n; i++) {
    k = Math.max(0, Math.min(CHIME.length - 1, k + (Math.random() < 0.6 ? -1 : 1) * (1 + Math.floor(Math.random() * 2))));
    const f = a.midi(CHIME[k]), d = i < n - 1 ? rnd(0.18, 0.4) : 0.9;
    L.push([t, d, f, f, 0.038 * near * rnd(0.6, 1)]); t += d;
  }
  voice(a, { wave: glassWave(a), ...pings(L), pan, verb: 0.5 });
}
// a shooting star streaking across the sky from one side to the other: a soft breathy swish falling as it goes, and
// a few sparkles falling through the key in its wake
function meteor(a, pan, near = 1) {
  const d = rnd(1.1, 1.6), v = 0.04 * near, to = -pan * rnd(0.5, 0.9);
  voice(a, { wave: 'noise', env: [[0, 0], [d * 0.3, v], [d * 0.6, v * 0.5], [d, 0]], cut: [[0, rnd(2600, 3200)], [d, rnd(600, 800)]], ftype: 'bandpass', q: 1.4, pan: [pan, to], verb: 0.35 });
  const L = [], n = 3 + Math.floor(Math.random() * 3); let t = d * 0.3, k = Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++, k++) {
    const f = a.midi(STAR[STAR.length - 1 - Math.min(STAR.length - 1, k)]), g = i < n - 1 ? rnd(0.08, 0.14) : 0.3;
    L.push([t, g, f, f, 0.02 * near * (1 - i * 0.12)]); t += g;
  }
  voice(a, { ...pings(L), pan: [pan * 0.6, to], verb: 0.6 });
}

// the moon base's beeps: a little tune of two to four short soft beeps
const BEEPS = [[[0, 84], [0.17, 84]], [[0, 76], [0.11, 79], [0.22, 84]], [[0, 91], [0.16, 84]], [[0, 81], [0.09, 81], [0.18, 81], [0.27, 88]], [[0, 88], [0.2, 86], [0.4, 84]]];
function beeps(a, pan, near = 1) {
  const L = [], v = 0.01 * near;
  for (const [t, m] of BEEPS[Math.floor(Math.random() * BEEPS.length)]) { const f = a.midi(m); L.push([t, 0.07, [[0, f], [1, f]], v]); }
  voice(a, { wave: beepWave(a), ...notes(L, 0.004), pan, verb: 0.3 });
}
// the base's radio: a murmur of far-off chatter in the static, and the beep that ends a call (a Quindar tone, as
// the Apollo crews heard it)
function radio(a, pan, near = 1) {
  const d = rnd(0.8, 1.6), v = 0.024 * near, env = [[0, 0]];
  for (let t = 0.03; t < d; t += rnd(0.05, 0.13)) env.push([t, v * rnd(0.25, 1)]);
  env.push([d + 0.04, 0]);
  voice(a, { wave: 'noise', env, cut: rnd(1100, 1500), ftype: 'bandpass', q: 1.8, pan, verb: 0.15 });
  voice(a, { f: 2475, env: [[0, 0], [0.01, 0.0045 * near], [0.24, 0.0045 * near], [0.25, 0]], pan, verb: 0.2, at: d + 0.08 });
}
// the aerial on the base turning: a small motor whirring up, running and slowing, sometimes turning back after (a
// soft triangle, its pitch shaken fast so it purrs like gears)
function servo(a, pan, near = 1) {
  const L = [], f = rnd(230, 290), v = 0.008 * near;
  for (let t = 0, i = 0, n = Math.random() < 0.5 ? 1 : 2; i < n; i++) { const d = rnd(0.5, 0.9); L.push([t, d, [[0, f * 0.6], [0.2, f], [0.8, f * 1.05], [1, f * 0.7]], v]); t += d + rnd(0.3, 0.6); }
  voice(a, { wave: 'triangle', ...notes(L, 0.06), vib: [rnd(36, 44), f * 0.03], pan, verb: 0.2 });
}
// the airlock cycling: a muffled clunk and a long hiss of air, falling as the pressure evens out
function airlock(a, pan, near = 1) {
  a.tone({ f: rnd(95, 115), f2: 50, dur: 0.22, vol: 0.018 * near, attack: 0.004, lin: true, out: a.amb, pan, verb: 0.3 });
  const d = rnd(1.4, 2.2), v = 0.017 * near;
  voice(a, { wave: 'noise', env: [[0, 0], [0.18, v], [d * 0.5, v * 0.6], [d, 0]], cut: [[0, 1600], [d, 450]], ftype: 'bandpass', q: 0.9, pan, verb: 0.25, at: 0.1 });
}

// --- the weather: the Gale Cliffs (D major) and the Eye of the Storm (A minor) ---

// a skylark high over the downs: a long tumbling run of quick sweet notes, trills and slurs, far up
function skylark(a, pan, near = 1) {
  const L = [], v = 0.01 * near, dur = rnd(2.5, 4.5); let t = 0, f = rnd(2600, 3400);
  while (t < dur) {
    if (Math.random() < 0.25) { // a trill: one note again and again, quickly
      for (let i = 0, m = 3 + Math.floor(Math.random() * 4); i < m; i++, t += 0.045) L.push([t, 0.03, [[0, f], [1, f * 1.04]], v * rnd(0.6, 1)]);
    } else { // a note slurred up or down
      const d = rnd(0.04, 0.09);
      L.push([t, d, [[0, f], [1, f * rnd(0.8, 1.25)]], v * rnd(0.6, 1)]); t += d + rnd(0.01, 0.04);
    }
    f = Math.max(2200, Math.min(4600, f * rnd(0.85, 1.18)));
  }
  voice(a, { ...notes(L, 0.004), pan, verb: 0.3 });
}
// a kite's sail flapping in the wind: a quick rattle of soft flaps that swells and dies away
function kite(a, pan, near = 1) {
  const d = rnd(0.8, 1.5), v = 0.05 * near, env = [[0, 0]];
  for (let t = 0.02, on = true; t < d; t += rnd(0.022, 0.04), on = !on) env.push([t, on ? v * Math.sin(Math.PI * t / d) ** 0.5 * rnd(0.6, 1) : v * 0.15]);
  env.push([d + 0.03, 0]);
  voice(a, { wave: 'noise', env, cut: rnd(600, 900), ftype: 'bandpass', q: 0.9, pan, verb: 0.15 });
}
// a big wave booming into the foot of the cliffs far below, then washing back
function boom(a, pan, near = 1) {
  const d = rnd(2, 3), v = 0.08 * near;
  voice(a, { wave: 'noise', env: [[0, 0], [0.2, v], [0.6, v * 0.4], [1.2, v * 0.5], [d, 0]], cut: [[0, 160], [0.25, 380], [0.8, 700], [d, 300]], pan, verb: 0.2 });
}
// a crow on the ruins: two or three hoarse "caw"s, each falling away
function crow(a, pan, near = 1, k = 1) {
  const L = [], f = k * rnd(480, 560), v = 0.06 * near; let t = 0;
  for (let i = 0, n = 2 + Math.floor(Math.random() * 2); i < n; i++) { const d = rnd(0.22, 0.3); L.push([t, d, [[0, f * 0.92], [0.25, f], [1, f * 0.8]], v * (i ? rnd(0.75, 0.95) : 1)]); t += d + rnd(0.2, 0.32); }
  voice(a, { wave: 'sawtooth', ...notes(L, 0.02), vib: [rnd(55, 70), f * 0.06], ftype: 'bandpass', q: 1.6, cut: 1300, pan, verb: 0.25 / near });
}
// the lightning rod crackling with static at its tip: a quick, uneven spatter of sparks over a faint buzz on A
function crackle(a, pan, near = 1) {
  const d = rnd(0.4, 0.9), v = 0.07 * near, env = [[0, 0]];
  for (let t = 0.005; t < d;) { const s = rnd(0.004, 0.012); env.push([t, 0], [t + 0.001, v * Math.random() ** 2], [t + s, 0]); t += s + rnd(0.004, 0.05); }
  voice(a, { wave: 'noise', env, cut: rnd(2500, 3500), ftype: 'bandpass', q: 0.8, pan, verb: 0.2 });
  voice(a, { wave: 'sawtooth', f: 110, env: [[0, 0], [0.05, 0.004 * near], [d, 0.003 * near], [d + 0.1, 0]], cut: 600, pan, verb: 0.1 });
}

// --- the Keeper's Isle (C major, as its music) ---

const TUBES = [72, 74, 76, 79, 81, 84]; // C5 D5 E5 G5 A5 C6
// a chime tube's ring: its note and the tube's next two modes, about 2.76 and 5.40 times it, held as the 4th, 11th
// and 22nd harmonics of a quarter of its note (1 : 2.75 : 5.5), so one oscillator rings like a tube
function tubeWave(a) {
  if (a.tubeWave) return a.tubeWave;
  const im = new Float32Array(23); im[4] = 1; im[11] = 0.35; im[22] = 0.1;
  return (a.tubeWave = a.ctx.createPeriodicWave(new Float32Array(23), im));
}
// the wind chimes by the Lantern: a gust sets three to seven tubes tumbling against each other, a touch of air one or
// two; two voices take turns, so each tube rings on while the next is struck, and the last rings out
function chimes(a, pan, near = 1, many = false) {
  const n = many ? 3 + Math.floor(Math.random() * 5) : 1 + Math.floor(Math.random() * 2), at = [], L = [[], []];
  for (let i = 0, t = 0; i < n; i++, t += rnd(0.1, 0.45)) at.push(t);
  for (let i = 0, k = Math.floor(Math.random() * TUBES.length); i < n; i++) {
    k = (k + 1 + Math.floor(Math.random() * (TUBES.length - 1))) % TUBES.length; // another tube each time
    L[i % 2].push([at[i], i + 2 < n ? at[i + 2] : at[i] + rnd(2.2, 3), a.midi(TUBES[k]) / 4, 0.036 * near * rnd(0.5, 1)]);
  }
  for (const [j, l] of L.entries()) if (l.length) voice(a, { wave: tubeWave(a), ...rings(l, 0.9), pan: pan * (j ? 0.6 : 1), verb: 0.45 });
}
// a white dove taking off: its wings clapping a few times, then gliding away
function wings(a, pan, near = 1) {
  const v = 0.07 * near, env = [[0, 0]]; let t = 0.01;
  for (let i = 0, n = 3 + Math.floor(Math.random() * 4); i < n; i++) { env.push([t, v * (1 - i * 0.08)], [t + 0.025, v * 0.1]); t += rnd(0.07, 0.1); }
  env.push([t + 0.05, 0]);
  voice(a, { wave: 'noise', env, cut: rnd(400, 650), ftype: 'bandpass', q: 0.8, pan: [pan, pan * 0.3], verb: 0.2 });
}
// the Lantern's crystal singing softly to itself: one glassy note of the key swelling, ringing a while and fading
function lantern(a, pan, near = 1) {
  const f = a.midi(TUBES[Math.floor(Math.random() * 5)] + 12), v = 0.012 * near, d = rnd(3.5, 5);
  voice(a, { wave: glassWave(a), f, env: [[0, 0], [0.9, v], [d * 0.55, v * 0.7], [d, 0]], pan: pan * 0.3, verb: 0.55 });
}

// ---------- the worlds ----------

// Each world: its bed (layers and their weather) and its events: [weight, what, nearest, farthest, answer]
// picked at random every `gap` seconds (not the same twice running). answer: [chance, [after s], who] for one that
// sometimes answers from the other side: a neighbour a little higher or lower, a lamb its sheep, a second owl.
const reply = [0.3, [1, 2.2], (a, ev, pan, near, far) => ev(a, -pan * 0.8, rnd(far, near), rnd(0.92, 1.08))];
const bleat = [0.4, [0.9, 1.6], (a, ev, pan, near, far) => lamb(a, -pan * 0.6, rnd(far, near))];
const hoo = [0.35, [3.2, 4.5], (a, ev, pan) => owl(a, -pan, 0.55, 0.9)];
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
    events: [[3, blackbird, 1, 0.5, reply], [2, sparrow, 1, 0.5, reply], [1.4, feebee, 1, 0.6, reply], [1.2, trill, 1, 0.6, reply], [0.35, cuckoo, 1, 0.7], [0.3, bee, 1, 0.8]],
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
    events: [[2.5, sparrow, 1, 0.5, reply], [1.4, blackbird, 1, 0.5, reply], [0.8, dove, 1, 0.7], [0.6, moo, 1, 0.7], [0.9, baa, 1, 0.7, bleat], [0.8, hen, 1, 0.7], [0.8, creak, 1, 0.8]],
  },
  // a cold wind over the ice that rises and falls, brighter in the gusts (one layer in the middle: a wide one cost
  // more and sounded no colder), and in it two soft howls, one each side,
  // that slide up as they swell and sink as they die down, crossing each other (noise bands a fifth of an octave
  // wide between 260 and 820 Hz: a hollow "oooo", never a whistle); out on the ice the lake singing, crystals
  // tinkling, now and then a far-off crack and boom
  frost: {
    bed(a, B) {
      const air = layer(a, B, 'bandpass', 600, 0.6, 0.01, 0, true);
      const howl = layer(a, B, 'bandpass', 380, 5, 0.01, -0.45), howl2 = layer(a, B, 'bandpass', 520, 5, 0.008, 0.45);
      weather(B, [[air.f, 380, 1100, 'log'], [air.g, 0.0068, 0.03, 1.4]], { p: 0.5, up: 0.8, down: 2 });
      weather(B, [[howl.f, 260, 600, 'log'], [howl.g, 0.024, 0.16, 1.5]], { p: 0.45, up: 1.2, down: 2.6, hold: [1.5, 3.5], gap: [2.5, 6] });
      weather(B, [[howl2.f, 380, 820, 'log'], [howl2.g, 0.018, 0.12, 1.6]], { p: 0.4, up: 1.4, down: 3, hold: [1.5, 3.5], gap: [3, 7] });
    },
    gap: [3.5, 8],
    events: [[1.6, singing, 1, 0.6], [1.6, tinkle, 1, 0.6], [0.5, crack, 1, 0.6]],
  },
  // a hushed snowy forest: wind soughing softly high in the pines, rising and falling slowly; an owl and sometimes
  // another answering far off, a bullfinch piping, a coal tit, snow sliding off a branch, a woodpecker drumming far
  // away, a trunk creaking in the cold
  frostwood: {
    bed(a, B) {
      const sough = layer(a, B, 'bandpass', 500, 0.6, 0.008);
      const tops = layer(a, B, 'bandpass', 1500, 0.8, 0.0005);
      weather(B, [[sough.f, 360, 850, 'log'], [sough.g, 0.009, 0.033, 1.3], [tops.g, 0.0009, 0.0075, 1.6]], { p: 0.4, up: 1.6, down: 3, hold: [2, 4], gap: [3, 7] });
    },
    gap: [4, 9],
    events: [[1, owl, 1, 0.6, hoo], [1.3, bullfinch, 1, 0.5, reply], [1, tit, 1, 0.5, reply], [1, snowfall, 1, 0.5], [0.5, woodpecker, 0.7, 0.4], [0.6, trunk, 1, 0.6]],
  },
  // a sunny lagoon's shore: waves breaking gently along the sand, now to one side now to the other, each coming up
  // bright and washing back slowly, darker as it goes, and between them the sea's low wash; gulls far and near,
  // sandpipers running along the water's edge, a fish jumping in the lagoon
  reef: {
    bed(a, B) {
      for (const [pan, after] of [[-0.55, 0], [0.55, rnd(2.5, 5)]]) {
        const w = layer(a, B, 'lowpass', 400, 0.6, 0.01, pan, true);
        weather(B, [[w.f, 380, 3200, 'log'], [w.g, 0.02, 0.13, 1.3, 1.8]], { p: 1, lo: [0, 0.12], hi: [0.5, 1], up: 0.7, down: 1.6, hold: [0.9, 1.6], gap: [3.5, 7.5], after });
      }
    },
    gap: [3, 7],
    events: [[2, gull, 1, 0.4, reply], [1.2, sandpiper, 1, 0.5, reply], [0.7, splash, 1, 0.6]],
  },
  // a deep, rocky bay: a slower, darker sea surging in against the rocks and draining off them, to each side, kept
  // a little softer so the wreck is heard: its timbers groaning as the swell rocks it and water sloshing in its
  // hull; gulls, a bell on a buoy out in the bay, now and then a drip into a tide pool
  cove: {
    bed(a, B) {
      for (const [pan, after] of [[-0.5, 0], [0.5, rnd(3, 6)]]) {
        const w = layer(a, B, 'lowpass', 300, 0.8, 0.01, pan, true);
        weather(B, [[w.f, 260, 2300, 'log'], [w.g, 0.016, 0.1, 1.2, 1.9]], { p: 1, lo: [0, 0.12], hi: [0.55, 1], up: 1, down: 2, hold: [1.2, 2.2], gap: [5, 9], after });
      }
    },
    gap: [3, 7],
    events: [[2, hull, 1, 0.6], [1.5, gull, 1, 0.4, reply], [1, slosh, 1, 0.6], [0.6, bell, 0.8, 0.5], [0.6, drip, 1, 0.6]],
  },
  // high above a sea of cloud at night: a slow, faint breath of air, and the crystals singing in it, a soft glassy
  // note swelling in to one side and fading, then on the other, each time another note of the key, shimmering; the
  // stars twinkling far off, the shards under the islets clinking, now and then a shooting star swishing across
  starfall: {
    bed(a, B) {
      const air = layer(a, B, 'bandpass', 700, 0.5, 0.006);
      weather(B, [[air.f, 450, 1000, 'log'], [air.g, 0.01, 0.04, 1.4]], { p: 0.35, up: 2, down: 3.5, hold: [2, 4], gap: [3, 7] });
      glow(a, B, [79, 81, 83, 86, 88, 91, 93], 0.0085, side() * 0.5, { after: rnd(0.5, 3) });
    },
    gap: [1.5, 4],
    events: [[3, twinkle, 1, 0.5], [1.2, shards, 1, 0.6], [0.6, meteor, 1, 0.6]],
  },
  // the void's hum: a deep A and the E above it, the E a hair sharp so their overtones throb slowly together, each
  // breathing on its own (no noise: there is no air); the base beeping now and then, its radio murmuring and ending
  // a call with a beep, its aerial whirring round, the airlock hissing; once in a while a shooting star
  moon: {
    bed(a, B) {
      const c = a.ctx;
      for (const [f, lo, hi] of [[55, 0.005, 0.013], [82.6, 0.0035, 0.009]]) {
        const o = c.createOscillator(), g = c.createGain();
        o.setPeriodicWave(humWave(a)); o.frequency.value = f;
        o.connect(g).connect(B.out); o.start(); B.stop.push(o);
        weather(B, [[g.gain, lo, hi, 1.2]], { p: 0.4, lo: [0.1, 0.5], up: 2.5, down: 4, hold: [2, 5], gap: [3, 8] });
      }
    },
    gap: [3, 7],
    events: [[2, beeps, 1.5, 0.9], [0.8, radio, 1.5, 0.9], [0.8, servo, 1.5, 0.9], [0.5, airlock, 1.35, 0.9], [0.4, meteor, 1.2, 0.75]],
  },
  // a fresh wind over the cliff tops, gusting and brighter in the gusts, and far below the sea breaking at the foot
  // of the cliffs; gulls wheeling, a skylark singing high over the downs, a kite's sail flapping, now and then a big
  // wave booming into the rocks
  cliffs: {
    bed(a, B) {
      const air = layer(a, B, 'bandpass', 700, 0.6, 0.01);
      weather(B, [[air.f, 480, 1300, 'log'], [air.g, 0.012, 0.068, 1.4]], { p: 0.5, up: 0.7, down: 2 });
      const sea = layer(a, B, 'lowpass', 300, 0.7, 0.01, 0, true);
      weather(B, [[sea.f, 220, 650, 'log'], [sea.g, 0.022, 0.09, 1.2, 1.6]], { p: 1, lo: [0, 0.15], hi: [0.5, 0.9], up: 1.2, down: 2.4, hold: [1, 2], gap: [5, 9] });
    },
    gap: [3, 7],
    events: [[2, gull, 1, 0.5, reply], [1.2, skylark, 1, 0.6], [1, kite, 1, 0.6], [0.6, boom, 1, 0.6]],
  },
  // rain driven across the plateau by a wild wind: the rain pattering on the stones, heavier as the wind gusts;
  // crows on the ruins, the lightning rod crackling with static, drips off the lintels, the sea booming far below
  // (the thunder is the effects')
  storm: {
    bed(a, B) {
      const c = a.ctx, s = c.createBufferSource(), rain = c.createGain();
      s.buffer = rainNoise(a); s.loop = true; rain.gain.value = 0.02;
      s.connect(rain).connect(B.out); s.start(c.currentTime, Math.random() * 6); B.stop.push(s);
      const wind = layer(a, B, 'bandpass', 450, 0.7, 0.01);
      weather(B, [[wind.f, 260, 750, 'log'], [wind.g, 0.0125, 0.052, 1.5], [rain.gain, 0.0145, 0.027, 1]], { p: 0.55, up: 0.8, down: 2.2 });
    },
    gap: [3, 7],
    events: [[1.5, crow, 1, 0.5, reply], [1, crackle, 1, 0.6], [1.2, drip, 1.8, 1.1], [0.6, boom, 1.2, 0.8]],
  },
  // a high breeze over the plaza, coming and going, and in its gusts the wind chimes by the Lantern ringing; a white
  // dove cooing, or taking off with a clap of wings; the Lantern's crystal singing softly to itself
  nexus: {
    bed(a, B) {
      const air = layer(a, B, 'bandpass', 800, 0.6, 0.01, 0, true);
      weather(B, [[air.f, 550, 1300, 'log'], [air.g, 0.0068, 0.034, 1.4]], { p: 0.45, up: 1, down: 2.5, onGust: () => chimes(a, side() * rnd(0.2, 0.6), rnd(0.7, 1), true) });
    },
    gap: [4, 9],
    events: [[1.5, chimes, 0.8, 0.5], [1, dove, 0.8, 0.5], [0.7, wings, 1, 0.6], [0.6, lantern, 1, 0.8]],
  },
};

export class Ambience {
  // --- the ambient bed: each world's layers and weather; the old bed fades out and its nodes are stopped ---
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
    WORLDS[this.world]?.bed(this, B);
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
    const W = WORLDS[this.world];
    if (!W || !B) { this.ambEventT = 5; return; }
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
    const ans = e[4];
    if (ans && r() < ans[0]) B.later.push([this.ctx.currentTime + rnd(...ans[1]), () => ans[2](this, ev, pan, near, far)]);
    this.ambEventT = rnd(...W.gap);
  }
}
