/**
 * The machines' own voices, as numbers: every engine, horn, squeal and clatter of the ride is worked out here, sample by sample, and never recorded or
 * downloaded. Pure (no Web Audio), so `npm run verify` measures the very sounds the page plays (rideSound.ts gives them their gears and levels).
 *
 * An engine is what it is in life: one little explosion after another into a pipe. Each firing is a push of a few milliseconds; the pipe and the tin round it ring
 * (`body`), gas hisses through (`air`), and the whole is driven a little too hard (`drive`), which is what carries a low putt through a phone's small
 * speaker. The scooter is a 1970s two-stroke: six slow putts a second standing still, a bark that climbs past a hundred when you open it, and a throttle
 * shut at speed that misses and crackles. The auto is a big slow single in a tin box: a gallop, strong and weak by turns, that never sings, only hurries. The
 * motorbike is a long-stroke four-stroke with one fat pipe: a heartbeat standing still, a deep steady roar at a hundred
 */
export const SYNTH_RATE = 24000;

export type EngineId = 'scooter' | 'auto' | 'moto';
/** Something that rings: how high, how long (its Q), how loud it is beside the others standing still, and flat out (dB) */
type Voiced = readonly [hz: number, q: number, idle: number, open: number];
type Ring = readonly [hz: number, q: number, gain: number];
interface EngineVoice {
  /** firings a second of each loop, slowest first: the first is the idle */
  loops: readonly number[];
  /** firings a second flat out and with the boost */
  top: number;
  boost: number;
  /** the push of one firing, seconds */
  push: number;
  body: readonly Voiced[];
  air: readonly Voiced[];
  drive: number;
  /** how much one firing differs from the next, in time and in strength; every second one is weaker by `limp` */
  loose: number;
  uneven: number;
  limp: number;
}
export const ENGINES: Record<EngineId, EngineVoice> = {
  scooter: {
    loops: [6.1, 14, 31, 58, 98], top: 92, boost: 116, push: 0.0042,
    body: [[108, 4.6, 0, -17], [146, 6.5, -5, 0], [205, 5, -16, -7], [290, 3, -18, -13], [520, 2.6, -20, -13], [930, 2.6, -20, -9], [1650, 2.2, -21, -15]],
    air: [[900, 1.2, -24, -15], [1900, 1.8, -17, -15], [3600, 1.2, -23, -13], [7000, 1, -25, -14]],
    drive: 1.5, loose: 0.008, uneven: 0.1, limp: 0,
  },
  auto: {
    loops: [9.6, 17, 29, 47], top: 46, boost: 56, push: 0.0075,
    body: [[66, 3.6, 0, -3], [101, 3.4, -3, 0], [212, 4.5, -8, -5], [365, 6, -10, -7], [710, 8, -12, -9], [1340, 9, -17, -13]],
    air: [[1150, 2.4, -14, -12], [2700, 2.2, -18, -14], [5400, 1.4, -26, -20]],
    drive: 1.9, loose: 0.016, uneven: 0.12, limp: 0.38,
  },
  moto: {
    loops: [8.4, 16, 29, 48, 74], top: 70, boost: 86, push: 0.0066,
    body: [[72, 3.6, 0, -8], [118, 4.4, -2, 0], [214, 4.6, -7, -4], [385, 4, -11, -7], [760, 3.4, -15, -9], [1420, 2.8, -19, -13]],
    air: [[980, 1.6, -19, -13], [2300, 1.8, -21, -14], [4800, 1.2, -28, -19]],
    drive: 1.8, loose: 0.01, uneven: 0.09, limp: 0.12,
  },
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** The same dice every time: a sound is the same on every phone, and in verify */
const dice = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const buffer = (seconds: number) => new Float32Array(Math.max(1, Math.round(seconds * SYNTH_RATE)));

/** `x` through something that rings at (hz, q), added to `out`; `round`: twice about, so a loop's end already rings into its start */
function ring(x: Float32Array, [hz, q, gain]: Ring, out: Float32Array, round = false): void {
  const w = (2 * Math.PI * Math.min(hz, SYNTH_RATE * 0.46)) / SYNTH_RATE;
  const a = Math.sin(w) / (2 * q);
  const [b, a1, a2] = [a / (1 + a), (-2 * Math.cos(w)) / (1 + a), (1 - a) / (1 + a)];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let pass = round ? 0 : 1; pass < 2; pass++)
    for (let i = 0; i < x.length; i++) {
      const y = b * (x[i] - x2) - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x[i], y1, y];
      if (pass) out[i] += y * gain;
    }
}
const loudness = (x: Float32Array): number => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length) || 1;
function toLoudness(x: Float32Array, rms: number, most = 0.95): Float32Array {
  const k = rms / loudness(x);
  for (let i = 0; i < x.length; i++) x[i] = clamp(x[i] * k, -most, most);
  return x;
}

