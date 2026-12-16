// Tiny synthesised sound kit + generative ambient music. No assets needed.
// Each world has its own music flavour (chords, tempo, instrument) and an ambient bed
// (breeze and birds, farmyard, howling wind, hushed forest, waves and gulls, creaking cove, starry shimmer,
// moon hum, cliff-top wind, rain and wind; a high breeze with wind chimes on the Keeper's Isle).
// The effects are in js/audio-sfx.js (and the sounds of moments that had none in js/audio-moments.js), the ambience
// in js/audio-ambience.js, the music in js/audio-music.js: each is a class whose methods are copied onto Audio below,
// so the game calls them all as audio.<name>(…).
import { Sfx } from './audio-sfx.js';
import { Moments } from './audio-moments.js';
import { Ambience } from './audio-ambience.js';
import { MUSIC, Music } from './audio-music.js';

// The shared reverb's room per world (setWorld): t60 how long its tail takes to die away (s), pre its pre-delay (s),
// hi → lo the brightness its tail starts and ends with (Hz: darker as it decays), cut the low cut that keeps it clear
// of boom (Hz), lvl its return level. Big and airy: frost, starfall, the moon, the Keeper's Isle; close: the farm and
// the cove; the rest in between.
const ROOMS = {
  big: { t60: 2.4, pre: 0.028, hi: 9000, lo: 2400, cut: 160, lvl: 1.1 },
  wide: { t60: 1.8, pre: 0.02, hi: 7000, lo: 1700, cut: 170, lvl: 1 },
  mid: { t60: 1.4, pre: 0.015, hi: 7000, lo: 1800, cut: 180, lvl: 1 },
  close: { t60: 0.9, pre: 0.008, hi: 5000, lo: 1300, cut: 220, lvl: 0.85 },
};
const ROOM = {
  frost: 'big', starfall: 'big', moon: 'big', nexus: 'big', frostwood: 'wide', cliffs: 'wide',
  meadow: 'mid', reef: 'mid', storm: 'mid', farm: 'close', cove: 'close',
};

// The mix: each world's music and ambience levels (gains on their buses and on their sends into the echo and the
// room, so each keeps the dry and wet it was made with), set so that every world's bed, its music and ambience
// together with no effects, is about as loud to the ear (about -41 dBA over 24 s at the default volumes, all within
// 1.5 dBA of each other) with the effects standing well clear of it, and so that the ambience sits under the music:
// about 4 dBA in most worlds, 3 to 3.5 where the weather and the sea are the place (the storm, the cliffs, the reef,
// the cove), and further where the music is (6 in the hushed Frostwood, 7 in Starfall, about 9 on the moon). The music
// bus is the player's music volume (0.5 by default) times MUSIC_BUS times its world's level here.
const MUSIC_BUS = 1;
const MIX = {
  meadow: { music: 1.28, amb: 1.73 }, farm: { music: 1.01, amb: 1.94 }, frost: { music: 0.89, amb: 1.63 },
  frostwood: { music: 1.01, amb: 2.35 }, reef: { music: 0.9, amb: 0.78 }, cove: { music: 1.01, amb: 1.15 },
  starfall: { music: 0.57, amb: 0.86 }, moon: { music: 1.39, amb: 2 }, cliffs: { music: 1.09, amb: 1.1 },
  storm: { music: 1.26, amb: 1.06 }, nexus: { music: 1, amb: 1 },
};

