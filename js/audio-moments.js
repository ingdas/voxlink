// Sounds for moments that had none (opening the menus, portals, Kubo's chatter, …): one-shots and short phrases, as
// js/audio-sfx.js. Copied onto Audio (js/audio.js), so `this` is the game's Audio.

// Kubo's voice sings in the key of the world's music: the root of a major pentatonic that sits in its chords (the
// same as the links' in js/audio-sfx.js)
const KEY = { meadow: 0, farm: 7, frost: 2, frostwood: 0, reef: 5, cove: 5, starfall: 0, moon: 0, cliffs: 2, storm: 0, nexus: 0 };
const PENT = [0, 2, 4, 7, 9];
const pick = a => a[Math.floor(Math.random() * a.length)];
// small per-play variation: a factor within ±p, a level within ±dB
const jit = p => 1 + (Math.random() * 2 - 1) * p;
const lvl = dB => Math.pow(10, (Math.random() * 2 - 1) * dB / 20);

// the world's pentatonic (MIDI notes) from lo to hi
function scale(world, lo, hi) {
  const key = KEY[world] ?? 0, out = [];
  for (let n = lo; n <= hi; n++) if (PENT.includes((n - key + 12) % 12)) out.push(n);
  return out;
}
// the notes Kubo's voice moves between: the world's pentatonic from C5 to C6 (523–1047 Hz, a small bright voice)
const kuboNotes = world => scale(world, 72, 84);

// A struck or blown note: a sine whose pitch is wobbled by another sine `ratio` times as fast, the wobble (index)
// dying away within idur, so it starts with overtones and mellows to a pure tone; f2: a glide over the note. It rises
// in a straight line from silence over the attack and goes out through the core's send (pan, verb, wet), or into out
// (a bus several notes share: see bus).
function note(a, { f, f2 = 0, ratio = 2, index = 0.8, idur = 0.08, t = 0, dur = 0.3, vol = 0.05, attack = 0.005, verb = 0, wet = 0, pan = 0, out = null }) {
  const c = a.ctx; if (!c || c.state !== 'running') return;
  const t0 = c.currentTime + t, dev = index * f * ratio;
  const o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  if (index > 0) {
    const m = c.createOscillator(), mg = c.createGain();
    m.frequency.setValueAtTime(f * ratio, t0);
    if (f2) m.frequency.exponentialRampToValueAtTime(f2 * ratio, t0 + dur);
    mg.gain.setValueAtTime(dev, t0);
    mg.gain.exponentialRampToValueAtTime(dev * 0.01, t0 + idur);
    m.connect(mg).connect(o.frequency);
    m.start(t0); m.stop(t0 + idur + 0.02);
  }
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  if (out) g.connect(out); else a.send(g, { pan, verb, wet });
  o.start(t0); o.stop(t0 + dur + 0.02);
}
// one gain several notes go into, sent once (its echo and room sends shared); null without a running context
function bus(a, opts) {
  const c = a.ctx; if (!c || c.state !== 'running') return null;
  const g = c.createGain();
  a.send(g, opts);
  return g;
}

// One voice for a run of syllables, [{ at, d, f, f2, i, vol }] (at: seconds from now), played by the game's Audio a:
// a sine whose pitch is modulated by a sine at twice its frequency (odd partials only: a soft, hollow "oo" that opens
// into "ah" as the index rises), the index falling through each syllable so it starts a little bright and mellows.
// Each syllable scoops up into its note and slides on to f2. Four nodes however many syllables. (Plain functions,
// not methods: nothing but the sounds lands on Audio.)
function kuboVoice(a, syl) {
  const c = a.ctx; if (!c || c.state !== 'running' || !syl.length) return;
  const t0 = c.currentTime + 0.005;
  const car = c.createOscillator(), mod = c.createOscillator(), idx = c.createGain(), amp = c.createGain();
  car.type = mod.type = 'sine';
  amp.gain.setValueAtTime(0, t0);
  idx.gain.setValueAtTime(0, t0);
  for (const s of syl) {
    const t = t0 + s.at, scoop = Math.min(0.03, s.d * 0.4);
    car.frequency.setValueAtTime(s.f * 0.95, t);
    car.frequency.exponentialRampToValueAtTime(s.f, t + scoop);
    car.frequency.exponentialRampToValueAtTime(s.f2, t + s.d);
    mod.frequency.setValueAtTime(s.f * 1.9, t);
    mod.frequency.exponentialRampToValueAtTime(s.f * 2, t + scoop);
    mod.frequency.exponentialRampToValueAtTime(s.f2 * 2, t + s.d);
    idx.gain.setValueAtTime(s.i * 2 * s.f, t); // (the index is the deviation over the modulator's frequency, 2f)
    idx.gain.exponentialRampToValueAtTime(s.i * 0.7 * s.f2, t + s.d);
    amp.gain.setValueAtTime(0, t); // (a linear rise from silence: an exponential one ends in a sharp corner)
    amp.gain.linearRampToValueAtTime(s.vol, t + 0.01);
    amp.gain.exponentialRampToValueAtTime(s.vol * 0.55, t + s.d * 0.6);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + s.d);
  }
  const end = t0 + Math.max(...syl.map(s => s.at + s.d)) + 0.03;
  mod.connect(idx).connect(car.frequency);
  car.connect(amp).connect(a.sfx);
  car.start(t0); mod.start(t0);
  car.stop(end); mod.stop(end);
}

