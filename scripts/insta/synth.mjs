/**
 * A small studio in plain JavaScript for the reels' sound (`sound.mjs`): voices, drums, effects, a hall and a WAV writer, 48 kHz stereo.
 * Every sound is a function returning mono samples; `Track.add` lays it at a time, a level and a place left to right. All chance is seeded.
 */
export const SR = 48000;
const TAU = Math.PI * 2;
export const rng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const rnd = rng(20270101);
const white = () => rnd() * 2 - 1;
export const hz = (note) => {
  // 'A4', 'C#3', or a midi number
  if (typeof note === 'number') return 440 * 2 ** ((note - 69) / 12);
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(note);
  const n = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * 2 ** ((n + (Number(m[3]) + 1) * 12 - 69) / 12);
};
const buf = (s) => new Float32Array(Math.max(1, Math.round(s * SR)));
const make = (s, f) => {
  const b = buf(s);
  for (let i = 0; i < b.length; i++) b[i] = f(i / SR, i);
  return b;
};
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** attack, then an exponential fall that is at -60 dB at the end; a short fade so nothing clicks */
const env = (t, len, atk = 0.004, fall = 6.9) => Math.min(1, t / atk) * Math.exp((-fall * t) / len) * Math.min(1, (len - t) / 0.01);
const hold = (t, len, atk, rel) => Math.min(1, t / atk) * Math.min(1, Math.max(0, (len - t) / rel));

// ---------------------------------------------------------------- filters

/** two-pole filters; `f` may be a function of time */
export function filter(b, type, f, q = 0.707) {
  const o = new Float32Array(b.length);
  let [lo, band] = [0, 0];
  const fn = typeof f === 'function' ? f : null;
  let c = fn ? 0 : 2 * Math.sin((Math.PI * Math.min(f, SR / 6)) / SR);
  const damp = 1 / q;
  for (let i = 0; i < b.length; i++) {
    if (fn && (i & 15) === 0) c = 2 * Math.sin((Math.PI * Math.min(fn(i / SR), SR / 6)) / SR);
    lo += c * band;
    const hi = b[i] - lo - damp * band;
    band += c * hi;
    o[i] = type === 'low' ? lo : type === 'high' ? hi : band;
  }
  return o;
}
export const gain = (b, v) => b.map((x) => x * v);
export const drive = (b, k) => b.map((x) => Math.tanh(x * k) / Math.tanh(k));
export const mixOf = (...bs) => {
  const o = new Float32Array(Math.max(...bs.map((b) => b.length)));
  for (const b of bs) for (let i = 0; i < b.length; i++) o[i] += b[i];
  return o;
};

// ---------------------------------------------------------------- drums

export const kick = (low = 46, len = 0.42, click = 0.5) => make(len, (t) => Math.sin(TAU * (low * t + ((150 - low) * 0.028) * (1 - Math.exp(-t / 0.028)))) * env(t, len, 0.002, 5.5) + click * white() * Math.exp(-t * 420));
export const snare = (len = 0.24, tone = 190) => {
  const n = filter(make(len, () => white()), 'high', 1500);
  return make(len, (t, i) => n[i] * 0.75 * env(t, len, 0.001, 7) + Math.sin(TAU * tone * t) * 0.6 * env(t, 0.13, 0.001, 7) * (t < 0.13 ? 1 : 0));
};
export const clap = (len = 0.3) => {
  const n = filter(make(len, () => white()), 'band', 1500, 1.3);
  return make(len, (t, i) => n[i] * 1.6 * (t < 0.03 ? Math.abs(Math.sin(t * 330)) : Math.exp(-(t - 0.03) * 19)));
};
export const hat = (len = 0.06, tone = 8000) => {
  const n = filter(make(len, () => white()), 'high', Math.min(tone, 7600));
  return make(len, (t, i) => n[i] * env(t, len, 0.001, 6));
};
export const brush = (len = 0.18) => {
  const n = filter(make(len, () => white()), 'band', 3600, 0.8);
  return make(len, (t, i) => n[i] * Math.sin(Math.min(1, t / 0.03) * 1.57) * env(t, len, 0.012, 5));
};
/** a skin drum with a voice that bends down: tom, timpani, mridangam (`bend` up for the left hand's "gumki") */
export const drum = (f = 98, len = 0.7, { bend = 0.25, skin = 0.25, over = 0.35 } = {}) =>
  make(len, (t) => {
    const p = TAU * (f * t + f * bend * 0.05 * (1 - Math.exp(-t / 0.05)));
    return (Math.sin(p) + over * Math.sin(p * 1.51) * Math.exp(-t * 9) + over * 0.6 * Math.sin(p * 1.99) * Math.exp(-t * 14)) * env(t, len, 0.002, 6) + skin * white() * Math.exp(-t * 160);
  });
