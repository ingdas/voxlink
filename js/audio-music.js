// The music: per world, soft notes over slow chords (MUSIC), scheduled a bar ahead by updateMusic, which the game
// calls every frame. Copied onto Audio (js/audio.js), so `this` is the game's Audio.
export const PENTA = [0, 2, 4, 7, 9];

export const MUSIC = {
  // C G Am F: bright plucks
  meadow: { chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], beat: 0.4, voice: 'pluck', density: 0.55, up: 12 },
  // G D Em C: a bouncy country pluck with a swing
  farm: { chords: [[55, 59, 62], [62, 66, 69], [52, 55, 59], [60, 64, 67]], beat: 0.34, voice: 'pluck', density: 0.6, up: 12, swing: 0.12, bass: 'offbeat' },
  // Dmaj7 Bm7 Gmaj7 A: slow music-box bells
  frost: { chords: [[62, 66, 69, 73], [59, 62, 66, 69], [55, 59, 62, 66], [57, 61, 64, 69]], beat: 0.56, voice: 'bell', density: 0.38, up: 24 },
  // Am F C G: soft bells drifting through a quiet forest
  frostwood: { chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], beat: 0.6, voice: 'bell', density: 0.32, up: 24, pad: 'wide' },
  // F Bb C Dm: bouncy marimba with a swing and a little bass line
  reef: { chords: [[53, 57, 60], [58, 62, 65], [60, 64, 67], [62, 65, 69]], beat: 0.33, voice: 'marimba', density: 0.62, up: 12, swing: 0.1, bass: 'offbeat' },
  // Dm Bb F C: a swaying sea shanty
  cove: { chords: [[62, 65, 69], [58, 62, 65], [53, 57, 60], [60, 64, 67]], beat: 0.38, voice: 'marimba', density: 0.55, up: 12, swing: 0.16, bass: 'offbeat' },
  // Cmaj7#11 D/C Em7 D: floaty glass tones over wide pads
  starfall: { chords: [[60, 64, 67, 71], [62, 66, 69, 74], [64, 67, 71, 74], [62, 66, 69, 72]], beat: 0.62, voice: 'glass', density: 0.34, up: 12, pad: 'wide' },
  // Fmaj7 G6 Em7 Am: very slow, sparse glass in the void
  moon: { chords: [[53, 57, 60, 64], [55, 59, 62, 64], [52, 55, 59, 62], [57, 60, 64, 67]], beat: 0.75, voice: 'glass', density: 0.24, up: 12, pad: 'wide' },
  // D A Bm G: a brisk folk pluck over a pulse
  cliffs: { chords: [[62, 66, 69], [57, 61, 64], [59, 62, 66], [55, 59, 62]], beat: 0.33, voice: 'pluck', density: 0.55, up: 12, bass: 'pulse' },
  // Am F Dm E: a steady pulse under minor plucks
  storm: { chords: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]], beat: 0.36, voice: 'pluck', density: 0.5, up: 12, bass: 'pulse' },
  // Fmaj7 G6 Am7 Em7: warm, unhurried bells on the Keeper's Isle
  nexus: { chords: [[53, 57, 60, 64], [55, 59, 62, 64], [57, 60, 64, 67], [52, 55, 59, 62]], beat: 0.5, voice: 'bell', density: 0.4, up: 12, pad: 'wide' },
};

// --- the voices: plain functions of the Audio (a), not methods, so nothing new lands on Audio. Each plays one note at
// t0 (the context's clock) onto the music bus, with a share of the reverb (and a little of the old echo) through sends
// made once and shared by every note. They are built from oscillators and gains only: a filter per note costs as much
// as several oscillators, so a tone that mellows is two layers, a bright one that dies fast over a round one that rings
// on. None draws on Math.random: what is played is decided in updateMusic. ---

