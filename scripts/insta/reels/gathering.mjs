/**
 * REEL 6, NEW YEAR TOGETHER: the invitation. One student alone on a bench, then the whole campus: the thumb that walks, the chat, a chai, a
 * rocket, the games, midnight, and when to come. 120 BPM; the beat begins when somebody else does, and midnight falls on a bar.
 */
export const [COME, WALK, CHAT, GANG, ROCKET, RIDE, KICK, DODGE, COUNT, MIDNIGHT] = [3, 5, 8, 14, 16, 19, 20.5, 22, 24, 27];
export const END = MIDNIGHT + 4;
export const LENGTH = END + 4.5;
/** when the chat line leaves, on the film's clock (the take's own 4.1) */
const CHAT_FROM = 0.3;
const CHAT_SPEED = 1.12;
export const SEND = CHAT + (4.1 - CHAT_FROM) / CHAT_SPEED;
export const takes = ['gt-alone', 'gt-come', 'gt-walk', 'gt-chat', 'ny-gang', 'gt-rocket', 'gt-ride', 'st-kick', 'dg-fast', 'ny-count', 'ny-boom-hero', 'ny-boom-hero-b', 'ny-boom-hero-c', 'ny-boom-air', 'ny-boom-air-b', 'ny-boom-air-c'];

const NIGHT = { filter: 'contrast(1.06) saturate(1.12) brightness(1.08)', glow: 0.36 };
const show = (id) => ({ layers: [`${id}-b`, `${id}-c`], trail: [4, 0.055, 1150], glow: 0.62 });
const BEHIND = { filter: 'blur(26px) brightness(.42) saturate(1.2)', glow: 0, zoom: [1.2, 1.2] };
export const CUTS = [
  { take: 'gt-alone', at: 0, len: COME, zoom: [1, 1.04], filter: 'contrast(1.05) saturate(.62) brightness(.96)' },
  { take: 'gt-come', at: COME, len: WALK - COME, from: 0.3, speed: 1.2, join: 'flash' },
  { take: 'gt-walk', at: WALK, len: CHAT - WALK, from: 0.1, speed: 1.4, join: 'fade', joinFor: 0.2, ...BEHIND },
  { take: 'gt-chat', at: CHAT, len: GANG - CHAT, from: CHAT_FROM, speed: CHAT_SPEED, ...BEHIND },
  { take: 'ny-gang', at: GANG, len: ROCKET - GANG, join: 'punch' },
  { take: 'gt-rocket', at: ROCKET, len: RIDE - ROCKET, from: 0.1, speed: 1.1, join: 'punch' },
  { take: 'gt-ride', at: RIDE, len: KICK - RIDE, from: 0.4, join: 'whip' },
  { take: 'st-kick', at: KICK, len: DODGE - KICK, from: 0.7, speed: 1.3, join: 'whip', way: -1 },
  { take: 'dg-fast', at: DODGE, len: COUNT - DODGE, from: 0.3, speed: 1.2, join: 'whip' },
  { take: 'ny-count', at: COUNT, len: 3, from: 2, join: 'punch' },
  { take: 'ny-boom-hero', at: MIDNIGHT, len: 2.5, join: 'flash', joinFor: 0.5, shake: (u) => 26 * Math.exp(-u * 4), ...show('ny-boom-hero') },
  { take: 'ny-boom-air', at: MIDNIGHT + 2.5, len: LENGTH - MIDNIGHT - 2.5, from: 0.3, speed: 0.7, join: 'punch', ...show('ny-boom-air') },
];

const GOLD = (g, y0, y1) => {
  const l = g.createLinearGradient(0, y0, 0, y1);
  l.addColorStop(0, '#fff3c9');
  l.addColorStop(0.5, '#ffcf4a');
  l.addColorStop(1, '#ff9a3c');
  return l;
};
/** the phone those two takes are seen on: its place on the picture */
const PHONE = { s: 0.63, x: 540, y: 1010 };

