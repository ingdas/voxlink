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
      const t = this.nextNote - now + i * beat + (i % 2 ? (P.swing || 0) * beat : 0);
      if (i === 0) {
        ch.slice(0, 3).forEach(n => this.tone({ f: this.midi(n), type: 'sine', t, dur: beat * 8, vol: 0.045, attack: 0.6, out: this.music }));
        if (P.pad === 'wide') ch.forEach(n => this.tone({ f: this.midi(n + 12) * 1.004, type: 'sine', t, dur: beat * 8, vol: 0.02, attack: 1.2, out: this.music, wet: 0.4 }));
      }
      if (P.bass === 'pulse') this.tone({ f: this.midi(ch[0] - 12), type: 'triangle', t, dur: beat * 0.7, vol: 0.06, out: this.music });
      else if (P.bass === 'offbeat' && i % 2 === 0) this.tone({ f: this.midi(ch[i % 4 === 0 ? 0 : 2] - 12), type: 'sine', t, dur: beat * 0.8, vol: 0.08, out: this.music });
      if (Math.random() < P.density) {
        const n = ch[Math.floor(Math.random() * ch.length)] + P.up + (Math.random() < 0.3 ? 12 : 0);
        const f = this.midi(n);
        if (P.voice === 'bell') {
          this.tone({ f, type: 'sine', t, dur: 1.4, vol: 0.05, out: this.music, wet: 0.5 });
          this.tone({ f: f * 2.76, type: 'sine', t, dur: 0.5, vol: 0.012, out: this.music, wet: 0.5 });
        } else if (P.voice === 'marimba') {
          this.tone({ f, type: 'sine', t, dur: 0.28, vol: 0.075, out: this.music, wet: 0.2 });
          this.tone({ f: f * 4, type: 'sine', t, dur: 0.05, vol: 0.02, out: this.music });
        } else if (P.voice === 'glass') {
          this.tone({ f, type: 'sine', t, dur: 1.8, vol: 0.04, attack: 0.09, out: this.music, wet: 0.7 });
          this.tone({ f: f * 2.01, type: 'sine', t, dur: 1.0, vol: 0.012, attack: 0.09, out: this.music, wet: 0.7 });
        } else this.tone({ f, type: 'triangle', t, dur: 0.7, vol: 0.06, out: this.music, wet: 0.35 });
      }
    }
    this.nextNote += beat * 8;
    this.chordIdx++;
  }
}
