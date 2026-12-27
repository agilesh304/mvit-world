/**
 * REEL 2, KICK THE STONE: a cup final's broadcast of a student kicking a stone home. The joke is that nobody in the box thinks it is one.
 * `KICK_AT`: the second of the take `st-kick` in which the foot meets the stone (its `found.hit`).
 */
export const KICK_AT = 1.54;
export const RUN = 5.4;
export const HIT = RUN + KICK_AT;
export const CHASE = HIT + 2.1;
export const VAR = CHASE + 3.0;
export const HYPE = VAR + 3.0;
export const WIDE = HYPE + 2.3;
export const END = WIDE + 2.4;
export const LENGTH = END + 2.7;
export const takes = ['st-stone', 'st-face', 'st-duel', 'st-kick', 'st-chase', 'st-var', 'st-hype', 'st-wide'];

const DAY = { filter: 'contrast(1.08) saturate(1.16) brightness(1.05)', glow: 0.1 };
export const CUTS = [
  { take: 'st-stone', at: 0, len: 1.8 },
  { take: 'st-face', at: 1.8, len: 1.9, join: 'punch' },
  { take: 'st-duel', at: 3.7, len: RUN - 3.7, join: 'punch' },
  { take: 'st-kick', at: RUN, len: CHASE - RUN, from: 0, shake: (u) => (u > KICK_AT ? 34 * Math.exp(-(u - KICK_AT) * 5) : 0) },
  { take: 'st-chase', at: CHASE, len: VAR - CHASE, from: 1.05, join: 'whip', shake: 7 },
  { take: 'st-var', at: VAR, len: HYPE - VAR, from: 0, speed: 0.5, zoom: [1.02, 1.12], filter: 'contrast(1.1) saturate(0.55) brightness(1.02)' },
  { take: 'st-hype', at: HYPE, len: WIDE - HYPE, from: 0.3, join: 'flash' },
  { take: 'st-wide', at: WIDE, len: LENGTH - WIDE, from: 0, join: 'whip', way: -1, speed: 0.72 },
];
/** what the box says: from, until, the line */
export const TALK = [
  [0.25, 1.75, ['This is a *stone*.']],
  [1.95, 3.6, ['This is a', '*final-year student*.']],
  [3.85, 5.3, ['He has *one plan*.']],
  [RUN + 0.05, RUN + 0.72, ['He is running...']],
  [RUN + 0.78, HIT - 0.02, ['HE IS *ACTUALLY*', 'RUNNING!']],
  [CHASE + 0.1, CHASE + 1.5, ['HE IS *CHASING* IT!']],
  [CHASE + 1.6, VAR - 0.05, ['WHY is he', '*chasing* it?!']],
  [HYPE + 0.1, WIDE - 0.05, ['He does *not* care.']],
];

const RED = '#c4122f';
const DARK = '#0e1322';

