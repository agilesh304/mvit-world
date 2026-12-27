/**
 * REEL 4, BACK BENCH DODGE: a western. One lecturer, one back bencher, one piece of chalk; period 5 is the hour of the duel. 100 BPM (a beat
 * is 0.6 s). `IMPACT`: the second of `dg-matrix` in which the chalk gets there; `OUT`: the second of `dg-hit` in which it does get him.
 */
const B = 0.6;
export const BEAT = B;
export const IMPACT = 4.97;
export const OUT = 2.31;
export const SIR = 4 * B;
export const EYES = SIR + 3 * B;
export const STARE = EYES + 2 * B;
/** glare, stare, glare... shorter every time */
export const LOOKS = [1, 1, 0.75, 0.75, 0.5, 0.5, 0.25, 0.25].reduce((a, n) => [...a, a.at(-1) + n * B], [STARE]);
export const CHALK = LOOKS.at(-1);
export const DODGES = [0, 3, 6].map((n) => CHALK + 8 * B + n * B);
export const HIT = DODGES[2] + 3 * B;
export const FALL = HIT + 1.9;
/** the bench on the floor */
export const LAND = FALL + 1.75;
export const END = LAND + 1.75;
export const LENGTH = END + 2.8;
export const takes = ['dg-over', 'dg-sir', 'dg-eyes', 'dg-glare', 'dg-stare', 'dg-matrix', 'dg-side', 'dg-fast', 'dg-back', 'dg-hit'];

const DUST = { filter: 'sepia(0.38) contrast(1.16) saturate(1.24) brightness(1.03)', glow: 0.16 };
export const CUTS = [
  { take: 'dg-over', at: 0, len: SIR, zoom: [1, 1.05] },
  { take: 'dg-sir', at: SIR, len: EYES - SIR, join: 'punch' },
  { take: 'dg-eyes', at: EYES, len: STARE - EYES },
  ...LOOKS.slice(0, -1).map((at, i) => ({ take: i % 2 ? 'dg-stare' : 'dg-glare', at, len: LOOKS[i + 1] - at, from: 0.1 + Math.floor(i / 2) * 0.3, zoom: [1 + i * 0.04, 1.04 + i * 0.045], y: i % 2 ? 0 : -250 })),
  { take: 'dg-matrix', at: CHALK, len: DODGES[0] - CHALK, from: IMPACT + 0.12 - (DODGES[0] - CHALK), join: 'punch' },
  { take: 'dg-side', at: DODGES[0], len: 3 * B, from: 0.6, join: 'whip', shake: 5 },
  { take: 'dg-fast', at: DODGES[1], len: 3 * B, from: 0.6, join: 'whip', way: -1, shake: 5 },
  { take: 'dg-back', at: DODGES[2], len: 3 * B, from: 0, join: 'whip', shake: 5 },
  // it slows as it finds him, then the bench goes
  { take: 'dg-hit', at: HIT, len: LENGTH - HIT, map: (u) => OUT - 1.9 + (u < 2.3 ? u : 2.3 + (u - 2.3) * 1.9), join: 'punch', shake: (u) => (u > 1.9 ? 30 * Math.exp(-(u - 1.9) * 4) : 0) },
];

const PAPER = '#f6e6c2';
const RUST = '#ff9d3c';
const poster = (px) => `400 ${px}px Playbill, Rockwell, Georgia, serif`;