export class Audio {
  constructor() {
    this.ctx = null;
    this.sfxVol = 0.8;
    this.musicVol = 0.5;
    this.nextNote = 0;
    this.chordIdx = 0;
    this.world = 'meadow';
    this.surface = 'grass';
    this.ambNodes = null;
    this.ambEventT = 3;
    this.holds = new Set(); // reasons the game must be silent whatever the player's volumes say (an ad, the portal's mute)
    // phones, tablets and small machines get a lighter reverb (see impulse): the same signals main.js reads for a
    // touch-first device, or at most four cores
    const nav = typeof navigator === 'object' ? navigator : {};
    this.lite = !!(globalThis.matchMedia?.('(pointer: coarse)').matches
      || /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(nav.userAgent || '')
      || (/Macintosh/.test(nav.userAgent || '') && nav.maxTouchPoints > 1)
      || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4));
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = this.holds.size ? 0 : 0.9;
      this.comp = c.createDynamicsCompressor();
      this.master.connect(this.comp).connect(c.destination);
      this.sfx = c.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.master);
      this.music = c.createGain(); this.music.connect(this.master);
      this.amb = c.createGain(); this.amb.connect(this.master);
      // simple feedback delay for a dreamy tail
      this.delay = c.createDelay(1); this.delay.delayTime.value = 0.38;
      this.fb = c.createGain(); this.fb.gain.value = 0.38;
      this.wet = c.createGain(); this.wet.gain.value = 0.5;
      this.delay.connect(this.fb).connect(this.delay);
      this.delay.connect(this.wet).connect(this.master);
      // the sends into it follow the effects', the ambience's and the music's levels (fxDly 1 at the default volume)
      this.fxDly = c.createGain(); this.fxDly.connect(this.delay);
      this.ambDly = c.createGain(); this.ambDly.connect(this.delay);
      this.musicDly = c.createGain(); this.musicDly.connect(this.delay);
      // one shared reverb, fed by the `verb` sends of tone, noise and send: verbIn for effects, ambVerbIn for the
      // ambience, musicVerbIn for the music, each following its level, summed in mono into a convolver with a generated room
      // (swapped per world by setRoom). Its tail is spread to both sides without a second convolution: left is the
      // tail plus itself 13 ms later, right the tail minus it, so the two sides are unrelated noise of equal level
      // that start together (a delayed copy on one side alone would pull the reverb to the other).
      this.verbBus = c.createGain(); this.verbBus.channelCount = 1; this.verbBus.channelCountMode = 'explicit';
      this.verbIn = c.createGain(); this.verbIn.connect(this.verbBus);
      this.ambVerbIn = c.createGain(); this.ambVerbIn.connect(this.verbBus);
      this.musicVerbIn = c.createGain(); this.musicVerbIn.connect(this.verbBus);
      this.verbSpread = c.createDelay(0.1); this.verbSpread.delayTime.value = 0.013;
      this.verbSide = c.createGain(); this.verbSide.gain.value = -1;
      this.verbOut = c.createChannelMerger(2);
      this.verbSpread.connect(this.verbOut, 0, 0);
      this.verbSpread.connect(this.verbSide).connect(this.verbOut, 0, 1);
      this.verbRet = c.createGain(); this.verbOut.connect(this.verbRet).connect(this.master);
      this.setSfx(this.sfxVol); this.setMusic(this.musicVol);
      this.noiseBuf = c.createBuffer(1, c.sampleRate * 2.5, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.setWorld(this.world); // the world may have been picked before audio existed: apply its delay + ambience now
    }
    // iOS reports 'interrupted' after a call or a trip to the home screen
    if (this.ctx.state !== 'running') this.ctx.resume();
  }

  // the player's volumes: the effects' (which the ambience follows) and the music's
  setSfx(v) {
    this.sfxVol = v;
    if (this.sfx) { this.sfx.gain.value = v; this.verbIn.gain.value = v; this.fxDly.gain.value = v / 0.8; this.applyMix(); }
  }
  setMusic(v) {
    this.musicVol = v;
    this.applyMix();
  }
  // the music's and the ambience's buses and their sends: the player's volumes times the world's levels (MIX); the
  // echo sends at the ratios to their buses they were made with (the music's 4, the ambience's 1.25, as the
  // effects'). On a change of world they glide there over about a second, as one bed fades into the next.
  applyMix(glide = false) {
    const c = this.ctx; if (!this.music) return;
    const m = MIX[this.world] || MIX.meadow, k = this.musicVol * MUSIC_BUS * m.music, e = this.sfxVol * m.amb;
    const set = (p, v) => {
      if (glide) p.setTargetAtTime(v, c.currentTime, 0.35);
      else { p.cancelScheduledValues(0); p.value = v; }
    };
    set(this.music.gain, k); set(this.musicVerbIn.gain, k); set(this.musicDly.gain, 4 * k);
    set(this.amb.gain, e); set(this.ambVerbIn.gain, e); set(this.ambDly.gain, e / 0.8);
  }
  suspend(s) { if (!this.ctx) return; s ? this.ctx.suspend() : this.ctx.resume(); }
  // silence for a reason of the platform's (an ad playing, the portal's mute): the player's own volumes are untouched
  hold(reason, on) {
    if (on) this.holds.add(reason); else this.holds.delete(reason);
    if (this.master) this.master.gain.value = this.holds.size ? 0 : 0.9;
  }
  get held() { return this.holds.size > 0; }

  // switch music flavour, footsteps and ambient bed to a world (theme id)
  setWorld(id) {
    const prev = this.world;
    this.world = MUSIC[id] ? id : 'meadow';
    this.surface = { frost: 'snow', frostwood: 'snow', reef: 'sand', cove: 'sand', moon: 'sand', storm: 'grass' }[this.world] || 'grass';
    this.delay && (this.delay.delayTime.value = this.world === 'starfall' ? 0.5 : this.world === 'frost' ? 0.45 : 0.38);
    this.setRoom(ROOM[this.world] || 'mid');
    this.applyMix(prev !== this.world);
    if (prev !== this.world || !this.ambNodes) { this.chordIdx = 0; this.startAmbience(); }
  }

  // the shared reverb's room: a fresh convolver with its impulse; the old one rings out its tail and is let go
  setRoom(kind) {
    const c = this.ctx, key = kind + (this.lite ? ' lite' : ''); if (!c || key === this.room) return;
    this.room = key;
    const R = ROOMS[kind];
    const cv = c.createConvolver(); cv.normalize = false; cv.buffer = this.impulse(R);
    if (this.conv) {
      const old = this.conv;
      try { this.verbBus.disconnect(old); setTimeout(() => old.disconnect(), 3000); } catch { old.disconnect(); }
    }
    this.verbBus.connect(cv);
    cv.connect(this.verbOut, 0, 0); cv.connect(this.verbOut, 0, 1); cv.connect(this.verbSpread);
    this.conv = cv;
    this.verbRet.gain.value = R.lvl;
  }

  // a soft, damped room: decaying noise after a little pre-delay, fading in over 20 ms, darker as it decays (two
  // one-pole lowpasses whose cutoff glides from hi to lo) and clear of boom (a one-pole low cut). It stops at 0.8 t60
  // (-55 dB), faded out over its last quarter, since the convolver's cost grows with its length; on phones (lite) at
  // 1.2 s at most, faded out over its last third, so a big room dies away and darkens the same at first and stops
  // sooner (by then it has fallen 30 dB). Scaled so a sustained mid tone sent at verb 1 comes back at about its own
  // level on each side. Its noise is a fixed sequence of its own, so the room is the same every time and the game's
  // Math.random is not drawn on.
  impulse({ t60, pre, hi, lo, cut }) {
    const c = this.ctx, sr = c.sampleRate;
    const len = Math.min(0.8 * t60, (this.lite ? 1.2 : 2.5) - pre), cut1 = len < 0.8 * t60;
    const n = Math.round((pre + len) * sr), p0 = Math.round(pre * sr);
    const on = 0.02 * sr, tail = (cut1 ? 0.35 * len : 0.2 * t60) * sr, buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const ac = 1 - Math.exp(-2 * Math.PI * cut / sr);
    let s = 0x9e3779b9, l1 = 0, l2 = 0, h = 0, e = 0;
    for (let i = p0; i < n; i++) {
      const k = i - p0, t = k / sr;
      s = (s + 0x6d2b79f5) >>> 0; let r = Math.imul(s ^ (s >>> 15), s | 1); r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
      const x = ((r ^ (r >>> 14)) >>> 0) / 2147483648 - 1;
      let env = Math.exp(-6.91 * t / t60);
      if (k < on) env *= Math.sin(0.5 * Math.PI * k / on) ** 2;
      if (n - i < tail) env *= (n - i) / tail;
      const v = x * env, a = 1 - Math.exp(-2 * Math.PI * hi * Math.pow(lo / hi, k / (cut1 ? 0.8 * t60 * sr : n - p0)) / sr);
      e += v * v;
      l1 += a * (v - l1); l2 += a * (l1 - l2); h += ac * (l2 - h);
      d[i] = l2 - h;
    }
    const g = Math.SQRT1_2 / Math.sqrt(e); // each side is the tail and its delayed copy: twice the power
    for (let i = p0; i < n; i++) d[i] *= g;
    return buf;
  }

  // Wires a sound's last node to its bus: out (default the effects bus), optionally through a panner (pan -1 left …
  // 1 right; none when 0), with sends taken after the pan into the echo (wet, the feedback delay) and the shared reverb
  // (verb, 0…1), each following the level of its bus (the music's when out is this.music, the ambience's when it is
  // this.amb, else the effects'). A panned sound stays as loud as it was centred (the panner's equal-power law takes 3 dB off
  // each side at the centre, so the sound is raised by √2 before it): send adds a gain for that, unless the caller has
  // already raised its own level by Math.SQRT2 and says lifted: true (tone and noise do, to save the node).
  send(node, { out = null, pan = 0, wet = 0, verb = 0, lifted = false } = {}) {
    const c = this.ctx; if (!c) return;
    const dest = out || this.sfx, music = dest === this.music, amb = dest === this.amb;
    let n = node;
    if (pan && c.createStereoPanner) {
      if (!lifted) { const k = c.createGain(); k.gain.value = Math.SQRT2; n = n.connect(k); }
      const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); n = n.connect(p);
    }
    n.connect(dest);
    if (wet) { const w = c.createGain(); w.gain.value = wet; n.connect(w).connect(music ? this.musicDly : amb ? this.ambDly : this.fxDly); }
    if (verb) { const w = c.createGain(); w.gain.value = verb; n.connect(w).connect(music ? this.musicVerbIn : amb ? this.ambVerbIn : this.verbIn); }
  }
  // what a panned tone or noise raises its level by (see send)
  panLift(pan) { return pan && this.ctx.createStereoPanner ? Math.SQRT2 : 1; }

  // one-shots are dropped while the context is locked or suspended, so they don't all burst out on resume.
  // pan, wet, verb: see send. The attack rises exponentially from silence, or with lin: true in a straight line from 0
  // (an exponential rise stays near silent and then shoots up in its last moment, which can click when it is short).
  tone({ f = 440, f2 = null, type = 'sine', t = 0, dur = 0.2, vol = 0.3, attack = 0.005, out = null, wet = 0, pan = 0, verb = 0, lin = false }) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t0 = c.currentTime + t;
    const o = c.createOscillator(), g = c.createGain();
    vol *= this.panLift(pan);
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    if (lin) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack); } else {
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    this.send(g, { out, pan, wet, verb, lifted: true });
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  noise({ t = 0, dur = 0.08, vol = 0.2, freq = 1200, q = 1, type = 'bandpass', f2 = null, attack = 0, out = null, wet = 0, pan = 0, verb = 0, lin = false }) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t0 = c.currentTime + t;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    const g = c.createGain();
    vol *= this.panLift(pan);
    if (attack && lin) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack); }
    else if (attack) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + attack); } else g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g);
    this.send(g, { out, pan, wet, verb, lifted: true });
    s.start(t0, Math.random() * 0.3); s.stop(t0 + dur + 0.02);
  }

  midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
}

for (const part of [Sfx, Moments, Ambience, Music]) {
  for (const k of Object.getOwnPropertyNames(part.prototype)) {
    if (k !== 'constructor') Object.defineProperty(Audio.prototype, k, Object.getOwnPropertyDescriptor(part.prototype, k));
  }
}
