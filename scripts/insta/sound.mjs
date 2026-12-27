/**
 * The five scores (`scripts/insta.mjs --sound`): each a few small tracks from `synth.mjs`, cut to its reel's own times. All of it is played by
 * the code below: no recording, no sample, no licence.
 */
import * as S from './synth.mjs';

const { Track, hz } = S;
const range = (a, b, step) => {
  const o = [];
  for (let t = a; t < b - 1e-6; t += step) o.push(t);
  return o;
};
const cache = new Map();
/** the same sound again without playing it again */
const once = (key, f) => (cache.has(key) ? cache.get(key) : (cache.set(key, f()), cache.get(key)));

function newyear({ LENGTH, MIDNIGHT: M }) {
  const drums = new Track(LENGTH);
  const music = new Track(LENGTH);
  const pads = new Track(LENGTH);
  const fx = new Track(LENGTH);

  // before: a clock, a heart, a held breath
  for (const t of range(0, M - 0.3, 0.5)) fx.add(S.tick(t % 1 < 0.01 ? 2300 : 1700), t, t < 5.5 ? 0.34 : 0.22, t % 1 < 0.01 ? -0.2 : 0.2);
  for (const t of range(0, 5.5, 1)) {
    drums.add(S.kick(42, 0.4, 0.1), t, 0.62).add(S.kick(42, 0.4, 0.1), t + 0.22, 0.4);
  }
  pads.add(S.strings(hz('D2'), M - 0.1, { atk: 2, rel: 0.1, cut: 260, open: 900 }), 0, 0.5);
  pads.add(S.strings(hz('A3'), M - 0.1, { atk: 4, rel: 0.1, cut: 400, open: 1700 }), 0, 0.3, 0.3);
  ['D4', 'F#4', 'A4', 'D5', 'A4', 'F#4'].forEach((n, i) => [0, 3].forEach((o) => o + i * 0.5 < 5.4 && music.add(S.rhodes(hz(n), 1.6, 0.5), o + i * 0.5 + 0.01, 0.26, i % 2 ? 0.35 : -0.35)));
  fx.add(S.crowd(5.4, 0.1, { atk: 1.4, rel: 0.8 }), 0.4, 0.22);
  fx.add(S.whoosh(0.5), 2.28, 0.4).add(S.whoosh(0.5, { top: 3600 }), 4.02, 0.6, -0.4);
  // five, four, three, two, one: everybody
  for (let i = 0; i < 5; i++) {
    const t = 5.5 + i;
    drums.add(S.boom(1, 44), t, 0.62 + i * 0.06);
    fx.add(S.crowd(0.6, 0.75, { atk: 0.03, rel: 0.38 }), t + 0.01, 0.62 + i * 0.09);
    for (const j of i < 3 ? [0.5] : i < 4 ? [0.25, 0.5, 0.75] : [0.125, 0.25, 0.375, 0.5, 0.625, 0.75]) drums.add(S.snare(0.14, 200), t + j, 0.18 + i * 0.05);
  }
  fx.add(S.riser(5, { from: 260, to: 9000, tone: 146.8 }), 5.45, 0.62);

  // midnight
  fx.add(S.boom(3, 36), M, 1.25).add(S.crowd(4.5, 1, { atk: 0.05, rel: 3.2 }), M, 0.4).add(S.crowd(5, 0.9, { atk: 0.2, rel: 3 }), M + 1.2, 0.16, 0.5);
  const drop = M + 0;
  const chords = [['D3', 'A3', 'D4', 'F#4', 'A4'], ['A2', 'E3', 'A3', 'C#4', 'E4'], ['B2', 'F#3', 'B3', 'D4', 'F#4'], ['G2', 'D3', 'G3', 'B3', 'D4']];
  const roots = ['D2', 'A1', 'B1', 'G1'];
  const tune = [['A5', 0], ['F#5', 0.75], ['E5', 1.5], ['F#5', 2], ['A5', 2.75], ['E5', 4], ['C#5', 4.75], ['E5', 5.5], ['A4', 6.25], ['F#5', 8], ['D5', 8.75], ['F#5', 9.5], ['B5', 10], ['A5', 10.75], ['G5', 12], ['F#5', 12.75], ['E5', 13.5], ['D5', 14], ['E5', 15]];
  const until = 20; // the lanterns: the drums stop, the tune goes on by itself
  const kicks = [];
  for (const t of range(drop, until - 0.4, 0.5)) kicks.push(t);
  for (const t of kicks) drums.add(once('kick', () => S.kick(47, 0.36, 0.6)), t, 1);
  for (const t of range(drop + 0.5, until - 0.4, 1)) drums.add(S.clap(), t, 0.5).add(S.snare(0.2, 210), t, 0.26);
  for (const t of range(drop + 0.25, until - 0.4, 0.5)) drums.add(S.hat(0.12, 7600), t, 0.3, 0.25);
  for (const t of range(drop + 0.125, until - 0.4, 0.25)) drums.add(S.shaker(0.07), t, 0.14, -0.35);
  for (let bar = 0; drop + bar * 2 < LENGTH - 0.3; bar++) {
    const t = drop + bar * 2;
    const c = chords[bar % 4];
    const soft = t >= until - 0.6;
    for (const n of c) {
      if (!soft) for (const [at, len] of [[0, 0.42], [0.75, 0.3], [1.5, 0.42]]) music.add(S.stab(hz(n), len), t + at, 0.17, n.endsWith('4') ? 0.45 : -0.45);
      pads.add(S.strings(hz(n) * 2, 2.3, { atk: 0.15, rel: 0.4, cut: soft ? 1500 : 3200 }), t, soft ? 0.1 : 0.12, n.endsWith('4') ? 0.6 : -0.6);
    }
    if (!soft) for (let i = 0; i < 4; i++) music.add(S.sub(hz(roots[bar % 4]), 0.24, { warm: 0.7 }), t + i * 0.5 + 0.25, 0.5);
    else {
      pads.add(S.choir(hz(c[2]), 3.2, { atk: 0.6, rel: 1.4 }), t, 0.32).add(S.choir(hz(c[4]), 3.2, { atk: 0.8, rel: 1.4 }), t, 0.24, 0.3);
      music.add(S.sub(hz(roots[bar % 4]), 1.9, { rel: 0.8 }), t, 0.34);
    }
  }
  for (const [n, b] of tune) {
    const t = drop + b * 0.5;
    if (t < until - 0.3) music.add(S.stab(hz(n), 0.4, 7000), t, 0.23, 0.1).add(S.bell(hz(n), 1.2), t, 0.2, -0.2);
  }
  ['F#5', 'A5', 'D6', 'A5', 'F#5', 'D5', 'D6'].forEach((n, i) => music.add(S.bell(hz(n), 2.4), 20 + i * 0.5, 0.26, i % 2 ? 0.4 : -0.4));
  music.duck(kicks, 0.55);
  pads.duck(kicks, 0.65);

  // the sky
  [[0.1, 1.1, -0.2, 0.0], [0.9, 0.8, 0.5, 0.5], [1.7, 0.9, -0.6, 0.6], [2.4, 0.7, 0.2, 0.7], [3.2, 1, 0.6, 0.7], [4.1, 0.9, -0.4, 0.8], [5.0, 0.7, 0.1, 0.7], [5.8, 1.1, -0.1, 0.6], [6.7, 0.9, 0.55, 0.7], [7.6, 0.8, -0.5, 0.7], [8.4, 0.8, 0.3, 0.6]].forEach(([t, v, p, r]) =>
    fx.add(S.firework(r, { size: v, crackle: 0.5 }), M + t, 0.52, p));
  fx.add(S.crickets(LENGTH - 20.4), 20.4, 0.05, 0.4).add(S.whoosh(1.2, { top: 1500 }), 19.5, 0.35);

  const master = new Track(LENGTH);
  pads.hall(0.35, 0.88).at(-22).into(master);
  music.echo(0.375, 0.32, 0.2).hall(0.16).at(-16.5).into(master);
  fx.hall(0.2, 0.87).at(-19).into(master);
  drums.at(-15.5).into(master);
  // the breath before midnight
  master.each((t) => (t > M - 0.13 && t < M ? 0.02 : 1) * Math.min(1, (LENGTH - t) / 0.7));
  return master.wav();
}

