/**
 * REEL 7, AFTER THE RAIN: the second campus film. A wet morning, then the sun under the cloud, the avenue, the globe, the highway home and the
 * night. 80 BPM (a bar is 3 s), every cut on a beat. What it says is so: the world's weather follows Puducherry's own forecast.
 */
const B = 0.75;
export const BEAT = B;
const AT = [0, 4, 8, 11, 15, 21, 26, 30, 35].map((b) => b * B);
export const [, TOWER, DOOR, POND, GOLD, FLY, GLOBE, ROAD, NIGHT] = AT;
export const END = NIGHT + 3.75;
export const LENGTH = END + 3.6;
export const takes = ['mn-drops', 'mn-tower', 'mn-door', 'mn-pond', 'mn-gold', 'mn-fly', 'mn-globe', 'mn-road', 'mn-night'];

const FILM = { filter: 'contrast(1.1) saturate(1.14) brightness(1.03)', glow: 0.32 };
const RAIN = { filter: 'contrast(1.14) saturate(.92) brightness(.92)', glow: 0.18 };
export const CUTS = [
  { take: 'mn-drops', at: 0, len: TOWER, from: 0.4, zoom: [1.04, 1], ...RAIN },
  { take: 'mn-tower', at: TOWER, len: DOOR - TOWER, join: 'punch', ...RAIN },
  { take: 'mn-door', at: DOOR, len: POND - DOOR, from: 0.4, join: 'fade', joinFor: 0.4, ...RAIN },
  { take: 'mn-pond', at: POND, len: GOLD - POND, zoom: [1, 1.05], join: 'fade', joinFor: 0.4, ...RAIN },
  { take: 'mn-gold', at: GOLD, len: FLY - GOLD, join: 'fade', joinFor: 0.9 },
  { take: 'mn-fly', at: FLY, len: GLOBE - FLY, speed: 1.2, join: 'whip' },
  { take: 'mn-globe', at: GLOBE, len: ROAD - GLOBE, join: 'punch' },
  { take: 'mn-road', at: ROAD, len: NIGHT - ROAD, join: 'whip', way: -1 },
  { take: 'mn-night', at: NIGHT, len: LENGTH - NIGHT, speed: 0.8, join: 'fade', joinFor: 0.7 },
];

export function draw(k, t) {
  const { W, F, out, span, smooth } = k;
  k.cuts(CUTS, t, FILM);
  k.vignette(0.34, { top: 0.2, foot: t < GOLD ? 0.5 : t < END ? 0.4 : 0 });
  const wide = (s, y, size, track, a, b, slow = 0.03) => {
    if (t < a || t > b) return;
    const font = F.body(size, 700);
    let x = W / 2 - k.wide(s, font, track) / 2;
    const gone = smooth(span(t, b - 0.3, b));
    [...s].forEach((c, i) => {
      const u = smooth(span(t, a + i * slow, a + i * slow + 0.6));
      const cw = k.wide(c, font, 0);
      k.text(c, x + cw / 2, y + (1 - u) * 14, { font, alpha: u * (1 - gone), shadow: 0.6, blur: 34 });
      x += cw + track;
    });
  };
  const small = (s, y, a, b) => k.text(s, W / 2, y, { font: F.body(40, 500), alpha: 0.94 * smooth(span(t, a, a + 0.5)) * (1 - smooth(span(t, b - 0.3, b))), track: 1, shadow: 0.65 });
  const line = (y, a, b) => {
    const e = out(span(t, a, a + 0.7)) * (1 - smooth(span(t, b - 0.3, b)));
    if (e > 0) k.panel(W / 2 - 170 * e, y, 340 * e, 3, { fill: 'rgba(255,255,255,.85)', alpha: e });
  };
  const say = (big, sub, a, b, size = 104, y = 1330) => {
    wide(big, y, size, 10, a, b);
    line(y + 42, a + 0.2, b);
    small(sub, y + 104, a + 0.45, b);
  };
  say('IT RAINED', 'Main Block, 9:10 AM', 0.4, TOWER - 0.05);
  say('NO UMBRELLA', 'so we waited at the door', DOOR + 0.15, POND + 0.2);
  say('THEN IT STOPPED', '5:25 PM', GOLD + 0.8, FLY - 0.05, 80);
  say('THE LONG WAY HOME', 'NH332, 5:50 PM', ROAD + 0.2, NIGHT, 64);
  k.wash('#000', 0.6 * (1 - smooth(span(t, 0, 0.7))));
  k.grain(t, 0.08);
  k.end(t, END, { kicker: 'When it rains in Puducherry, it rains *here*.', dim: 0.62, line: 'The real forecast, in your browser. Free.' });
}
