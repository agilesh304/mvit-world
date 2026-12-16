import { BEAT, BELLS, LENGTH, MARKS, SHOTS } from './edit';

/**
 * The teaser's music and sound, all synthesised and cut to the picture (`edit.ts`, 120 BPM: the clock's one-second tick falls on every other
 * beat, so the clock is the metronome). A ticking clock in the dark, the electric college bell, a bouncy campus groove in D (I-V-vi-IV),
 * the conduct crash and PT Sir's whistle on a double-time drop, the timelapse (birds out, ticks racing into a whirr, crickets in), sleigh
 * bells for December, the floodlights clunking on over a 50 Hz hum, the league at full tilt, the title on the bell, and the clock ticking back
 * to nine. One function schedules it on any audio context; `npm run trailer` renders it offline to a WAV. Noise and reverb are seeded.
 */

/** D, A, Bm, G: one chord a bar (2 s) */
const CHORDS: readonly (readonly number[])[] = [
  [146.83, 185.0, 220.0],
  [110.0, 138.59, 164.81],
  [123.47, 146.83, 185.0],
  [98.0, 123.47, 146.83],
];
/** the hook, a quarter note a step (0 is a rest), one bar per chord */
const HOOK: readonly (readonly number[])[] = [
  [739.99, 880.0, 739.99, 659.25],
  [659.25, 554.37, 659.25, 0],
  [587.33, 739.99, 587.33, 554.37],
  [493.88, 587.33, 0, 440.0],
];
/** the old iframe teaser (`Teaser.tsx`, untracked) still reads this name; nothing imports that page */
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

  let seed = 20261216;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = rnd();
  const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.4), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = rnd() * Math.exp((-i / ctx.sampleRate) * 2.6);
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
  const route = (node: AudioNode, pan = 0, verb = 0) => {
    let end = node;
    if (pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      node.connect(p);
      end = p;
    }
    end.connect(master);
    if (verb) {
      const s = ctx.createGain();
      s.gain.value = verb;
      end.connect(s);
      s.connect(hall);
    }
  };
  type ToneOpts = { to?: number; lp?: number; vib?: number; vibDepth?: number; atk?: number; verb?: number; pan?: number };
  const tone = (f: number, when: number, dur: number, type: OscillatorType, vol: number, o: ToneOpts = {}) => {
    if (when < 0 || dur <= 0) return;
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
    route(g, o.pan, o.verb);
    if (o.vib) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = o.vib;
      const depth = ctx.createGain();
      depth.gain.value = f * (o.vibDepth ?? 0.03);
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
    if (when < 0 || dur <= 0) return;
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
    route(g, o.pan, o.verb);
    src.start(t0 + when, (when * 0.37) % 1.5);
    src.stop(t0 + when + dur + 0.05);
  };

  // ---- the kit
  const kick = (when: number, vol: number) => {
    tone(160, when, 0.2, 'sine', vol, { to: 42 });
    noise(when, 0.015, 'lowpass', 1800, vol * 0.3);
  };
  const clap = (when: number, vol: number) => {
    for (const d of [0, 0.011, 0.023]) noise(when + d, 0.09, 'bandpass', 1500, vol * (d ? 0.6 : 1), { q: 1.1, verb: 0.35 });
  };
  const snare = (when: number, vol: number) => {
    noise(when, 0.16, 'bandpass', 2000, vol, { q: 0.8, verb: 0.4 });
    tone(220, when, 0.08, 'triangle', vol * 0.5, { to: 130 });
  };
  const hat = (when: number, vol: number, pan = 0) => noise(when, 0.03, 'highpass', 8200, vol, { pan });
  const crash = (when: number, vol: number) => {
    noise(when, 1.7, 'highpass', 4500, vol, { atk: 0.008, verb: 0.6 });
    tone(55, when, 1.2, 'sine', vol * 1.4, { to: 36 });
  };
  /** a trailer hit: a sub drop, a body and a burst of air */
  const hit = (when: number, vol: number) => {
    tone(72, when, 1.5, 'sine', vol * 1.4, { to: 30 });
    tone(144, when, 0.35, 'sawtooth', vol * 0.3, { to: 60, lp: 900 });
    noise(when, 0.8, 'lowpass', 2800, vol * 0.85, { to: 300, verb: 0.9 });
  };
  const riser = (from: number, to: number, vol: number) => {
    noise(from, to - from, 'bandpass', 260, vol, { to: 7500, q: 2.4, atk: (to - from) * 0.95 });
    tone(110, from, to - from, 'sawtooth', vol * 0.22, { to: 880, lp: 2400, atk: (to - from) * 0.9 });
  };
  const whoosh = (when: number, vol: number) => noise(when - 0.25, 0.45, 'bandpass', 500, vol, { to: 4200, q: 1.4, atk: 0.22 });
  /** the clock: a tick (bright) and a tock (lower), dry and close */
  const tick = (when: number, vol: number, tock = false) => {
    noise(when, 0.018, 'bandpass', tock ? 2300 : 3600, vol, { q: 6 });
    tone(tock ? 1900 : 2800, when, 0.012, 'square', vol * 0.18, { lp: 6000 });
  };
  /** the electric college bell: a hammer at 24 Hz on a small gong, partials out of tune with each other */
  const collegeBell = (when: number, dur: number, vol: number) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0 + when);
    g.gain.linearRampToValueAtTime(vol, t0 + when + 0.01);
    g.gain.setValueAtTime(vol, t0 + when + dur - 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + when + dur + 0.7);
    const strike = ctx.createGain();
    strike.gain.value = 0.55;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 24;
    const depth = ctx.createGain();
    depth.gain.value = 0.45;
    lfo.connect(depth);
    depth.connect(strike.gain);
    strike.connect(g);
    route(g, 0, 0.5);
    [
      [780, 1],
      [1810, 0.55],
      [3320, 0.3],
      [5300, 0.14],
    ].forEach(([f, a]) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const og = ctx.createGain();
      og.gain.value = a * 0.5;
      o.connect(og);
      og.connect(strike);
      o.start(t0 + when);
      o.stop(t0 + when + dur + 0.8);
    });
    lfo.start(t0 + when);
    lfo.stop(t0 + when + dur + 0.8);
    noise(when, dur, 'bandpass', 3800, vol * 0.25, { q: 2, atk: 0.01 });
  };
  const chordAt = (when: number) => CHORDS[Math.floor(when / 2) % 4];

  const pad = (from: number, to: number, vol: number, lp: number) => {
    for (let b = Math.floor(from / 2) * 2; b < to; b += 2) {
      const s = Math.max(b, from);
      const e = Math.min(b + 2, to);
      for (const f of chordAt(b)) {
        tone(f, s, e - s + 0.35, 'sawtooth', vol, { lp, atk: 0.4, verb: 0.6, pan: f > 150 ? 0.3 : -0.3 });
        tone(f * 1.006, s, e - s + 0.35, 'sawtooth', vol * 0.6, { lp, atk: 0.4, pan: f > 150 ? -0.3 : 0.3 });
      }
    }
  };
  const bass = (from: number, to: number, vol: number, bounce: boolean) => {
    for (let when = from; when < to - 0.01; when += BEAT / 2) {
      const step = Math.round((when - from) / (BEAT / 2));
      const root = chordAt(when)[0] / 2;
      const f = bounce && step % 4 === 3 ? root * 2 : root;
      tone(f, when, BEAT * 0.4, 'sawtooth', vol, { lp: bounce ? 600 : 480 });
      tone(f / 2, when, BEAT * 0.4, 'sine', vol * 0.9);
    }
  };
  /** off-beat chord plucks: the campus bounce */
  const skank = (from: number, to: number, vol: number) => {
    for (let when = from + BEAT / 2; when < to - 0.01; when += BEAT) for (const f of chordAt(when)) tone(f * 2, when, 0.12, 'square', vol, { lp: 2400, pan: 0.25 });
  };
  const hook = (from: number, to: number, vol: number, octave = 1) => {
    for (let when = from; when < to - 0.01; when += BEAT) {
      const bar = Math.floor(when / 2) % 4;
      const step = Math.round((when % 2) / BEAT) % 4;
      const f = HOOK[bar][step];
      if (f) tone(f * octave, when, BEAT * 0.8, 'square', vol, { lp: 3400, verb: 0.35, vib: 5.5, vibDepth: 0.006 });
    }
  };
  const groove = (from: number, to: number, big: boolean) => {
    for (let when = from; when < to - 0.01; when += BEAT) {
      const n = Math.round((when - from) / BEAT);
      if (big || n % 2 === 0) kick(when, big ? 0.6 : 0.5);
      if (!big && n % 4 === 3) kick(when + BEAT / 2, 0.3);
      if (n % 2 === 1) (big ? snare : clap)(when, big ? 0.32 : 0.26);
      // the clock is the hi-hat: tick on the beat, tock on the and
      tick(when, big ? 0.05 : 0.07, n % 2 === 1);
      hat(when + BEAT / 2, big ? 0.07 : 0.05, 0.25);
      if (big) {
        hat(when + BEAT / 4, 0.04, -0.3);
        hat(when + BEAT * 0.75, 0.04, -0.3);
      }
    }
  };

  const [O0, O1] = MARKS.open;
  const [C0, DROP] = [MARKS.conduct[0], MARKS.drop];
  const [L0, L1] = MARKS.lapse;
  const [LIGHT1] = MARKS.lights;
  const LEAGUE = 36;
  const [SPIN, TITLE] = [MARKS.spin[0], MARKS.title[0]];
  const CLOSE = MARKS.close[0];

  // OPEN: the clock in the dark, a low D underneath, tightening into the bell
  for (let s = O0; s < O1; s++) tick(s, 0.17, false), tick(s + 0.5, 0.1, true);
  tone(36.71, 0, O1 + 0.4, 'sine', 0.2, { atk: 1.5 });
  tone(73.42, 0, O1 + 0.4, 'sawtooth', 0.045, { lp: 240, atk: 1.2 });
  riser(O1 - 1.5, O1, 0.1);
  tone(587.33, 3, 1, 'sine', 0.03, { atk: 0.9, verb: 0.8 });

  for (const b of BELLS) collegeBell(b, b === BELLS[0] ? 1.3 : b === BELLS[2] ? 0.5 : 0.9, 0.16);
  hit(O1, 0.34);
  crash(O1, 0.3);

  // MORNING: the groove; the hook comes in at the canteen
  groove(O1, C0, false);
  bass(O1, C0, 0.075, true);
  skank(O1, C0, 0.022);
  pad(O1, C0, 0.016, 900);
  hook(8, C0, 0.03);
  // the late run: footsteps on the road
  for (let k = 0; k < 6; k++) noise(at('late') + 0.05 + k * 0.29, 0.07, 'lowpass', 380, 0.2);
  whoosh(at('gate'), 0.08);
  // samosa crunch, Biscuit's two yips, a whistle for the gang, the pen's clack
  noise(at('biscuit') + 0.45, 0.12, 'bandpass', 1400, 0.16, { q: 0.7 });
  noise(at('biscuit') + 0.6, 0.08, 'bandpass', 2200, 0.12, { q: 0.7 });
  tone(700, at('biscuit') + 0.95, 0.12, 'square', 0.045, { to: 1150, lp: 2500 });
  tone(720, at('biscuit') + 1.25, 0.1, 'square', 0.045, { to: 1200, lp: 2500 });
  tone(1500, at('wave') + 0.35, 0.18, 'sine', 0.05, { to: 2400, verb: 0.6 });
  tone(1500, at('wave') + 0.62, 0.3, 'sine', 0.05, { to: 1100, verb: 0.6 });
  for (const d of [0.2, 0.5]) tone(1250, at('pens') + d, 0.05, 'square', 0.06, { to: 700 });

  // CONDUCT: the counter falls, a snare roll climbs, a breath of silence
  for (let k = 0; k < 10; k++) tone(1800 - k * 90, C0 + k * 0.05, 0.04, 'square', 0.04, { lp: 3000 });
  tone(220, C0 + 0.55, 0.5, 'sawtooth', 0.12, { to: 110, lp: 1400, verb: 0.8 });
  riser(C0, DROP - 0.15, 0.18);
  for (let k = 0, when = C0 + 0.3; when < DROP - 0.15; k++) {
    snare(when, 0.05 + k * 0.02);
    when += Math.max(0.04, 0.12 - k * 0.015);
  }

  // THE DROP: PT Sir's whistle, four on the floor
  crash(DROP, 0.36);
  hit(DROP, 0.32);
  groove(DROP, L0, true);
  bass(DROP, L0, 0.1, false);
  hook(DROP, L0, 0.026, 2);
  for (const d of [0.05, 1.05, 2.4]) tone(2800, DROP + d, d === 2.4 ? 0.8 : 0.45, 'sine', 0.085, { vib: 38, vibDepth: 0.035, atk: 0.02, verb: 0.5 });
  for (let k = 0; k < 20; k++) noise(DROP + 0.1 + k * 0.19, 0.06, 'lowpass', 420, 0.15, { pan: k % 2 ? 0.2 : -0.2 });
  whoosh(at('lap'), 0.08);

  // THE TIMELAPSE: the band drops out; birds fade, the ticks race the clock into a whirr, crickets come in with the windows
  crash(L0, 0.22);
  pad(L0, L1, 0.03, 700);
  tone(36.71, L0, L1 - L0, 'sine', 0.12, { atk: 2 });
  for (let k = 0; k < 14; k++) {
    const when = L0 + 0.3 + k * 0.33 + (k % 3) * 0.07;
    tone(3200 + (k % 4) * 380, when, 0.09, 'sine', 0.03 * (1 - k / 14), { to: 4200 + (k % 3) * 300, verb: 0.6, pan: k % 2 ? 0.5 : -0.5 });
  }
  {
    let when = L0;
    for (let k = 0; when < L1 - 0.5; k++) {
      const p = (when - L0) / (L1 - L0);
      tick(when, 0.11 + 0.08 * p, k % 2 === 1);
      when += 0.5 * Math.pow(0.03 / 0.5, p);
    }
  }
  tone(180, L0 + 5, L1 - L0 - 5.4, 'sawtooth', 0.05, { to: 900, lp: 2200, atk: 2.4 });
  riser(L0 + 4.5, L1 - 0.3, 0.12);
  for (let when = 26.5; when < 33.8; when += 0.42) {
    const fade = Math.min(1, (when - 26.5) / 1.5);
    for (let j = 0; j < 3; j++) tone(4600, when + j * 0.035, 0.025, 'sine', 0.018 * fade, { pan: 0.4 });
  }
  pad(26, L1, 0.02, 1800);
  hook(28, L1, 0.022, 1);

  // DECEMBER: half-time, sleigh bells, a celesta, the bell at the tree, the star's chime
  crash(L1, 0.2);
  for (let when = L1; when < LIGHT1 - 0.5; when += BEAT * 2) {
    kick(when, 0.42);
    snare(when + BEAT, 0.16);
  }
  for (let when = L1; when < LIGHT1 - 0.5; when += BEAT / 4) noise(when, 0.05, 'highpass', 9000, Math.round((when - L1) / (BEAT / 4)) % 2 ? 0.024 : 0.044, { pan: 0.4 });
  pad(L1, LIGHT1, 0.022, 1200);
  bass(L1, LIGHT1 - 0.5, 0.04, false);
  for (let k = 0; L1 + k * (BEAT / 2) < LIGHT1 - 0.5; k++) {
    const when = L1 + k * (BEAT / 2);
    tone(chordAt(when)[k % 3] * 8, when, 0.5, 'sine', 0.032, { verb: 0.9, pan: k % 2 ? 0.35 : -0.35 });
  }
  [880, 1318.5, 1760, 2637].forEach((f, i) => tone(f, at('bell') + 0.2, 2 - i * 0.25, 'sine', 0.055 - i * 0.01, { verb: 1 }));
  [1174.66, 1479.98, 1760, 2349.32].forEach((f, i) => tone(f, at('star') + 1.1 + i * 0.07, 0.4, 'triangle', 0.06, { verb: 0.9 }));

  // THE FLOODLIGHTS: a breath, then a bank a beat, each a heavy contactor and the 50 Hz hum building
  MARKS.lights.forEach((x, i) => {
    tone(58, x, 0.5, 'sine', 0.42, { to: 34 });
    noise(x, 0.08, 'lowpass', 900, 0.36);
    noise(x, 0.03, 'highpass', 3500, 0.1);
    tone(50, x, LEAGUE - x + 0.2, 'sawtooth', 0.012 * (i + 1), { lp: 260 });
    tone(100, x, LEAGUE - x + 0.2, 'square', 0.004 * (i + 1), { lp: 400 });
  });
  riser(MARKS.lights[2], LEAGUE, 0.16);
  noise(MARKS.lights[2], LEAGUE - MARKS.lights[2] + 3.6, 'bandpass', 900, 0.05, { q: 0.5, atk: 0.8 }); // the crowd under the lights

  // THE LEAGUE: full tilt; the gear on the slams
  crash(LEAGUE, 0.36);
  hit(LEAGUE, 0.3);
  groove(LEAGUE, SPIN, true);
  bass(LEAGUE, SPIN, 0.11, true);
  hook(LEAGUE, SPIN, 0.03, 2);
  pad(LEAGUE, SPIN, 0.022, 2000);
  for (const d of [0.1, 0.45, 0.75]) tone(620, at('paper') + d, 0.25, 'sawtooth', 0.07, { to: 180, lp: 2200 });
  for (const d of [0.08, 0.5]) noise(at('bottle') + d, 0.4, 'bandpass', 1600, 0.18, { to: 450, q: 0.9 });
  noise(at('proxy') + 0.02, 0.07, 'highpass', 1800, 0.36, { verb: 0.8 }); // the high-five
  noise(at('proxy') + 0.02, 0.04, 'bandpass', 900, 0.3);
  hit(at('melee'), 0.3);

  // THE SPIN: the clock runs the night round; the title lands on the bell
  {
    let when = SPIN;
    for (let k = 0; when < TITLE - 0.05; k++) {
      const u = (when - SPIN) / (TITLE - SPIN);
      tick(when, 0.12, k % 2 === 1);
      when += 0.02 + 0.1 * Math.abs(u - 0.5) * 2 * 0.5;
    }
  }
  noise(SPIN, TITLE - SPIN, 'bandpass', 400, 0.08, { to: 3000, q: 1.6, atk: 0.9 });
  hit(TITLE, 0.46);
  crash(TITLE, 0.36);
  for (const f of [146.83, 220, 293.66, 369.99, 440]) tone(f, TITLE, CLOSE - TITLE + 1.5, 'sawtooth', 0.03, { lp: 1600, atk: 0.04, verb: 1 });
  tone(36.71, TITLE, 3.5, 'sine', 0.2, { to: 30 });
  hook(TITLE + 1, CLOSE - 0.5, 0.018, 1);

  // THE CLOSE: three dry ticks, the bell, the cut
  for (const s of [CLOSE, CLOSE + 1, CLOSE + 2]) tick(s, 0.17, false), tick(s + 0.5, 0.1, true);
  tone(36.71, CLOSE, 3, 'sine', 0.14, { atk: 0.8 });
  hit(BELLS[2], 0.3);
}

/** The whole score as a 16-bit stereo WAV, base64, for `scripts/trailer.mjs` to lay under the picture */
export async function renderScoreWav(): Promise<string> {
  const rate = 48000;
  const ctx = new OfflineAudioContext(2, Math.ceil(rate * LENGTH), rate);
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
  // the film cuts to black on the bell: a 40 ms fade, so the cut is hard but does not click
  const fadeFrom = n - rate * 0.04;
  for (let i = 0; i < n; i++) {
    const g = i > fadeFrom ? (n - i) / (n - fadeFrom) : 1;
    dv.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i] * g)) * 32767, true);
    dv.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i] * g)) * 32767, true);
  }
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