/** the right hand on a mridangam: a ringing "ta", a dry "ki" */
export const ta = (f = 392, len = 0.26) => make(len, (t) => (Math.sin(TAU * f * t) + 0.55 * Math.sin(TAU * f * 2.01 * t) + 0.3 * Math.sin(TAU * f * 3.02 * t)) * env(t, len, 0.001, 7) * 0.6 + 0.4 * white() * Math.exp(-t * 300));
export const ki = () => filter(make(0.07, (t) => white() * Math.exp(-t * 90)), 'band', 1900, 1.4);
export const shaker = (len = 0.09) => {
  const n = filter(make(len, () => white()), 'high', 6200);
  return make(len, (t, i) => n[i] * Math.sin(Math.PI * clamp(t / len)) ** 1.5);
};

// ---------------------------------------------------------------- voices

const saw = (p) => 2 * (p - Math.floor(p + 0.5));
/** a soft wall of detuned saws under a low-pass */
export const strings = (f, len, { atk = 0.35, rel = 0.5, cut = 1800, wide = 0.006, voices = 5, open = 0 } = {}) => {
  const phase = Array.from({ length: voices }, () => rnd());
  const det = phase.map((_, i) => 1 + ((i / (voices - 1)) * 2 - 1) * wide);
  const b = make(len, (t) => {
    let s = 0;
    for (let v = 0; v < voices; v++) s += saw(phase[v] + f * det[v] * t + 0.002 * Math.sin(TAU * 5.1 * t + v));
    return (s / voices) * hold(t, len, atk, rel);
  });
  return filter(b, 'low', open ? (t) => cut + open * clamp(t / len) : cut, 0.8);
};
/** the drop's chord: many saws, bright, a quick fall */
export const stab = (f, len, cut = 5200) => {
  const phase = Array.from({ length: 7 }, () => rnd());
  const b = make(len, (t) => {
    let s = 0;
    for (let v = 0; v < 7; v++) s += saw(phase[v] + f * (1 + (v - 3) * 0.0042) * t);
    return (s / 4) * hold(t, len, 0.006, Math.min(0.12, len * 0.4));
  });
  return filter(b, 'low', (t) => 900 + cut * Math.exp(-t * 2.2), 0.9);
};
export const sub = (f, len, { rel = 0.06, warm = 0.35 } = {}) => make(len, (t) => (Math.sin(TAU * f * t) + warm * Math.sin(TAU * 2 * f * t) + 0.12 * Math.sin(TAU * 3 * f * t)) * hold(t, len, 0.008, rel));
/** an old electric piano */
export const rhodes = (f, len, vel = 0.7) =>
  make(len, (t) => {
    const m = Math.sin(TAU * f * 1.0 * t) * (1.1 * vel) * Math.exp(-t * 2.4);
    const bell = Math.sin(TAU * f * 14 * t) * 0.07 * vel * Math.exp(-t * 16);
    return (Math.sin(TAU * f * t + m + bell) + 0.22 * Math.sin(TAU * 2 * f * t) * Math.exp(-t * 3)) * env(t, len, 0.006, 4.2) * (1 + 0.1 * Math.sin(TAU * 4.6 * t));
  });
