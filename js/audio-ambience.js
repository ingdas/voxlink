// The ambience: each world's bed (looped filtered noise with slow swells) and its little events (birds, a moo, an
// owl, creaks and gulls, beeps, chimes). Copied onto Audio (js/audio.js), so `this` is the game's Audio.
import { PENTA } from './audio-music.js';

export class Ambience {
  // --- ambient bed: looped filtered noise with slow swells, plus little events ---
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
    const w = this.world;
    if (w === 'meadow' || w === 'farm') layer('bandpass', 520, 0.6, 0.018, 0.07, 0.01);
    else if (w === 'frostwood') layer('bandpass', 380, 1.5, 0.03, 0.06, 160, true);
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
    this.ambNodes = { out, stop };
  }

  ambientEvents(dt) {
    this.ambEventT -= dt;
    if (this.ambEventT > 0) return;
    const r = Math.random;
    const w = this.world;
    const o = this.amb;
    if (w === 'meadow') {
      // a bird: a few quick chirps
      const base = 2600 + r() * 1400, n = 2 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) this.tone({ f: base, f2: base * (1.2 + r() * 0.3), type: 'sine', t: i * 0.11, dur: 0.07, vol: 0.025, out: o });
      this.ambEventT = 1.5 + r() * 4;
    } else if (w === 'farm') {
      if (r() < 0.25) {
        // a far-off moo
        this.tone({ f: 150, f2: 118, type: 'triangle', dur: 0.9, vol: 0.03, attack: 0.15, out: o });
        this.tone({ f: 300, f2: 236, type: 'sine', dur: 0.9, vol: 0.008, attack: 0.15, out: o });
      } else {
        const base = 2600 + r() * 1400, n = 2 + Math.floor(r() * 4);
        for (let i = 0; i < n; i++) this.tone({ f: base, f2: base * (1.2 + r() * 0.3), type: 'sine', t: i * 0.11, dur: 0.07, vol: 0.025, out: o });
      }
      this.ambEventT = 2 + r() * 4;
    } else if (w === 'frostwood') {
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
