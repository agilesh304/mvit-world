import { BAR, BEAT, LENGTH, MARKS, SHOTS, bar } from './edit';

/**
 * The trailer's music and sound effects, all synthesised and cut to the same bars as the picture (`edit.ts`, 128 BPM): a dark open, a
 * nostalgic pad and arpeggio over the campus, a heartbeat under campus life, the conduct riser, the drop on PT Sir, sleigh bells at APJ Space,
 * the curtain slam and a double-time Ground League, then the title hit and a ring-out. One function schedules it on any audio context;
 * `npm run trailer` renders it offline (OfflineAudioContext) to a WAV. The noise and the reverb are seeded: every render sounds the same.
 */

/** Am, F, C, G (root, third, fifth) */
const CHORDS: readonly (readonly number[])[] = [
  [110, 130.81, 164.81],
  [87.31, 130.81, 174.61],
  [130.81, 164.81, 196],
  [98, 123.47, 196],
];
/** the film's length (the old iframe teaser, `Teaser.tsx`, still reads it; nothing imports that page any more) */
export const TEASER_LENGTH = LENGTH;

const at = (id: string): number => SHOTS.find((s) => s.id === id)?.at ?? 0;

export function scheduleScore(ctx: BaseAudioContext, out: AudioNode, t0: number): void {
  const master = ctx.createGain();
  master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master.connect(comp);
  comp.connect(out);

  // seeded noise, and a seeded hall for the reverb send
  let seed = 20261216;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = rnd();
  const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.6), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = rnd() * Math.exp((-i / ctx.sampleRate) * 2.4);
  }
  const hall = ctx.createConvolver();
  hall.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  hall.connect(wet);
  wet.connect(master);

  const env = (g: GainNode, when: number, dur: number, vol: number, atk: number) => {
    g.gain.setValueAtTime(0.0001, t0 + when);
    g.gain.linearRampToValueAtTime(vol, t0 + when + Math.min(atk, dur * 0.9));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + when + dur);
  };
  type ToneOpts = { to?: number; lp?: number; vib?: number; atk?: number; verb?: number; pan?: number };
  const tone = (f: number, when: number, dur: number, type: OscillatorType, vol: number, o: ToneOpts = {}) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t0 + when);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + when + dur);
    const g = ctx.createGain();
    env(g, when, dur, vol, o.atk ?? 0.005);
    let tail: AudioNode = osc;
    if (o.lp) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = o.lp;
      osc.connect(lp);
      tail = lp;
    }
    tail.connect(g);
    let end: AudioNode = g;
    if (o.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = o.pan;
      g.connect(p);
      end = p;
    }
    end.connect(master);
    if (o.verb) {
      const s = ctx.createGain();
      s.gain.value = o.verb;
      end.connect(s);
      s.connect(hall);
    }
    if (o.vib) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = o.vib;
      const depth = ctx.createGain();
      depth.gain.value = f * 0.03;
      lfo.connect(depth);
      depth.connect(osc.frequency);
      lfo.start(t0 + when);
      lfo.stop(t0 + when + dur + 0.05);
    }
    osc.start(t0 + when);
    osc.stop(t0 + when + dur + 0.05);
  };
  type NoiseOpts = { to?: number; q?: number; atk?: number; verb?: number; pan?: number };
  const noise = (when: number, dur: number, type: BiquadFilterType, f: number, vol: number, o: NoiseOpts = {}) => {
    const src = ctx.createBufferSource();
    src.buffer = nb;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.Q.value = o.q ?? 1;
    filt.frequency.setValueAtTime(f, t0 + when);
    if (o.to) filt.frequency.exponentialRampToValueAtTime(o.to, t0 + when + dur);
    const g = ctx.createGain();
    env(g, when, dur, vol, o.atk ?? 0.004);
    src.connect(filt);
    filt.connect(g);
    let end: AudioNode = g;
    if (o.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = o.pan;
      g.connect(p);
      end = p;
    }
    end.connect(master);
    if (o.verb) {
      const s = ctx.createGain();
      s.gain.value = o.verb;
      end.connect(s);
      s.connect(hall);
    }
    src.start(t0 + when, (when * 0.37) % 1.5);
    src.stop(t0 + when + dur + 0.05);
  };

  const kick = (when: number, vol: number) => {
    tone(150, when, 0.22, 'sine', vol, { to: 40 });
    noise(when, 0.02, 'lowpass', 1500, vol * 0.3);
  };
  const snare = (when: number, vol: number) => {
    noise(when, 0.18, 'bandpass', 1900, vol, { q: 0.8, verb: 0.5 });
    tone(210, when, 0.09, 'triangle', vol * 0.6, { to: 120 });
  };
  const hat = (when: number, vol: number, pan = 0) => noise(when, 0.035, 'highpass', 7800, vol, { pan });
  const crash = (when: number, vol: number) => {
    noise(when, 1.8, 'highpass', 4200, vol, { atk: 0.01, verb: 0.6 });
    tone(55, when, 1.4, 'sine', vol * 1.5, { to: 36 });
  };
  /** the trailer hit: a sub drop, a body and a burst of air, with a long tail */
  const hit = (when: number, vol: number) => {
    tone(70, when, 1.6, 'sine', vol * 1.4, { to: 30 });
    tone(140, when, 0.4, 'sawtooth', vol * 0.35, { to: 60, lp: 900 });
    noise(when, 0.9, 'lowpass', 2600, vol * 0.9, { to: 300, verb: 0.9 });
  };
  const riser = (from: number, to: number, vol: number) => {
    noise(from, to - from, 'bandpass', 250, vol, { to: 8000, q: 2.5, atk: (to - from) * 0.95 });
    tone(110, from, to - from, 'sawtooth', vol * 0.25, { to: 880, lp: 2400, atk: (to - from) * 0.9 });
  };
  const chord = (bars: number) => CHORDS[Math.floor(bars / 2) % 4];

  const DROP = MARKS.drop;
  const XMAS = bar(19);
  const CURTAIN = MARKS.curtain[0];
  const LEAGUE = MARKS.curtain[1];
  const TITLE = bar(28);
  const CLOSE = MARKS.close[0];

  // OPEN: the low drone and one bell, in the dark
  tone(55, 0, MARKS.open[1] + 0.5, 'sawtooth', 0.05, { lp: 220, atk: 1.2 });
  tone(41.2, 0, MARKS.open[1] + 0.5, 'sine', 0.18, { atk: 1.5 });
  tone(880, 0.55, 3, 'sine', 0.05, { verb: 1.2 });
  tone(1318.5, 0.6, 2.6, 'sine', 0.025, { verb: 1.2 });
  riser(MARKS.open[1] - 1.2, MARKS.open[1], 0.08);

  // the pad, two bars a chord, opening up as the film goes on; it thins out under the league's drums
  for (let b = 2; b < 32; b += 2) {
    const vol = b >= 16 && b < 19 ? 0.025 : b >= 24 && b < 28 ? 0.022 : 0.04;
    for (const f of chord(b)) tone(f, bar(b), BAR * 2 + 0.3, 'sawtooth', vol, { lp: 420 + Math.min(b, 28) * 70, atk: 0.9, verb: 0.6, pan: f % 2 > 1 ? -0.3 : 0.3 });
  }

  // the arpeggio: the nostalgic thread from the Buddha on, bells at Christmas
  for (let k = 0; bar(4) + k * (BEAT / 2) < TITLE; k++) {
    const when = bar(4) + k * (BEAT / 2);
    if (when >= MARKS.riser[0] && when < DROP) continue;
    if (when >= CURTAIN && when < LEAGUE) continue;
    const c = chord(when / BAR);
    const xmas = when >= XMAS && when < CURTAIN;
    const f = c[k % 3] * (xmas ? 8 : 4);
    tone(f, when, xmas ? 0.5 : BEAT * 0.32, xmas ? 'sine' : 'square', xmas ? 0.035 : 0.018, { lp: 2600, verb: xmas ? 0.9 : 0.4, pan: k % 2 ? 0.35 : -0.35 });
  }

  // ONE CAMPUS. EVERY STORY.
  hit(bar(8), 0.32);
  hit(bar(8) + BEAT * 2, 0.32);

  // ACT II: bass eighths and a heartbeat under campus life
  for (let when = bar(9); when < MARKS.riser[0]; when += BEAT / 2) {
    const c = chord(when / BAR);
    tone(c[0] / 2, when, BEAT * 0.4, 'square', 0.06, { lp: 340 });
  }
  for (let when = bar(9); when < MARKS.riser[0]; when += BEAT * 2) {
    kick(when, 0.36);
    kick(when + BEAT * 0.5, 0.2);
  }
  for (let when = bar(11); when < MARKS.riser[0]; when += BEAT) hat(when + BEAT / 2, 0.05, 0.3);

  // the gate: footsteps, and the stab as you walk out of Selvam Anna's cone
  for (let k = 0; k < 9; k++) {
    const when = at('sneak') + 0.2 + k * 0.42;
    noise(when, 0.08, 'lowpass', 320, 0.18);
  }
  tone(466, at('sneak') + 1.9, 0.5, 'sawtooth', 0.08, { to: 311, lp: 1800, verb: 0.5 });
  tone(440, at('sneak') + 1.9, 0.5, 'square', 0.05, { to: 294, lp: 1500 });
  // the canteen: a glass and a spoon; Biscuit's two yips; the wave's whistle; pen clacks
  tone(2400, at('canteen') + 0.3, 0.2, 'sine', 0.05, { verb: 0.5 });
  tone(3200, at('canteen') + 0.42, 0.22, 'sine', 0.04, { verb: 0.5 });
  tone(700, at('biscuit') + 0.6, 0.12, 'square', 0.05, { to: 1150, lp: 2500 });
  tone(720, at('biscuit') + 0.92, 0.1, 'square', 0.05, { to: 1200, lp: 2500 });
  tone(1500, at('wave') + 0.4, 0.18, 'sine', 0.05, { to: 2300, verb: 0.6 });
  tone(1500, at('wave') + 0.68, 0.3, 'sine', 0.05, { to: 1100, verb: 0.6 });
  for (const d of [0.25, 0.55, 1.2]) tone(1200, at('pens') + d, 0.05, 'square', 0.06, { to: 700 });

  // the riser: the conduct counter ticks down, a snare roll speeds up, everything climbs, a breath of silence, the drop
  const r0 = MARKS.riser[0];
  for (let k = 0; k < 14; k++) tone(1800 - k * 70, r0 + k * 0.075, 0.05, 'square', 0.035, { lp: 3000 });
  tone(220, r0 + BAR * 0.58, 0.6, 'sawtooth', 0.12, { to: 110, lp: 1400, verb: 0.8 });
  riser(r0, DROP - BEAT * 0.5, 0.2);
  for (let k = 0, when = r0 + BAR * 0.5; when < DROP - BEAT * 0.5; k++) {
    snare(when, 0.06 + k * 0.012);
    when += Math.max(0.05, BEAT / 2 - k * 0.03);
  }

  // DROP: four on the floor, PT Sir's whistle
  crash(DROP, 0.36);
  hit(DROP, 0.3);
  const drums = (from: number, to: number, big: boolean) => {
    for (let when = from; when < to - 0.01; when += BEAT) {
      const n = Math.round((when - from) / BEAT);
      kick(when, 0.62);
      if (n % 2 === 1) snare(when, big ? 0.36 : 0.28);
      hat(when + BEAT / 2, 0.08, 0.2);
      if (big) {
        hat(when + BEAT / 4, 0.045, -0.3);
        hat(when + BEAT * 0.75, 0.045, -0.3);
      }
    }
  };
  const bass = (from: number, to: number, vol: number) => {
    for (let when = from; when < to - 0.01; when += BEAT / 2) {
      const c = chord(when / BAR);
      tone(c[0] / 2, when, BEAT * 0.42, 'sawtooth', vol, { lp: 520 });
    }
  };
  drums(DROP, XMAS, false);
  bass(DROP, XMAS, 0.1);
  for (const d of [0.35, 1.35]) tone(2800, at('chase') + d, 0.55, 'sine', 0.09, { vib: 38, atk: 0.02, verb: 0.5 });
  // lead stabs on the off-beats
  for (let when = DROP; when < XMAS; when += BAR) {
    const c = chord(when / BAR);
    for (const d of [BEAT * 1.5, BEAT * 3.5]) tone(c[2] * 2, when + d, 0.18, 'sawtooth', 0.05, { lp: 3200, verb: 0.4 });
  }

  // CHRISTMAS: half-time, sleigh bells, the bell and the star
  crash(XMAS, 0.2);
  for (let when = XMAS; when < CURTAIN; when += BEAT * 2) {
    kick(when, 0.4);
    snare(when + BEAT, 0.16);
  }
  for (let when = XMAS; when < CURTAIN; when += BEAT / 4) noise(when, 0.05, 'highpass', 9000, (Math.round((when - XMAS) / (BEAT / 4)) % 2 ? 0.025 : 0.045), { pan: 0.4 });
  bass(XMAS, CURTAIN, 0.05);
  [880, 1318.5, 1760, 2637].forEach((f, i) => tone(f, at('bell') + 0.2, 2 - i * 0.25, 'sine', 0.06 - i * 0.01, { verb: 1 }));
  noise(at('bell') + 0.5, 0.5, 'highpass', 4000, 0.06, { atk: 0.2, verb: 1 });
  [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(f, at('star') + 1.1 + i * 0.07, 0.4, 'triangle', 0.06, { verb: 0.9 }));

  // the curtain: a reverse swell, the slam, the cup's name
  riser(CURTAIN - BEAT * 2, CURTAIN, 0.16);
  hit(CURTAIN + 0.25, 0.42);
  crash(CURTAIN + 0.25, 0.3);
  tone(110, CURTAIN + 0.25, 1.2, 'sawtooth', 0.06, { lp: 900, verb: 0.8 });
  tone(164.81, CURTAIN + 0.25, 1.2, 'sawtooth', 0.05, { lp: 900, verb: 0.8 });
  noise(LEAGUE - 0.45, 0.45, 'bandpass', 600, 0.12, { to: 5000, q: 1.5, atk: 0.4 });

  // GROUND LEAGUE: double-time hats, the crowd, the gear
  crash(LEAGUE, 0.34);
  drums(LEAGUE, TITLE, true);
  bass(LEAGUE, TITLE, 0.11);
  noise(LEAGUE, TITLE - LEAGUE, 'bandpass', 900, 0.03, { q: 0.5, atk: 1 }); // the crowd under the floodlights
  for (const d of [0.25, 0.9, 1.5]) tone(560, at('paper') + d, 0.3, 'sawtooth', 0.08, { to: 170, lp: 2200 });
  for (const d of [0.2, 0.75, 1.3]) noise(at('bottle') + d, 0.4, 'bandpass', 1500, 0.18, { to: 450, q: 0.9 });
  tone(180, at('desk') + 0.1, 0.16, 'square', 0.08, { to: 380, lp: 1200 });
  noise(at('desk') + 0.1, 0.1, 'lowpass', 800, 0.2);
  noise(at('proxy') + 0.6, 0.12, 'highpass', 3000, 0.16);
  tone(1250, at('proxy') + 0.6, 0.12, 'triangle', 0.08, { verb: 0.6 });

  // NO VIOLENCE. JUST CAMPUS. The title, and a ring-out under the closing card
  hit(TITLE, 0.4);
  hit(TITLE + BEAT, 0.4);
  crash(MARKS.title[0], 0.4);
  hit(MARKS.title[0], 0.5);
  for (const f of [220, 261.63, 329.63, 440, 659.25]) tone(f, MARKS.title[0], CLOSE - MARKS.title[0] + 3, 'sawtooth', 0.035, { lp: 1600, atk: 0.04, verb: 1 });
  tone(55, MARKS.title[0], 4, 'sine', 0.2, { to: 41 });
  tone(880, CLOSE + 0.2, 3, 'sine', 0.04, { verb: 1.4 });
}