/** a plucked string (Karplus-Strong): `bright` 0..1, `mute` shortens it, `slide` semitones from below, `trem` for the western guitar */
export const pluck = (f, len, { bright = 0.6, mute = 0, trem = 0, slide = 0 } = {}) => {
  const n = Math.max(2, Math.round(SR / f));
  const line = new Float32Array(n);
  let last = 0;
  for (let i = 0; i < n; i++) line[i] = last = last + (white() - last) * (0.25 + 0.75 * bright);
  const o = buf(len);
  const loss = Math.exp(-6.9 / ((mute ? 0.25 : 3.4) * f * 0.6 + f * 0.4));
  let p = 0;
  for (let i = 0; i < o.length; i++) {
    const q = (p + 1) % n;
    const s = (line[p] * (0.5 + bright * 0.14) + line[q] * (0.5 - bright * 0.14)) * loss;
    o[i] = line[p];
    line[p] = s;
    p = q;
  }
  const t0 = slide ? 0.12 : 0;
  const bent = slide ? make(len, (t) => {
    const at = t < t0 ? t * 2 ** (-slide / 12) + (t * t * (1 - 2 ** (-slide / 12))) / (2 * t0) : t - (t0 * (1 - 2 ** (-slide / 12))) / 2;
    const x = at * SR;
    const i = Math.floor(x);
    return i + 1 < o.length ? o[i] + (o[i + 1] - o[i]) * (x - i) : 0;
  }) : o;
  return bent.map((v, i) => v * Math.min(1, (len * SR - i) / 900) * (trem ? 1 - trem * (0.5 + 0.5 * Math.sin((TAU * 6.2 * i) / SR)) : 1));
};
/** wooden bars: a xylophone for walking on tiptoe */
export const bar = (f, len = 0.32) => make(len, (t) => (Math.sin(TAU * f * t) + 0.42 * Math.sin(TAU * f * 3.0 * t) * Math.exp(-t * 22) + 0.2 * Math.sin(TAU * f * 6.1 * t) * Math.exp(-t * 40)) * env(t, len, 0.001, 7));
export const bell = (f, len = 2.6) => make(len, (t) => [[1, 1], [2.01, 0.5], [2.99, 0.34], [4.2, 0.22], [5.43, 0.13]].reduce((s, [r, a]) => s + a * Math.sin(TAU * f * r * t) * Math.exp(-t * (1.4 + r * 0.9)), 0) * 0.55 * Math.min(1, t / 0.002) * Math.min(1, (len - t) / 0.05));
/** low brass: a tuba's "oom", or with `growl` a cinema's great horn */
export const brass = (f, len, { cut = 900, atk = 0.03, rel = 0.08, growl = 0 } = {}) => {
  const b = make(len, (t) => (saw(f * t) + 0.7 * saw(f * 1.003 * t + 0.3) + (growl ? growl * saw(f * 0.5 * t) : 0)) * 0.5 * hold(t, len, atk, rel));
  return drive(filter(b, 'low', (t) => cut * (0.45 + 0.55 * Math.min(1, t / (atk * 2.5))) * (1 - 0.25 * clamp(t / len)), 0.9), 1 + growl * 1.5);
};
/** somebody whistling, with a hand's vibrato; `from`: sliding in from another note */
export const whistle = (f, len, { from = 0, vib = 0.012, air = 0.05, atk = 0.05 } = {}) => {
  let p = 0;
  const n = filter(make(len, () => white()), 'band', f * 1.02, 6);
  return make(len, (t, i) => {
    const g = from ? from + (f - from) * (1 - Math.exp(-t / 0.045)) : f;
    p += (g * (1 + vib * Math.min(1, t / 0.35) * Math.sin(TAU * 5.4 * t))) / SR;
    return (Math.sin(TAU * p) + 0.06 * Math.sin(TAU * 2 * p) + air * n[i]) * hold(t, len, atk, 0.09);
  });
};
/** "aah" */
export const choir = (f, len, { atk = 0.4, rel = 0.6 } = {}) => {
  const src = make(len, (t) => {
    let s = 0;
    for (let v = 0; v < 5; v++) s += saw(v * 0.21 + f * (1 + (v - 2) * 0.005) * t + 0.0035 * Math.sin(TAU * (4.6 + v * 0.3) * t));
    return (s / 5) * hold(t, len, atk, rel);
  });
  const [a, b, c] = [filter(src, 'band', 760, 5), filter(src, 'band', 1180, 6), filter(src, 'band', 2700, 7)];
  return make(len, (_, i) => a[i] * 1.5 + b[i] * 0.95 + c[i] * 0.35);
};