// A breath of air: noise through a band that glides from freq to f2 and a lowpass a little above it (so the air has
// no hiss on top), rising in a straight line over the attack and dying away exponentially.
function air(a, { t = 0, dur = 0.2, vol = 0.1, freq = 600, f2 = 0, q = 1, attack = 0.02, verb = 0, pan = 0 }) {
  const c = a.ctx; if (!c || c.state !== 'running') return;
  const t0 = c.currentTime + t;
  const s = c.createBufferSource(); s.buffer = a.noiseBuf;
  const bp = c.createBiquadFilter(), lp = c.createBiquadFilter();
  bp.type = 'bandpass'; bp.Q.value = q; lp.type = 'lowpass'; lp.Q.value = 0.5;
  bp.frequency.setValueAtTime(freq, t0); lp.frequency.setValueAtTime(freq * 2, t0);
  if (f2) { bp.frequency.exponentialRampToValueAtTime(f2, t0 + dur); lp.frequency.exponentialRampToValueAtTime(f2 * 2, t0 + dur); }
  const g = c.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(bp).connect(lp).connect(g);
  a.send(g, { pan, verb });
  s.start(t0, Math.random() * 0.3); s.stop(t0 + dur + 0.02);
}

export class Moments {
  // Kubo says something (a new speech bubble): a short babble, two to five syllables by the line's length, never
  // words. Statements fall at the end, questions rise, exclamations sit a step higher. Quieter than the effects.
  babble(text = '') {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const plain = String(text).replace(/<[^>]+>/g, '').trim();
    let len = 0;
    for (const ch of plain) len += ch.codePointAt(0) > 0x2e7f ? 2.6 : 1; // dense scripts carry more per character
    const end = plain.slice(-1), ask = /[?？]/.test(end), cry = /[!！]/.test(end);
    const n = Math.max(2, Math.min(5, 1 + Math.round(len / 24)));
    const notes = kuboNotes(this.world), top = notes.length - 1;
    let k = Math.min(top - 1, 1 + Math.floor(Math.random() * 2) + (cry ? 1 : 0));
    const syl = [];
    let at = 0;
    for (let j = 0; j < n; j++) {
      const last = j === n - 1;
      if (j) k = Math.max(0, Math.min(top - (last ? 0 : 1), k + pick(j === 1 ? [1, 1, 2, -1] : [-1, -1, 1, 2, -2])));
      if (last && ask) k = Math.max(0, Math.min(top - 1, k - 1));
      const f = this.midi(notes[k]) * (1 + (Math.random() - 0.5) * 0.02);
      const d = last ? 0.11 + Math.random() * 0.04 : 0.05 + Math.random() * 0.035;
      const f2 = last ? f * Math.pow(2, (ask ? 5 : cry ? -1 : -3) / 12) : f * Math.pow(2, pick([-1, 0.5, 1, -0.5]) / 12);
      const vol = 0.036 * (j === 0 ? 1 : 0.8 + Math.random() * 0.15) * (last && !ask ? 0.85 : 1);
      syl.push({ at, d, f, f2, i: 0.5 + Math.random() * 0.6, vol });
      at += d + 0.025 + Math.random() * 0.03;
    }
    kuboVoice(this, syl);
  }

