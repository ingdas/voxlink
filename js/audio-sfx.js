// The sound effects: short synthesised one-shots, called by the game as audio.<name>(…). The methods are copied
// onto Audio (js/audio.js), so `this` is the game's Audio: this.tone, this.noise, this.midi, this.sfx, this.surface.
import { PENTA } from './audio-music.js';

export class Sfx {
  click() { this.tone({ f: 900, f2: 1300, type: 'triangle', dur: 0.06, vol: 0.12 }); }
  hover() { this.tone({ f: 1400, type: 'sine', dur: 0.03, vol: 0.04 }); }
  pickup() {
    this.tone({ f: 380, f2: 760, type: 'triangle', dur: 0.12, vol: 0.25 });
    this.tone({ f: 1100, type: 'sine', t: 0.05, dur: 0.12, vol: 0.08 });
  }
  drop() { this.tone({ f: 420, f2: 200, type: 'triangle', dur: 0.14, vol: 0.2 }); }
  thud() { this.tone({ f: 140, f2: 60, type: 'sine', dur: 0.12, vol: 0.3 }); this.noise({ dur: 0.05, vol: 0.06, freq: 500 }); }
  link(progress, chain = 0, big = false) {
    // rising pentatonic as the figure fills up; chains climb further
    const step = Math.floor(progress * 14) + chain * 2;
    const base = 60 + 12 * Math.floor(step / 5) + PENTA[step % 5];
    this.noise({ dur: 0.05, vol: 0.14, freq: 2500, q: 2 });
    this.tone({ f: 180, f2: 90, type: 'sine', dur: 0.1, vol: 0.3 });
    this.tone({ f: this.midi(base), type: 'triangle', t: 0.02, dur: 0.35, vol: 0.22, wet: 0.4 });
    this.tone({ f: this.midi(base + 7), type: 'sine', t: 0.07, dur: 0.4, vol: 0.14, wet: 0.5 });
    // the first figure's links: a bell an octave up rings out as the numbers merge
    if (big) {
      this.tone({ f: this.midi(base + 12), type: 'sine', t: 0.16, dur: 0.9, vol: 0.09, wet: 0.7 });
      this.tone({ f: this.midi(base + 19), type: 'sine', t: 0.22, dur: 0.7, vol: 0.04, wet: 0.7 });
    }
  }
  wrong() {
    this.tone({ f: 220, f2: 150, type: 'square', dur: 0.12, vol: 0.07 });
    this.tone({ f: 180, f2: 120, type: 'square', t: 0.09, dur: 0.14, vol: 0.06 });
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
