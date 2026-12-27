/**
 * REEL 3, SITTING: nothing happens, beautifully. One evening from ten to six until night, seat by seat, every shot let go of slowly. 72 BPM
 * (a beat is 5/6 s); the pictures change on the beat.
 */
const B = 60 / 72;
export const BEAT = B;
const AT = [0, 6, 11, 17, 22, 27].map((b) => b * B);
export const END = 27 * B + 3.4;
export const LENGTH = END + 3.6;
export const takes = ['vb-ground', 'vb-face', 'vb-pond', 'vb-water', 'vb-dusk', 'vb-night'];

const SOFT = { filter: 'contrast(1.02) saturate(1.1) brightness(1.06) sepia(0.1)', glow: 0.5 };
const NIGHT = { filter: 'contrast(1.03) saturate(1.12) brightness(1.1)', glow: 0.6 };
export const CUTS = takes.map((take, i) => ({ take, at: AT[i], len: (AT[i + 1] ?? LENGTH) - AT[i], join: i ? 'fade' : undefined, joinFor: 1.5, zoom: [1, 1.035], ...(i > 3 ? NIGHT : SOFT) }));
/** where and when, small; and a line that takes its time */
export const PLACES = [['5:50 PM', 'the red ground'], null, ['6:45 PM', 'the pond'], ['7:05 PM', 'first stars'], ['7:20 PM', 'windows waking up'], ['8:40 PM', 'APJ Space']];
export const LINES = [[0.9, 4.6, 'No class.'], [AT[1] + 1.2, AT[2] - 0.1, 'No notes.', 440], [AT[2] + 1.0, AT[3] - 0.2, 'No notifications.'], [AT[3] + 1.0, AT[4] - 0.2, 'Just *this*.'], [AT[5] + 0.9, END - 0.1, 'Five more minutes.']];

export function draw(k, t) {
  const { W, F, span, smooth } = k;
  k.cuts(CUTS, t, SOFT);
  k.vignette(0.32, { top: 0.14, foot: t > AT[4] && t < AT[5] ? 0.5 : 0.26 });

  // letters that arrive like breath on glass
  for (const [a, b, line, y = 700] of LINES) {
    if (t < a || t > b) continue;
    const plain = line.replace(/\*/g, '');
    const font = F.serif(104);
    const w = k.wide(plain, font, 0);
    let x = W / 2 - w / 2;
    const gone = smooth(span(t, b - 0.7, b));
    [...plain].forEach((c, i) => {
      const u = smooth(span(t, a + i * 0.055, a + i * 0.055 + 0.9));
      const cw = k.wide(c, font, 0);
      k.text(c, x, y + (1 - u) * 16 - gone * 10, { font, align: 'left', alpha: u * (1 - gone), shadow: 0.62, blur: 34 });
      x += k.wide(plain.slice(0, i + 1), font, 0) - k.wide(plain.slice(0, i), font, 0) || cw;
    });
  }
  PLACES.forEach((p, i) => {
    if (!p) return;
    const [a, b] = [AT[i] + (i ? 0.5 : 0.3), i === 5 ? END : AT[i + 1] + 0.3];
    const e = smooth(span(t, a, a + 0.9)) * (1 - smooth(span(t, b - 0.6, b)));
    k.text(p[0], 100, 1400, { font: F.narrow(58, 600), align: 'left', alpha: e * 0.96, track: 2, shadow: 0.8 });
    k.text(p[1], 100, 1452, { font: F.serif(42), align: 'left', alpha: e * 0.92, shadow: 0.8 });
  });

  k.wash('#f6e7cf', 0.4 * (1 - smooth(span(t, 0, 0.9))));
  k.grain(t, 0.1);
  k.end(t, END, { kicker: 'Pull up a *bench*.', line: 'Stay as long as you like. No download.', dim: 0.62 });
}
