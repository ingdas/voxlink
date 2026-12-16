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
      this.music = c.createGain(); this.music.gain.value = this.musicVol * 0.5; this.music.connect(this.master);
      this.amb = c.createGain(); this.amb.gain.value = this.sfxVol; this.amb.connect(this.master);
      // simple feedback delay for a dreamy tail
      this.delay = c.createDelay(1); this.delay.delayTime.value = 0.38;
      this.fb = c.createGain(); this.fb.gain.value = 0.38;
      this.wet = c.createGain(); this.wet.gain.value = 0.5;
      this.delay.connect(this.fb).connect(this.delay);
      this.delay.connect(this.wet).connect(this.master);
      this.noiseBuf = c.createBuffer(1, c.sampleRate * 2.5, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.setWorld(this.world); // the world may have been picked before audio existed: apply its delay + ambience now
    }
    // iOS reports 'interrupted' after a call or a trip to the home screen
    if (this.ctx.state !== 'running') this.ctx.resume();
  }

  setSfx(v) { this.sfxVol = v; if (this.sfx) { this.sfx.gain.value = v; this.amb.gain.value = v; } }
  setMusic(v) { this.musicVol = v; if (this.music) this.music.gain.value = v * 0.5; }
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
    if (prev !== this.world || !this.ambNodes) { this.chordIdx = 0; this.startAmbience(); }
  }

  // one-shots are dropped while the context is locked or suspended, so they don't all burst out on resume
  tone({ f = 440, f2 = null, type = 'sine', t = 0, dur = 0.2, vol = 0.3, attack = 0.005, out = null, wet = 0 }) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t0 = c.currentTime + t;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(out || this.sfx);
    if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.delay); }
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  noise({ t = 0, dur = 0.08, vol = 0.2, freq = 1200, q = 1, type = 'bandpass', f2 = null, attack = 0, out = null }) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t0 = c.currentTime + t;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    const g = c.createGain();
    if (attack) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + attack); } else g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(out || this.sfx);
    s.start(t0, Math.random() * 0.3); s.stop(t0 + dur + 0.02);
  }

  midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
}

for (const part of [Sfx, Moments, Ambience, Music]) {
  for (const k of Object.getOwnPropertyNames(part.prototype)) {
    if (k !== 'constructor') Object.defineProperty(Audio.prototype, k, Object.getOwnPropertyDescriptor(part.prototype, k));
  }
}
