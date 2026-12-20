import { FILM, FILM_BAR, FILM_BEAT, FILM_LENGTH } from './film';

/**
 * The film's music, rendered offline (no samples, nothing downloaded): a laid-back 90 BPM groove in D minor. Tine keys with a slow
 * tremolo, a round sub bass, swung boom-bap drums, a portamento whistle over the cycle and the lounge, vinyl crackle under it all. Two
 * passes: the groove is rendered first, then played back once more so the whole of it can tape-stop on the knockout (its playback rate
 * falls away), with the slow-motion heartbeat and the outro after it. A bicycle bell and a shimmer of coins sit where the picture rings
 * and rains. `ko` is the knockout's time in the film (the recorder finds it), `cues` the bell and the rain.
 */
const RATE = 48000;
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
const shotAt = (id: string) => FILM.find((s) => s.id === id)?.at ?? 0;

export type Ctx = BaseAudioContext;

export function noiseBuffer(ctx: Ctx, seconds: number, seed = 1): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  let s = seed * 9301 + 49297;
  for (let i = 0; i < d.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    d[i] = (s / 0x7fffffff) * 2 - 1;
  }
  return buf;
}
function impulse(ctx: Ctx, seconds: number): AudioBuffer {
  const buf = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let s = 77 + c * 1013;
    for (let i = 0; i < d.length; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      d[i] = ((s / 0x7fffffff) * 2 - 1) * (1 - i / d.length) ** 2.6;
    }
  }
  return buf;
}

export interface Bus {
  ctx: Ctx;
  dry: AudioNode;
  verb: AudioNode;
  keys: AudioNode;
  noise: AudioBuffer;
}
export function makeBus(ctx: Ctx, out: AudioNode): Bus {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 3;
  comp.attack.value = 0.01;
  comp.release.value = 0.2;
  comp.connect(out);
  const dry = ctx.createGain();
  dry.connect(comp);
  const conv = ctx.createConvolver();
  conv.buffer = impulse(ctx, 2.2);
  const verb = ctx.createGain();
  verb.gain.value = 0.28;
  verb.connect(conv).connect(comp);
  // the keys' tremolo: a slow sway of the level, as an old electric piano does
  const keys = ctx.createGain();
  keys.gain.value = 0.78;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 4.4;
  const depth = ctx.createGain();
  depth.gain.value = 0.18;
  lfo.connect(depth).connect(keys.gain);
  lfo.start(0);
  const warm = ctx.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = 6000;
  keys.connect(warm);
  warm.connect(dry);
  warm.connect(verb);
  return { ctx, dry, verb, keys, noise: noiseBuffer(ctx, 2) };
}

export function env(g: GainNode, t: number, peak: number, attack: number, decay: number, sustain = 0.0001) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain), t + attack + decay);
}