interface Firing {
  at: number;
  hard: number;
}
/** Those firings, one after the other, through that engine's pipe; `open` 0 at the idle .. 1 flat out */
function fire(v: EngineVoice, firings: readonly Firing[], n: number, round: boolean, open: number, random: () => number): Float32Array {
  const push = new Float32Array(n);
  const gust = new Float32Array(n);
  const w = v.push * SYNTH_RATE;
  const after = Math.ceil(w * 3.2);
  for (const { at, hard } of firings) {
    const from = at * SYNTH_RATE;
    for (let i = Math.ceil(from); i < from + after; i++) {
      if (!round && (i < 0 || i >= n)) continue;
      const k = ((i % n) + n) % n;
      const t = (i - from) / w;
      // out with a bang, back with a gulp
      push[k] += hard * (t < 0.16 ? t / 0.16 : t < 1 ? 0.5 + 0.5 * Math.cos((Math.PI * (t - 0.16)) / 0.84) : -0.3 * Math.sin((Math.PI * (t - 1)) / 2.2) ** 2);
      gust[k] += hard * Math.exp(-t * 1.6) * (1 - Math.exp(-t * 9));
    }
  }
  for (let i = 0; i < n; i++) gust[i] *= random() * 2 - 1;
  const out = new Float32Array(n);
  const one = new Float32Array(n);
  const voice = (x: Float32Array, rings: readonly Voiced[], drive: number) => {
    for (const [hz, q, idle, flat] of rings) {
      one.fill(0);
      ring(x, [hz, q, 1], one, round);
      const k = Math.pow(10, (idle + (flat - idle) * open) / 20) / loudness(one);
      for (let i = 0; i < n; i++) out[i] += one[i] * k;
    }
    if (!drive) return;
    const k = drive / (loudness(out) * 2.4);
    let mean = 0;
    for (let i = 0; i < n; i++) mean += out[i] = Math.tanh(out[i] * k + 0.12);
    mean /= n;
    for (let i = 0; i < n; i++) out[i] -= mean;
    const back = 1 / loudness(out);
    for (let i = 0; i < n; i++) out[i] *= back;
  };
  voice(push, v.body, v.drive);
  voice(gust, v.air, 0);
  return out;
}

/** Firings a second of the loop with the throttle shut */
export const SHUT: Record<EngineId, number> = { scooter: 45, auto: 27, moto: 38 };
/** A loop of one engine firing `rate` times a second; `shut`: the throttle closed at speed, so it misses and crackles */
export function engineLoop(id: EngineId, rate: number, shut = false): Float32Array {
  const v = ENGINES[id];
  const random = dice(Math.round(rate * 97) + (id === 'auto' ? 7 : id === 'moto' ? 11 : 3) + (shut ? 1000 : 0));
  // whole pairs of firings, about a second and a half of them
  const beats = Math.max(8, Math.round((rate * 1.5) / 2) * 2);
  const n = Math.round((beats / rate) * SYNTH_RATE);
  const firings: Firing[] = [];
  for (let i = 0; i < beats; i++) {
    const miss = shut && random() < 0.42;
    firings.push({ at: (i + (random() - 0.5) * v.loose * 2) / rate, hard: miss ? 0.12 : (1 - (i % 2) * v.limp) * (1 + (random() - 0.5) * 2 * v.uneven) * (shut ? 0.6 + random() * 0.8 : 1) });
  }
  return toLoudness(fire(v, firings, n, true, clamp((rate - v.loops[0]) / (v.top * 0.6), 0, 1), random), 0.16);
}