export function draw(k, t) {
  const { g, W, H, F, out, span, spring, smooth, noise } = k;
  k.cuts(CUTS, t, DUST);
  k.vignette(0.55, { top: 0.3, foot: t < END ? 0.42 : 0 });
  if (t < CHALK) k.wash('#c98a3a', 0.06);

  // the eyes: the screen narrows to a slit
  const slit = smooth(span(t, STARE - 0.35, STARE)) * (1 - out(span(t, CHALK, CHALK + 0.18)));
  if (slit > 0) {
    const top = 620 * slit;
    k.panel(0, 0, W, top, { fill: '#060403' });
    k.panel(0, H - (H - 1190) * slit, W, (H - 1190) * slit, { fill: '#060403' });
  }

  // the poster
  if (t < SIR) {
    const e = 0.7 + 0.3 * spring(span(t, 0.12, 0.6));
    k.text('PERIOD 5', W / 2, 560, { font: poster(330), fill: PAPER, scale: e, alpha: out(span(t, 0.12, 0.3)), track: 6, shadow: 0.7 });
    const u = out(span(t, 0.75, 1.05));
    g.save();
    g.globalAlpha = u;
    g.fillStyle = RUST;
    for (const side of [-1, 1]) g.fillRect(W / 2 + side * 330 - 70, 634, 140, 6);
    g.restore();
    k.text('right after lunch', W / 2, 655, { font: F.serif(58), fill: PAPER, alpha: u, shadow: 0.7 });
  }
  k.words(t, ['“Who is *talking*', 'at the back?”'], { at: SIR + 0.12, until: EYES - 0.02, y: 1330, size: 170, gap: 0.92, font: poster(190), fill: PAPER, accent: RUST, every: 0.075, track: 3, stroke: 16 });
  // silence. something rolls by
  if (t >= EYES && t < STARE) weed(k, t - EYES, STARE - EYES);

  k.words(t, ['Chalk arrives in', '*0.4 seconds*.'], { at: CHALK + 0.3, until: CHALK + 2.5, y: 470, size: 170, gap: 0.95, font: poster(180), fill: PAPER, accent: RUST, every: 0.09, track: 3 });
  k.words(t, ['He has been here', 'for *3 years*.'], { at: CHALK + 2.65, until: DODGES[0] - 0.02, y: 470, size: 170, gap: 0.95, font: poster(180), fill: PAPER, accent: RUST, every: 0.09, track: 3 });

  ['HOMEWORK?', 'VIVA?', 'ASSIGNMENT?'].forEach((w, i) => {
    const a = DODGES[i];
    const b = a + 3 * B;
    if (t < a || t >= b) return;
    k.text(w, W / 2, 1330, { font: poster(230), fill: PAPER, track: 4, stroke: 18, scale: 0.8 + 0.2 * spring(span(t, a, a + 0.35)), alpha: out(span(t, a, a + 0.12)), shadow: 0.7 });
    stamp(k, t - a - 2 * B * 0.75, 'DODGED');
  });

  k.words(t, ['And this one?'], { at: HIT + 0.15, until: FALL, y: 470, size: 180, font: poster(210), fill: PAPER, every: 0.12, track: 3, stroke: 18 });
  if (t >= FALL) k.wash('#fff', 0.42 * Math.exp(-(t - FALL) * 10));
  if (t >= LAND + 0.3 && t < END + 0.25) stamp(k, t - LAND - 0.3, 'NOT DODGED', 1 - span(t, END, END + 0.25), 760);

  // an old print: dust, a hair, a flicker
  if (t < END + 0.4) {
    const n = Math.floor(t * 15);
    g.save();
    g.globalAlpha = 0.34;
    g.strokeStyle = 'rgba(255,240,205,.55)';
    g.fillStyle = 'rgba(20,12,6,.7)';
    if (noise(n) > 0.55) {
      const x = noise(n + 9) * W;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 6 * (noise(n + 4) - 0.5), H);
      g.stroke();
    }
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.arc(noise(n * 7 + i) * W, noise(n * 11 + i * 3) * H, 1.5 + noise(n + i * 17) * 4, 0, 7);
      g.fill();
    }
    g.restore();
    k.wash('#000', 0.05 * noise(n + 31));
  }
  k.grain(t, 0.16);
  k.end(t, END + 0.1, { kicker: 'Last Bench Dodge: how long can *you* last?', line: 'Play it on your phone. Free, no download.' });
}

function stamp(k, u, word, alpha = 1, y = 1520) {
  if (u < 0) return;
  const { g, W, out } = k;
  const s = 1 + 0.9 * (1 - out(u / 0.13, 2));
  g.save();
  g.globalAlpha = alpha * out(u / 0.08);
  g.translate(W / 2, y);
  g.rotate(-0.09);
  g.scale(s, s);
  const w = k.wide(word, poster(190), 6) + 90;
  g.strokeStyle = '#d8351f';
  g.fillStyle = 'rgba(246,230,194,.94)';
  g.lineWidth = 11;
  g.beginPath();
  g.roundRect(-w / 2, -128, w, 176, 12);
  g.fill();
  g.stroke();
  g.restore();
  k.text(word, W / 2, y, { font: poster(190), fill: '#d8351f', track: 6, rot: -0.09, scale: s, alpha: alpha * out(u / 0.08), shadow: 0 });
}

/** a tumbleweed, in a classroom */
function weed(k, u, len) {
  const { g, W, noise } = k;
  const p = u / len;
  // his desk
  const l = g.createLinearGradient(0, 1500, 0, 1920);
  l.addColorStop(0, '#a9713b');
  l.addColorStop(0.06, '#7d4f27');
  l.addColorStop(1, '#3a210f');
  g.fillStyle = l;
  g.fillRect(0, 1500, W, 420);
  const x = -150 + p * (W + 330);
  const hop = Math.abs(Math.sin(p * Math.PI * 3.2));
  const y = 1420 - hop * 105;
  g.save();
  g.globalAlpha = 0.28;
  g.fillStyle = '#1b0f06';
  g.beginPath();
  g.ellipse(x, 1535, 105 - hop * 30, 15 - hop * 5, 0, 0, 7);
  g.fill();
  g.globalAlpha = 1;
  g.translate(x, y);
  g.rotate(p * 15);
  for (let i = 0; i < 46; i++) {
    const a = noise(i) * 7;
    const r = 58 + noise(i + 90) * 54;
    g.strokeStyle = ['#8a5a2a', '#b98242', '#5f3b19', '#d6a25d'][i % 4];
    g.lineWidth = 3 + noise(i + 5) * 3;
    g.beginPath();
    g.ellipse((noise(i + 20) - 0.5) * 44, (noise(i + 40) - 0.5) * 44, r, r * (0.35 + noise(i + 60) * 0.6), a, a, a + 2.4 + noise(i + 7) * 2);
    g.stroke();
  }
  g.restore();
}