// ---------------------------------------------------------------- effects

export const riser = (len, { from = 300, to = 7000, tone = 0 } = {}) => {
  const n = filter(make(len, () => white()), 'band', (t) => from * (to / from) ** clamp(t / len), 2.2);
  return make(len, (t, i) => (n[i] * 0.9 + (tone ? 0.25 * saw(tone * (2 ** (clamp(t / len) * 2)) * t * 0.5) : 0)) * clamp(t / len) ** 2.2 * Math.min(1, (len - t) / 0.02));
};
export const whoosh = (len = 0.5, { top = 2600, peak = 0.45 } = {}) => {
  const n = filter(make(len, () => white()), 'band', (t) => 260 + top * Math.exp(-(((t / len - peak) * 3.2) ** 2)), 1.1);
  return make(len, (t, i) => n[i] * 1.5 * Math.exp(-(((t / len - peak) * 3.6) ** 2)));
};
/** the big low hit */
export const boom = (len = 2.4, f = 38) => {
  const n = filter(make(len, () => white()), 'low', (t) => 900 * Math.exp(-t * 5) + 70);
  return make(len, (t, i) => Math.tanh(1.7 * (Math.sin(TAU * (f * t + 0.9 * (1 - Math.exp(-t / 0.06)))) * Math.exp(-t * 2) + n[i] * 0.9 * Math.exp(-t * 3.4))) * Math.min(1, t / 0.002) * Math.min(1, (len - t) / 0.1));
};
export const thud = (f = 70, len = 0.22) => make(len, (t) => Math.sin(TAU * (f * t + 1.1 * (1 - Math.exp(-t / 0.02)))) * env(t, len, 0.001, 7) + 0.5 * white() * Math.exp(-t * 130));
/** laterite on concrete */
export const clack = (f = 1500, len = 0.07) => make(len, (t) => (Math.sin(TAU * f * t) * 0.5 + Math.sin(TAU * f * 1.73 * t) * 0.4 + white() * 0.35) * Math.exp(-t * 85));
export const tick = (f = 2400) => make(0.05, (t) => (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 1.6 * t)) * Math.exp(-t * 150));
/** a slap with powder in it: chalk on a head */
export const splat = (len = 0.5) => {
  const n = filter(make(len, () => white()), 'band', (t) => 2400 * Math.exp(-t * 5) + 500, 0.8);
  return make(len, (t, i) => 1.4 * n[i] * Math.exp(-t * 15) + Math.sin(TAU * 130 * t) * Math.exp(-t * 34));
};
export const pop = (f = 520) => make(0.11, (t) => Math.sin(TAU * (f * t + f * 2.4 * t * t)) * env(t, 0.11, 0.002, 6));
export const ref = (len = 0.55) => {
  // a pea whistle: two close tones, chopped by the pea
  const n = filter(make(len, () => white()), 'band', 2900, 3);
  return make(len, (t, i) => (Math.sin(TAU * 2780 * t) + 0.8 * Math.sin(TAU * 2935 * t) + n[i] * 0.5) * (0.62 + 0.38 * Math.sin(TAU * 34 * t)) * hold(t, len, 0.012, 0.05) * 0.5);
};
/** the needle dragged off the record */
export const scratch = (len = 0.55) => {
  const n = filter(make(len, () => white()), 'band', (t) => 700 + 3400 * Math.abs(Math.sin(t * 13)) * (1 - t / len), 2.4);
  let p = 0;
  return make(len, (t, i) => {
    p += (240 + 900 * Math.abs(Math.sin(t * 11)) * (1 - t / len)) / SR;
    return (n[i] * 1.1 + 0.35 * saw(p)) * Math.min(1, t / 0.005) * (1 - t / len) ** 0.7;
  });
};
/** a crowd: many voices as noise through moving vowels; `cheer` 0 a murmur .. 1 a goal */
export const crowd = (len, cheer = 1, { atk = 0.25, rel = 0.8 } = {}) => {
  const n = make(len, () => white());
  const w = Array.from({ length: 3 }, (_, i) => rnd() * 6 + i);
  const a = filter(n, 'band', (t) => 480 + cheer * 420 + 90 * Math.sin(t * 2.1 + w[0]), 1.7);
  const b = filter(n, 'band', (t) => 1050 + cheer * 700 + 160 * Math.sin(t * 2.9 + w[1]), 2.2);
  const c = filter(n, 'band', (t) => 2300 + cheer * 700 + 240 * Math.sin(t * 1.7 + w[2]), 2);
  return make(len, (t, i) => (a[i] + b[i] * 0.8 + c[i] * 0.4 * cheer) * (0.82 + 0.18 * Math.sin(t * 7.3 + Math.sin(t * 3.1) * 2)) * hold(t, len, atk, rel));
};
/** a shell: `rise` seconds of whistle, then it opens; the crackle after it */
export const firework = (rise = 0.9, { size = 1, crackle = 0.6, lift = 0.16 } = {}) => {
  const len = rise + 2.4;
  const n = make(len, () => white());
  const body = filter(n, 'low', (t) => (t < rise ? 100 : 2600 * Math.exp(-(t - rise) * 4.5) + 90));
  const fizz = filter(n, 'high', 4200);
  let p = 0;
  let c = 0;
  return make(len, (t, i) => {
    if (t < rise) {
      p += (900 + 1300 * (t / rise)) / SR;
      return lift * Math.sin(TAU * p + 2 * Math.sin(TAU * 9 * t)) * hold(t, rise, 0.1, 0.12) * (0.5 + 0.5 * (t / rise));
    }
    const u = t - rise;
    if (rnd() < 0.0011 * Math.exp(-((u - 0.7) ** 2) * 2.6)) c = 1;
    c *= 0.9945;
    return size * (Math.tanh(3.2 * body[i] * Math.exp(-u * 3.1)) * 0.95 + 0.7 * Math.sin(TAU * 44 * u) * Math.exp(-u * 5)) * Math.min(1, u / 0.0015) + crackle * c * fizz[i] * 0.55 * Math.min(1, (len - t) / 0.2);
  });
};
export const sparkle = (len) => {
  const n = filter(make(len, () => white()), 'high', 5200);
  let c = 0;
  return make(len, (t, i) => ((c = rnd() < 0.004 ? 1 : c * 0.985), n[i] * (0.18 + c * 0.6) * hold(t, len, 0.1, 0.3)));
};
/** a bird saying two or three quick things */
export const chirp = (f = 3400) => {
  const parts = 2 + Math.floor(rnd() * 3);
  const o = buf(parts * 0.13 + 0.05);
  for (let j = 0; j < parts; j++) {
    const g = f * (0.9 + rnd() * 0.25);
    const down = rnd() < 0.5 ? -1 : 1;
    const s = make(0.09, (t) => Math.sin(TAU * (g * t + down * 7000 * t * t)) * Math.sin((Math.PI * t) / 0.09) ** 2);
    o.set(s, Math.round(j * 0.13 * SR));
  }
  return o;
};
export const crickets = (len) => make(len, (t) => {
  const a = Math.max(0, Math.sin(TAU * 1.35 * t)) ** 3 * (0.5 + 0.5 * Math.sin(TAU * 27 * t));
  const b = Math.max(0, Math.sin(TAU * 0.92 * t + 1.7)) ** 3 * (0.5 + 0.5 * Math.sin(TAU * 31 * t));
  return (a * Math.sin(TAU * 4550 * t) + b * 0.7 * Math.sin(TAU * 4180 * t)) * hold(t, len, 0.8, 1);
});
export const wind = (len, f = 420) => {
  const n = filter(make(len, () => white()), 'band', (t) => f + f * 0.5 * Math.sin(t * 0.7) + f * 0.25 * Math.sin(t * 1.9 + 1), 0.9);
  return make(len, (t, i) => n[i] * (0.7 + 0.3 * Math.sin(t * 0.9 + 2)) * hold(t, len, 1, 1.2));
};
export const water = (len) => {
  const o = gain(filter(make(len, () => white()), 'band', 700, 0.7), 0.12);
  for (let t = 0.1; t < len - 0.2; t += 0.05 + rnd() * 0.22) {
    const f = 420 + rnd() * 900;
    const s = make(0.07, (u) => Math.sin(TAU * (f * u + 2600 * u * u)) * Math.sin((Math.PI * u) / 0.07) * (0.15 + rnd() * 0.02));
    const at = Math.round(t * SR);
    for (let i = 0; i < s.length && at + i < o.length; i++) o[at + i] += s[i];
  }
  return o;
};
/** dust in the groove of an old record */
export const vinyl = (len) => {
  let c = 0;
  const n = filter(make(len, () => white()), 'high', 2400);
  return make(len, (t, i) => ((c = rnd() < 0.00022 ? 0.6 + rnd() * 0.6 : c * 0.93), white() * c * 0.5 + n[i] * 0.02));
};
/** a scooter: a small single, near then gone */
export const engine = (len, { f0 = 62, f1 = 96 } = {}) => {
  let p = 0;
  const b = make(len, (t) => {
    p += (f0 + (f1 - f0) * clamp(t / len)) / SR;
    const s = p - Math.floor(p);
    return (Math.exp(-s * 9) * Math.sin(TAU * s * 3) * 1.6 + 0.25 * white() * Math.exp(-s * 6)) * hold(t, len, 0.1, 0.2);
  });
  return filter(b, 'low', 1500);
};
export const horn = (len = 0.32) => filter(make(len, (t) => (Math.sign(Math.sin(TAU * 415 * t)) + Math.sign(Math.sin(TAU * 494 * t))) * 0.3 * hold(t, len, 0.01, 0.03)), 'low', 2600);