function stone({ LENGTH, RUN, HIT, CHASE, VAR, HYPE, WIDE, END }) {
  const band = new Track(LENGTH);
  const low = new Track(LENGTH);
  const fx = new Track(LENGTH);
  const stands = new Track(LENGTH);

  // on tiptoe: xylophone, plucked strings, a tuba that knows better (C minor, 120)
  const tip = [['C5', 0], ['Eb5', 0.5], ['D5', 1], ['B4', 1.5], ['C5', 2], ['G4', 3], ['C5', 4], ['Eb5', 4.5], ['F5', 5], ['F#5', 5.5], ['G5', 6], ['G4', 7], ['Ab5', 8], ['G5', 8.5], ['F5', 9], ['D5', 9.5], ['Eb5', 10]];
  for (const [n, b] of tip) band.add(S.bar(hz(n)), b * 0.5, 0.42, 0.25).add(S.pluck(hz(n) / 2, 0.4, { mute: 1, bright: 0.5 }), b * 0.5, 0.5, -0.3);
  for (let b = 0; b < 10; b++) (b % 2 ? band.add(S.pluck(hz('Eb4'), 0.3, { mute: 1 }), b * 0.5, 0.34, 0.4).add(S.pluck(hz('G4'), 0.3, { mute: 1 }), b * 0.5, 0.34, 0.4) : low.add(S.brass(hz(b % 4 ? 'G1' : 'C2'), 0.28, { cut: 620 }), b * 0.5, 0.85));
  fx.add(S.boom(1.1, 48), 0, 0.5).add(S.thud(64, 0.3), 1.8, 0.7).add(S.thud(64, 0.3), 3.7, 0.7);
  for (let i = 0; i < 3; i++) fx.add(S.pop(480 + i * 120), 2.37 + i * 0.14, 0.4, -0.3);
  fx.add(S.ref(0.7), RUN - 0.42, 0.62, 0.15);
  stands.add(S.crowd(RUN + 1.4, 0.15, { atk: 0.6, rel: 0.4 }), 0, 0.35);

  // the run-up: everybody stands up, then nothing but a heart
  for (let i = 0; i < 9; i++) fx.add(S.thud(88, 0.12), RUN + 0.06 + i * 0.13, 0.32, i % 2 ? 0.25 : -0.25);
  low.add(S.drum(65, 1.3), RUN, 0.9);
  for (let t = RUN; t < RUN + 1.25; t += 0.125) low.add(S.drum(98, 0.3), t, 0.2 + (t - RUN) * 0.3);
  stands.add(S.crowd(1.6, 0.55, { atk: 0.9, rel: 0.3 }), RUN, 0.5);
  fx.add(S.whoosh(0.9, { top: 1200, peak: 0.7 }), HIT - 0.85, 0.7);
  for (const t of [0.52, 0.26]) low.add(S.kick(40, 0.5, 0.05), HIT - t, 0.95);
  band.add(S.strings(hz('C5'), HIT - RUN - 1.2, { atk: 0.3, rel: 0.05, cut: 2600 }), RUN + 1.2, 0.18);

  // the foot, the stone, eighty thousand people
  fx.add(S.thud(74, 0.35), HIT, 1.2).add(S.clack(1350, 0.12), HIT, 1).add(S.boom(1.8, 42), HIT + 0.01, 1.05);
  stands.add(S.crowd(CHASE - HIT + 1.6, 1, { atk: 0.12, rel: 1.4 }), HIT + 0.08, 1);
  for (const [n, p] of [['C4', -0.4], ['E4', 0], ['G4', 0.4], ['C5', 0.2]]) band.add(S.brass(hz(n), 1.5, { cut: 2600, atk: 0.04, rel: 0.4 }), HIT + 0.05, 0.42, p);
  low.add(S.brass(hz('C2'), 1.6, { cut: 700, rel: 0.4 }), HIT + 0.02, 0.8);

  // the chase: a gallop
  const g = 60 / 168;
  const jig = ['C6', 'B5', 'C6', 'G5', 'E5', 'G5', 'C6', 'E6', 'D6', 'C#6', 'D6', 'A5', 'F5', 'A5', 'D6', 'F6'];
  for (let i = 0; CHASE + i * (g / 2) < VAR - 0.05; i++) {
    const t = CHASE + i * (g / 2);
    band.add(S.bar(hz(jig[i % 16]), 0.2), t, 0.34, 0.3);
    if (i % 2 === 0) low.add(S.brass(hz(['C2', 'G1', 'C2', 'G1', 'D2', 'A1', 'D2', 'A1'][(i / 2) % 8]), 0.17, { cut: 760 }), t, 0.85);
    else {
      band.add(S.pluck(hz('E4'), 0.18, { mute: 1 }), t, 0.4, -0.3).add(S.pluck(hz('G4'), 0.18, { mute: 1 }), t, 0.4, -0.3);
      low.add(S.snare(0.09, 230), t, 0.2);
    }
    if (i % 3 === 0) fx.add(S.clack(1100 + (i % 5) * 170, 0.05), t + 0.03, 0.3, i % 2 ? 0.4 : -0.4);
  }
  stands.add(S.crowd(VAR - CHASE, 0.7, { atk: 0.3, rel: 0.02 }), CHASE, 0.5);

  // the needle comes off
  fx.add(S.scratch(0.42), VAR - 0.04, 0.95);
  for (const t of [0.42, 0.72, 1.02, 1.32, 1.62]) fx.add(S.tick(1500), VAR + t, 0.5);
  fx.add(S.crickets(2.2), VAR + 0.5, 0.12);
  fx.add(S.brass(hz('F#2'), 0.62, { cut: 1500, rel: 0.05 }), VAR + 1.95, 0.8).add(S.brass(hz('G2'), 0.62, { cut: 1500, rel: 0.05 }), VAR + 1.95, 0.7);

  // he does not care
  stands.add(S.crowd(WIDE - HYPE + 0.5, 1, { atk: 0.05, rel: 0.5 }), HYPE, 0.9);
  const fan = [['G4', 0], ['G4', 0.25], ['G4', 0.5], ['C5', 0.75], ['E5', 1.25], ['C5', 1.5], ['G5', 1.75]];
  for (const [n, at] of fan) for (const [m, p] of [[1, -0.2], [0.75, 0.3], [0.5, 0]]) band.add(S.brass(hz(n) * m, at === 1.75 ? 0.5 : 0.22, { cut: 2700 }), HYPE + at, 0.34, p);
  for (let i = 0; i < 5; i++) low.add(S.kick(48, 0.3, 0.4), HYPE + i * 0.5, 0.8).add(S.clap(), HYPE + 0.25 + i * 0.5, 0.35);

  // and then the distance: wah, wah, wah
  [['G3', 0.3], ['F#3', 0.72], ['F3', 1.14]].forEach(([n, at]) => band.add(S.brass(hz(n), 0.38, { cut: 1100, atk: 0.05 }), WIDE + at, 0.6));
  const sad = S.brass(hz('E3'), 1.5, { cut: 1000, atk: 0.06, rel: 0.6 });
  band.add(sad.map((v, i) => v * (0.65 + 0.35 * Math.sin((i / S.SR) * 34))), WIDE + 1.56, 0.65);
  fx.add(S.whoosh(0.6, { top: 1300 }), WIDE - 0.2, 0.5).add(S.wind(LENGTH - WIDE, 380), WIDE, 0.2);
  for (const [n, at] of [['C5', 0], ['E5', 0.12], ['G5', 0.24], ['C6', 0.36], ['G5', 1], ['C6', 1.12]]) band.add(S.bar(hz(n), 0.6), END + 0.35 + at, 0.5, 0.1);
  low.add(S.brass(hz('C2'), 0.3, { cut: 620 }), END + 0.35, 0.8).add(S.brass(hz('C2'), 0.3, { cut: 620 }), END + 1.47, 0.8);

  const master = new Track(LENGTH);
  stands.hall(0.25, 0.86).at(-21).into(master);
  band.hall(0.14, 0.8).at(-17.5).into(master);
  low.at(-18.5).into(master);
  fx.hall(0.12, 0.8).at(-17.5).into(master);
  master.each((t) => Math.min(1, (LENGTH - t) / 0.5));
  return master.wav();
}

