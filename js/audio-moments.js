// Sounds for moments that had none (opening the menus, portals, Kubo's chatter, …): one-shots and short phrases, as
// js/audio-sfx.js. Copied onto Audio (js/audio.js), so `this` is the game's Audio.

// Kubo's voice sings in the key of the world's music: the root of a major pentatonic that sits in its chords (the
// same as the links' in js/audio-sfx.js)
const KEY = { meadow: 0, farm: 7, frost: 2, frostwood: 0, reef: 5, cove: 5, starfall: 0, moon: 0, cliffs: 2, storm: 0, nexus: 0 };
const PENT = [0, 2, 4, 7, 9];
const pick = a => a[Math.floor(Math.random() * a.length)];

// the notes Kubo's voice moves between: the world's pentatonic from C5 to C6 (523–1047 Hz, a small bright voice)
function kuboNotes(world) {
  const key = KEY[world] ?? 0, out = [];
  for (let n = 72; n <= 84; n++) if (PENT.includes((n - key + 12) % 12)) out.push(n);
  return out;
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
}
