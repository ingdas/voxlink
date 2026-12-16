// The music: per world, a melody in phrases over slow chords (MUSIC), scheduled a bar ahead by updateMusic, which the
// game calls every frame. Copied onto Audio (js/audio.js), so `this` is the game's Audio.
export const PENTA = [0, 2, 4, 7, 9];

// Each world: its four chords (a bar each, MIDI notes), the length of a beat (s; eight to a bar), the melody's voice,
// how busy it is (density: about that share of the beats has a note), how far above the chords it sings (up), the
// swing of its offbeats, a bass (offbeat or pulse), its pad (wide, air: only the wide octave, none, or a concertina's
// squeeze), answer: a quiet broken chord in the gap after a phrase lands, scale: the melody's pitch classes, if not
// simply every note of the chords, perc: hand percussion, a pattern per instrument (see percBar), arp: a music box's
// accompaniment and counter: a flute's slow counter-line, each at its level (see arpBar and counterBar; counterLo:
// the bottom of the flute's octave), spread: how far to each side the glass notes alternate, and twinkle and deep:
// the levels of Starfall's twinkles and the moon's deep tones (see updateMusic), and swell: the pulse growing over
// each phrase.
export const MUSIC = {
  // C G Am F: bright plucks
  meadow: { chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], beat: 0.4, voice: 'pluck', density: 0.55, up: 12, answer: true, perc: { shaker: '.o.x.o.x' } },
  // G D Em C: a bouncy country pluck with a swing
  farm: { chords: [[55, 59, 62], [62, 66, 69], [52, 55, 59], [60, 64, 67]], beat: 0.34, voice: 'pluck', density: 0.6, up: 12, swing: 0.12, bass: 'offbeat', perc: { shaker: 'oxoxoxox', wood: '..x...x.' } },
  // Dmaj7 Bm7 Gmaj7 A: a slow music box, its tune over its own rolling accompaniment and no pad
  frost: { chords: [[62, 66, 69, 73], [59, 62, 66, 69], [55, 59, 62, 66], [57, 61, 64, 69]], beat: 0.56, voice: 'box', density: 0.38, up: 24, pad: 'none', arp: 0.025 },
  // Am F C G: soft bells drifting through a quiet forest, a wooden flute's slow line under them
  frostwood: { chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], beat: 0.6, voice: 'bell', density: 0.32, up: 24, pad: 'wide', counter: 0.016 },
  // F Bb C Dm: bouncy marimba with a swing and a little bass line, a sand shaker and hand drums
  reef: { chords: [[53, 57, 60], [58, 62, 65], [60, 64, 67], [62, 65, 69]], beat: 0.33, voice: 'marimba', density: 0.62, up: 12, swing: 0.1, bass: 'offbeat', answer: true, perc: { shaker: '.o.o.o.o', drum: 'o..o..x.' } },
  // Dm Bb F C: a swaying sea shanty, a concertina's push and draw in place of the pad
  cove: { chords: [[62, 65, 69], [58, 62, 65], [53, 57, 60], [60, 64, 67]], beat: 0.38, voice: 'marimba', density: 0.55, up: 12, swing: 0.16, bass: 'offbeat', pad: 'squeeze' },
  // Cmaj7#11 D/C Em7 D: floaty glass tones over wide pads; when a phrase lands early, tines twinkle up the chord
  starfall: { chords: [[60, 64, 67, 71], [62, 66, 69, 74], [64, 67, 71, 74], [62, 66, 69, 72]], beat: 0.62, voice: 'glass', density: 0.34, up: 12, pad: 'wide', twinkle: 0.02 },
  // Fmaj7 G6 Em7 Am: very slow, sparse glass in the void, wide to both sides over only the pad's airy octave, and
  // a deep glass tone on the chord's root every two bars
  moon: { chords: [[53, 57, 60, 64], [55, 59, 62, 64], [52, 55, 59, 62], [57, 60, 64, 67]], beat: 0.75, voice: 'glass', density: 0.24, up: 12, pad: 'air', spread: 0.5, deep: 0.05 },
  // D A Bm G: a brisk folk pluck over a pulse, a soft frame drum from the second phrase
  cliffs: { chords: [[62, 66, 69], [57, 61, 64], [59, 62, 66], [55, 59, 62]], beat: 0.33, voice: 'pluck', density: 0.55, up: 12, bass: 'pulse', answer: true, perc: { frame: 'x..ox.o.' } },
  // Am F Dm E: a steady pulse under minor plucks, swelling over each phrase towards its E, a low drum on 1 and 5
  storm: { chords: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]], beat: 0.36, voice: 'pluck', density: 0.5, up: 14, bass: 'pulse', scale: [9, 11, 0, 2, 4, 5, 7], swell: true, perc: { frame: 'x...o...' } },
  // Fmaj7 G6 Am7 Em7: warm, unhurried bells on the Keeper's Isle over a warm pad and a low flute's slow line
  nexus: { chords: [[53, 57, 60, 64], [55, 59, 62, 64], [57, 60, 64, 67], [52, 55, 59, 62]], beat: 0.5, voice: 'bell', density: 0.4, up: 12, answer: true, counter: 0.016, counterLo: 57 },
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
function voiceOut(a, g, verb = 0, wet = 0, out = null) {
  g.connect(out || a.music);
  if (verb) g.connect(sendTo(a, 'verb', verb));
  if (wet) g.connect(sendTo(a, 'wet', wet));
}
// a bus to one side (pan -1…1) onto the music, made once per pan and shared, so a note can sit to one side for no
// node of its own (its sends to the room and the echo still go from the note)
function panBus(a, pan) {
  const m = a.musicPans || (a.musicPans = {});
  if (!m[pan]) { const g = m[pan] = a.ctx.createGain(); g.gain.value = a.panLift(pan); a.send(g, { out: a.music, pan, lifted: true }); }
  return m[pan];
}
// a note's level: a straight rise over atk to pk, then an exponential fall with time constant tau; it is -56 dB
// after 6.5 tau, when its sources stop
function shape(g, t0, pk, atk, tau) {
  g.gain.value = 0; // silent before t0 too (a new gain is 1 until its first event, which can let one sample through)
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
  wood: [1, 0, 0.12],
  box: [1, 0.06, 0.02],
  flute: [1, 0.12, 0.06, 0.02],
  reed: [1, 0.45, 0.3, 0.18, 0.1, 0.05], // a concertina's reeds, softened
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

// a music box's tine: a near-pure tone plucked by a pin, with the tine's bright inharmonic overtone (about 5.4 times
// the note) gone within a few hundredths of a second, the "ping"; lower tines ring longer
function box(a, f, t0, vol, out) {
  const c = a.ctx, o1 = osc(a, 'box', f), g1 = c.createGain();
  const t1 = shape(g1, t0, vol, 0.002, Math.max(0.3, Math.min(0.8, 0.55 * Math.sqrt(1000 / f))));
  o1.connect(g1); voiceOut(a, g1, 0.4, 0.12, out);
  if (f * 5.4 < 9000) {
    const o2 = osc(a, 'sine', f * 5.4), g2 = c.createGain();
    shape(g2, t0, vol * 0.3, 0.001, 0.014);
    o2.connect(g2); voiceOut(a, g2, 0.2, 0, out);
    o2.start(t0); o2.stop(t0 + 0.12);
  }
  run(t0, t1, o1);
}

// a tiny tine for Starfall's twinkles: the music box's tone alone, without its ping, a little shorter (two nodes)
function tine(a, f, t0, vol) {
  const o = osc(a, 'box', f), g = a.ctx.createGain();
  o.connect(g); voiceOut(a, g, 0.4, 0.12);
  run(t0, shape(g, t0, vol, 0.002, 0.3), o);
}

// a soft wooden flute for slow counter-lines: a near-sine breathed in over a fifth of a second, fading to a third as
// it is held and let go over a few tenths, so each note is a breath; a gentle vibrato comes in after half a second
function flute(a, f, t0, len, vol) {
  const c = a.ctx, o = osc(a, 'flute', f), g = c.createGain(), lfo = osc(a, 'sine', 4.6), d = c.createGain();
  g.gain.value = 0;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.2);
  g.gain.setTargetAtTime(vol * 0.35, t0 + 0.2, len * 0.5);
  g.gain.setTargetAtTime(0, t0 + len, 0.15);
  d.gain.value = 0;
  d.gain.setValueAtTime(0, t0 + 0.4);
  d.gain.linearRampToValueAtTime(f * 0.005, t0 + 1.2);
  lfo.connect(d).connect(o.frequency); o.connect(g); voiceOut(a, g, 0.4, 0.1);
  run(t0, t0 + len + 1, o, lfo);
}