function vibes({ LENGTH, BEAT: b, END, CUTS }) {
  const keys = new Track(LENGTH);
  const low = new Track(LENGTH);
  const drums = new Track(LENGTH);
  const air = new Track(LENGTH);
  const bar = b * 4;
  // F major ninths, one to a bar, the hands never quite together
  const chords = [['F2', 'A3', 'C4', 'E4', 'G4'], ['E2', 'G3', 'B3', 'D4', 'E4'], ['D2', 'F3', 'A3', 'C4', 'E4'], ['Bb1', 'F3', 'A3', 'D4', 'F4'], ['A1', 'G3', 'C4', 'E4', 'G4'], ['D2', 'F3', 'A3', 'C4', 'F4'], ['G1', 'F3', 'Bb3', 'D4', 'A4'], ['C2', 'E3', 'Bb3', 'D4', 'G4'], ['F1', 'A3', 'C4', 'E4', 'A4']];
  chords.forEach((c, i) => {
    const t = i * bar;
    if (t > LENGTH - 0.5) return;
    const last = i === chords.length - 1;
    c.slice(1).forEach((n, j) => {
      keys.add(S.rhodes(hz(n), last ? 3 : bar * 0.92, 0.5), t + 0.02 + j * 0.021, 0.3, -0.3 + j * 0.2);
      if (!last) keys.add(S.rhodes(hz(n), bar * 0.42, 0.32), t + b * 2.62 + j * 0.013, 0.17, 0.3 - j * 0.2);
    });
    low.add(S.sub(hz(c[0]), b * 1.7, { rel: 0.3, warm: 0.5 }), t, 0.6);
    if (!last) low.add(S.sub(hz(c[0]), b * 0.8, { rel: 0.2, warm: 0.5 }), t + b * 2.62, 0.42);
  });
  // a tune with more rests than notes
  [['C5', 4.62], ['E5', 5], ['G5', 6], ['E5', 7.62], ['D5', 9], ['C5', 9.62], ['A4', 10], ['C5', 14], ['D5', 14.62], ['F5', 15], ['E5', 17], ['G5', 17.62], ['C6', 18], ['A5', 21], ['G5', 21.62], ['F5', 22], ['D5', 24], ['F5', 24.62], ['A5', 25], ['G5', 27], ['E5', 29], ['D5', 29.62], ['C5', 30], ['E5', 32], ['A5', 32.62]].forEach(([n, at]) => {
    if (at * b < LENGTH - 0.6) keys.add(S.rhodes(hz(n), 1.9, 0.62), at * b + 0.012, 0.3, 0.12).add(S.bell(hz(n), 1.6), at * b, 0.045, -0.3);
  });
  const stop = END - 0.1;
  for (let i = 4; i * b < stop; i++) {
    const t = i * b;
    if (i % 4 === 0 || i % 4 === 2) drums.add(S.kick(50, 0.32, 0.12), t + (i % 4 === 2 ? b * 0.62 : 0), i % 4 ? 0.55 : 0.8);
    if (i % 4 === 1 || i % 4 === 3) drums.add(S.brush(0.22), t + 0.018, 0.5, 0.1).add(S.snare(0.16, 170), t + 0.018, 0.12);
    drums.add(S.hat(0.05, 7000), t, 0.13, 0.35).add(S.hat(0.04, 7400), t + b * 0.62, 0.09, 0.35);
    if (i % 2) drums.add(S.shaker(0.1), t + b * 0.62, 0.09, -0.4);
  }
  // the evening itself
  const [, , pond, , dusk] = CUTS.map((c) => c.at);
  air.add(S.vinyl(LENGTH), 0, 0.2).add(S.wind(LENGTH, 360), 0, 0.2);
  [[0.4, 3300, -0.5], [0.9, 3550, -0.45], [2.7, 2900, 0.6], [3.2, 3050, 0.6], [5.5, 3400, -0.2], [6.9, 3000, 0.5], [8.3, 3500, -0.6], [10.6, 2800, 0.4], [13.2, 3100, -0.4]].forEach(([t, f, p]) => air.add(S.chirp(f), t, 0.16, p));
  const wet = S.water(dusk - pond + 2.4);
  air.add(wet.map((v, i) => v * Math.min(1, i / S.SR / 1.6, (wet.length - i) / S.SR / 1.8)), pond - 0.6, 0.5, -0.1);
  const night = S.crickets(LENGTH - dusk + 1.4);
  air.add(night.map((v, i) => v * Math.min(1, i / S.SR / 3)), dusk - 1.4, 0.13, 0.35);
  keys.filter('low', 4200);

  const master = new Track(LENGTH);
  keys.echo(b * 0.75, 0.25, 0.14).hall(0.2, 0.85).at(-16).into(master);
  low.at(-20).into(master);
  drums.hall(0.08, 0.7).at(-23).into(master);
  air.hall(0.12, 0.85).at(-29).into(master);
  master.each((t) => Math.min(1, t / 0.5) * Math.min(1, (LENGTH - t) / 1.6));
  return master.wav();
}