/** an electric-piano tine: FM, the bright attack dying into a round tone */
function tine(b: Bus, t: number, note: number, dur: number, vel: number) {
  const { ctx } = b;
  const f = midi(note);
  const car = ctx.createOscillator();
  car.frequency.value = f;
  const mod = ctx.createOscillator();
  mod.frequency.value = f * 2;
  const idx = ctx.createGain();
  idx.gain.setValueAtTime(f * 1.6 * vel, t);
  idx.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.5);
  mod.connect(idx).connect(car.frequency);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(0.24 * vel, t + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.1 * vel, t + 0.7);
  amp.gain.setValueAtTime(0.1 * vel, t + Math.max(0.71, dur - 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  car.connect(amp).connect(b.keys);
  for (const o of [car, mod]) {
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}
function chord(b: Bus, t: number, notes: number[], dur: number, vel: number) {
  notes.forEach((n, i) => tine(b, t + i * 0.012, n, dur, vel * (i === 0 ? 0.9 : 0.75)));
}

export function kick(b: Bus, t: number, vel = 1) {
  const { ctx } = b;
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(130, t);
  o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
  const g = ctx.createGain();
  env(g, t, 0.62 * vel, 0.003, 0.36);
  o.connect(g).connect(b.dry);
  o.start(t);
  o.stop(t + 0.5);
}
function snare(b: Bus, t: number, vel = 1) {
  const { ctx } = b;
  const n = ctx.createBufferSource();
  n.buffer = b.noise;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1900;
  bp.Q.value = 0.7;
  const g = ctx.createGain();
  env(g, t, 0.55 * vel, 0.002, 0.2);
  n.connect(bp).connect(g);
  g.connect(b.dry);
  g.connect(b.verb);
  n.start(t, Math.random() * 0.5);
  n.stop(t + 0.3);
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(200, t);
  o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
  const og = ctx.createGain();
  env(og, t, 0.28 * vel, 0.002, 0.11);
  o.connect(og).connect(b.dry);
  o.start(t);
  o.stop(t + 0.2);
}
function hat(b: Bus, t: number, vel = 1, open = false) {
  const { ctx } = b;
  const n = ctx.createBufferSource();
  n.buffer = b.noise;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 6500;
  const g = ctx.createGain();
  env(g, t, 0.32 * vel, 0.002, open ? 0.22 : 0.045);
  n.connect(hp).connect(g).connect(b.dry);
  n.start(t, 0.7 + Math.random() * 0.5);
  n.stop(t + 0.3);
}
function bass(b: Bus, t: number, note: number, dur: number, vel = 1, from?: number) {
  const { ctx } = b;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  const f = midi(note);
  o.frequency.setValueAtTime(from ? midi(from) : f, t);
  if (from) o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
  const s = ctx.createOscillator();
  s.frequency.value = f;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 650;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.2 * vel, t + 0.015);
  g.gain.setValueAtTime(0.17 * vel, t + dur - 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const sg = ctx.createGain();
  sg.gain.value = 0.5;
  o.connect(lp);
  s.connect(sg).connect(lp);
  lp.connect(g).connect(b.dry);
  for (const x of [o, s]) {
    x.start(t);
    x.stop(t + dur + 0.02);
  }
}
/** the whistle: a pure tone that glides between notes, with a singer's vibrato */
function whistle(b: Bus, notes: Array<[number, number, number]>, vel = 1) {
  const { ctx } = b;
  if (!notes.length) return;
  const o = ctx.createOscillator();
  const vib = ctx.createOscillator();
  vib.frequency.value = 5.6;
  const vd = ctx.createGain();
  vd.gain.value = 9;
  vib.connect(vd).connect(o.frequency);
  const g = ctx.createGain();
  g.gain.value = 0.0001;
  const t0 = notes[0][0];
  const end = notes[notes.length - 1][0] + notes[notes.length - 1][2];
  o.frequency.setValueAtTime(midi(notes[0][1]), t0);
  for (const [t, n, dur] of notes) {
    o.frequency.setTargetAtTime(midi(n), t, 0.035);
    g.gain.setTargetAtTime(0.13 * vel, t, 0.03);
    g.gain.setTargetAtTime(0.0001, t + dur - 0.05, 0.06);
  }
  o.connect(g);
  g.connect(b.dry);
  g.connect(b.verb);
  for (const x of [o, vib]) {
    x.start(t0 - 0.02);
    x.stop(end + 0.4);
  }
}
function crackle(b: Bus, from: number, to: number, level = 1) {
  const { ctx } = b;
  // hiss
  const n = ctx.createBufferSource();
  n.buffer = b.noise;
  n.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 3800;
  bp.Q.value = 0.5;
  const g = ctx.createGain();
  g.gain.value = 0.011 * level;
  n.connect(bp).connect(g).connect(b.dry);
  n.start(from);
  n.stop(to);
  // pops
  let s = 4242;
  for (let t = from; t < to; ) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    t += 0.05 + (s / 0x7fffffff) * 0.35;
    const p = ctx.createBufferSource();
    p.buffer = b.noise;
    const pg = ctx.createGain();
    env(pg, t, 0.05 * level * (0.3 + (s % 100) / 140), 0.0008, 0.012);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1500;
    p.connect(hp).connect(pg).connect(b.dry);
    p.start(t, (s % 1000) / 1000);
    p.stop(t + 0.03);
  }
}
export function bell(b: Bus, t: number) {
  const { ctx } = b;
  for (const k of [0, 0.16]) {
    for (const [f, a] of [[2350, 0.13], [3530, 0.07], [5100, 0.035]] as const) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const g = ctx.createGain();
      env(g, t + k, a, 0.002, 0.55);
      o.connect(g);
      g.connect(b.dry);
      g.connect(b.verb);
      o.start(t + k);
      o.stop(t + k + 0.6);
    }
  }
}
function coins(b: Bus, t: number) {
  const { ctx } = b;
  let s = 99;
  for (let i = 0; i < 16; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const at = t + i * 0.07 + (s % 50) / 1000;
    const o = ctx.createOscillator();
    o.frequency.value = 2600 + (s % 1800);
    const g = ctx.createGain();
    env(g, at, 0.05, 0.001, 0.18);
    o.connect(g);
    g.connect(b.verb);
    g.connect(b.dry);
    o.start(at);
    o.stop(at + 0.22);
  }
}