/** The whole score as a 16-bit stereo WAV, base64, for `scripts/trailer.mjs` to lay under the picture */
export async function renderScoreWav(): Promise<string> {
  const rate = 48000;
  const ctx = new OfflineAudioContext(2, Math.ceil(rate * (LENGTH + 0.5)), rate);
  scheduleScore(ctx, ctx.destination, 0);
  const buf = await ctx.startRendering();
  const n = buf.length;
  const bytes = new Uint8Array(44 + n * 4);
  const dv = new DataView(bytes.buffer);
  const text = (pos: number, s: string) => [...s].forEach((c, i) => dv.setUint8(pos + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  dv.setUint32(4, 36 + n * 4, true);
  text(8, 'WAVEfmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 2, true);
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * 4, true);
  dv.setUint16(32, 4, true);
  dv.setUint16(34, 16, true);
  text(36, 'data');
  dv.setUint32(40, n * 4, true);
  const l = buf.getChannelData(0);
  const r = buf.getChannelData(1);
  // a gentle fade on the last half second
  const fadeFrom = n - rate * 0.5;
  for (let i = 0; i < n; i++) {
    const g = i > fadeFrom ? (n - i) / (n - fadeFrom) : 1;
    dv.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i] * g)) * 32767, true);
    dv.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i] * g)) * 32767, true);
  }
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