// a gain feeding the music's reverb ('verb') or echo ('wet') at a level, made once and shared
function sendTo(a, kind, lvl) {
  const m = a.musicSends || (a.musicSends = new Map()), k = kind + lvl;
  let g = m.get(k);
  if (!g) { g = a.ctx.createGain(); g.gain.value = lvl; g.connect(kind === 'verb' ? a.musicVerbIn : a.musicDly); m.set(k, g); }
  return g;
}
function voiceOut(a, g, verb = 0, wet = 0) {
  g.connect(a.music);
  if (verb) g.connect(sendTo(a, 'verb', verb));
  if (wet) g.connect(sendTo(a, 'wet', wet));
}
// a note's level: a straight rise over atk to pk, then an exponential fall with time constant tau; it is -56 dB
// after 6.5 tau, when its sources stop
function shape(g, t0, pk, atk, tau) {
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(pk, t0 + atk);
  g.gain.setTargetAtTime(0, t0 + atk, tau);
  return t0 + atk + 6.5 * tau;
}
// the voices' waveforms: the strengths of the harmonics 1, 2, 3, …, scaled so the wave peaks at 1 (raw: as given);
// made once per context
const WAVES = {
  bright: [1, 0.5, 0.33, 0.25, 0.18, 0.12, 0.08, 0.05], // a soft sawtooth, rolled off at the top
  round: [1, 0.32, 0.1, 0.04], // a sine with a little body
  bass: [1, 0.45, 0.2, 0.08], // its second and third harmonics let phones' small speakers suggest the note
  warm: [1, 0.25, 0.12, 0.05, 0.02],
  glass: { raw: [0.35, 0.2] }, // beside a sine of strength 1: a gentle shimmer, not a wobble
};
function osc(a, type, f) {
  const o = a.ctx.createOscillator();
  if (WAVES[type]) {
    const w = a.musicWaves || (a.musicWaves = {});
    if (!w[type]) {
      const raw = WAVES[type].raw, h = [0, ...(raw || WAVES[type])];
      w[type] = a.ctx.createPeriodicWave(new Float32Array(h.length), Float32Array.from(h), { disableNormalization: !!raw });
    }
    o.setPeriodicWave(w[type]);
  } else o.type = type;
  o.frequency.value = f;
  return o;
}
function run(t0, t1, ...os) { for (const o of os) { o.start(t0); o.stop(t1); } }

// a plucked string: a bright layer that dies within a tenth of a second over a round one that rings on, a few cents
// apart, so it starts bright and mellows as it rings
function pluck(a, f, t0, vol) {
  const c = a.ctx, o1 = osc(a, 'bright', f * 1.0016), o2 = osc(a, 'round', f * 0.9984), g1 = c.createGain(), g2 = c.createGain();
  shape(g1, t0, vol * 0.55, 0.003, 0.06);
  const t1 = shape(g2, t0, vol, 0.005, 0.2);
  o1.connect(g1); o2.connect(g2); voiceOut(a, g1, 0.15, 0.06); voiceOut(a, g2, 0.22, 0.1);
  o1.start(t0); o1.stop(t0 + 0.45); run(t0, t1, o2);
}

// a bell: a sine whose pitch is swung by another at 2.76 times it (the glockenspiel bar's second mode), the swing
// dying away within a few tenths of a second, so its inharmonic shimmer goes first and a pure tone rings on; higher
// notes are swung less and ring shorter, as small bells do
function bell(a, f, t0, vol) {
  const c = a.ctx, car = osc(a, 'sine', f), mod = osc(a, 'sine', f * 2.76), idx = c.createGain(), g = c.createGain();
  idx.gain.setValueAtTime(Math.min(1.1 * f * 2.76, 2400), t0);
  idx.gain.setTargetAtTime(0, t0, 0.11);
  mod.connect(idx).connect(car.frequency);
  const t1 = shape(g, t0, vol, 0.003, Math.max(0.22, Math.min(0.55, 0.45 * Math.sqrt(800 / f))));
  car.connect(g); voiceOut(a, g, 0.4, 0.15);
  mod.start(t0); mod.stop(t0 + 0.8); run(t0, t1, car);
}

// a marimba: a round sine bar with its tuned overtone two octaves up dying in a few hundredths of a second and the
// mallet's soft wooden tock (a moment of filtered noise); lower bars ring longer
function marimba(a, f, t0, vol) {
  const c = a.ctx, o1 = osc(a, 'sine', f), o2 = osc(a, 'sine', f * 4), g1 = c.createGain(), g2 = c.createGain();
  const n = c.createBufferSource(), bp = c.createBiquadFilter(), gn = c.createGain();
  n.buffer = a.noiseBuf; bp.type = 'bandpass'; bp.frequency.value = Math.min(f * 3, 2200); bp.Q.value = 1.5;
  const t1 = shape(g1, t0, vol, 0.002, Math.max(0.06, Math.min(0.22, 0.12 * Math.sqrt(500 / f))));
  shape(g2, t0, vol * 0.22, 0.001, 0.022);
  shape(gn, t0, vol * 0.3, 0.0025, 0.007);
  o1.connect(g1); o2.connect(g2); n.connect(bp).connect(gn);
  voiceOut(a, g1, 0.18, 0.06); voiceOut(a, g2); voiceOut(a, gn, 0.18);
  o1.start(t0); o2.start(t0); n.start(t0, (f * 0.0137) % 2);
  o1.stop(t1); o2.stop(t0 + 0.16); n.stop(t0 + 0.05);
}

