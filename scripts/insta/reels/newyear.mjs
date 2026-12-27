/**
 * REEL 1, NEW YEAR: "11:59 PM". The last eleven seconds of 2026 on campus, the finale, the lanterns. 120 BPM; midnight falls on a bar.
 * The seconds on the clock are the film's own.
 */
export const LENGTH = 23.6;
export const MIDNIGHT = 10.5;
export const takes = ['ny-tower', 'ny-gang', 'ny-air', 'ny-count', 'ny-boom-hero', 'ny-boom-hero-b', 'ny-boom-hero-c', 'ny-boom', 'ny-boom-b', 'ny-boom-c', 'ny-boom-air', 'ny-boom-air-b', 'ny-boom-air-c', 'ny-lantern'];

const NIGHT = { filter: 'contrast(1.06) saturate(1.12) brightness(1.06)', glow: 0.42 };
const show = (id) => ({ layers: [`${id}-b`, `${id}-c`], trail: [4, 0.055, 1150], glow: 0.62 });
export const CUTS = [
  { take: 'ny-tower', at: 0, len: 2.5, zoom: [1.0, 1.04] },
  { take: 'ny-gang', at: 2.5, len: 1.75, from: 0.2, join: 'punch' },
  { take: 'ny-air', at: 4.25, len: 1.25, from: 0.4, speed: 1.6, join: 'whip' },
  { take: 'ny-count', at: 5.5, len: 5, from: 0 },
  { take: 'ny-boom-hero', at: MIDNIGHT, len: 3.5, from: 0, join: 'flash', joinFor: 0.5, shake: (u) => 26 * Math.exp(-u * 4), ...show('ny-boom-hero') },
  { take: 'ny-boom', at: 14, len: 2.5, from: 0.2, join: 'punch', ...show('ny-boom') },
  { take: 'ny-boom-air', at: 16.5, len: 3.5, from: 0.3, join: 'punch', ...show('ny-boom-air') },
  { take: 'ny-lantern', at: 20, len: 3.6, from: 0, join: 'fade', joinFor: 0.7, speed: 1 },
];

const GOLD = (g, y0, y1) => {
  const l = g.createLinearGradient(0, y0, 0, y1);
  l.addColorStop(0, '#fff3c9');
  l.addColorStop(0.5, '#ffcf4a');
  l.addColorStop(1, '#ff9a3c');
  return l;
};
const two = (n) => String(n).padStart(2, '0');

export function draw(k, t) {
  const { g, W, F, out, span, spring, smooth } = k;
  k.cuts(CUTS, t, NIGHT);
  k.vignette(0.42, { top: t < 2.4 ? 0.5 : t < 5.5 ? 0.82 : 0.2, foot: 0.25 });

  // the clock: big, then up into its corner; the last seconds belong to the numbers
  if (t < 5.5) {
    const s = 60 - Math.ceil(MIDNIGHT - t);
    const up = smooth(span(t, 2.2, 2.65));
    const size = k.lerp(196, 104, up);
    const y = k.lerp(424, 372, up);
    const beat = 1 + 0.035 * Math.exp(-((t % 1) * 9));
    k.text(`11:59:${two(s)}`, W / 2, y, { font: F.narrow(size), fill: GOLD(g, -size * 0.75, 0), scale: beat, shadow: 0.7, blur: 40, alpha: out(span(t, 0, 0.18)) });
    k.text('DEC 31 · MVIT, PUDUCHERRY', W / 2, 492, { font: F.body(36, 700), track: 7, alpha: out(span(t, 0.35, 0.7)) * (1 - up), fill: 'rgba(255,255,255,.92)' });
  }
  k.words(t, ['The *gang* is here.'], { at: 2.6, until: 4.25, y: 520, size: 96 });
  k.words(t, ['The *lights* are on.'], { at: 4.3, until: 5.5, y: 520, size: 96, every: 0.05 });

  if (t >= 5.5 && t < MIDNIGHT) {
    const u = t - 5.5;
    const n = 5 - Math.floor(u);
    const v = u % 1;
    const big = 1 + 1.1 * (1 - out(v / 0.22, 3));
    k.wash('#ffcf4a', 0.16 * Math.exp(-v * 12));
    k.text(String(n), W / 2, 1130, { font: F.narrow(780), fill: GOLD(g, -560, 0), scale: big * (1 + v * 0.05), alpha: out(v / 0.12) * (1 - smooth(span(v, 0.86, 1))), shadow: 0.55, blur: 70 });
  }
  if (t >= MIDNIGHT - 0.1 && t < MIDNIGHT) k.wash('#000', 1);

  if (t >= MIDNIGHT && t < 14) {
    const u = t - MIDNIGHT;
    const gone = smooth(span(u, 3.15, 3.5));
    const s = 0.55 + 0.45 * spring(span(u, 0.05, 0.75));
    k.text('HAPPY NEW YEAR', W / 2, 1310 - gone * 20, { font: F.head(112), scale: s, alpha: out(span(u, 0.05, 0.25)) * (1 - gone), shadow: 0.8, blur: 40 });
    k.text('2027', W / 2, 1530 - gone * 20, { font: F.narrow(250), fill: GOLD(g, -190, 0), track: 10, scale: 0.6 + 0.4 * spring(span(u, 0.5, 1.2)), alpha: out(span(u, 0.5, 0.7)) * (1 - gone), shadow: 0.8, blur: 60 });
  }
  k.words(t, ['One campus.', 'One *countdown*.'], { at: 14.1, until: 16.5, y: 1330, size: 104 });
  k.words(t, ['At the real', '*midnight*.'], { at: 16.7, until: 19.7, y: 1330, size: 104, every: 0.12 });
  k.grain(t, 0.06);
  k.end(t, 20.7, { kicker: 'Dec 31, 11:59 PM. Be *there*.', dim: 0.74, line: 'On your phone. Free, no download.' });
}