  // One syllable of the same voice, for Kubo's lines typing out on the talk screen (called every few letters): the
  // pitch wanders a step or two from the last syllable, and a pause of half a second starts a new phrase.
  syllable() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const now = c.currentTime, notes = kuboNotes(this.world), top = notes.length - 1;
    const s = this.sylState || (this.sylState = { at: -9, k: 2 });
    s.k = now - s.at > 0.5 ? 1 + Math.floor(Math.random() * 2) : Math.max(0, Math.min(top - 1, s.k + pick([-2, -1, -1, 1, 1, 2])));
    s.at = now;
    const f = this.midi(notes[s.k]) * (1 + (Math.random() - 0.5) * 0.02), d = 0.05 + Math.random() * 0.025;
    kuboVoice(this, [{ at: 0, d, f, f2: f * Math.pow(2, pick([-1, 0.5, 1]) / 12), i: 0.45 + Math.random() * 0.5, vol: 0.02 * (0.85 + Math.random() * 0.15) }]);
  }

  // ---- while you build ----
  // A block flies from your hand to its bubble (the link rings when it gets there): a soft airy "fwip" of air
  // rising in pitch as it leaves, swelling and gone within a quarter of a second, a little longer for a long throw.
  // No note of its own, so it sits under the link's. dur: the flight's length (s).
  blockFly(dur = 0.45) {
    const p = jit(0.06), len = Math.min(0.3, 0.15 + dur * 0.12);
    air(this, { dur: len, vol: 0.16 * lvl(1), freq: 480 * p, f2: 1600 * p, q: 1.1, attack: len * 0.45, verb: 0.05 });
  }

  // The magnet pulls n blocks into the backpack: a soft hum rising an octave and throbbing faster as it draws them in
  // ("wowowow"), then a little wooden tick for each block as it arrives, climbing the world's scale. One sound
  // however many blocks (grab() is told to keep its own pickup sound to itself).
  magnet(n = 1) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t0 = c.currentTime + 0.005, D = 0.42, g0 = lvl(1);
    const car = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain(), trem = c.createGain(), amp = c.createGain();
    car.type = 'triangle';
    car.frequency.setValueAtTime(262, t0);
    car.frequency.exponentialRampToValueAtTime(523, t0 + D * 0.8);
    lfo.frequency.setValueAtTime(9, t0);
    lfo.frequency.exponentialRampToValueAtTime(22, t0 + D);
    trem.gain.value = 0.62; depth.gain.value = 0.38; // the throb: the level swings between a quarter and all of it
    lfo.connect(depth).connect(trem.gain);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(0.18 * g0, t0 + 0.12);
    amp.gain.setValueAtTime(0.18 * g0, t0 + 0.24);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + D);
    car.connect(trem).connect(amp);
    this.send(amp, { verb: 0.08 });
    car.start(t0); lfo.start(t0); car.stop(t0 + D + 0.02); lfo.stop(t0 + D + 0.02);
    // the blocks landing in the backpack: one oscillator, a knock (a quick drop in pitch, dying in 60 ms) per block
    const notes = scale(this.world, 74, 88), tick = c.createOscillator(), tg = c.createGain();
    tg.gain.setValueAtTime(0, t0);
    for (let k = 0; k < Math.min(n, 6); k++) {
      const t = t0 + 0.2 + k * 0.075, f = this.midi(notes[Math.min(notes.length - 1, 1 + k)]) * jit(0.01);
      tick.frequency.setValueAtTime(f * 1.1, t);
      tick.frequency.exponentialRampToValueAtTime(f, t + 0.02);
      tg.gain.setValueAtTime(0, t);
      tg.gain.linearRampToValueAtTime(0.12 * g0, t + 0.003);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    }
    tick.connect(tg);
    this.send(tg, { verb: 0.1 });
    tick.start(t0); tick.stop(t0 + 0.2 + Math.min(n, 6) * 0.075 + 0.05);
  }

  // Kubo Express sends your blocks off: a little train whistle, two soft "toots" of a two-note chord in the world's
  // key, the second higher and longer ("toot-toooot"), with a breath of air in each. (Each block then flies with
  // its own fwip.)
  express() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t0 = c.currentTime + 0.005, n = kuboNotes(this.world), g0 = lvl(1);
    const o1 = c.createOscillator(), o2 = c.createOscillator(), amp = c.createGain();
    const toots = [[0, 0.1, n[1], n[3]], [0.14, 0.26, n[2], n[4]]];
    amp.gain.setValueAtTime(0, t0);
    for (const [at, d, a, b] of toots) {
      const t = t0 + at;
      for (const [o, m] of [[o1, a], [o2, b]]) {
        const f = this.midi(m);
        o.frequency.setValueAtTime(f * 0.97, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      }
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(0.022 * g0, t + 0.025);
      amp.gain.setValueAtTime(0.022 * g0, t + d - 0.05);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + d);
      this.noise({ t: at, dur: d, vol: 0.012 * g0, freq: 2600, q: 1.5, attack: 0.02, lin: true });
    }
    o1.connect(amp); o2.connect(amp);
    this.send(amp, { verb: 0.15 });
    o1.start(t0); o2.start(t0); o1.stop(t0 + 0.42); o2.stop(t0 + 0.42);
  }

  // ---- after a figure ----
  // a new star from the results card lands in the world's star count: a small bright "ting", a step higher for each
  // that lands close after the one before
  starLand() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const now = c.currentTime, n = scale(this.world, 86, 98);
    this.starLandK = now - (this.starLandT ?? -9) < 0.8 ? Math.min(n.length - 1, this.starLandK + 1) : 1;
    this.starLandT = now;
    note(this, { f: this.midi(n[this.starLandK]), ratio: 3.5, index: 0.6, idur: 0.06, dur: 0.45, vol: 0.037, attack: 0.003, verb: 0.15 });
  }
  // a finished figure taken apart for a fresh run (Rebuild): a soft puff of air as its blocks scatter, and three
  // notes rising in the world's key ("here we go")
  rebuild() {
    const n = kuboNotes(this.world);
    this.noise({ dur: 0.4, vol: 0.06, freq: 1600, f2: 450, q: 0.8, type: 'lowpass', attack: 0.02, lin: true });
    [n[0], n[2], n[4]].forEach((m, i) => note(this, { f: this.midi(m), index: 0, t: 0.06 + i * 0.075, dur: i === 2 ? 0.45 : 0.22, vol: 0.06, verb: 0.12 }));
  }
  // a finished figure landing from one of its hops, d metres away (heard within 22 m): a soft wooden "bump", a low
  // thump under a hollow knock, fainter with distance. (It was a 150 Hz sine that phones can't play.)
  figureHop(d = 10) {
    const k = 1 - d / 22;
    if (k <= 0) return;
    const p = jit(0.04), g = 0.72 * k * lvl(1);
    this.tone({ f: 230 * p, f2: 120, dur: 0.15, vol: 0.13 * g, attack: 0.003, lin: true });
    this.tone({ f: 390 * p, f2: 355 * p, dur: 0.07, vol: 0.05 * g, attack: 0.003, lin: true });
    this.noise({ dur: 0.07, vol: 0.05 * g, freq: 520, q: 0.7, type: 'lowpass', attack: 0.003, lin: true });
  }
  // back on a finished figure's island: it is glad to see you (and hops twice): two quick rising chirps, t from now
  figureHello(t = 0) {
    const n = kuboNotes(this.world);
    note(this, { f: this.midi(n[2]) * 0.94, f2: this.midi(n[2]), ratio: 2, index: 0.6, idur: 0.06, t, dur: 0.1, vol: 0.045 });
    note(this, { f: this.midi(n[4]) * 0.94, f2: this.midi(n[4]), ratio: 2, index: 0.6, idur: 0.06, t: t + 0.1, dur: 0.16, vol: 0.05 });
  }

  // ---- Puzzler mode ----
  // a carried block snapped onto a loose one on the ground (a chunk grows): a crisp little click and a wooden knock,
  // then a soft ring on a note of the world's key, quieter than a link (nothing is built yet)
  chunkSnap() {
    const p = jit(0.03), g = lvl(1), n = scale(this.world, 67, 79);
    this.noise({ dur: 0.025, vol: 0.045 * g, freq: 2400 * p, q: 1.6, attack: 0.002, lin: true });
    this.tone({ f: 560 * p * 1.1, f2: 560 * p, dur: 0.08, vol: 0.09 * g, attack: 0.003, lin: true });
    note(this, { f: this.midi(pick(n.slice(2))), ratio: 3, index: 0.6, idur: 0.06, t: 0.03, dur: 0.3, vol: 0.032 * g, verb: 0.1 });
  }
  // a carried chunk lands on the figure: after its first block's link, the rest seat one after another, a quick
  // run of soft wooden ticks (one per block, up to eight) settling down the world's scale. n: blocks in the chunk
  chunkLand(n = 2) {
    const c = this.ctx; if (!c || c.state !== 'running' || n < 2) return;
    const t0 = c.currentTime + 0.09, notes = scale(this.world, 74, 91), k = Math.min(n - 1, 7);
    const o = c.createOscillator(), g = c.createGain();
    g.gain.setValueAtTime(0, t0);
    for (let j = 0; j < k; j++) {
      const t = t0 + j * 0.045, f = this.midi(notes[Math.max(0, notes.length - 2 - j)]) * jit(0.01);
      o.frequency.setValueAtTime(f * 1.08, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.015);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.06 * (1 - j * 0.07), t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04); // (gone before the next one starts)
    }
    o.connect(g);
    this.send(g, { verb: 0.12 });
    o.start(t0); o.stop(t0 + k * 0.045 + 0.06);
  }

  // ---- the tutorial ----
  // a step learnt (looked around, walked, grabbed, linked): a soft bell and a note a fifth above it, "pling"
  stepDone() {
    const n = scale(this.world, 79, 96);
    note(this, { f: this.midi(n[1]), ratio: 3.5, index: 0.55, idur: 0.07, dur: 0.5, vol: 0.047, verb: 0.15 });
    note(this, { f: this.midi(n[4]), index: 0, t: 0.07, dur: 0.45, vol: 0.026, verb: 0.2 });
  }

  // ---- the Keeper's Isle ----
  // a world opens: its gate sinks into the bridge (a soft stone grinding, quickening as it goes down over 1.4 s, and
  // a low bump as it is gone); its portal then wakes with the star's chime (played by nexus.js)
  gateOpen() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t0 = c.currentTime + 0.005;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const bp = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain();
    bp.type = 'bandpass'; bp.Q.value = 2; lp.type = 'lowpass'; lp.frequency.value = 1000;
    bp.frequency.setValueAtTime(520, t0);
    bp.frequency.exponentialRampToValueAtTime(300, t0 + 1.4);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.06, t0 + 0.35);
    g.gain.linearRampToValueAtTime(0.17, t0 + 1.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);
    s.connect(bp).connect(lp).connect(g);
    this.send(g, { verb: 0.1 });
    s.start(t0, Math.random() * 0.3); s.stop(t0 + 1.6);
    this.tone({ t: 1.38, f: 240, f2: 130, dur: 0.2, vol: 0.09, attack: 0.004, lin: true });
    this.tone({ t: 1.38, f: 420, f2: 380, dur: 0.1, vol: 0.05, attack: 0.004, lin: true, verb: 0.15 });
  }

  // ---- the Workshop's editor ----
  // a block put on the plate: a wooden "tok", higher the higher it sits (y: its layer, 0 on the plate), on the
  // world's pentatonic
  wsPlace(y = 0) {
    const n = scale(this.world, 62, 98), f = this.midi(n[Math.min(n.length - 1, 1 + Math.round(y * 0.45))]) * jit(0.01), g = lvl(1);
    this.noise({ dur: 0.02, vol: 0.04 * g, freq: 1600, q: 1.4, attack: 0.002, lin: true });
    this.tone({ f: f * 1.05, f2: f, dur: 0.09, vol: 0.12 * g, attack: 0.003, lin: true });
    this.tone({ f: f * 2.62, dur: 0.035, vol: 0.022 * g, attack: 0.003, lin: true });
  }
  // a block painted a new colour: a drop of paint, a quick "plip" rising, with a breath of a brush stroke
  wsPaint() {
    const p = jit(0.05);
    air(this, { dur: 0.08, vol: 0.06, freq: 1500 * p, f2: 2400 * p, q: 1.2, attack: 0.02 });
    this.tone({ f: 700 * p, f2: 1250 * p, dur: 0.07, vol: 0.09, attack: 0.004, lin: true });
  }
  // a long press focuses the view on a spot (a ring pings there): a small soft bell
  wsFocus() {
    const n = scale(this.world, 76, 90);
    note(this, { f: this.midi(n[2]), ratio: 3.5, index: 0.5, idur: 0.05, dur: 0.35, vol: 0.05, verb: 0.12 });
  }
  // a colour picked on the palette: each colour its own soft note, so the palette plays like a little xylophone
  // (k: its place on the palette)
  wsColor(k = 0) {
    const n = scale(this.world, 72, 100), f = this.midi(n[((k % n.length) + n.length) % n.length]);
    this.tone({ f: f * 1.06, f2: f, dur: 0.07, vol: 0.05, attack: 0.003, lin: true });
    this.tone({ f: f * 3.9, dur: 0.025, vol: 0.008, attack: 0.002, lin: true });
  }

  // ---- going places (the flash of light between the Keeper's Isle, the worlds and the Garden: nexus.js warp) ----
  // the flash fills: a quick harp-like run up the scale of the world you leave, six soft notes in 0.2 s rising into
  // the light (under the gust of air that carries you), gone before the new world's chord comes in
  warpGo() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const n = scale(this.world, 69, 88).slice(0, 6), t0 = c.currentTime + 0.01, step = 0.04, g = lvl(1);
    const out = bus(this, { wet: 0.12 });
    // two voices taking turns, so each note rings on under the next and has died away before its voice plays again
    [0, 1].forEach(v => {
      const o = c.createOscillator(), k = c.createGain();
      k.gain.setValueAtTime(0, t0);
      for (let i = v; i < n.length; i += 2) {
        const t = t0 + i * step, last = i >= n.length - 2;
        o.frequency.setValueAtTime(this.midi(n[i]), t);
        k.gain.setValueAtTime(0, t);
        k.gain.linearRampToValueAtTime((0.024 + i * 0.005) * g, t + 0.004);
        k.gain.exponentialRampToValueAtTime(0.0001, t + (last ? 0.22 : 2 * step - 0.004));
      }
      o.connect(k).connect(out);
      o.start(t0); o.stop(t0 + n.length * step + 0.25);
    });
  }
  // the flash clears on the new place: a soft warm chord in its music's key, its root, third and fifth swelling in
  // one after another from below and the octave above blooming last, like a breath in ("you're here"); dry, it is
  // short, and softer than a star
  warpArrive() {
    const key = KEY[this.world] ?? 0, r = 60 + key, g = lvl(1);
    const out = bus(this, { wet: 0.08 });
    if (!out) return;
    [0, 4, 7].forEach((d, i) => note(this, { f: this.midi(r + d), index: 0, t: 0.05 + i * 0.035, attack: 0.06, dur: 1.3 - i * 0.1, vol: 0.027 * g, out }));
    note(this, { f: this.midi(r + 12), ratio: 2, index: 0.5, idur: 0.25, t: 0.17, attack: 0.05, dur: 1.2, vol: 0.021 * g, out });
  }

  // ---- floating up, and tools charged ----
  // floating up in an updraft (the Keeper's beside a tall figure, a breeze ring beside a tall thing): a soft breath
  // of warm air rising under you, and two faint glints climbing with the sparkles; at most once a second or so (a
  // float is often several presses of jump), and soft, since a tall figure is built floating
  updraft() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const now = c.currentTime;
    if (now - (this.updraftT ?? -9) < 1.2) return;
    this.updraftT = now;
    const p = jit(0.06), g = lvl(1), n = scale(this.world, 86, 100);
    air(this, { dur: 1.1, vol: 0.1 * g, freq: 320 * p, f2: 1000 * p, q: 1.4, attack: 0.3 });
    const i = 1 + Math.floor(Math.random() * 2);
    note(this, { f: this.midi(n[i]), index: 0, t: 0.15, dur: 0.4, vol: 0.018 * g, attack: 0.01 });
    note(this, { f: this.midi(n[i + 2]), index: 0, t: 0.3, dur: 0.5, vol: 0.015 * g, attack: 0.01 });
  }
  // a tool charge earned by building (every so many links: kind 'magnet' or 'express'), as its button pops: a tiny
  // bright "ting-ting" just after the link, in the world's key round C6: up a fourth onto its root for the magnet, up
  // a fifth from it for Kubo Express
  charge(kind = 'magnet') {
    const key = KEY[this.world] ?? 0, r = 84 + ((key + 6) % 12) - 6, [x, y] = kind === 'express' ? [0, 7] : [-5, 0], g = lvl(1);
    const out = bus(this, { verb: 0.1 });
    if (!out) return;
    note(this, { f: this.midi(r + x), ratio: 2, index: 0.5, idur: 0.04, t: 0.2, dur: 0.25, vol: 0.026 * g, attack: 0.003, out });
    note(this, { f: this.midi(r + y), ratio: 2, index: 0.5, idur: 0.05, t: 0.28, dur: 0.4, vol: 0.026 * g, attack: 0.003, out });
  }
}