export function draw(k, t) {
  const { g, W, F, out, span, spring, smooth, clamp } = k;
  k.cuts(CUTS, t, DAY);
  k.vignette(0.3, { top: 0.35, foot: t < END ? 0.45 : 0 });

  // the score, as on any other Sunday
  const bug = out(span(t, 0.05, 0.5)) * (1 - smooth(span(t, WIDE + 0.3, WIDE + 0.6)));
  if (bug > 0) {
    const y = 286 - (1 - bug) * 60;
    const lost = t > VAR + 2.05;
    k.panel(150, y, 780, 82, { fill: DARK, slant: 0, r: 14, alpha: bug * 0.94 });
    k.panel(150, y, 146, 82, { fill: RED, r: 14, alpha: bug });
    k.text(t % 1 < 0.6 ? '● LIVE' : '   LIVE', 223, y + 54, { font: F.body(34, 700), alpha: bug, shadow: 0 });
    k.text('STUDENT', 500, y + 55, { font: F.narrow(42), align: 'right', alpha: bug, shadow: 0 });
    k.text(lost ? '0 – 1' : '0 – 0', 600, y + 57, { font: F.narrow(50), fill: '#ffd23f', alpha: bug, shadow: 0, scale: lost ? 1 + 0.5 * Math.exp(-(t - VAR - 2.05) * 6) : 1 });
    k.text('STONE', 700, y + 55, { font: F.narrow(42), align: 'left', alpha: bug, shadow: 0 });
    k.text('HOSTEL CUP FINAL', W / 2, y + 124, { font: F.body(27, 700), track: 7, alpha: bug * 0.85 });
  }

  // the student's numbers
  if (t > 2.35 && t < 3.7) {
    const u = t - 2.35;
    [['Assignments due', '14'], ['Sleep', '3 h'], ['Attendance', '74.9%']].forEach(([a, b], i) => {
      const e = out(span(u, i * 0.14, i * 0.14 + 0.28)) * (1 - span(t, 3.55, 3.7));
      const y = 1195 + i * 92;
      k.panel(130 - (1 - e) * 90, y, 600, 78, { fill: DARK, slant: 18, alpha: e * 0.92 });
      k.panel(130 - (1 - e) * 90, y, 12, 78, { fill: RED, slant: 18, alpha: e });
      k.text(a, 180 - (1 - e) * 90, y + 53, { font: F.body(38, 600), align: 'left', alpha: e, shadow: 0 });
      k.text(b, 712 - (1 - e) * 90, y + 55, { font: F.narrow(46), align: 'right', fill: '#ffd23f', alpha: e, shadow: 0 });
    });
  }

  // the kick, measured
  if (t > HIT && t < CHASE) {
    const u = t - HIT;
    k.wash('#fff', 0.5 * Math.exp(-u * 11));
    const e = out(span(u, 0.25, 0.5)) * (1 - span(t, CHASE - 0.18, CHASE));
    [['SHOT POWER', 1, '#ffd23f'], ['THINKING POWER', 0.03, '#ff5a72']].forEach(([a, v, c], i) => {
      const y = 1210 + i * 124;
      const f = v * out(span(u, 0.35 + i * 0.3, 1.0 + i * 0.3), 4);
      k.text(a, 130, y, { font: F.narrow(44), align: 'left', alpha: e });
      k.text(`${Math.round(f * 100)}%`, 880, y, { font: F.narrow(52), align: 'right', fill: c, alpha: e });
      k.panel(130, y + 20, 750, 26, { fill: 'rgba(10,14,28,.75)', r: 13, alpha: e });
      if (f > 0.004) k.panel(130, y + 20, Math.max(26, 750 * f), 26, { fill: c, r: 13, alpha: e });
    });
  }

  // the referee's screen
  if (t >= VAR && t < HYPE) {
    const u = t - VAR;
    g.save();
    g.strokeStyle = 'rgba(80,190,255,.9)';
    g.lineWidth = 5;
    g.setLineDash([18, 14]);
    const x = W / 2 + 6;
    const y = 975;
    const grow = out(span(u, 0.25, 0.7));
    g.beginPath();
    g.moveTo(x - 520 * grow, y);
    g.lineTo(x + 520 * grow, y);
    g.moveTo(x, y - 560 * grow);
    g.lineTo(x, y + 560 * grow);
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = '#ff5a72';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(x, y, 150 + 60 * (1 - out(span(u, 0.4, 0.8))), 0, Math.PI * 2 * span(u, 0.4, 0.85));
    g.stroke();
    g.restore();
    const e = out(span(u, 0.02, 0.25));
    k.panel(W / 2 - 330, 480, 660, 118, { fill: '#1b4fd1', slant: 24, alpha: e });
    k.text('VAR CHECK', W / 2 + 12, 565, { font: F.narrow(82), track: 4, alpha: e, shadow: 0.2 });
    k.words(t, ['Is it at the hostel?'], { at: VAR + 0.55, until: HYPE - 0.05, y: 700, size: 62, font: F.head(62), every: 0.05 });
    if (u > 1.95) {
      const s = 0.6 + 0.4 * spring(span(u, 1.95, 2.35));
      k.panel(W / 2 - 200, 1230, 400, 170, { fill: RED, slant: 26, alpha: 1 });
      k.text('NO.', W / 2 + 13, 1356, { font: F.head(140), scale: s, shadow: 0.3 });
    }
  }
  if (t >= HYPE && t < WIDE) confetti(k, t - HYPE);

  // how far it really is
  if (t >= WIDE && t < END + 0.3) {
    const e = out(span(t, WIDE + 0.45, WIDE + 0.8)) * (1 - span(t, END, END + 0.3));
    k.text('HOME', 560, 640, { font: F.narrow(54), alpha: e, track: 6 });
    g.save();
    g.globalAlpha = clamp(e);
    g.fillStyle = '#ffd23f';
    g.beginPath();
    g.moveTo(560, 715 + 6 * Math.sin(t * 8));
    g.lineTo(530, 665 + 6 * Math.sin(t * 8));
    g.lineTo(590, 665 + 6 * Math.sin(t * 8));
    g.fill();
    g.restore();
    k.words(t, ['Only *7* *more* *kicks*', 'to go.'], { at: WIDE + 0.7, until: END + 0.25, y: 1290, size: 92, stroke: 16 });
  }
  for (const [a, b, lines] of TALK) k.words(t, lines, { at: a, until: b, y: lines.length > 1 ? (a > 5 ? 1250 : 520) : a < 1.8 ? 1200 : a < 5.4 && a > 3.7 ? 640 : 1290, size: 98, every: 0.06, stroke: 16 });
  k.grain(t, 0.05);
  k.end(t, END + 0.1, { kicker: 'Oru Kal: one stone, *8 kicks*.', line: 'Kick one home. Free, no download.' });
}

function confetti(k, u) {
  const { g, noise, W } = k;
  const colours = ['#ffd23f', '#ff5a72', '#4fc3ff', '#5fe08a', '#fff'];
  g.save();
  for (let i = 0; i < 130; i++) {
    const side = i % 2 ? 1 : -1;
    const v = 900 + noise(i) * 900;
    const a = -Math.PI / 2 + side * (0.12 + noise(i + 40) * 0.5);
    const x = (side > 0 ? -40 : W + 40) - Math.cos(a) * 0 + side * v * u * (0.35 + noise(i + 9) * 0.5);
    const y = 1500 + Math.sin(a) * v * u * 1.25 + 900 * u * u;
    g.save();
    g.translate(x, y);
    g.rotate(u * (4 + noise(i + 3) * 9) * side);
    g.fillStyle = colours[i % 5];
    g.fillRect(-11, -7 * Math.abs(Math.cos(u * 9 + i)), 22, 14 * Math.abs(Math.cos(u * 9 + i)) + 2);
    g.restore();
  }
  g.restore();
}