/** Where in it the second try begins: enough to get going again after a spill */
export const START_AGAIN: Record<EngineId, number> = { scooter: 0.58, auto: 0.28, moto: 0.28 };
/** Woken up: the scooter by two kicks (the first one only coughs), the auto by its lever, one hard pull and the engine catching up with itself, the motorbike by one good kick */
export function engineStart(id: EngineId): Float32Array {
  const v = ENGINES[id];
  const random = dice(id === 'auto' ? 77 : id === 'moto' ? 55 : 33);
  const scooter = id === 'scooter';
  const seconds = scooter ? 2.1 : 1.9;
  const firings: Firing[] = [];
  const kicks = scooter ? [0.02, 0.6] : [0.02];
  if (scooter) firings.push({ at: 0.24, hard: 0.7 }, { at: 0.33, hard: 0.4 }, { at: 0.84, hard: 0.8 }, { at: 0.92, hard: 1 });
  // caught: up it goes with a flare, and down to its idle
  let t = scooter ? 0.98 : 0.42;
  const from = t;
  while (t < seconds - 0.02) {
    const k = (t - from) / (seconds - from);
    const flare = scooter ? 62 * Math.sin(Math.PI * Math.min(1, k * 1.5)) ** 1.4 : (id === 'moto' ? 31 : 24) * Math.sin(Math.PI * Math.min(1, k * 1.25)) ** 1.6;
    firings.push({ at: t, hard: (scooter ? 1 : 1 - (firings.length % 2) * v.limp) * (0.9 + random() * 0.25) * Math.min(1, 0.6 + k * 4) });
    t += 1 / (v.loops[0] * (scooter ? 1 : 0.55 + Math.min(0.45, k * 2)) + flare);
  }
  const out = toLoudness(fire(v, firings, buffer(seconds).length, false, 0.45, random), 0.17);
  // the kick itself: a ratchet running down, the lever knocking back
  const scratch = new Float32Array(out.length);
  for (const at of kicks) {
    const long = scooter ? 0.2 : 0.3;
    for (let i = 0; i < (scooter ? 11 : 16); i++) {
      const s = Math.floor((at + long * Math.pow(i / 16, 0.8)) * SYNTH_RATE);
      for (let j = 0; j < 90; j++) if (s + j < scratch.length) scratch[s + j] += (random() * 2 - 1) * Math.exp(-j / 22) * (0.5 + 0.5 * (i / 16));
    }
    const knock = Math.floor((at + long + 0.05) * SYNTH_RATE);
    for (let j = 0; j < 300; j++) if (knock + j < scratch.length) scratch[knock + j] += (random() * 2 - 1) * Math.exp(-j / 50) * 1.4;
  }
  for (const r of [[620, 5, 0.9], [1750, 6, 1], [3300, 5, 0.7]] as const) ring(scratch, r, out);
  return soften(out, 0.004, 0.05);
}
/** Switched off: a few firings further and further apart, and a last cough */
export function engineStop(id: EngineId): Float32Array {
  const v = ENGINES[id];
  const random = dice(id === 'auto' ? 5 : id === 'moto' ? 13 : 9);
  const firings: Firing[] = [];
  let [t, gap] = [0.01, 0.8 / v.loops[0]];
  for (let i = 0; i < 5; i++, gap *= 1.28) {
    firings.push({ at: t, hard: 1 - i * 0.15 });
    t += gap;
  }
  return soften(toLoudness(fire(v, firings, buffer(t + 0.12).length, false, 0, random), 0.13), 0.004, 0.08);
}

/** No click at either end */
function soften(x: Float32Array, start: number, end: number): Float32Array {
  const [a, b] = [Math.round(start * SYNTH_RATE), Math.round(end * SYNTH_RATE)];
  for (let i = 0; i < a && i < x.length; i++) x[i] *= i / a;
  for (let i = 0; i < b && i < x.length; i++) x[x.length - 1 - i] *= i / b;
  return x;
}

