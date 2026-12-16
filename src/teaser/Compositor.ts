import { BEAT, COPY, FPS, LENGTH, LINES, MARKS, SHOTS, SLAMS, TICKS, hourAt, shotAt, type Shot, type Tone } from './edit';
import { renderScoreWav } from './score';

/**
 * `?teaser=1&fmt=land|port`: the teaser's compositor, driven frame by frame by `scripts/trailer.mjs`. It draws no 3D: the footage is the
 * frames the recorder captured from the game (served at `/__frames/<fmt>/<shot>/NNNN.jpg`), and over them the hour's grade, the campus
 * clock (a badge that rolls at every cut, and the big clock of the open, the timelapse, the spin and the close), the words, the slams,
 * the conduct crash, the floodlights and the cards. `frame(n)` sets the whole picture for frame n and resolves once it is painted, so the
 * same n always gives the same picture. Without `fmt` it plays `trailer.mp4` if the site has one. The words are edit.ts's, English only.
 */

type Fmt = 'land' | 'port';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const outCubic = (k: number) => 1 - (1 - clamp01(k)) ** 3;
const outBack = (k: number) => {
  const x = clamp01(k) - 1;
  return 1 + 2.7 * x * x * x + 1.7 * x * x;
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

const TONE: Record<Tone, string> = { white: '#ffffff', gold: '#ffc93c', red: '#ff3b30', blue: '#3d8bff', pink: '#ff4fa3' };

/** The grade follows the campus clock: a cool morning, a clean noon, a warm afternoon, gold, the violet dusk, the blue night */
type Grade = { h: number; con: number; sat: number; bri: number; sep: number; top: number[]; bot: number[] };
const GRADES: Grade[] = [
  { h: 9.0, con: 1.06, sat: 1.12, bri: 1.03, sep: 0, top: [150, 200, 255, 0.16], bot: [255, 225, 170, 0.1] },
  { h: 11.4, con: 1.08, sat: 1.16, bri: 1.02, sep: 0, top: [255, 245, 220, 0.08], bot: [40, 120, 150, 0.1] },
  { h: 13.7, con: 1.08, sat: 1.16, bri: 1.0, sep: 0, top: [255, 215, 160, 0.12], bot: [40, 105, 140, 0.12] },
  { h: 15.2, con: 1.1, sat: 1.18, bri: 1.0, sep: 0.04, top: [255, 190, 120, 0.16], bot: [30, 85, 125, 0.14] },
  { h: 17.0, con: 1.08, sat: 1.24, bri: 1.0, sep: 0.1, top: [255, 165, 80, 0.26], bot: [100, 40, 30, 0.16] },
  { h: 18.4, con: 1.12, sat: 1.22, bri: 0.98, sep: 0.02, top: [160, 90, 215, 0.22], bot: [255, 120, 60, 0.18] },
  { h: 20.0, con: 1.16, sat: 1.28, bri: 0.97, sep: 0, top: [30, 60, 160, 0.22], bot: [255, 170, 60, 0.14] },
];
function gradeAt(h: number): Grade {
  if (h <= GRADES[0].h) return GRADES[0];
  for (let i = 0; i < GRADES.length - 1; i++) {
    const a = GRADES[i];
    const b = GRADES[i + 1];
    if (h <= b.h) {
      const k = (h - a.h) / (b.h - a.h);
      return {
        h,
        con: mix(a.con, b.con, k),
        sat: mix(a.sat, b.sat, k),
        bri: mix(a.bri, b.bri, k),
        sep: mix(a.sep, b.sep, k),
        top: a.top.map((v, j) => mix(v, b.top[j], k)),
        bot: a.bot.map((v, j) => mix(v, b.bot[j], k)),
      };
    }
  }
  return GRADES[GRADES.length - 1];
}
const rgba = (c: number[]) => `rgba(${c.slice(0, 3).map(Math.round).join(',')},${c[3].toFixed(3)})`;
const isLeague = (s: Shot) => s.q.includes('arena=1');

const FONT_HEAD = `Bahnschrift,'Arial Narrow',Impact,sans-serif`;
const FONT_BODY = `'Segoe UI',Bahnschrift,Arial,sans-serif`;

const CSS = (fmt: Fmt) => {
  const land = fmt === 'land';
  return `
html,body{margin:0;background:#000;overflow:hidden}
#boot{display:none!important}
.tz{position:fixed;inset:0;background:#000;overflow:hidden;color:#fff;--u:10.8px;font-family:${FONT_HEAD}}
.tz *{box-sizing:border-box}
.L{position:absolute;inset:0;pointer-events:none}
.foot{overflow:hidden}
.foot img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.wash{mix-blend-mode:soft-light}
.vig{background:radial-gradient(ellipse at 50% 46%,transparent 50%,rgba(0,0,0,.6) 100%)}
.grain{width:100%;height:100%;mix-blend-mode:overlay;opacity:.045}
.bar{position:absolute;left:0;right:0;background:#000}
.flash{background:#fff}
.mark{position:absolute;top:calc(var(--u)*${land ? 3.4 : 5});right:calc(var(--u)*${land ? 4 : 4.5});font-family:${FONT_BODY};font-size:calc(var(--u)*1.15);letter-spacing:.3em;font-weight:600;color:rgba(255,255,255,.6);text-shadow:0 1px 4px rgba(0,0,0,.8)}
.roll{display:inline-flex;font-variant-numeric:tabular-nums}
.roll .s{position:relative;display:inline-block;overflow:hidden;height:1.02em;line-height:1.02em;text-align:center}
.roll .s>i{position:absolute;left:0;right:0;top:0;font-style:normal}
.roll .s>i.n{position:relative;display:block}
.badge{position:absolute;display:flex;align-items:center;gap:calc(var(--u)*1.1);${land ? 'left:calc(var(--u)*4);top:calc(var(--u)*3);' : 'left:50%;top:calc(var(--u)*14);transform:translateX(-50%);'}padding:calc(var(--u)*.7) calc(var(--u)*1.5) calc(var(--u)*.7) calc(var(--u)*1.2);background:rgba(8,10,14,.62);border:1px solid rgba(255,255,255,.16);border-radius:calc(var(--u)*.6);backdrop-filter:blur(6px)}
.badge .dot{width:calc(var(--u)*1.05);height:calc(var(--u)*1.05);border-radius:50%;background:#ff3b30;box-shadow:0 0 calc(var(--u)*1) #ff3b30}
.badge .t{font-size:calc(var(--u)*${land ? 4.6 : 5.4});font-weight:600;font-variation-settings:'wdth' 85;letter-spacing:.02em}
.badge .z{font-family:${FONT_BODY};font-weight:700;font-size:calc(var(--u)*1.4);letter-spacing:.2em;color:#ffc93c;align-self:flex-start;margin-top:calc(var(--u)*.5)}
.badge .p{font-family:${FONT_BODY};font-weight:700;font-size:calc(var(--u)*${land ? 1.9 : 2.1});letter-spacing:.28em;color:rgba(255,255,255,.86);padding-left:calc(var(--u)*1.1);border-left:1px solid rgba(255,255,255,.25);white-space:nowrap}
.big{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.big .k{font-family:${FONT_BODY};font-weight:700;letter-spacing:.5em;font-size:calc(var(--u)*${land ? 1.6 : 2});color:#ffc93c;margin-bottom:calc(var(--u)*2.2);padding-left:.5em}
.big .c{font-size:calc(var(--u)*${land ? 21 : 17});font-weight:300;font-variation-settings:'wght' 260,'wdth' 80;letter-spacing:.01em;line-height:1;text-shadow:0 0 calc(var(--u)*5) rgba(0,0,0,.5)}
.big .ist{font-family:${FONT_BODY};font-weight:600;letter-spacing:.42em;font-size:calc(var(--u)*1.5);color:rgba(255,255,255,.7);margin-top:calc(var(--u)*1.4);padding-left:.42em}
.track{position:relative;width:calc(var(--u)*${land ? 44 : 60});height:2px;background:rgba(255,255,255,.35);margin-top:calc(var(--u)*2.4)}
.track b{position:absolute;top:50%;width:calc(var(--u)*1.6);height:calc(var(--u)*1.6);margin:calc(var(--u)*-.8) 0 0 calc(var(--u)*-.8);border-radius:50%}
.track span{position:absolute;top:calc(var(--u)*1.2);font-family:${FONT_BODY};font-size:calc(var(--u)*1.2);letter-spacing:.2em;color:rgba(255,255,255,.65)}
.line{position:absolute;display:flex;flex-wrap:wrap;gap:calc(var(--u)*.2) calc(var(--u)*1.3);${land ? 'left:calc(var(--u)*6);bottom:calc(var(--u)*8);max-width:75%;' : 'left:calc(var(--u)*6);right:calc(var(--u)*6);bottom:30%;justify-content:center;'}}
.line .w{display:inline-block;font-size:calc(var(--u)*${land ? 6.6 : 7.6});font-weight:700;font-variation-settings:'wdth' 75;line-height:1.02;text-transform:uppercase;text-shadow:0 calc(var(--u)*.35) 0 rgba(0,0,0,.55),0 0 calc(var(--u)*3) rgba(0,0,0,.45)}
.line .w.stk{color:#111;text-shadow:none;padding:0 calc(var(--u)*.9);background:var(--tone);transform-origin:left center}
.slam{display:flex;align-items:center;justify-content:center;text-align:center;font-size:calc(var(--u)*${land ? 17 : 14});font-weight:700;font-variation-settings:'wdth' 75;letter-spacing:.01em;line-height:.9;text-transform:uppercase;text-shadow:0 0 calc(var(--u)*4) rgba(0,0,0,.6),0 calc(var(--u)*.7) 0 rgba(0,0,0,.5);padding:0 calc(var(--u)*5)}
.card{background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.cond .lab{font-family:${FONT_BODY};font-weight:700;letter-spacing:.5em;font-size:calc(var(--u)*2.6);color:#bbb;padding-left:.5em}
.cond .num{font-size:calc(var(--u)*30);font-weight:700;line-height:.95;font-variant-numeric:tabular-nums}
.cond .low{font-size:calc(var(--u)*5);font-weight:700;letter-spacing:.2em;border:calc(var(--u)*.5) solid #ff3b30;color:#ff3b30;padding:0 calc(var(--u)*2)}
.ttl{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.ttl h1{margin:0;font-weight:700;font-variation-settings:'wdth' 75;font-size:calc(var(--u)*${land ? 20 : 17});line-height:.86;white-space:nowrap}
.ttl h1 em{font-style:normal;color:#ffc93c}
.ttl .tag{margin-top:calc(var(--u)*2.6);background:#ffc93c;color:#111;font-size:calc(var(--u)*${land ? 4.4 : 4.6});font-weight:700;font-variation-settings:'wdth' 80;letter-spacing:.06em;padding:calc(var(--u)*.35) calc(var(--u)*2)}
.ttl .fact{margin-top:calc(var(--u)*2.6);font-family:${FONT_BODY};font-weight:700;font-size:calc(var(--u)*${land ? 2.3 : 2.4});line-height:1.5;letter-spacing:.2em;color:#fff;padding:0 calc(var(--u)*4)}
.ttl .url{margin-top:calc(var(--u)*1.6);font-family:${FONT_BODY};font-weight:600;font-size:calc(var(--u)*${land ? 2.8 : 3.2});letter-spacing:.12em;color:#ffc93c}
.close .c{font-size:calc(var(--u)*${land ? 11 : 12})}
.close .note{font-family:${FONT_BODY};font-size:calc(var(--u)*${land ? 2.7 : 3.0});line-height:1.5;color:#d2d2d2;max-width:calc(var(--u)*${land ? 120 : 90});margin-top:calc(var(--u)*3.4);padding:0 calc(var(--u)*3)}
.close .note p{margin:0 0 calc(var(--u)*.8)}
.close .url{margin-top:calc(var(--u)*2.4);font-family:${FONT_BODY};font-weight:600;font-size:calc(var(--u)*2.6);letter-spacing:.14em;color:#ffc93c}
.close .late{position:absolute;left:50%;top:${land ? 22 : 30}%;transform:translateX(-50%);font-size:calc(var(--u)*5.5);font-weight:700;font-variation-settings:'wdth' 80;color:#111;background:#ff3b30;padding:calc(var(--u)*.3) calc(var(--u)*2);white-space:nowrap}
`;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

/** Digits that roll like a flip clock: each changed character slides up out of its slot while the new one comes in from below */
class Roller {
  readonly root: HTMLSpanElement;
  private slots: { box: HTMLSpanElement; old: HTMLElement; now: HTMLElement }[] = [];
  constructor(parent: HTMLElement, cls: string) {
    this.root = el('span', `roll ${cls}`, parent);
  }
  set(prev: string, cur: string, k: number): void {
    while (this.slots.length < cur.length) {
      const box = el('span', 's', this.root);
      this.slots.push({ box, old: el('i', '', box), now: el('i', 'n', box) });
    }
    this.slots.forEach((s, i) => {
      s.box.style.display = i < cur.length ? '' : 'none';
      const a = prev[i] ?? '';
      const b = cur[i] ?? '';
      s.now.textContent = b;
      s.old.textContent = a;
      const e = a === b ? 1 : outCubic(k);
      s.old.style.display = a === b || e >= 1 ? 'none' : '';
      s.old.style.transform = `translateY(${(-100 * e).toFixed(1)}%)`;
      s.now.style.transform = `translateY(${(100 * (1 - e)).toFixed(1)}%)`;
      s.box.style.width = b === ':' ? '0.32em' : '0.56em';
    });
  }
}

/** the same noise for the same frame, every render */
function grainInto(canvas: HTMLCanvasElement, n: number): void {
  const g = canvas.getContext('2d')!;
  const img = g.createImageData(canvas.width, canvas.height);
  let seed = (n * 2654435761) >>> 0 || 1;
  for (let i = 0; i < img.data.length; i += 4) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const v = 128 + ((seed >>> 0) % 255) - 127;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

const hhmm = (h: number) => {
  const m = Math.floor((((h % 24) + 24) % 24) * 60 + 1e-6);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export function mountTrailer(host: HTMLElement): void {
  const q = new URLSearchParams(location.search);
  const fmtParam = q.get('fmt');
  (window as unknown as { __renderTeaserScore: () => Promise<string> }).__renderTeaserScore = renderScoreWav;
  (window as unknown as { __boot?: { done(): void } }).__boot?.done();
  if (fmtParam !== 'land' && fmtParam !== 'port') return mountPlayer(host);
  const fmt: Fmt = fmtParam;
  const land = fmt === 'land';

  const style = document.createElement('style');
  style.textContent = CSS(fmt);
  document.head.appendChild(style);
  host.innerHTML = '';
  const root = el('div', 'tz', host);
  const W = window.innerWidth;
  const H = window.innerHeight;

  const foot = el('div', 'L foot', root);
  const img = el('img', '', foot);
  img.decoding = 'sync';
  const wash = el('div', 'L wash', root);
  const vig = el('div', 'L vig', root);
  const grain = el('canvas', 'L grain', root);
  grain.width = Math.round(W / 3);
  grain.height = Math.round(H / 3);
  const barTop = el('div', 'bar', root);
  const barBot = el('div', 'bar', root);
  const mark = el('div', 'mark', root, COPY.mark);

  const badge = el('div', 'badge', root);
  el('div', 'dot', badge);
  const badgeT = new Roller(badge, 't');
  el('div', 'z', badge, 'IST');
  const badgeP = el('div', 'p', badge);

  const line = el('div', 'line', root);
  const slamDim = el('div', 'L', root);
  slamDim.style.background = '#000';
  const slam = el('div', 'L slam', root);

  // the big clock: open, timelapse, spin (same element; the close has its own)
  const big = el('div', 'L big', root);
  const bigK = el('div', 'k', big, 'MVIT · PUDUCHERRY');
  const bigC = new Roller(big, 'c');
  const bigIst = el('div', 'ist', big, 'IST');
  const track = el('div', 'track', big);
  const trackDot = el('b', '', track);
  el('span', '', track, '16:00').style.left = '0';
  const trackEnd = el('span', '', track, '20:00');
  trackEnd.style.right = '0';

  const cond = el('div', 'L card cond', root);
  const condLab = el('div', 'lab', cond, COPY.conduct);
  const condNum = el('div', 'num', cond, '75');
  const condLow = el('div', 'low', cond, COPY.conductLow);

  const title = el('div', 'L ttl', root);
  const titleH = el('h1', '', title, `${COPY.title} <em>${COPY.titleB}</em>`);
  const titleTag = el('div', 'tag', title, COPY.tagline);
  const titleFact = el('div', 'fact', title, COPY.fact);
  const titleUrl = el('div', 'url', title, COPY.url);

  const close = el('div', 'L card big close', root);
  const closeC = new Roller(close, 'c');
  const closeNote = el('div', 'note', close, COPY.note.map((s) => `<p>${s}</p>`).join(''));
  const closeUrl = el('div', 'url', close, COPY.url);
  const closeLate = el('div', 'late', close, COPY.lateAgain);
  const flash = el('div', 'L flash', root);

  const counts: Record<string, number> = {};
  const show = (e: HTMLElement, on: boolean) => {
    e.style.display = on ? '' : 'none';
  };

  // section changes get a whip (a blur that settles) and a white pop; the drop and the floodlights pop hardest
  const WHIPS = [4, 8, 12, 16, 22, 30, 36];
  const lastShot = SHOTS[SHOTS.length - 1];
  const leagueAt = (t: number) => t >= MARKS.lights[0] && t < MARKS.spin[0];

  /** the ticks of the open and the close: the reading at `t`, the one before, and how far the roll has gone */
  const tickAt = (t: number, from: number, to: number) => {
    const list = TICKS.filter((x) => x.at >= from && x.at < to);
    let i = -1;
    for (let j = 0; j < list.length; j++) if (t >= list[j].at) i = j;
    if (i < 0) return { prev: list[0].text, cur: list[0].text, k: 1, since: 9 };
    const since = t - list[i].at;
    return { prev: (list[i - 1] ?? list[i]).text, cur: list[i].text, k: since / 0.14, since };
  };

  async function frame(n: number): Promise<void> {
    const t = n / FPS;

    // FOOTAGE: the shot on now; under the spin and the title the last frame of the film, blurred
    const on = shotAt(t);
    const tail = !on && t >= MARKS.spin[0] && t < MARKS.title[1];
    const shot = on?.shot ?? (tail ? lastShot : undefined);
    const count = shot ? counts[shot.id] ?? 0 : 0;
    let src = '';
    if (shot && count) {
      const f = on ? Math.min(on.frame, count - 3) : count - 3;
      src = `/__frames/${fmt}/${shot.id}/${String(Math.max(0, f)).padStart(4, '0')}.jpg`;
    }
    show(foot, !!src);
    if (src && !img.src.endsWith(src)) {
      img.src = src;
      await img.decode().catch(() => undefined);
    }
    const hour = hourAt(t);
    if (shot) {
      const k = on ? clamp01(on.frame / Math.max(1, shot.len * FPS)) : 1;
      const push = shot.cam ? 1.0 : 1.0 + 0.05 * k;
      // the drop and the league: every beat kicks the picture a little
      const hot = (t >= MARKS.drop && t < MARKS.lapse[0]) || (t >= 36 && t < MARKS.spin[0]);
      const kick = hot ? 1 + 0.016 * Math.exp(-(t % BEAT) * 14) : 1;
      const sinceWhip = Math.min(...WHIPS.map((w) => (t >= w ? t - w : 9)));
      const whip = sinceWhip < 0.16 ? 1 - sinceWhip / 0.16 : 0;
      let blur = 9 * whip;
      let bright = 1;
      if (tail) {
        blur = 5 + 10 * ramp(t, MARKS.spin[0], MARKS.spin[0] + 0.5);
        bright = 0.42;
      }
      // the floodlights: dark, then a bank a beat, each with a flicker
      if (on && t >= MARKS.lights[0] && t < 36) {
        const banks = MARKS.lights.filter((x) => t >= x).length;
        const last = MARKS.lights[banks - 1] ?? 0;
        const flick = t - last < 0.12 ? (Math.floor((t - last) * 60) % 2 ? 0.55 : 1) : 1;
        bright *= [0.08, 0.36, 0.66, 1][banks] * flick;
      }
      const g = isLeague(shot) ? null : gradeAt(hour ?? 12);
      const base = g
        ? `contrast(${g.con.toFixed(3)}) saturate(${g.sat.toFixed(3)}) brightness(${(g.bri * bright).toFixed(3)}) sepia(${g.sep.toFixed(3)})`
        : `contrast(1.15) saturate(1.3) brightness(${bright.toFixed(3)})`;
      img.style.transform = `scale(${(push * kick * (1 + 0.06 * whip)).toFixed(4)})`;
      img.style.filter = `${base}${blur > 0.05 ? ` blur(${blur.toFixed(1)}px)` : ''}`;
      wash.style.background = g ? `linear-gradient(180deg,${rgba(g.top)},${rgba(g.bot)})` : 'linear-gradient(90deg,rgba(40,110,255,.22),rgba(255,120,20,.22))';
    }
    show(wash, !!src);
    show(vig, !!src);
    if (n % 3 === 0) grainInto(grain, n / 3);

    // the timelapse is letterboxed (the landscape cut only)
    const [l0, l1] = MARKS.lapse;
    const lb = land ? ((H - W / 2.39) / 2) * Math.min(ramp(t, l0, l0 + 0.4), 1 - ramp(t, l1 - 0.2, l1)) : 0;
    barTop.style.cssText = `top:0;height:${lb.toFixed(1)}px`;
    barBot.style.cssText = `bottom:0;height:${lb.toFixed(1)}px`;
    const inLapse = t >= l0 && t < l1;
    show(mark, !!on && !tail);

    // THE BADGE: the shot's clock, rolling from the one before at each cut
    const s = SLAMS.find((x) => t >= x.a && t < x.b);
    const badgeOn = !!on && !inLapse && !s;
    show(badge, badgeOn);
    if (badgeOn && on) {
      const i = SHOTS.indexOf(on.shot);
      const prev = SHOTS[i - 1];
      const fresh = !prev || prev.at + prev.len < on.shot.at - 0.01;
      badgeT.set(fresh ? on.shot.clock : prev.clock, on.shot.clock, (t - on.shot.at) / 0.3);
      badgeP.textContent = on.shot.place;
      const sinceIn = t - (fresh || (prev && prev.place !== on.shot.place) ? on.shot.at : -9);
      badge.style.opacity = String(ramp(sinceIn, 0, 0.12));
    }

    // THE LINE: a word a sixteenth, the last on a sticker
    const c = LINES.find((x) => t >= x.a && t < x.b);
    show(line, !!c);
    if (c) {
      const words = c.text.split(' ');
      if (line.dataset.text !== c.text) {
        line.dataset.text = c.text;
        line.innerHTML = '';
        words.forEach((w, i) => el('span', i === words.length - 1 ? 'w stk' : 'w', line, w));
      }
      const tone = TONE[c.tone ?? 'white'];
      line.style.setProperty('--tone', c.tone && c.tone !== 'white' ? tone : '#ffffff');
      const spans = [...line.children] as HTMLElement[];
      spans.forEach((sp, i) => {
        const u = t - c.a - i * (BEAT / 4);
        sp.style.opacity = String(ramp(u, 0, 0.04));
        const last = i === spans.length - 1;
        sp.style.transform = `${last ? 'skewX(-8deg) ' : ''}scale(${(1.3 - 0.3 * outBack(u / 0.2)).toFixed(3)}) translateY(${((1 - outCubic(u / 0.2)) * 18).toFixed(1)}px)`;
      });
      const left = c.b - t;
      line.style.opacity = String(ramp(left, 0, 0.16));
      line.style.transform = `translateY(${((1 - ramp(left, 0, 0.16)) * 14).toFixed(1)}px)`;
      if (land) line.style.bottom = `${Math.max(lb, 0) + H * 0.085}px`;
    }

    // SLAMS over the league's one-second cuts
    show(slam, !!s);
    show(slamDim, !!s);
    if (s) {
      const u = t - s.a;
      slam.textContent = s.text;
      slam.style.color = TONE[s.tone ?? 'white'];
      slam.style.transform = `scale(${(1.4 - 0.4 * outCubic(u / 0.14)).toFixed(3)}) translateX(${(Math.sin(u * 90) * 7 * Math.exp(-u * 12)).toFixed(1)}px)`;
      slam.style.opacity = String(ramp(u, 0, 0.04) * (1 - ramp(t, s.b - 0.06, s.b)));
      slamDim.style.opacity = String(0.34 * ramp(u, 0, 0.06));
    }

    // THE BIG CLOCK: the open's ticks, the timelapse, the spin round to 08:59
    const [o0, o1] = MARKS.open;
    const [sp0, sp1] = MARKS.spin;
    const bigOn = t < o1 || inLapse || (t >= sp0 && t < sp1);
    show(big, bigOn);
    if (bigOn) {
      show(bigK, t < o1);
      show(track, inLapse);
      show(bigIst, !inLapse);
      big.style.background = t < o1 ? '#000' : '';
      bigC.root.style.color = '#fff';
      bigC.root.style.transform = '';
      big.style.opacity = '1';
      if (t < o1) {
        const tk = tickAt(t, o0, o1);
        bigC.set(tk.prev, tk.cur, tk.k);
        bigK.style.opacity = String(ramp(t, 0.2, 0.8));
        // the last second: the clock tightens, the seconds glow red
        const tense = ramp(t, 3, 4);
        bigC.root.style.transform = `scale(${(1 + 0.08 * tense + 0.03 * Math.exp(-tk.since * 10)).toFixed(4)})`;
        bigC.root.style.color = tense > 0 ? `rgb(255,${Math.round(255 - 150 * tense)},${Math.round(255 - 160 * tense)})` : '#fff';
        big.style.opacity = String(ramp(t, 0, 0.25));
      } else if (inLapse) {
        const h = hourAt(t) ?? 16;
        const txt = hhmm(h);
        bigC.set(txt, txt, 1);
        const k = (h - 16) / 4;
        trackDot.style.left = `${(k * 100).toFixed(2)}%`;
        const gold = [255, 201, 60];
        const moon = [190, 215, 255];
        trackDot.style.background = `rgb(${gold.map((v, j) => Math.round(mix(v, moon[j], ramp(k, 0.55, 0.95)))).join(',')})`;
        trackDot.style.boxShadow = `0 0 calc(var(--u)*2) ${trackDot.style.background}`;
        // in on the cut, out under the last line
        big.style.opacity = String(ramp(t, l0 + 0.25, l0 + 0.7) * (1 - ramp(t, 26.6, 27.0)) * 0.94);
      } else {
        // 21:08 round the night to 08:59, fast in the middle
        const u = ramp(t, sp0, sp1 - 0.1);
        const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
        const h = 21 + 8 / 60 + e * (11 + 51 / 60);
        const txt = hhmm(h);
        bigC.set(txt, txt, 1);
        bigC.root.style.textShadow = `0 ${(-26 * Math.sin(Math.PI * u)).toFixed(1)}px 6px rgba(255,255,255,.25),0 ${(26 * Math.sin(Math.PI * u)).toFixed(1)}px 6px rgba(255,255,255,.25)`;
        big.style.opacity = String(ramp(t, sp0, sp0 + 0.08) * (1 - ramp(t, sp1 - 0.06, sp1)));
      }
    }

    // CONDUCT crashes to 12 on black
    const [c0, c1] = MARKS.conduct;
    show(cond, t >= c0 && t < c1);
    if (t >= c0 && t < c1) {
      const u = t - c0;
      condNum.textContent = String(Math.round(75 - 63 * outCubic(u / 0.5)));
      const red = ramp(u, 0.1, 0.5);
      condNum.style.color = `rgb(255,${Math.round(255 - 200 * red)},${Math.round(255 - 210 * red)})`;
      const split = (2 + 12 * ramp(u, 0.4, 1)) * (0.6 + 0.4 * Math.sin(u * 50));
      condNum.style.textShadow = `${split.toFixed(1)}px 0 rgba(0,200,255,.7),${(-split).toFixed(1)}px 0 rgba(255,0,60,.7)`;
      condNum.style.transform = `translate(${(Math.sin(u * 77) * split * 0.6).toFixed(1)}px,${(Math.cos(u * 61) * split * 0.4).toFixed(1)}px)`;
      condLab.style.opacity = String(ramp(u, 0, 0.1));
      const st = u - 0.55;
      condLow.style.opacity = String(ramp(st, 0, 0.03));
      condLow.style.transform = `rotate(-5deg) scale(${(1.8 - 0.8 * outCubic(st / 0.12)).toFixed(3)})`;
      cond.style.background = `radial-gradient(ellipse at center,rgba(${Math.round(120 * red * (0.6 + 0.4 * Math.sin(u * 22)))},0,0,1),#000 70%)`;
    }

    // THE TITLE, over the last picture blurred
    const [t0, t1] = MARKS.title;
    show(title, t >= t0 && t < t1);
    if (t >= t0 && t < t1) {
      const u = t - t0;
      titleH.style.letterSpacing = `${(0.2 - 0.2 * outCubic(u / 0.8)).toFixed(3)}em`;
      titleH.style.opacity = String(ramp(u, 0, 0.12));
      titleH.style.transform = `scale(${(1.12 - 0.12 * outCubic(u / 0.5)).toFixed(4)})`;
      const tg = u - BEAT * 2;
      titleTag.style.opacity = String(ramp(tg, 0, 0.04));
      titleTag.style.transform = `skewX(-8deg) scale(${(1.3 - 0.3 * outBack(tg / 0.2)).toFixed(3)})`;
      titleFact.style.opacity = String(ramp(u, BEAT * 3.5, BEAT * 4.2));
      titleUrl.style.opacity = String(ramp(u, BEAT * 4, BEAT * 4.7));
      title.style.opacity = String(1 - ramp(t, t1 - 0.2, t1));
    }

    // THE CLOSE: the note, the clock ticking back to nine, the bell, black
    const [k0, k1] = MARKS.close;
    show(close, t >= k0 && t < k1 - 0.07);
    if (t >= k0) {
      const u = t - k0;
      const tk = tickAt(t, k0, k1);
      closeC.set(tk.prev, tk.cur, tk.k);
      const nine = t >= 47.5;
      closeC.root.style.color = nine ? '#ff3b30' : '#fff';
      closeC.root.style.transform = nine ? `translateX(${(Math.sin((t - 47.5) * 140) * 9 * Math.exp(-(t - 47.5) * 5)).toFixed(1)}px)` : '';
      closeC.root.style.opacity = String(ramp(u, 0, 0.2));
      closeNote.style.opacity = String(ramp(u, 0.15, 0.6));
      closeUrl.style.opacity = String(ramp(u, 0.5, 0.9));
      const late = t - 46.5;
      show(closeLate, late >= 0);
      closeLate.style.transform = `translateX(-50%) rotate(-4deg) scale(${(1.6 - 0.6 * outCubic(late / 0.12)).toFixed(3)})`;
    }

    // white pops: the bell's cut, the section whips, the drop hardest, each floodlight bank a little
    const pop = (at: number, v: number) => (t >= at && t - at < 0.3 ? v * Math.exp(-(t - at) * 14) : 0);
    let f = Math.max(...WHIPS.map((w) => pop(w, 0.38)), pop(MARKS.drop, 0.9), pop(4, 0.85), pop(MARKS.title[0], 0.7));
    if (leagueAt(t)) f = Math.max(f, ...MARKS.lights.map((x) => pop(x, 0.22)));
    flash.style.opacity = String(f);

    await new Promise((r) => requestAnimationFrame(() => r(undefined)));
  }

  const api = { ready: false, frame, length: Math.round(LENGTH * FPS) };
  (window as unknown as { __trailer: typeof api }).__trailer = api;
  fetch(`/__frames/${fmt}/manifest.json`)
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then(async (m: Record<string, number>) => {
      Object.assign(counts, m);
      await document.fonts.ready;
      await frame(0);
      api.ready = true;
    });
}

/** `?teaser=1` in a browser: the rendered film, if the site carries one */
function mountPlayer(host: HTMLElement): void {
  host.innerHTML = '';
  const wrap = el('div', '', host);
  wrap.style.cssText = `position:fixed;inset:0;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;color:#ccc;font:15px ${FONT_BODY}`;
  const v = el('video', '', wrap);
  v.src = 'trailer.mp4';
  v.controls = true;
  v.autoplay = true;
  v.playsInline = true;
  v.style.cssText = 'max-width:100%;max-height:88vh;background:#000';
  v.onerror = () => {
    v.remove();
    el('div', '', wrap, 'The teaser is rendered with <code>npm run trailer</code>; this build does not carry the video yet.');
  };
  const back = el('a', '', wrap, '← Back to the game');
  back.href = location.pathname;
  back.style.color = '#ffc93c';
}