// ---------------------------------------------------------------- the desk

export class Track {
  constructor(seconds) {
    this.n = Math.ceil(seconds * SR);
    this.l = new Float32Array(this.n);
    this.r = new Float32Array(this.n);
  }
  /** `pan` -1 left .. 1 right */
  add(b, at, vol = 1, pan = 0) {
    const a = (pan + 1) * (Math.PI / 4);
    const [gl, gr] = [Math.cos(a) * vol * 1.2, Math.sin(a) * vol * 1.2];
    const s = Math.round(at * SR);
    for (let i = Math.max(0, -s); i < b.length && s + i < this.n; i++) {
      this.l[s + i] += b[i] * gl;
      this.r[s + i] += b[i] * gr;
    }
    return this;
  }
  /** every sample of both sides, by time */
  each(f) {
    for (let i = 0; i < this.n; i++) {
      const v = f(i / SR);
      this.l[i] *= v;
      this.r[i] *= v;
    }
    return this;
  }
  /** makes room under the kicks */
  duck(times, depth = 0.6, back = 0.26) {
    const ts = [...times].sort((a, b) => a - b);
    let j = -1;
    return this.each((t) => {
      while (j + 1 < ts.length && ts[j + 1] <= t) j++;
      return j < 0 ? 1 : 1 - depth * Math.max(0, 1 - (t - ts[j]) / back) ** 1.4;
    });
  }
  filter(type, f, q) {
    this.l = filter(this.l, type, f, q);
    this.r = filter(this.r, type, f, q);
    return this;
  }
  /** tape and echo: `time` seconds, `back` how much returns, crossing sides */
  echo(time, back = 0.4, wet = 0.35) {
    const d = Math.round(time * SR);
    const [l, r] = [new Float32Array(this.n), new Float32Array(this.n)];
    for (let i = d; i < this.n; i++) {
      l[i] = (this.r[i - d] + r[i - d] * back) * 0.96;
      r[i] = (this.l[i - d] + l[i - d] * back) * 0.96;
    }
    for (let i = 0; i < this.n; i++) {
      this.l[i] += l[i] * wet;
      this.r[i] += r[i] * wet;
    }
    return this;
  }
  /** a hall: eight combs and four all-passes a side (Schroeder, Moorer) */
  hall(wet = 0.25, size = 0.86, damp = 0.35, pre = 0.012) {
    const side = (src, off) => {
      const o = new Float32Array(this.n);
      const p = Math.round(pre * SR);
      for (const c of [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116]) {
        const n = Math.round(c * 1.09) + off;
        const line = new Float32Array(n);
        let [j, lp] = [0, 0];
        for (let i = 0; i < this.n; i++) {
          const y = line[j];
          lp = y * (1 - damp) + lp * damp;
          line[j] = (i >= p ? src[i - p] : 0) * 0.02 + lp * size;
          o[i] += y;
          if (++j === n) j = 0;
        }
      }
      for (const c of [556, 441, 341, 225]) {
        const n = Math.round(c * 1.09) + off;
        const line = new Float32Array(n);
        let j = 0;
        for (let i = 0; i < this.n; i++) {
          const y = line[j];
          line[j] = o[i] + y * 0.5;
          o[i] = y - o[i] * 0.5;
          if (++j === n) j = 0;
        }
      }
      return o;
    };
    const [a, b] = [side(this.l, 0), side(this.r, 23)];
    for (let i = 0; i < this.n; i++) {
      this.l[i] += a[i] * wet * 9;
      this.r[i] += b[i] * wet * 9;
    }
    return this;
  }
  /** how loud its louder half is, in dB: blocks of 0.4 s without the deep lows, which carry power but not loudness */
  loudness() {
    const n = Math.round(0.4 * SR);
    const [a, b] = [filter(this.l, 'high', 110), filter(this.r, 'high', 110)];
    const p = [];
    for (let i = 0; i + n <= this.n; i += n) {
      let s = 0;
      for (let j = i; j < i + n; j++) s += a[j] * a[j] + b[j] * b[j];
      p.push(s / n);
    }
    p.sort((x, y) => y - x);
    const top = p.slice(0, Math.max(1, Math.ceil(p.filter((x) => x > p[0] * 1e-3).length * 0.6)));
    return 10 * Math.log10(top.reduce((x, y) => x + y, 0) / top.length + 1e-12);
  }
  /** set to that loudness: the mix is made of numbers, not of ears */
  at(db) {
    const g = 10 ** ((db - this.loudness()) / 20);
    return this.each(() => g);
  }
  into(other, vol = 1) {
    for (let i = 0; i < Math.min(this.n, other.n); i++) {
      other.l[i] += this.l[i] * vol;
      other.r[i] += this.r[i] * vol;
    }
    return other;
  }
  /** a glue of the whole: gentle saturation, then a WAV */
  wav() {
    let peak = 1e-6;
    for (let i = 0; i < this.n; i++) peak = Math.max(peak, Math.abs(this.l[i]), Math.abs(this.r[i]));
    const g = 1.15 / peak;
    const out = Buffer.alloc(44 + this.n * 4);
    out.write('RIFF', 0);
    out.writeUInt32LE(36 + this.n * 4, 4);
    out.write('WAVEfmt ', 8);
    out.writeUInt32LE(16, 16);
    out.writeUInt16LE(1, 20);
    out.writeUInt16LE(2, 22);
    out.writeUInt32LE(SR, 24);
    out.writeUInt32LE(SR * 4, 28);
    out.writeUInt16LE(4, 32);
    out.writeUInt16LE(16, 34);
    out.write('data', 36);
    out.writeUInt32LE(this.n * 4, 40);
    const soft = (x) => Math.tanh(x * g) * 0.92;
    for (let i = 0; i < this.n; i++) {
      out.writeInt16LE(Math.round(soft(this.l[i]) * 32767), 44 + i * 4);
      out.writeInt16LE(Math.round(soft(this.r[i]) * 32767), 46 + i * 4);
    }
    return out;
  }
}