// a marimba: a round sine bar with its tuned overtone two octaves up dying in a few hundredths of a second and the
// mallet's soft wooden tock (a moment of noise in a band round 1.7 kHz); lower bars ring longer
function marimba(a, f, t0, vol) {
  const c = a.ctx, o1 = osc(a, 'sine', f), o2 = osc(a, 'sine', f * 4), g1 = c.createGain(), g2 = c.createGain();
  const n = c.createBufferSource(), gn = c.createGain();
  n.buffer = noiseBand(a, 'tock', 1700, 1.5);
  const t1 = shape(g1, t0, vol, 0.002, Math.max(0.06, Math.min(0.22, 0.12 * Math.sqrt(500 / f))));
  shape(g2, t0, vol * 0.22, 0.001, 0.022);
  shape(gn, t0, vol * 0.3, 0.0025, 0.007);
  o1.connect(g1); o2.connect(g2); n.connect(gn);
  voiceOut(a, g1, 0.18, 0.06); voiceOut(a, g2); voiceOut(a, gn, 0.18);
  o1.start(t0); o2.start(t0); n.start(t0, (f * 0.0137) % 0.9);
  o1.stop(t1); o2.stop(t0 + 0.16); n.stop(t0 + 0.05);
}
// a second of noise through a bandpass (centre f, quality q; peak gain 1, as the BiquadFilterNode's), made once per
// context with its own generator (it draws nothing from Math.random), so a voice needs no filter of its own
function noiseBand(a, key, f, q) {
  const m = a.musicBands || (a.musicBands = {});
  if (m[key]) return m[key];
  const c = a.ctx, sr = c.sampleRate, buf = c.createBuffer(1, sr, sr), d = buf.getChannelData(0);
  const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
  let s = 0x1b873593, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < sr; i++) {
    s = (s + 0x6d2b79f5) >>> 0; let r = Math.imul(s ^ (s >>> 15), s | 1); r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    const x = ((r ^ (r >>> 14)) >>> 0) / 2147483648 - 1, y = b0 * x - b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y;
  }
  return (m[key] = buf);
}