/** a slide whistle, all the way down */
function slide(len) {
  const b = new Float32Array(Math.round(len * S.SR));
  let p = 0;
  for (let i = 0; i < b.length; i++) {
    const u = i / b.length;
    p += (1320 * (1 - u) ** 1.35 + 260 + 14 * Math.sin((i / S.SR) * 34)) / S.SR;
    b[i] = Math.sin(p * Math.PI * 2) * Math.min(1, u * 30, (1 - u) * 12) * 0.8;
  }
  return b;
}

function dodge({ LENGTH, BEAT: b, SIR, EYES, STARE, LOOKS, CHALK, DODGES, HIT, FALL, LAND, END }) {
  const tune = new Track(LENGTH);
  const twang = new Track(LENGTH);
  const low = new Track(LENGTH);
  const fx = new Track(LENGTH);
  const D = { trem: 0.55, bright: 0.85 };

  // the hour strikes; somebody whistles
  fx.add(S.bell(hz('D3'), 4), 0, 0.7).add(S.boom(1.6, 40), 0, 0.6).add(S.wind(CHALK + 1, 420), 0, 0.34);
  [['A4', 0.5, 0.45], ['D5', 1, 0.9], ['C5', 2, 0.42], ['D5', 2.5, 0.42], ['F5', 3, 1.25], ['E5', 4.5, 0.42], ['C5', 5, 0.42], ['A4', 5.5, 1.5], ['G4', 7.5, 0.4], ['A4', 8, 1.7]].forEach(([n, at, len], i, all) =>
    tune.add(S.whistle(hz(n), len * b + 0.06, { from: i ? hz(all[i - 1][0]) : 0 }), at * b, 0.5, 0.05));
  const pick = ['D2', 'A2', 'D3', 'F3', 'A3', 'F3', 'D3', 'A2'];
  for (let i = 0; i < 14; i++) twang.add(S.pluck(hz(pick[i % 8]), 1.1, D), i * b * 0.5, i % 4 ? 0.5 : 0.8, i % 2 ? 0.35 : -0.35);
  twang.add(S.pluck(hz('Bb1'), 1.8, D), SIR, 0.9).add(S.pluck(hz('F2'), 1.8, D), SIR + 0.02, 0.7).add(S.pluck(hz('Bb2'), 1.8, D), SIR + 0.04, 0.6);
  low.add(S.drum(73, 0.9), SIR, 1).add(S.drum(73, 0.9), SIR + b * 0.5, 0.6);
  // silence, something rolls by
  fx.add(S.crickets(STARE - EYES + 0.3), EYES, 0.2, 0.3);
  for (let i = 0; i < 6; i++) fx.add(S.shaker(0.13), EYES + 0.1 + i * 0.19, 0.42 - Math.abs(i - 3) * 0.06, -0.8 + i * 0.32);
  // glare, stare: a string crawling up, a crack at every cut
  LOOKS.slice(0, -1).forEach((t, i) => {
    low.add(S.drum(i % 2 ? 65 : 87, 1), t, 0.7 + i * 0.05);
    fx.add(S.clap(0.16), t, 0.42 + i * 0.05, i % 2 ? 0.4 : -0.4).add(S.clack(2600, 0.05), t, 0.4);
    twang.add(S.pluck(hz(i % 2 ? 'F4' : 'D3'), 1.2, { ...D, bright: 1 }), t, 0.75, i % 2 ? 0.4 : -0.4);
  });
  tune.add(S.strings(hz('D5'), CHALK - STARE, { atk: 1.6, rel: 0.02, cut: 900, open: 5200, wide: 0.012 }), STARE, 0.32, -0.3).add(S.strings(hz('Eb5'), CHALK - STARE, { atk: 2.4, rel: 0.02, cut: 900, open: 5200, wide: 0.012 }), STARE, 0.26, 0.3);
  fx.add(S.riser(1.6, { from: 500, to: 6500 }), CHALK - 1.6, 0.5);

  // the chalk: time stands still, a heart goes on
  fx.add(S.boom(3.2, 34), CHALK, 1.2).add(S.whoosh(1.2, { top: 1700, peak: 0.25 }), CHALK, 0.9);
  low.add(S.strings(hz('D1') * 2, DODGES[0] - CHALK, { atk: 0.3, rel: 0.2, cut: 300 }), CHALK, 0.8);
  for (let t = CHALK + 0.6; t < DODGES[0] - 0.4; t += 1.05) low.add(S.kick(40, 0.5, 0.04), t, 0.85).add(S.kick(38, 0.5, 0.04), t + 0.26, 0.55);
  for (let i = 0; i < 24; i++) fx.add(S.whoosh(0.34, { top: 900 }), CHALK + 0.3 + i * 0.19, 0.22 + i * 0.011, i % 2 ? 0.7 : -0.7);
  [['D5', 0.9, 1.4], ['F5', 2.35, 0.55], ['A5', 2.9, 1.7]].forEach(([n, at, len], i) => tune.add(S.whistle(hz(n), len, { from: i ? hz('D5') : 0, vib: 0.018 }), CHALK + at, 0.4));
  fx.add(S.whoosh(0.4, { top: 5200, peak: 0.6 }), DODGES[0] - 0.36, 1.2, 0.6);

  // at the gallop
  const horse = [1, 0, 0.55, 0.7];
  const end = HIT;
  for (let i = 0; DODGES[0] + (i * b) / 4 < end - 0.02; i++) {
    const t = DODGES[0] + (i * b) / 4;
    const v = horse[i % 4];
    if (v) low.add(S.drum(i % 8 === 0 ? 73 : 98, 0.3), t, v * 0.8).add(S.ki(), t, v * 0.34, 0.3);
    if (i % 4 === 2) low.add(S.snare(0.13, 200), t, 0.3);
    if (i % 2 === 0) twang.add(S.pluck(hz(['D3', 'D3', 'F3', 'D3', 'Bb2', 'Bb2', 'C3', 'C3'][(i / 2) % 8]), 0.3, { bright: 0.9, mute: 0.4 }), t, 0.6, i % 4 ? 0.4 : -0.4);
  }
  [['A4', 0, 0.45], ['D5', 0.5, 0.9], ['A4', 1.5, 0.22], ['D5', 1.75, 0.22], ['E5', 2, 0.45], ['F5', 2.5, 0.45], ['G5', 3, 0.9], ['F5', 4, 0.45], ['D5', 4.5, 0.9], ['C5', 5.5, 0.45], ['D5', 6, 0.45], ['F5', 6.5, 0.45], ['A5', 7, 1.6], ['G5', 8.5, 0.45]].forEach(([n, at, len]) => {
    for (const [m, p, v] of [[1, -0.25, 0.36], [0.5, 0.3, 0.22]]) tune.add(S.brass(hz(n) * m, len * b, { cut: 3400, atk: 0.02 }), DODGES[0] + at * b, v, p);
  });
  for (const t of DODGES) fx.add(S.whoosh(0.4, { top: 3800 }), t - 0.18, 0.9, t === DODGES[1] ? 0.6 : -0.6).add(S.splat(0.3), t + 0.32, 0.4, 0.5).add(S.thud(86, 0.24), t + 2 * b * 0.75, 1).add(S.clap(0.2), t + 2 * b * 0.75, 0.6);

  // and this one
  fx.add(S.boom(1.4, 40), HIT, 0.7).add(S.wind(LENGTH - HIT, 400), HIT, 0.24);
  tune.add(S.whistle(hz('A5'), FALL - HIT - 0.1, { vib: 0.022, atk: 0.2 }), HIT + 0.06, 0.34);
  for (const t of [0.35, 0.95, 1.4]) low.add(S.kick(40, 0.5, 0.04), HIT + t, 0.8);
  fx.add(S.splat(0.6), FALL, 1.5).add(S.clap(0.2), FALL, 0.8).add(S.boom(1.4, 46), FALL + 0.02, 0.7);
  // the bench goes over (slowly: the picture does)
  tune.add(slide(LAND - FALL - 0.25), FALL + 0.2, 0.34);
  [[0, 60, 1.3], [0.1, 90, 0.8], [0.2, 72, 0.6]].forEach(([t, f, v]) => fx.add(S.thud(f, 0.4), LAND + t, v).add(S.clack(700 + f * 3, 0.14), LAND + t, v * 0.7, 0.3));
  fx.add(S.thud(84, 0.24), LAND + 0.3, 1.1).add(S.clap(0.2), LAND + 0.3, 0.6).add(S.crickets(LENGTH - LAND - 0.7), LAND + 0.7, 0.16, 0.4);
  // and rides off
  [['D3', 0], ['A3', 0.15], ['D4', 0.3], ['F4', 0.45], ['A4', 0.6]].forEach(([n, at], i) => twang.add(S.pluck(hz(n), 2, D), END + 0.15 + at, 0.8, i % 2 ? 0.4 : -0.4));
  [['A4', 0, 0.28], ['D5', 0.3, 0.55], ['F5', 0.9, 0.28], ['D5', 1.2, 1.1]].forEach(([n, at, len]) => tune.add(S.whistle(hz(n), len), END + 0.75 + at, 0.45));

  const master = new Track(LENGTH);
  tune.hall(0.34, 0.88).at(-18.5).into(master);
  twang.echo(b * 0.5, 0.3, 0.22).hall(0.24, 0.86).at(-18.5).into(master);
  low.hall(0.12, 0.8).at(-17.5).into(master);
  fx.hall(0.16, 0.84).at(-18.5).into(master);
  master.each((t) => (t < CHALK ? 0.85 : t < DODGES[0] ? 0.8 : t < HIT ? 1.5 : 1.1) * Math.min(1, (LENGTH - t) / 0.5));
  return master.wav();
}

