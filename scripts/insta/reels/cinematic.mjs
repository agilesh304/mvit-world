/**
 * REEL 5, THE CAMPUS, FILMED: it looks like a drone, a gimbal and a crew at sunrise; it is a browser tab. 100 BPM (a bar is 2.4 s), every cut
 * on a beat.
 */
const B = 0.6;
export const BEAT = B;
const AT = [0, 8, 14, 18, 22, 28, 32, 38].map((b) => b * B);
export const [, FPV, MAIN, TOP, RIDE, DOG, LAPSE, NIGHT] = AT;
export const END = NIGHT + 3.0;
export const LENGTH = END + 3.2;
export const takes = ['cn-gate', 'cn-fpv', 'cn-main', 'cn-top', 'cn-ride', 'cn-dog', 'cn-lapse', 'cn-night'];

const FILM = { filter: 'contrast(1.1) saturate(1.16) brightness(1.03)', glow: 0.32 };
export const CUTS = [
  // (the first two frames are still behind the wall across the road)
  { take: 'cn-gate', at: 0, len: FPV, from: 0.1, zoom: [1.03, 1], filter: 'contrast(1.08) saturate(1.2) brightness(1.24)' },
  { take: 'cn-fpv', at: FPV, len: MAIN - FPV, join: 'whip', speed: 1.2 },
  { take: 'cn-main', at: MAIN, len: TOP - MAIN, from: 0.6, speed: 1.5, join: 'punch' },
  { take: 'cn-top', at: TOP, len: RIDE - TOP, from: 0.3, join: 'punch' },
  { take: 'cn-ride', at: RIDE, len: DOG - RIDE, join: 'whip', way: -1 },
  { take: 'cn-dog', at: DOG, len: LAPSE - DOG, from: 0.4, join: 'punch' },
  { take: 'cn-lapse', at: LAPSE, len: NIGHT - LAPSE, speed: 1.55, join: 'punch' },
  { take: 'cn-night', at: NIGHT, len: LENGTH - NIGHT, join: 'fade', joinFor: 0.6 },
];
const SAYS = [
  [TOP + 0.15, RIDE, 'NO DRONE', '40 metres up', 1300],
  [RIDE + 0.15, DOG, 'NO CAMERA', '8:25 AM, the bell is at 8:30', 520],
  [DOG + 0.15, LAPSE, 'NO CREW', '(Biscuit came for the samosa)', 1370],
];

export function draw(k, t) {
  const { g, W, H, F, out, span, smooth } = k;
  k.cuts(CUTS, t, FILM);
  k.vignette(0.32, { top: t > RIDE && t < DOG ? 0.6 : 0.2, foot: t < FPV ? 0.42 : t > DOG && t < LAPSE ? 0.75 : t < END ? 0.26 : 0 });
  const wide = (s, y, size, track, a, b, { w = 600, slow = 0.05 } = {}) => {
    if (t < a || t > b) return;
    const font = F.body(size, w);
    const total = k.wide(s, font, track);
    let x = W / 2 - total / 2;
    const gone = smooth(span(t, b - 0.22, b));
    [...s].forEach((c, i) => {
      const u = smooth(span(t, a + Math.abs(i - s.length / 2) * slow, a + Math.abs(i - s.length / 2) * slow + 0.45));
      const cw = k.wide(c, font, 0);
      k.text(c, x + cw / 2, y, { font, alpha: u * (1 - gone), scale: 1.25 - 0.25 * u, shadow: 0.55, blur: 34 });
      x += cw + track;
    });
  };
  const line = (y, a, b) => {
    const e = out(span(t, a, a + 0.6)) * (1 - smooth(span(t, b - 0.22, b)));
    if (e > 0) k.panel(W / 2 - 190 * e, y, 380 * e, 3, { fill: 'rgba(255,255,255,.85)', alpha: e });
  };
  const small = (s, y, a, b) => k.text(s, W / 2, y, { font: F.body(38, 500), alpha: 0.92 * smooth(span(t, a, a + 0.4)) * (1 - smooth(span(t, b - 0.22, b))), track: 1, shadow: 0.6 });

  wide('M V I T', 1290, 160, 14, 0.5, FPV - 0.3, { w: 700, slow: 0.09 });
  line(1344, 1.1, FPV - 0.3);
  wide('PUDUCHERRY · 6:33 AM', 1414, 40, 9, 1.3, FPV - 0.3, { slow: 0.02 });

  for (const [a, b, big, sub, y] of SAYS) {
    wide(big, y, 112, 12, a, b - 0.03, { w: 800, slow: 0.018 });
    line(y + 42, a + 0.1, b - 0.03);
    small(sub, y + 104, a + 0.3, b - 0.03);
  }
  // so what was it, then
  small('Every shot here was made in', 1322, LAPSE + 0.2, NIGHT + 0.3);
  wide('A BROWSER TAB', 1430, 104, 5, LAPSE + 0.75, NIGHT + 0.3, { w: 800, slow: 0.03 });
  line(1472, LAPSE + 0.9, NIGHT + 0.3);

  // the finder: four thin corners, a red light and the time of the film
  const e = out(span(t, 0.2, 0.7)) * (1 - smooth(span(t, LAPSE - 0.05, LAPSE + 0.35)));
  if (e > 0) {
    g.save();
    g.globalAlpha = e * 0.85;
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    for (const [x, y, sx, sy] of [[70, 268, 1, 1], [W - 70, 268, -1, 1], [70, H - 450, 1, -1], [W - 70, H - 450, -1, -1]]) {
      g.beginPath();
      g.moveTo(x + sx * 74, y);
      g.lineTo(x, y);
      g.lineTo(x, y + sy * 74);
      g.stroke();
    }
    g.fillStyle = '#ff3b30';
    if (t % 1.2 < 0.75) {
      g.beginPath();
      g.arc(122, 330, 11, 0, 7);
      g.fill();
    }
    g.restore();
    const f = Math.floor(t * 30);
    const two = (n) => String(n).padStart(2, '0');
    k.text(`REC 00:${two(Math.floor(f / 30))}:${two(f % 30)}`, 148, 343, { font: F.narrow(38, 600), align: 'left', alpha: e * 0.92, shadow: 0.5 });
    k.text('1080 30', W - 110, 343, { font: F.narrow(38, 600), align: 'right', alpha: e * 0.92, shadow: 0.5 });
  }
  k.wash('#000', 0.35 * (1 - smooth(span(t, 0, 0.6))));
  k.grain(t, 0.08);
  k.end(t, END, { kicker: 'Walk it *yourself*.', dim: 0.6 });
}