// D minor: Dm9, Bbmaj9, Gm9, A7(b13); the bass's roots
const CHORDS = [
  [50, 53, 57, 60, 64],
  [46, 53, 57, 60, 62],
  [43, 53, 58, 62, 57],
  [45, 55, 61, 65, 64],
];
const ROOTS = [38, 34, 31, 33];
/** a 4-bar whistle line, [beat, note, beats] */
const HOOK: Array<[number, number, number]> = [
  [0, 81, 1.5], [1.5, 84, 0.5], [2, 86, 2],
  [4, 89, 1], [5, 88, 0.5], [5.5, 86, 1.5], [7, 84, 1],
  [8, 86, 1.5], [9.5, 81, 0.5], [10, 84, 2],
  [12, 82, 1], [13, 81, 1], [14, 79, 1], [15, 81, 1],
];

/** One bar of the groove at `t`: which chord, and how much of the kit */
function grooveBar(b: Bus, t: number, bar: number, kit: number) {
  const i = bar % 4;
  const step = FILM_BEAT / 4;
  const swing = step * 0.17;
  const at = (s: number) => t + s * step + (s % 2 ? swing : 0);
  chord(b, at(0), CHORDS[i], FILM_BEAT * 1.6, 0.9);
  chord(b, at(6), CHORDS[i].slice(1), FILM_BEAT * 0.9, 0.55);
  chord(b, at(11), CHORDS[i].slice(1), FILM_BEAT * 1.1, 0.5);
  if (kit <= 0) return;
  bass(b, at(0), ROOTS[i], FILM_BEAT * 1.6, 1);
  bass(b, at(7), ROOTS[i] + 12, FILM_BEAT * 0.45, 0.7);
  bass(b, at(10), ROOTS[i], FILM_BEAT * 1.4, 0.9, ROOTS[i] + 7);
  if (kit < 1) {
    for (let s = 0; s < 16; s += 2) hat(b, at(s), s % 4 ? 0.45 : 0.25);
    return;
  }
  kick(b, at(0));
  kick(b, at(7), 0.7);
  kick(b, at(10), 0.9);
  snare(b, at(4));
  snare(b, at(12));
  snare(b, at(15), 0.18);
  for (let s = 0; s < 16; s++) hat(b, at(s), s % 2 ? 0.35 : s % 4 ? 0.7 : 0.9, s === 14 && bar % 2 === 1);
}

/** Everything up to the knockout and a little past it (pass 1) */
function scheduleGroove(b: Bus, ko: number) {
  const end = Math.min(FILM_LENGTH, ko + 2);
  crackle(b, 0, end);
  for (let bar = 0; bar * FILM_BAR < end; bar++) {
    const t = bar * FILM_BAR;
    // the first bar: keys alone over the crane; the second hats; then the kit
    grooveBar(b, t, bar, bar === 0 ? 0 : bar === 1 ? 0.5 : 1);
  }
  // the whistle over the cycle and the lounge, then once more over the race
  const hookAt = shotAt('cycle');
  whistle(b, HOOK.map(([beat, n, len]) => [hookAt + beat * FILM_BEAT, n, len * FILM_BEAT] as [number, number, number]), 1);
  const again = shotAt('bus');
  whistle(b, HOOK.slice(0, 7).map(([beat, n, len]) => [again + beat * FILM_BEAT, n, len * FILM_BEAT] as [number, number, number]), 0.8);
}