function cinematic({ LENGTH, BEAT: b, FPV, MAIN, TOP, RIDE, DOG, LAPSE, NIGHT, END }) {
  const drums = new Track(LENGTH);
  const str = new Track(LENGTH);
  const pads = new Track(LENGTH);
  const fx = new Track(LENGTH);
  const bar = b * 4;
  // D minor to F: one chord a bar
  const chords = [['D2', 'D3', 'A3', 'F4'], ['D2', 'D3', 'A3', 'E4'], ['D2', 'D3', 'A3', 'F4'], ['Bb1', 'D3', 'Bb3', 'F4'], ['F1', 'C3', 'A3', 'F4'], ['C2', 'E3', 'G3', 'E4'], ['D2', 'D3', 'A3', 'F4'], ['Bb1', 'D3', 'Bb3', 'F4'], ['F1', 'C3', 'A3', 'A4'], ['C2', 'E3', 'C4', 'G4'], ['Bb1', 'F3', 'D4', 'A4'], ['F1', 'C3', 'A3', 'C5']];
  const at = (t) => chords[Math.min(chords.length - 1, Math.floor(t / bar + 1e-6))];

  // sunrise: a long low note, a flute, birds
  fx.add(S.boom(3.4, 34), 0.05, 0.9).add(S.wind(FPV + 1, 420), 0, 0.4);
  [[0.8, 3300, -0.5], [1.5, 3500, -0.5], [2.6, 2900, 0.6], [3.4, 3100, 0.6]].forEach(([t, f, p]) => fx.add(S.chirp(f), t, 0.16, p));
  [['A4', 0.6, 1.1], ['D5', 1.8, 0.55], ['E5', 2.4, 0.55], ['F5', 3.0, 1.0], ['E5', 4.1, 0.6]].forEach(([n, t, len], i, all) => str.add(S.whistle(hz(n), len + 0.1, { from: i ? hz(all[i - 1][0]) : 0, air: 0.35, vib: 0.008, atk: 0.09 }), t, 0.42, 0.15));
  fx.add(S.riser(1.7, { from: 240, to: 7000, tone: 73.4 }), FPV - 1.7, 0.6);

  for (let i = 0; i * bar < LENGTH; i++) {
    const t = i * bar;
    const c = chords[Math.min(i, chords.length - 1)];
    const full = t >= FPV - 0.01;
    const len = Math.min(bar + 0.4, LENGTH - t);
    c.forEach((n, j) => pads.add(S.strings(hz(n), len, { atk: i ? 0.12 : 1.6, rel: 0.4, cut: full ? 1700 : 480, open: full ? 500 : 700 }), t, j ? 0.24 : 0.4, [-0.1, -0.5, 0.5, 0.15][j]));
    if (t >= MAIN - 0.01) pads.add(S.choir(hz(c[2]), len, { atk: 0.25, rel: 0.5 }), t, 0.2, -0.3).add(S.choir(hz(c[3]), len, { atk: 0.25, rel: 0.5 }), t, 0.18, 0.3);
    if (full) pads.add(S.brass(hz(c[0]), Math.min(bar * 0.9, len), { cut: 700, atk: 0.05, rel: 0.4, growl: 0.5 }), t, 0.3);
  }
  // the engine of it: eighths, and the hands of a mridangam in sixteenths
  const steps = [1, 2, 3, 2, 1, 3, 2, 3];
  for (let i = 0; FPV + (i * b) / 2 < END; i++) {
    const t = FPV + (i * b) / 2;
    const n = at(t)[steps[i % 8]];
    str.add(S.stab(hz(n) * 2, 0.2, 2600), t, 0.26, i % 2 ? 0.4 : -0.4);
  }
  const hands = ['D', '', 't', 'k', 'D', 't', '', 't', 'D', 'k', 't', 't', 'D', 't', 'k', 't'];
  for (let i = 0; FPV + (i * b) / 4 < NIGHT + 1.2; i++) {
    const t = FPV + (i * b) / 4 + (i % 2 ? 0.008 : 0);
    const s = hands[i % 16];
    const calm = t > DOG && t < LAPSE ? 0.55 : 1;
    if (s === 'D') drums.add(once('D', () => S.drum(82, 0.5, { bend: 1.1 })), t, 0.62 * calm, -0.25);
    if (s === 't') drums.add(once('t', () => S.ta(hz('D5'))), t, 0.3 * calm, 0.3);
    if (s === 'k') drums.add(S.ki(), t, 0.34 * calm, 0.3);
  }
  // a great drum on every bar, two before each cut, and a hit on it
  for (let t = FPV; t < END; t += b * 2) drums.add(once('big', () => S.drum(52, 1.2, { skin: 0.5 })), t, 0.95).add(S.kick(44, 0.4, 0.3), t, 0.6);
  for (const t of [FPV, MAIN, TOP, RIDE, DOG, LAPSE]) {
    drums.add(S.drum(60, 0.5), t - b / 2, 0.6).add(S.drum(66, 0.5), t - b / 4, 0.7);
    fx.add(S.boom(2, 38), t, 0.8);
  }
  // what is in the picture
  fx.add(S.whoosh(1.1, { top: 3000 }), FPV + 0.5, 0.8, -0.7).add(S.whoosh(1, { top: 3600 }), FPV + 1.7, 0.8, 0.7).add(S.whoosh(0.9, { top: 2600 }), FPV + 2.8, 0.7, -0.4);
  fx.add(S.whoosh(0.5), RIDE - 0.25, 0.7, 0.5).add(S.engine(DOG - RIDE, { f0: 70, f1: 104 }), RIDE, 0.28).add(S.horn(0.16), RIDE + 1.5, 0.3, 0.5).add(S.horn(0.24), RIDE + 1.74, 0.3, 0.5);
  fx.add(S.riser(1.4, { from: 300, to: 6000 }), LAPSE - 1.4, 0.4).add(S.sparkle(2.4), LAPSE + 0.8, 0.25, 0.4);
  [['F5', 0], ['A5', 1], ['C6', 2], ['A5', 3], ['G5', 4], ['F5', 5]].forEach(([n, i]) => str.add(S.bell(hz(n), 1.8), LAPSE + i * b, 0.34, i % 2 ? 0.4 : -0.4));
  fx.add(S.crickets(LENGTH - NIGHT), NIGHT, 0.14, 0.4).add(S.boom(3, 34), NIGHT, 0.9);
  ['F5', 'C6', 'A5', 'F6'].forEach((n, i) => str.add(S.bell(hz(n), 2.6), END + 0.2 + i * 0.3, 0.32, i % 2 ? 0.4 : -0.4));

  const master = new Track(LENGTH);
  pads.hall(0.3, 0.88).at(-18.5).into(master);
  str.echo(b * 0.75, 0.25, 0.14).hall(0.24, 0.87).at(-19.5).into(master);
  drums.hall(0.2, 0.86).at(-16.5).into(master);
  fx.hall(0.2, 0.87).at(-20).into(master);
  const swell = (t, a, z) => Math.max(0, Math.min(1, (t - a) / (z - a)));
  master.each((t) => (0.72 + 0.5 * swell(t, FPV - 0.05, FPV) - 0.3 * swell(t, DOG - 0.1, DOG) + 0.42 * swell(t, LAPSE - 1.4, LAPSE)) * Math.min(1, (LENGTH - t) / 1.2));
  return master.wav();
}

const SCORES = { newyear, stone, vibes, dodge, cinematic };
export function render(id, film) {
  if (!SCORES[id]) throw new Error(`no score for ${id}`);
  cache.clear();
  return SCORES[id](film);
}