// ---------------------------------------------------------------- horns
export type HornId = EngineId | 'cycle' | 'car' | 'bus';
interface HornVoice {
  /** its notes, Hz (a bus and a car have two, a third apart) */
  notes: readonly number[];
  /** how strong the overtones are where, dB: straight lines between these points */
  shape: ReadonlyArray<readonly [hz: number, db: number]>;
  /** each blow: from, seconds */
  blows: ReadonlyArray<readonly [number, number]>;
  /** how far the note sags by the end of a blow (a bulb runs out of air), and how rough it is */
  sag: number;
  rough: number;
  rise: number;
}
const HORNS: Record<Exclude<HornId, 'cycle'>, HornVoice> = {
  // the old scooter's buzzer, "peep-peep": a tin diaphragm at 325, loudest two octaves and more above that
  scooter: { notes: [325], shape: [[325, -9], [650, -24], [1300, -26], [1625, -21], [1950, -6], [2275, 0], [2600, -9], [2925, -14], [3400, -22], [5500, -25], [9000, -40]], blows: [[0, 0.13], [0.22, 0.17]], sag: 0.012, rough: 0.2, rise: 0.006 },
  // the auto's rubber bulb, "pom-pooom": a reed in a brass trumpet, breath first and out of breath at the end
  auto: { notes: [228], shape: [[228, -3], [456, -1], [684, 0], [912, -3], [1370, -5], [1900, -13], [2700, -17], [4000, -32], [8000, -50]], blows: [[0, 0.19], [0.27, 0.42]], sag: 0.13, rough: 0.07, rise: 0.03 },
  // the motorbike's: one flat electric note with an edge to it, a short and a long
  moto: { notes: [418], shape: [[418, -9], [836, -14], [1254, -8], [1672, -4], [2090, 0], [2510, -2], [2930, -7], [3760, -15], [6000, -28], [9000, -42]], blows: [[0, 0.12], [0.18, 0.3]], sag: 0.004, rough: 0.12, rise: 0.007 },
  car: { notes: [392, 494], shape: [[392, -4], [1200, -3], [2400, 0], [3200, -8], [6000, -30]], blows: [[0, 0.24]], sag: 0.005, rough: 0.08, rise: 0.01 },
  // air horns on the roof
  bus: { notes: [233, 294, 349], shape: [[233, 0], [900, -2], [1800, -7], [3000, -17], [6000, -36]], blows: [[0, 0.2], [0.27, 0.62]], sag: 0.004, rough: 0.05, rise: 0.035 },
};
/** A cycle's bell, "tring-tring": the thumb pushes the lever twice, the wheel inside throws its two little hammers at the dome, and the dome rings on */
export function bellSound(): Float32Array {
  const random = dice(88);
  const out = buffer(1.3);
  for (const from of [0, 0.42]) {
    let at = from + 0.004;
    for (let i = 0; i < 9; i++) {
      const hard = (0.5 + 0.5 * Math.sin((Math.PI * (i + 1)) / 9.5)) * (0.9 + random() * 0.2);
      const n0 = Math.round(at * SYNTH_RATE);
      // the dome's notes, two of them so near each other that it shivers
      for (const [hz, gain, long] of [[2310, 1, 0.17], [2338, 0.65, 0.17], [4870, i % 2 ? 0.6 : 0.4, 0.075], [7420, 0.2, 0.03]] as const) {
        const w = (2 * Math.PI * hz) / SYNTH_RATE;
        for (let j = 0; n0 + j < out.length && j < long * 7 * SYNTH_RATE; j++) out[n0 + j] += hard * gain * Math.sin(w * j) * Math.exp(-j / (long * SYNTH_RATE)) * Math.min(1, j / 12);
      }
      at += 0.025 + random() * 0.004;
    }
  }
  return soften(toLoudness(out, 0.2), 0.001, 0.12);
}
export function hornSound(id: HornId): Float32Array {
  if (id === 'cycle') return bellSound();
  const h = HORNS[id];
  const random = dice(id.length * 31 + h.notes[0]);
  const [last, long] = h.blows[h.blows.length - 1];
  const out = buffer(last + long + 0.06);
  const level = (hz: number): number => {
    const s = h.shape;
    if (hz <= s[0][0]) return s[0][1];
    for (let i = 1; i < s.length; i++) if (hz <= s[i][0]) return s[i - 1][1] + ((s[i][1] - s[i - 1][1]) * (hz - s[i - 1][0])) / (s[i][0] - s[i - 1][0]);
    return -90;
  };
  for (const [from, seconds] of h.blows) {
    const [n0, n] = [Math.round(from * SYNTH_RATE), Math.round((seconds + 0.05) * SYNTH_RATE)];
    for (const note of h.notes) {
      let phase = random();
      let rough = 0;
      const partials: Array<[number, number, number]> = [];
      for (let k = 1; k * note < 9000 && k < 40; k++) partials.push([k, Math.pow(10, level(k * note) / 20), k * k * 0.7]);
      for (let i = 0; i < n && n0 + i < out.length; i++) {
        const t = i / SYNTH_RATE;
        const k = Math.min(1, t / seconds);
        // it comes up to its note, and sags away from it
        const f = note * (1 - 0.1 * Math.exp(-t / (h.rise * 0.7)) - h.sag * k * k);
        phase += f / SYNTH_RATE;
        rough += (random() * 2 - 1 - rough) * 0.05;
        const env = (1 - Math.exp(-t / h.rise)) * (t < seconds ? 1 - h.sag * 2 * k * k : Math.exp(-(t - seconds) / 0.011) * (1 - h.sag * 2)) * (1 + rough * h.rough * 9);
        let v = 0;
        for (const [m, a, p] of partials) v += a * Math.sin(2 * Math.PI * phase * m + p);
        out[n0 + i] += v * env;
      }
    }
    // the breath before the note
    if (h.rise > 0.02) for (let i = 0; i < 0.05 * SYNTH_RATE; i++) out[n0 + i] += (random() * 2 - 1) * 0.35 * Math.sin((Math.PI * i) / (0.05 * SYNTH_RATE));
  }
  return soften(toLoudness(out, 0.24), 0.002, 0.012);
}