/** After the knockout: the slow heartbeat, a swell into the address, and the outro's two bars (pass 2) */
function scheduleAfter(b: Bus, ko: number, outro: number) {
  const { ctx } = b;
  // the hit: a low boom and a burst
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(70, ko);
  o.frequency.exponentialRampToValueAtTime(28, ko + 1.2);
  const g = ctx.createGain();
  env(g, ko, 0.9, 0.004, 1.6);
  o.connect(g).connect(b.dry);
  o.start(ko);
  o.stop(ko + 1.8);
  // slow motion: a low pad and a heartbeat
  for (const n of [38, 45, 50, 53]) {
    const p = ctx.createOscillator();
    p.type = 'sawtooth';
    p.frequency.value = midi(n);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0001, ko + 0.3);
    pg.gain.exponentialRampToValueAtTime(0.022, ko + 1.4);
    pg.gain.setValueAtTime(0.022, outro - 0.6);
    pg.gain.exponentialRampToValueAtTime(0.0001, outro + 0.4);
    p.connect(lp).connect(pg);
    pg.connect(b.dry);
    pg.connect(b.verb);
    p.start(ko + 0.3);
    p.stop(outro + 0.5);
  }
  for (let t = ko + 0.9; t < outro - 0.4; t += 1.2) {
    kick(b, t, 0.45);
    kick(b, t + 0.28, 0.3);
  }
  // a rising swell into the outro
  const sw = ctx.createBufferSource();
  sw.buffer = b.noise;
  sw.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(300, outro - 1.6);
  bp.frequency.exponentialRampToValueAtTime(5000, outro);
  const sg = ctx.createGain();
  sg.gain.setValueAtTime(0.0001, outro - 1.6);
  sg.gain.exponentialRampToValueAtTime(0.09, outro - 0.02);
  sg.gain.exponentialRampToValueAtTime(0.0001, outro + 0.08);
  sw.connect(bp).connect(sg).connect(b.verb);
  sw.start(outro - 1.6);
  sw.stop(outro + 0.2);
  // the address: the groove's first chord again, the kit softer, the whistle's last phrase, then the chord rings out
  crackle(b, outro, FILM_LENGTH, 1.2);
  grooveBar(b, outro, 0, 1);
  whistle(b, HOOK.slice(8).map(([beat, n, len]) => [outro + (beat - 8) * FILM_BEAT, n, len * FILM_BEAT] as [number, number, number]), 0.85);
  chord(b, outro + FILM_BAR, CHORDS[0], FILM_LENGTH - outro - FILM_BAR + 0.5, 0.9);
  bass(b, outro + FILM_BAR, ROOTS[0], FILM_BAR * 0.9, 0.9);
  kick(b, outro + FILM_BAR, 0.8);
}

export function wav(buf: AudioBuffer): string {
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
  dv.setUint32(24, buf.sampleRate, true);
  dv.setUint32(28, buf.sampleRate * 4, true);
  dv.setUint16(32, 4, true);
  dv.setUint16(34, 16, true);
  text(36, 'data');
  dv.setUint32(40, n * 4, true);
  const l = buf.getChannelData(0);
  const r = buf.getChannelData(1);
  // the last second fades to nothing
  const fadeFrom = n - buf.sampleRate * 1.2;
  for (let i = 0; i < n; i++) {
    const g = i > fadeFrom ? ((n - i) / (n - fadeFrom)) ** 1.5 : 1;
    dv.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i] * g)) * 32767, true);
    dv.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i] * g)) * 32767, true);
  }
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The film's music as a 16-bit stereo WAV, base64. `ko`: the knockout's film time; `bellAt`, `rainAt`: where the picture rings and rains */
export async function renderFilmScoreWav(ko: number, bellAt: number, rainAt: number): Promise<string> {
  const frames = Math.ceil(RATE * FILM_LENGTH);
  // pass 1: the groove
  const one = new OfflineAudioContext(2, frames, RATE);
  const b1 = makeBus(one, one.destination);
  scheduleGroove(b1, ko);
  if (bellAt > 0 && bellAt < ko) bell(b1, bellAt);
  if (rainAt > 0 && rainAt < ko) coins(b1, rainAt);
  const groove = await one.startRendering();
  // pass 2: the groove again, tape-stopped on the knockout, then what comes after
  const two = new OfflineAudioContext(2, frames, RATE);
  const src = two.createBufferSource();
  src.buffer = groove;
  src.playbackRate.setValueAtTime(1, 0);
  src.playbackRate.setValueAtTime(1, ko);
  src.playbackRate.linearRampToValueAtTime(0.06, ko + 0.75);
  const fall = two.createGain();
  fall.gain.setValueAtTime(1, ko + 0.45);
  fall.gain.linearRampToValueAtTime(0, ko + 0.8);
  src.connect(fall).connect(two.destination);
  src.start(0);
  src.stop(ko + 0.85);
  const b2 = makeBus(two, two.destination);
  scheduleAfter(b2, ko, shotAt('outro'));
  return wav(await two.startRendering());
}