function phone(k, t) {
  if (t < WALK || t >= GANG) return;
  const { g, W, H, out, span, smooth } = k;
  const chat = t >= CHAT;
  const c = CUTS[chat ? 3 : 2];
  const src = c.from + (t - c.at) * c.speed;
  const [w, h] = [W * PHONE.s, H * PHONE.s];
  const up = 1 - out(span(t, WALK, WALK + 0.45));
  const down = smooth(span(t, GANG - 0.16, GANG));
  const y = PHONE.y + up * 900 + down * 1300;
  const [x0, y0] = [PHONE.x - w / 2, y - h / 2];
  k.panel(x0 - 16, y0 - 16, w + 32, h + 32, { fill: '#05060c', r: 74 });
  k.panel(x0 - 12, y0 - 12, w + 24, h + 24, { fill: '#2b3145', r: 70 });
  k.panel(x0 - 8, y0 - 8, w + 16, h + 16, { fill: '#05060c', r: 66 });
  g.save();
  g.beginPath();
  g.roundRect(x0, y0, w, h, 58);
  g.clip();
  k.shot(c.take, src, { zoom: PHONE.s, y: y - H / 2, x: PHONE.x - W / 2, filter: 'brightness(1.12) contrast(1.03)' });
  g.restore();
  // the thumb: on the stick, on the box, on Send
  const thumb = (px, py, a, press) => {
    if (a <= 0) return;
    g.save();
    g.globalAlpha = a;
    g.fillStyle = 'rgba(255,255,255,.4)';
    g.strokeStyle = 'rgba(255,255,255,.95)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(x0 + px * w, y0 + py * h, 40 - 9 * press, 0, 7);
    g.fill();
    g.stroke();
    g.restore();
  };
  if (!chat) thumb(82 / 405, (632 - 44 * k.clamp((src - 0.25) / 0.3)) / 720, out(span(src, 0.1, 0.3)), span(src, 0.2, 0.3));
  else for (const [at, px, py] of [[3.0, 0.38, 0.943], [4.1, 0.868, 0.943]]) thumb(px, py, out(span(src, at - 0.35, at - 0.12)) * (1 - smooth(span(src, at + 0.12, at + 0.35))), 1 - Math.min(1, Math.abs(src - at) / 0.12));
}

export function draw(k, t) {
  const { W, F, out, span, spring, smooth } = k;
  k.cuts(CUTS, t, NIGHT);
  const screen = t >= WALK && t < GANG;
  k.vignette(screen ? 0.2 : 0.42, { top: screen ? 0.4 : t < COUNT ? 0.72 : 0.2, foot: 0.25 });
  phone(k, t);

  const said = (lines, at, until, o = {}) => k.words(t, lines, { at: at + 0.08, until, y: 400, size: 104, font: F.head(104), ...o });
  said(['Alone this', 'New Year?'], 0.25, COME, { every: 0.14 });
  said(["Don't worry.", '*Come here.*'], COME, WALK);
  said(['One thumb. *Walk in.*'], WALK, CHAT, { y: 336, size: 82, font: F.head(82) });
  said(['Talk to *everyone* online.'], CHAT, GANG, { y: 336, size: 74, font: F.head(74) });
  said(['Raise a *chai*.'], GANG, ROCKET);
  said(['Light a *rocket*.'], ROCKET, RIDE);
  said(['Ride the *highway*.'], RIDE, KICK);
  said(['Kick the *stone*.'], KICK, DODGE);
  said(['Dodge the *chalk*.'], DODGE, COUNT);

  if (t >= COUNT && t < MIDNIGHT) {
    const u = t - COUNT;
    const v = u % 1;
    const big = 1 + 1.1 * (1 - out(v / 0.22, 3));
    k.text(String(3 - Math.floor(u)), W / 2, 1130, { font: F.narrow(780), fill: GOLD(k.g, -560, 0), scale: big * (1 + v * 0.05), alpha: out(v / 0.12) * (1 - smooth(span(v, 0.86, 1))), shadow: 0.55, blur: 70 });
  }
  if (t >= MIDNIGHT - 0.1 && t < MIDNIGHT) k.wash('#000', 1);
  if (t >= MIDNIGHT && t < MIDNIGHT + 2.5) {
    const u = t - MIDNIGHT;
    const gone = smooth(span(u, 2.25, 2.5));
    k.text('HAPPY NEW YEAR', W / 2, 1290 - gone * 20, { font: F.head(112), scale: 0.55 + 0.45 * spring(span(u, 0.05, 0.75)), alpha: out(span(u, 0.05, 0.25)) * (1 - gone), shadow: 0.8, blur: 40 });
    k.text('2027', W / 2, 1490 - gone * 20, { font: F.narrow(230), fill: GOLD(k.g, -175, 0), track: 10, scale: 0.6 + 0.4 * spring(span(u, 0.4, 1.1)), alpha: out(span(u, 0.4, 0.6)) * (1 - gone), shadow: 0.8, blur: 60 });
  }
  k.words(t, ['Not alone.', '*Together.*'], { at: MIDNIGHT + 2.6, until: END + 0.1, y: 1280, size: 116, font: F.head(116), every: 0.14 });
  k.grain(t, 0.06);
  k.end(t, END, { kicker: "Let's bring in 2027 *together*.", dim: 0.76, line: 'Free, on your phone. No download.' });
  if (t > END) {
    const u = t - END;
    k.text('DEC 31 · 11:30 PM IST', W / 2, 1366, { font: F.narrow(88), fill: GOLD(k.g, -68, 0), scale: 0.8 + 0.2 * spring(span(u, 0.7, 1.4)), alpha: out(span(u, 0.7, 0.95)), shadow: 0.6 });
    k.text('Everyone counts down at midnight.', W / 2, 1440, { font: F.body(44, 700), alpha: out(span(u, 1, 1.3)), shadow: 0.5 });
  }
}