// ---------------------------------------------------------------- tyres, tin and dust
/** A tyre that has let go: two notes a fifth apart, never quite steady, and the rub of rubber under them. A loop */
export function squealLoop(): Float32Array {
  const random = dice(404);
  const x = buffer(1.3);
  let [slow, fast] = [0, 0];
  for (let i = 0; i < x.length; i++) {
    slow += (random() * 2 - 1 - slow) * 0.0025;
    fast += (random() * 2 - 1 - fast) * 0.03;
    // the grab and slip of it, some ninety times a second; quiet towards the seam, so it never shows
    const seam = Math.min(1, i / 1200, (x.length - i) / 1200);
    x[i] = (random() * 2 - 1) * (0.55 + 6 * Math.abs(slow) + 0.9 * Math.abs(fast) + 0.3 * Math.sin((2 * Math.PI * 92 * i) / SYNTH_RATE)) * (0.5 + 0.5 * seam);
  }
  const out = new Float32Array(x.length);
  for (const r of [[860, 26, 1], [1290, 30, 0.9], [2150, 22, 0.4], [320, 1.4, 0.16], [2900, 1.5, 0.07]] as const) ring(x, r, out, true);
  return toLoudness(out, 0.2);
}
/** Tin struck: a handful of notes that have nothing to do with one another */
function strike(out: Float32Array, at: number, hard: number, high: number, long: number, random: () => number): void {
  const n0 = Math.round(at * SYNTH_RATE);
  for (const [f, g] of [[1, 1], [2.31, 0.7], [3.87, 0.55], [6.13, 0.4], [9.2, 0.2]] as const) {
    const w = (2 * Math.PI * high * f * (0.97 + random() * 0.06)) / SYNTH_RATE;
    const tau = (long / Math.sqrt(f)) * SYNTH_RATE;
    if (high * f > 9500) continue;
    for (let i = 0; i < tau * 6 && n0 + i < out.length; i++) out[n0 + i] += hard * g * Math.sin(w * i) * Math.exp(-i / tau);
  }
}
/** Over it goes: the bump, the scrape along the road, the clatter, and one loose cap that spins itself flat afterwards */
export function spillSound(id: EngineId | 'cycle'): Float32Array {
  const random = dice(id.length * 7);
  const heavy = id === 'auto' ? 1.5 : id === 'moto' ? 1.25 : id === 'cycle' ? 0.5 : 1;
  const out = buffer(1.95);
  const x = new Float32Array(out.length);
  let chatter = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SYNTH_RATE;
    if (i % 420 === 0) chatter = 0.35 + random();
    x[i] = (random() * 2 - 1) * chatter * Math.exp(-t / 0.34) * Math.min(1, t / 0.05);
  }
  for (const r of [[1500 / Math.sqrt(heavy), 3, 0.5], [2700, 4, 0.75], [4300, 3, 0.45]] as const) ring(x, r, out);
  const n = Math.round(0.22 * SYNTH_RATE);
  for (let i = 0; i < n; i++) out[i] += 0.75 * heavy * Math.sin(2 * Math.PI * (92 / heavy) * (i / SYNTH_RATE) * (1 - 0.3 * (i / n))) * Math.exp(-i / (0.05 * SYNTH_RATE));
  for (const [at, hard] of [[0.01, 0.34], [0.09, 0.2], [0.21, 0.26], [0.34, 0.12]] as const) strike(out, at, hard * Math.sqrt(heavy), 390 / heavy, 0.045, random);
  // the cap: quicker and quicker, softer and softer
  let [t, gap] = [0.72, 0.17];
  while (gap > 0.022 && t < 1.85) {
    strike(out, t, 0.085 * Math.sqrt(gap / 0.17), 1900, 0.03, random);
    t += gap;
    gap *= 0.84;
  }
  return soften(toLoudness(out, 0.15), 0.001, 0.06);
}
/** Down again after a leap: the thump in the forks, a creak of the springs, whatever rattles in the box */
export function landSound(id: EngineId | 'cycle'): Float32Array {
  const random = dice(id.length * 13);
  const heavy = id === 'auto' ? 1.4 : id === 'moto' ? 1.2 : id === 'cycle' ? 0.6 : 1;
  const out = buffer(0.55);
  for (let i = 0; i < out.length; i++) {
    const t = i / SYNTH_RATE;
    const f = (104 / heavy) * (1 - 0.35 * Math.min(1, t / 0.12));
    out[i] = Math.tanh(2.2 * Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.055)) + 0.5 * (random() * 2 - 1) * Math.exp(-t / 0.012);
    // the creak: down and up again as the springs give and come back
    const c = clamp((t - 0.05) / 0.2, 0, 1);
    if (c > 0 && c < 1) out[i] += 0.13 * Math.sin(2 * Math.PI * (430 * t + 14 * Math.sin(Math.PI * c))) * Math.sin(Math.PI * c) ** 2;
  }
  for (const [at, hard] of [[0.02, 0.2], [0.13, 0.11], [0.2, 0.07]] as const) strike(out, at, hard * heavy, 610 / heavy, 0.02, random);
  return soften(toLoudness(out, 0.17), 0.001, 0.05);
}
/** Dusting yourself off: pat, pat, pat */
export function dustSound(): Float32Array {
  const random = dice(21);
  const x = buffer(0.62);
  for (const [at, hard] of [[0.01, 1], [0.2, 0.8], [0.38, 0.9]] as const) {
    const s = Math.round(at * SYNTH_RATE);
    for (let i = 0; i < 2600 && s + i < x.length; i++) x[s + i] += (random() * 2 - 1) * hard * (Math.exp(-i / 260) + 0.12 * Math.exp(-i / 900));
  }
  const out = new Float32Array(x.length);
  for (const r of [[260, 1.2, 1], [900, 0.9, 0.7], [3100, 1, 0.18]] as const) ring(x, r, out);
  return soften(toLoudness(out, 0.09), 0.001, 0.05);
}
/** A cycle's freewheel: the pawls ticking over as it coasts, sixteen to a turn of the wheel. A loop of one turn at a walking pace */
export const FREEWHEEL = { ticks: 16, rate: 22 } as const;
export function freewheelLoop(): Float32Array {
  const random = dice(16);
  const x = buffer(FREEWHEEL.ticks / FREEWHEEL.rate);
  for (let k = 0; k < FREEWHEEL.ticks; k++) {
    const s = Math.floor((k / FREEWHEEL.ticks) * x.length);
    for (let i = 0; i < 60; i++) x[(s + i) % x.length] += (random() * 2 - 1) * Math.exp(-i / 14) * (0.8 + random() * 0.3);
  }
  const out = new Float32Array(x.length);
  for (const r of [[2600, 6, 1], [4700, 7, 0.8], [1200, 4, 0.25]] as const) ring(x, r, out, true);
  return toLoudness(out, 0.06);
}