// glass: a sine and, a quarter of a percent above it, a fainter tone with a touch of its octave, so the note slowly
// shimmers, rising softly over a tenth of a second and fading long
function glass(a, f, t0, vol, out) {
  const c = a.ctx, o1 = osc(a, 'sine', f), o2 = osc(a, 'glass', f * 1.0025), g = c.createGain();
  shape(g, t0, vol * 0.55, 0.12, 0.6);
  o1.connect(g); o2.connect(g); voiceOut(a, g, 0.55, 0.15, out);
  run(t0, t0 + 0.12 + 5.5 * 0.6, o1, o2); // stopped 48 dB down, under its own ring in the room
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
// together over the first quarter of the bar and fading away by its end, so there is a breath of near silence between
// chords where the reverb's tail hangs; softer still under a busy bar (busy: 0…1). Wide worlds add the chord an
// octave up in sines a few cents off, swelling more slowly and sent further into the reverb, which spreads them to
// both sides. It is meant to be felt more than heard. (Few nodes: a pad sounds all the time.)
function pad(a, ch, t0, bar, P, busy) {
  if (P.pad === 'none') return;
  if (P.pad === 'squeeze') return squeeze(a, ch, t0, bar, busy);
  const c = a.ctx, t1 = t0 + bar * 0.96, os = [], pk = 0.014 * (1 - 0.35 * busy);
  if (P.pad !== 'air') {
    const g = c.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(pk, t0 + bar * 0.25);
    g.gain.linearRampToValueAtTime(pk * 0.45, t0 + bar * 0.6);
    g.gain.linearRampToValueAtTime(0, t1);
    for (const n of ch.slice(0, 3)) { const o = osc(a, 'warm', a.midi(n)); o.connect(g); os.push(o); }
    voiceOut(a, g, 0.3);
  }
  if (P.pad === 'wide' || P.pad === 'air') {
    const w = c.createGain();
    w.gain.setValueAtTime(0, t0);
    w.gain.linearRampToValueAtTime(0.006 * (1 - 0.35 * busy), t0 + bar * 0.45);
    w.gain.linearRampToValueAtTime(0, t1);
    voiceOut(a, w, 0.5);
    ch.slice(0, 3).forEach((n, i) => { const o = osc(a, 'sine', a.midi(n + 12) * (i % 2 ? 1.004 : 0.997)); o.connect(w); os.push(o); });
  }
  run(t0, t1, ...os);
}

// a concertina's chords for the cove's shanty, in place of the pad: the chord's three notes on reeds (a soft, bright
// tone), the bellows pushed on the bar's first beat and drawn on its fifth, each swell coming in over a few tenths
// of a second and dying away before the next, the second softer, so the music sways like a boat at anchor
function squeeze(a, ch, t0, bar, busy) {
  const c = a.ctx, g = c.createGain(), os = [], h = bar / 2, pk = 0.014 * (1 - 0.35 * busy);
  g.gain.value = 0;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(pk, t0 + 0.22);
  g.gain.linearRampToValueAtTime(pk * 0.35, t0 + h * 0.75);
  g.gain.linearRampToValueAtTime(0, t0 + h * 0.97);
  g.gain.linearRampToValueAtTime(pk * 0.7, t0 + h + 0.22);
  g.gain.linearRampToValueAtTime(pk * 0.25, t0 + h * 1.75);
  g.gain.linearRampToValueAtTime(0, t0 + h * 1.94);
  for (const n of ch.slice(0, 3)) { const o = osc(a, 'reed', a.midi(n)); o.connect(g); os.push(o); }
  voiceOut(a, g, 0.25);
  run(t0, t0 + bar * 0.97, ...os);
}

// --- hand percussion for the upbeat worlds, played from patterns (one character per beat of the bar: x a hit, o a
// softer one or, for the woodblock, its lower block; . a rest). Each instrument has one bus, made once, a little to one
// side and with a share of the room; a hit is a source and a gain. ---

// a brushed shaker's sound: a second of noise made once per context with its own generator (it draws nothing from
// Math.random), through two highpasses at 2.2 kHz and two lowpasses at 5.5 kHz, so it is a soft band around 3–4 kHz
// with little above 6 kHz
function shakerBuf(a) {
  if (a.musicShaker) return a.musicShaker;
  const c = a.ctx, sr = c.sampleRate, buf = c.createBuffer(1, sr, sr), d = buf.getChannelData(0);
  const kl = 1 - Math.exp(-2 * Math.PI * 5500 / sr), kh = 1 - Math.exp(-2 * Math.PI * 2200 / sr);
  let s = 0x2545f491, l1 = 0, l2 = 0, h1 = 0, h2 = 0, e = 0;
  for (let i = 0; i < sr; i++) {
    s = (s + 0x6d2b79f5) >>> 0; let r = Math.imul(s ^ (s >>> 15), s | 1); r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    l1 += kl * (((r ^ (r >>> 14)) >>> 0) / 2147483648 - 1 - l1); l2 += kl * (l1 - l2);
    h1 += kh * (l2 - h1); const y1 = l2 - h1; h2 += kh * (y1 - h2);
    d[i] = y1 - h2; e += d[i] * d[i];
  }
  const g = 0.5 / Math.sqrt(e / sr);
  for (let i = 0; i < sr; i++) d[i] *= g;
  return (a.musicShaker = buf);
}
const PERC = {
  shaker: { pan: 0.3, verb: 0.12 }, wood: { pan: -0.25, verb: 0.2 }, drum: { pan: -0.2, verb: 0.15 }, frame: { pan: 0.15, verb: 0.2 },
};
function percBus(a, k) {
  const m = a.musicPerc || (a.musicPerc = {});
  if (!m[k]) {
    const g = m[k] = a.ctx.createGain(), { pan, verb } = PERC[k];
    g.gain.value = a.panLift(pan);
    a.send(g, { out: a.music, pan, verb, lifted: true });
  }
  return m[k];
}
// a shake of the brushed shaker: a soft swell over 15 ms (the brush's sweep, not a click) and a short fall; an
// accented one is a little longer. It starts somewhere different in its noise each time (from t0, not Math.random).
function shaker(a, t0, vol, acc) {
  const c = a.ctx, s = c.createBufferSource(), g = c.createGain();
  s.buffer = shakerBuf(a);
  const t1 = shape(g, t0, vol, acc ? 0.018 : 0.012, acc ? 0.04 : 0.026);
  s.connect(g).connect(percBus(a, 'shaker'));
  s.start(t0, (t0 * 7.31) % 0.8); s.stop(t1);
}
// a woodblock's knock: a hollow tone (a sine with a touch of its third harmonic) dropping 5 % in pitch in the first
// hundredth of a second and gone in a few hundredths
function wood(a, f, t0, vol) {
  const c = a.ctx, o = osc(a, 'wood', f * 1.05), g = c.createGain();
  o.frequency.setValueAtTime(f * 1.05, t0);
  o.frequency.exponentialRampToValueAtTime(f, t0 + 0.012);
  const t1 = shape(g, t0, vol, 0.0015, 0.02);
  o.connect(g).connect(percBus(a, 'wood'));
  run(t0, t1, o);
}
// a hand drum's soft stroke: a round tone whose pitch falls from half again above the note to it in a few
// hundredths of a second, like a palm on a conga's skin, and is gone in about a tenth; the higher drum is shorter
function drum(a, f, t0, vol, hi) {
  const c = a.ctx, o = osc(a, 'round', f * 1.5), g = c.createGain();
  o.frequency.setValueAtTime(f * 1.5, t0);
  o.frequency.exponentialRampToValueAtTime(f, t0 + 0.03);
  const t1 = shape(g, t0, vol, 0.002, hi ? 0.035 : 0.05);
  o.connect(g).connect(percBus(a, 'drum'));
  run(t0, t1, o);
}
// a frame drum's stroke (a bodhrán's, softly): a low round tone falling from a third above its note over 40 ms, with
// more body than the hand drum and a little longer, gone in about a fifth of a second
function frame(a, f, t0, vol) {
  const c = a.ctx, o = osc(a, 'round', f * 1.25), g = c.createGain();
  o.frequency.setValueAtTime(f * 1.25, t0);
  o.frequency.exponentialRampToValueAtTime(f, t0 + 0.04);
  const t1 = shape(g, t0, vol, 0.003, 0.07);
  o.connect(g).connect(percBus(a, 'frame'));
  run(t0, t1, o);
}
// this bar's percussion (bar: 0…3 in the phrase). The first phrase in a world has none, so the music starts gently;
// after it, now and then a phrase goes without (never two running), and in each phrase's last bar it stops after its
// first half, resting with the melody.
function percBar(a, P, bar, at) {
  const M = a.melody;
  if (bar === 0) M.percRest = M.phrases < 2 || (!M.percRest && R() < 0.22);
  if (M.percRest) return;
  const key = P.chords[0][0] % 12, lo = 72 + key; // the low block on the key's root, the high one a fifth above
  const dr = 57 + (key - 9 + 12) % 12; // the low drum on the key's root from A3 up, the high one a fifth above
  const fr = 50 + (key - 2 + 12) % 12; // the frame drum on the key's root from D3 up
  for (const [k, pat] of Object.entries(P.perc)) for (let i = 0; i < 8; i++) {
    const ch = pat[i];
    if (ch === '.' || (bar === 3 && i >= 4)) continue;
    const v = 0.84 + R() * 0.32; // ±1.5 dB
    if (k === 'shaker') shaker(a, at(i), 0.03 * v * (ch === 'x' ? 1 : 0.5), ch === 'x');
    else if (k === 'frame') frame(a, a.midi(fr) * (0.99 + R() * 0.02), at(i), 0.045 * v * (ch === 'x' ? 1 : 0.6));
    else if (k === 'drum') drum(a, a.midi(ch === 'x' ? dr + 7 : dr) * (0.99 + R() * 0.02), at(i), 0.05 * v, ch === 'x');
    else wood(a, a.midi(ch === 'x' ? lo + 7 : lo) * (0.99 + R() * 0.02), at(i), 0.04 * v);
  }
}

// a music box's accompaniment (P.arp: its level): the chord broken over the bar's four quarter beats an octave above
// the chords, under the melody; each phrase picks one of a few figures, and the phrase's last bar holds its first note
const ARPS = [[0, 1, 2, 3], [0, 2, 1, 2], [0, 2, 3, 2], [0, 1, 2, 1]];
function arpBar(a, P, ch, bar, at) {
  const M = a.melody;
  if (bar === 0 || !M.arp) M.arp = ARPS[Math.floor(R() * ARPS.length)];
  M.arp.forEach((k, j) => {
    if (bar === 3 && j > 1) return;
    box(a, a.midi(ch[Math.min(k, ch.length - 1)] + 12), at(j * 2), P.arp * (j ? 0.8 : 1));
  });
}

// a slow counter-line (P.counter: its voice's level) in the octave from P.counterLo (E4 to E5 unless it says), under
// the melody: each bar the chord's note nearest the one before (the third when there is a choice, not the same note
// three bars running, and at the start of a phrase as often the next nearest, so the line wanders), held, and in some
// bars a step after half the bar towards the next chord's; the phrase's last bar holds one note. It comes in with the
// second phrase and now and then rests a phrase.
function counterBar(a, P, ch, next, bar, at, beat) {
  const lo = P.counterLo || 64;
  const M = a.melody;
  if (bar === 0) M.clRest = M.phrases < 2 || (!M.clRest && R() < 0.25);
  if (M.clRest) return;
  const pick = (c, prev) => {
    const ns = [];
    for (let n = lo; n <= lo + 12; n++) if (c.some(x => x % 12 === n % 12)) ns.push(n);
    const third = c[1] % 12;
    ns.sort((x, y) => Math.abs(x - prev) - Math.abs(y - prev) || (y % 12 === third) - (x % 12 === third));
    return ns;
  };
  const prev = M.cl ?? lo + 5, ns = pick(ch, prev);
  let n = ns[0];
  if (ns[1] && ((n === prev && M.clSame) || (bar === 0 && R() < 0.5))) n = ns[1]; // or, starting a phrase, the next nearest
  M.clSame = n === prev;
  M.cl = n;
  const to = pick(next, n)[0];
  if (bar !== 3 && to !== n && R() < 0.45) {
    const S = scale(P, ch), step = S[nearest(S, n) + Math.sign(to - n)];
    flute(a, a.midi(n), at(0), beat * 3, P.counter);
    flute(a, a.midi(step), at(4), beat * 3, P.counter * 0.85);
    M.cl = step; M.clSame = false;
  } else flute(a, a.midi(n), at(0), beat * 5.5, P.counter);
}

// --- the melody: phrases of four bars, one per turn of the chords. A motif (a rhythm over the bar's eight beats and
// a contour of scale steps, mostly to the next note of the scale, now and then a skip, a repeat or a leap that steps
// back after it) is played in the first bar, played again from where it ended in the second (a sequence), turned
// upside down or given a new contour on the same rhythm in the third, and the fourth lands: on the chord's root or
// third, on its first beat or its fifth after two steps towards it, and then rests (in some worlds a quiet broken chord
// answers in the gap). Notes on the bar's strong beats move to the nearest tone of the chord, and no leap is a
// tritone; the melody keeps to an octave and a half around its world's register (a little above its chords), turning
// back at the edges. Each new phrase keeps its motif with a small change (a step, a note moved, one added or dropped)
// or, every few phrases, finds a new one, so a long session never loops. All of it from Math.random. ---

// the melody's scale over a chord, MIDI 36 to 108: the world's scale (every pitch class of its chords, or its own),
// where a note the chord brings wins over its neighbour a semitone away (the storm's G♯ over its E chord, G elsewhere)
const SCALES = new Map();
function scale(P, ch) {
  const m = SCALES.get(P) || SCALES.set(P, new Map()).get(P);
  if (!m.has(ch)) {
    const base = P.scale || P.chords.flat().map(n => n % 12), cp = ch.map(n => n % 12);
    const added = cp.filter(x => !base.includes(x));
    const pcs = new Set([...base.filter(x => !added.some(y => (x - y + 13) % 12 === 0 || (y - x + 13) % 12 === 0)), ...cp]);
    const S = [];
    for (let n = 36; n <= 108; n++) if (pcs.has(n % 12)) S.push(n);
    m.set(ch, S);
  }
  return m.get(ch);
}
const nearest = (S, n) => S.reduce((b, x, i) => Math.abs(x - n) < Math.abs(S[b] - n) ? i : b, 0);
// the index of the chord tone nearest scale index i (only pcs among pcs count)
function toChord(S, i, pcs) {
  for (let d = 0; d < 4; d++) for (const j of [i - d, i + d]) if (S[j] !== undefined && pcs.includes(S[j] % 12)) return j;
  return i;
}
const R = Math.random;
// k beats of the eight, the strong ones (the first and fifth, then the third and seventh) likelier
function rhythm(k) {
  const w = [6, 1.2, 3, 1.4, 4.5, 1.2, 3, 1.4], on = [];
  for (let n = 0; n < k; n++) {
    let x = R() * w.reduce((p, q) => p + q, 0), b = 0;
    for (; b < 7; b++) { if (x < w[b]) break; x -= w[b]; }
    if (!w[b]) b = w.findIndex(v => v > 0);
    on.push(b); w[b] = 0;
  }
  if (!on.includes(0) && !on.includes(4)) on[0] = R() < 0.6 ? 0 : 4; // at least one note on a strong beat
  return [...new Set(on)].sort((p, q) => p - q);
}
// a contour of k steps (the first 0): an arch, up early and down late; after a leap, a step back
function contour(k) {
  const st = [0];
  let back = 0;
  for (let n = 1; n < k; n++) {
    if (back) { st.push(back); back = 0; continue; }
    const r = R(), size = r < 0.1 ? 0 : r < 0.72 ? 1 : r < 0.9 ? 2 : 3 + (R() < 0.4 ? 1 : 0);
    const s = size * (R() < (n < k / 2 ? 0.65 : 0.35) ? 1 : -1);
    if (Math.abs(s) >= 3) back = -Math.sign(s);
    st.push(s);
  }
  return st;
}
function motif(P) {
  const k = Math.max(1, Math.min(7, Math.round(P.density * 8 * 1.15 + (R() - 0.5) * 1.6)));
  return { on: rhythm(k), st: contour(k) };
}
// a small change to a motif: a step, a note moved to a free neighbouring beat, or a note added or dropped
function vary(m) {
  for (let n = 0; n < 4; n++) { const v = vary1(m); if (v.on.join() !== m.on.join() || v.st.join() !== m.st.join()) return v; }
  return { on: m.on, st: m.st.map((x, i) => i ? -x : 0) };
}
function vary1(m) {
  const on = [...m.on], st = [...m.st], r = R();
  if (r < 0.45 && st.length > 1) { const i = 1 + Math.floor(R() * (st.length - 1)); st[i] += R() < 0.5 ? 1 : -1; }
  else if (r < 0.75) {
    const i = Math.floor(R() * on.length), b = on[i] + (R() < 0.5 ? 1 : -1);
    if (b >= 0 && b < 8 && !on.includes(b)) on[i] = b;
  } else if (r < 0.88 && on.length < 7) {
    const free = [0, 1, 2, 3, 4, 5, 6, 7].filter(b => !on.includes(b)), b = free[Math.floor(R() * free.length)];
    const i = on.filter(x => x < b).length;
    on.splice(i, 0, b); st.splice(Math.max(1, i), 0, R() < 0.5 ? 1 : -1);
  } else if (on.length > 1) { const i = 1 + Math.floor(R() * (on.length - 1)); on.splice(i, 1); st.splice(i, 1); }
  const order = on.map((b, i) => [b, st[i]]).sort((p, q) => p[0] - q[0]);
  return { on: order.map(x => x[0]), st: order.map((x, i) => i ? x[1] : 0) };
}
// this bar's notes: [beat, MIDI note, level 0…1]; M is the melody's state, kept on the Audio between bars
function phraseBar(a, P, ch, bar) {
  const S = scale(P, ch), pcs = ch.map(n => n % 12);
  let M = a.melody;
  if (!M || M.P !== P) {
    const all = P.chords.flat();
    M = a.melody = { P, mid: all.reduce((p, q) => p + q, 0) / all.length + P.up + 3, m: null, age: 0, note: 0 };
  }
  // positions are indices into this bar's scale; between bars the melody keeps its note
  const mid = nearest(S, M.mid), lo = mid - 5, hi = mid + 5, out = [];
  M.pos = nearest(S, M.note || S[mid]);
  const accent = b => b % 4 === 0 ? 1 : b % 2 === 0 ? 0.88 : 0.76;
  const play = (m, flip) => {
    m.on.forEach((b, k) => {
      let s = flip ? -m.st[k] : m.st[k];
      if ((M.pos + s > hi && s > 0) || (M.pos + s < lo && s < 0)) s = -s;
      const from = S[M.pos];
      M.pos = Math.max(lo, Math.min(hi, M.pos + s));
      if (b % 4 === 0) M.pos = toChord(S, M.pos, pcs);
      if (Math.abs(S[M.pos] - from) === 6) M.pos += M.pos > lo && S[M.pos] > from ? -1 : 1; // no tritone leaps
      out.push([b, S[M.pos], accent(b)]);
    });
  };
  if (bar === 0) M.phrases = (M.phrases || 0) + 1;
  if (bar === 0 || !M.m) {
    M.age++;
    M.m = !M.m || M.age > 3 || R() < 0.3 ? (M.age = 1, motif(P)) : vary(M.m);
    // start on a tone of the chord near the middle of the register
    M.pos = toChord(S, mid + Math.floor(R() * 5) - 2, pcs);
    play(M.m, false);
  } else if (bar === 1) play(M.m, false);
  else if (bar === 2) play(R() < 0.5 ? { on: M.m.on, st: contour(M.m.on.length) } : M.m, true);
  else {
    // land on the root or the third, whichever is nearer
    const roots = [pcs[0], pcs[1]], ok = j => j >= lo && j <= hi && roots.includes(S[j] % 12);
    let T = toChord(S, mid, pcs);
    for (let d = 0; d < 11; d++) { if (ok(M.pos + d)) { T = M.pos + d; break; } if (ok(M.pos - d)) { T = M.pos - d; break; } }
    if (R() < 0.5) {
      out.push([0, S[T], 0.95]);
      if (P.answer) {
        // a quiet broken chord rising from an octave below the note it landed on answers
        const up = []; for (let n = S[T] - 12; up.length < 3; n++) if (pcs.slice(0, 3).includes(n % 12)) up.push(n);
        [3, 4, 5].forEach((b, k) => out.push([b, up[k], 0.5]));
      }
    } else {
      const d = (M.pos >= T && T + 2 <= hi) || T - 2 < lo ? 1 : -1;
      out.push([0, S[T + 2 * d], 0.85], [2, S[T + d], 0.8], [4, S[T], 0.95]);
    }
    M.pos = T;
  }
  M.note = S[M.pos];
  return out;
}

// the pulse bass's accents over the bar's eight beats: strongest on the first, then the fifth, then the third and
// seventh, the offbeats softest, so the pulse leans forward rather than ticking; it rests in the last half of a
// phrase's last bar, with the percussion, so each phrase ends on a breath
const PULSE = [1, 0.62, 0.8, 0.62, 0.92, 0.62, 0.8, 0.62];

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
    const notes = phraseBar(this, P, ch, this.chordIdx % 4), bar = this.chordIdx % 4;
    const at = i => this.nextNote + i * beat + (i % 2 ? (P.swing || 0) * beat : 0);
    pad(this, ch, at(0), beat * 8, P, Math.min(1, Math.max(0, notes.length - 2) / 4));
    for (let i = 0; i < 8; i++) {
      if (P.bass === 'pulse') {
        if (bar < 3 || i < 4) bass(this, this.midi(ch[0] - 12), at(i), beat * 0.7, 0.03 * PULSE[i] * (P.swell ? 0.8 + bar * 0.07 : 1));
      } else if (P.bass === 'offbeat' && i % 2 === 0) bass(this, this.midi(ch[i % 4 === 0 ? 0 : 2] - 12), at(i), beat * 0.8, 0.04);
    }
    if (P.perc) percBar(this, P, this.chordIdx % 4, at);
    if (P.arp) arpBar(this, P, ch, this.chordIdx % 4, at);
    if (P.counter) counterBar(this, P, ch, P.chords[(this.chordIdx + 1) % P.chords.length], this.chordIdx % 4, at, beat);
    const M = this.melody, side = () => (M.side = -(M.side || -1)) * (P.spread || 0);
    // Starfall: when a phrase lands on its first beat, a few soft tines twinkle up the chord in the rest after it
    if (P.twinkle && bar === 3 && notes.every(([i]) => i === 0)) {
      const up = []; for (let n = notes[0][1] + 1; up.length < 4; n++) if (ch.some(x => x % 12 === n % 12)) up.push(n);
      up.forEach((n, k) => tine(this, this.midi(n), at(4) + k * beat * 0.5, P.twinkle * (1 - k * 0.15)));
    }
    // the moon: a deep glass tone on the chord's root at the start of each half phrase, ringing out into the void
    if (P.deep && bar % 2 === 0) glass(this, this.midi(ch[0]), at(0), P.deep, P.spread ? panBus(this, side() * 0.5) : null);
    for (const [i, n, v] of notes) {
      const f = this.midi(n), t0 = at(i);
      if (P.voice === 'bell') bell(this, f, t0, 0.046 * v);
      else if (P.voice === 'box') box(this, f, t0, 0.034 * v);
      else if (P.voice === 'marimba') marimba(this, f, t0, 0.065 * v);
      else if (P.voice === 'glass') glass(this, f, t0, 0.1 * v, P.spread ? panBus(this, side()) : null);
      else pluck(this, f, t0, 0.038 * v);
    }
    this.nextNote += beat * 8;
    this.chordIdx++;
  }
}