// glass: a sine and, a quarter of a percent above it, a fainter tone with a touch of its octave, so the note slowly
// shimmers, rising softly over a tenth of a second and fading long
function glass(a, f, t0, vol) {
  const c = a.ctx, o1 = osc(a, 'sine', f), o2 = osc(a, 'glass', f * 1.0025), g = c.createGain();
  const t1 = shape(g, t0, vol * 0.55, 0.12, 0.6);
  o1.connect(g); o2.connect(g); voiceOut(a, g, 0.55, 0.15);
  run(t0, t1, o1, o2);
}

// a round bass: a soft thumb (a bright layer gone in a few hundredths of a second) on a round note
function bass(a, f, t0, len, vol) {
  const c = a.ctx, o1 = osc(a, 'bright', f), o2 = osc(a, 'bass', f), g1 = c.createGain(), g2 = c.createGain();
  shape(g1, t0, vol * 0.4, 0.004, 0.03);
  const t1 = shape(g2, t0, vol, 0.008, len * 0.4);
  o1.connect(g1); o2.connect(g2); voiceOut(a, g1); voiceOut(a, g2);
  o1.start(t0); o1.stop(t0 + 0.2); run(t0, t1, o2);
}

// the chord pad, one per bar: each chord note a warm tone (a sine with a few soft harmonics), the three breathing in
// together over the first third of the bar, easing back towards its end and fading out over half the next bar, so
// the chords flow into each other. Wide worlds add the chord an octave up in sines a few cents off, swelling more
// slowly and sent further into the reverb, which spreads them to both sides. (Few nodes: a pad sounds all the time.)
function pad(a, ch, t0, bar, P) {
  const c = a.ctx, t1 = t0 + bar * 1.45, g = c.createGain(), os = [];
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(0.02, t0 + bar * 0.35);
  g.gain.linearRampToValueAtTime(0.012, t0 + bar);
  g.gain.linearRampToValueAtTime(0, t1);
  for (const n of ch.slice(0, 3)) { const o = osc(a, 'warm', a.midi(n)); o.connect(g); os.push(o); }
  voiceOut(a, g, 0.3);
  if (P.pad === 'wide') {
    const w = c.createGain();
    w.gain.setValueAtTime(0, t0);
    w.gain.linearRampToValueAtTime(0.0075, t0 + bar * 0.65);
    w.gain.linearRampToValueAtTime(0, t1);
    voiceOut(a, w, 0.5);
    ch.forEach((n, i) => { const o = osc(a, 'sine', a.midi(n + 12) * (i % 2 ? 1.004 : 0.997)); o.connect(w); os.push(o); });
  }
  run(t0, t1, ...os);
}

export class Music {
  // --- ambient music: soft notes over slow chords, flavoured per world ---
  updateMusic() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const now = c.currentTime;
    const dt = Math.min(0.1, now - (this.lastTick ?? now));
    this.lastTick = now;
    this.ambientEvents(dt);
    if (this.musicVol <= 0) return;
    if (now < this.nextNote - 0.2) return;
    if (this.nextNote < now) this.nextNote = now + 0.1;
    const P = MUSIC[this.world] || MUSIC.meadow;
    const beat = P.beat;
    const ch = P.chords[this.chordIdx % P.chords.length];
    for (let i = 0; i < 8; i++) {
      const t = this.nextNote - now + i * beat + (i % 2 ? (P.swing || 0) * beat : 0), t0 = now + t;
      if (i === 0) pad(this, ch, t0, beat * 8, P);
      if (P.bass === 'pulse') bass(this, this.midi(ch[0] - 12), t0, beat * 0.7, 0.03);
      else if (P.bass === 'offbeat' && i % 2 === 0) bass(this, this.midi(ch[i % 4 === 0 ? 0 : 2] - 12), t0, beat * 0.8, 0.04);
      if (Math.random() < P.density) {
        const n = ch[Math.floor(Math.random() * ch.length)] + P.up + (Math.random() < 0.3 ? 12 : 0);
        const f = this.midi(n);
        if (P.voice === 'bell') bell(this, f, t0, 0.05);
        else if (P.voice === 'marimba') marimba(this, f, t0, 0.06);
        else if (P.voice === 'glass') glass(this, f, t0, 0.09);
        else pluck(this, f, t0, 0.035);
      }
    }
    this.nextNote += beat * 8;
    this.chordIdx++;
  }
}
export { pluck, bell, marimba, glass, bass, pad };
