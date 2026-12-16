import { BAR, BEAT, CAPTIONS, DISCLAIMER, FPS, LENGTH, MARKS, SHOTS, SLAMS, bar, shotAt, type Shot, type Tone } from './edit';
import { renderScoreWav } from './score';

/**
 * `?teaser=1&fmt=land|port`: the trailer's compositor, driven frame by frame by `scripts/trailer.mjs`. It draws no 3D: the footage is the
 * frames the recorder captured from the game (served at `/__frames/<fmt>/<shot>/NNNN.jpg`), and over them the grade, grain, letterbox,
 * lower-thirds, slams, the conduct riser, the Blue and Orange curtain and the title cards. `frame(n)` sets the whole picture for frame n and
 * resolves once it is painted, so the same n always gives the same picture. Without `fmt` it plays `trailer.mp4` if the site has one.
 * The trailer's words are its own (edit.ts) and English only.
 */

type Fmt = 'land' | 'port';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const outCubic = (k: number) => 1 - (1 - clamp01(k)) ** 3;
const inCubic = (k: number) => clamp01(k) ** 3;
const outBack = (k: number) => {
  const x = clamp01(k) - 1;
  return 1 + 2.4 * x * x * x + 1.4 * x * x;
};

const TONE: Record<Tone, string> = { white: '#ffffff', gold: '#f5c542', red: '#ff4433', blue: '#3d8bff' };
const GRADE: Record<NonNullable<Shot['grade']>, { filter: string; wash: string }> = {
  day: { filter: 'contrast(1.08) saturate(1.16)', wash: 'linear-gradient(180deg,rgba(255,190,120,.16),rgba(20,90,130,.18))' },
  gold: { filter: 'contrast(1.07) saturate(1.22) sepia(.1)', wash: 'linear-gradient(180deg,rgba(255,170,80,.26),rgba(90,40,20,.16))' },
  dusk: { filter: 'contrast(1.12) saturate(1.2)', wash: 'linear-gradient(180deg,rgba(150,90,200,.18),rgba(255,120,60,.18))' },
  night: { filter: 'contrast(1.16) saturate(1.28) brightness(.97)', wash: 'linear-gradient(180deg,rgba(30,60,160,.22),rgba(255,170,60,.14))' },
  arena: { filter: 'contrast(1.15) saturate(1.3)', wash: 'linear-gradient(90deg,rgba(40,110,255,.2),rgba(255,120,20,.2))' },
};

const FONT_HEAD = `'Bahnschrift SemiBold Condensed','Bahnschrift Condensed',Bahnschrift,'Arial Narrow',Impact,sans-serif`;
const FONT_BODY = `'Segoe UI',Bahnschrift,Arial,sans-serif`;

const CSS = (fmt: Fmt) => `
html,body{margin:0;background:#000;overflow:hidden}
#boot{display:none!important}
.tz{position:fixed;inset:0;background:#000;overflow:hidden;color:#fff;--u:${fmt === 'land' ? 10.8 : 10.8}px;font-family:${FONT_HEAD}}
.tz *{box-sizing:border-box}
.L{position:absolute;inset:0;pointer-events:none}
.foot{overflow:hidden}
.foot img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;will-change:transform,filter}
.wash{mix-blend-mode:soft-light}
.vig{background:radial-gradient(ellipse at 50% 48%,transparent 52%,rgba(0,0,0,.62) 100%)}
.grain{width:100%;height:100%;mix-blend-mode:overlay;opacity:.08}
.bar{position:absolute;left:0;right:0;background:#000}
.flash{background:#fff}
.mark{top:calc(var(--u)*3.2);left:calc(var(--u)*4);right:calc(var(--u)*4);bottom:auto;display:flex;justify-content:space-between;font-family:${FONT_BODY};font-size:calc(var(--u)*1.25);letter-spacing:.32em;font-weight:600;color:rgba(255,255,255,.72);text-shadow:0 1px 4px rgba(0,0,0,.8)}
.cap{position:absolute;${fmt === 'land' ? 'left:calc(var(--u)*7);' : 'left:calc(var(--u)*6);right:calc(var(--u)*6);'}display:flex;flex-direction:column;align-items:flex-start;gap:calc(var(--u)*.6)}
.cap .k{font-family:${FONT_BODY};font-weight:700;font-size:calc(var(--u)*${fmt === 'land' ? 1.45 : 1.9});letter-spacing:.34em;color:#f5c542;text-shadow:0 2px 6px rgba(0,0,0,.9);padding-left:calc(var(--u)*1.6)}
.cap .m{position:relative;font-size:calc(var(--u)*${fmt === 'land' ? 5.4 : 6.2});line-height:.95;letter-spacing:.02em;font-weight:700;text-transform:uppercase;padding:calc(var(--u)*.5) calc(var(--u)*1.4) calc(var(--u)*.45) calc(var(--u)*1.6);background:linear-gradient(90deg,rgba(0,0,0,.72),rgba(0,0,0,.4) 80%,transparent);text-shadow:0 3px 0 rgba(0,0,0,.55)}
.cap .m::before{content:'';position:absolute;left:0;top:0;bottom:0;width:calc(var(--u)*.55);background:var(--tone)}
.slam{display:flex;align-items:center;justify-content:center;text-align:center;font-size:calc(var(--u)*${fmt === 'land' ? 15 : 13});font-weight:700;letter-spacing:.02em;line-height:.9;text-transform:uppercase;text-shadow:0 0 calc(var(--u)*4) rgba(0,0,0,.6),0 calc(var(--u)*.6) 0 rgba(0,0,0,.5);padding:0 calc(var(--u)*5)}
.card{background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 calc(var(--u)*${fmt === 'land' ? 18 : 8})}
.card .kick{font-family:${FONT_BODY};font-weight:700;letter-spacing:.42em;color:#f5c542;font-size:calc(var(--u)*2.2);margin-bottom:calc(var(--u)*3)}
.card .line{font-family:${FONT_BODY};font-weight:300;font-size:calc(var(--u)*${fmt === 'land' ? 4.2 : 4.4});line-height:1.35;color:#f2f2f2}
.card .small{font-family:${FONT_BODY};font-size:calc(var(--u)*${fmt === 'land' ? 2.1 : 2.4});line-height:1.55;color:#a8a8a8;margin-top:calc(var(--u)*3.2);max-width:calc(var(--u)*80)}
.card .rule{height:calc(var(--u)*.35);background:#f5c542;margin:calc(var(--u)*2.6) auto}
.riser .lab{font-family:${FONT_BODY};font-weight:700;letter-spacing:.5em;font-size:calc(var(--u)*3);color:#bbb}
.riser .num{font-size:calc(var(--u)*30);font-weight:700;line-height:.9;font-variant-numeric:tabular-nums}
.riser .low{font-size:calc(var(--u)*5);letter-spacing:.2em;border:calc(var(--u)*.5) solid #ff3b30;color:#ff3b30;padding:0 calc(var(--u)*2);transform:rotate(-5deg)}
.cur{position:absolute;top:-5%;bottom:-5%;width:58%}
.cur.l{left:0;background:linear-gradient(100deg,#0a2fd6,#1f6bff 70%,#4b8dff);clip-path:polygon(0 0,100% 0,86% 100%,0 100%)}
.cur.r{right:0;background:linear-gradient(80deg,#ffb04a,#ff7a12 40%,#e05400);clip-path:polygon(14% 0,100% 0,100% 100%,0 100%)}
.ct{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;text-shadow:0 calc(var(--u)*.6) 0 rgba(0,0,0,.35)}
.ct b{font-size:calc(var(--u)*${fmt === 'land' ? 12 : 10.5});font-weight:700;line-height:.9;letter-spacing:.01em}
.ct span{font-family:${FONT_BODY};font-weight:700;font-size:calc(var(--u)*2.1);letter-spacing:.42em;margin-top:calc(var(--u)*2)}
.ttl{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.ttl h1{margin:0;font-weight:700;font-size:calc(var(--u)*${fmt === 'land' ? 17 : 15});line-height:.88;white-space:nowrap}
.ttl h1 em{font-style:normal;color:#f5c542}
.ttl .out{margin-top:calc(var(--u)*2.4);background:#f5c542;color:#111;font-size:calc(var(--u)*4.4);font-weight:700;letter-spacing:.12em;padding:calc(var(--u)*.4) calc(var(--u)*2.4);transform:skewX(-10deg)}
.ttl .url{margin-top:calc(var(--u)*2.6);font-family:${FONT_BODY};font-weight:600;font-size:calc(var(--u)*2.6);letter-spacing:.16em}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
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

export function mountTrailer(host: HTMLElement): void {
  const q = new URLSearchParams(location.search);
  const fmtParam = q.get('fmt');
  (window as unknown as { __renderTeaserScore: () => Promise<string> }).__renderTeaserScore = renderScoreWav;
  (window as unknown as { __boot?: { done(): void } }).__boot?.done();
  if (fmtParam !== 'land' && fmtParam !== 'port') return mountPlayer(host);
  const fmt: Fmt = fmtParam;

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
  const mark = el('div', 'L mark', root, '<span>IN-GAME FOOTAGE</span><span>DEMO BUILD</span>');
  const cap = el('div', 'cap', root);
  const capK = el('div', 'k', cap);
  const capM = el('div', 'm', cap);
  const slamDim = el('div', 'L', root);
  slamDim.style.background = '#000';
  const slam = el('div', 'L slam', root);

  const curL = el('div', 'cur l', root);
  const curR = el('div', 'cur r', root);
  const curT = el('div', 'L ct', root, '<b>GROUND-U<br>GETHU CUP</b><span>MVIT GROUND LEAGUE · 4 v 4</span>');

  const open = el('div', 'L card', root);
  const openK = el('div', 'kick', open, 'A STUDENT FAN PROJECT');
  const openLines = DISCLAIMER.open.map((s) => el('div', 'line', open, s));
  const openSmall = el('div', 'small', open, DISCLAIMER.openSmall);

  const riser = el('div', 'L card riser', root);
  const riserLab = el('div', 'lab', riser, 'CAMPUS CONDUCT');
  const riserNum = el('div', 'num', riser, '75');
  const riserLow = el('div', 'low', riser, 'TOO LOW');

  const title = el('div', 'L ttl', root);
  const titleH = el('h1', '', title, 'MVIT <em>WORLD</em>');
  const titleOut = el('div', 'out', title, 'DEMO OUT NOW');
  const titleUrl = el('div', 'url', title, DISCLAIMER.url);

  const close = el('div', 'L card', root);
  const closeH = el('div', 'kick', close, 'MVIT WORLD');
  const closeUrl = el('div', 'line', close, DISCLAIMER.url);
  const closeRule = el('div', 'rule', close);
  const closeSmall = el('div', 'small', close, DISCLAIMER.close);
  const flash = el('div', 'L flash', root);

  const counts: Record<string, number> = {};
  const show = (e: HTMLElement, on: boolean) => {
    e.style.display = on ? '' : 'none';
  };

  // the hard cuts that get a white pop: the drop, and the Ground League cuts
  const pops = [MARKS.drop, ...SHOTS.filter((s) => s.grade === 'arena').map((s) => s.at)];
  const lastShot = SHOTS[SHOTS.length - 1];
  const letterbox = (t: number) => {
    if (fmt === 'port') return 0;
    const full = (H - W / 2.39) / 2;
    const k = (a: number, b: number) => Math.min(ramp(t, a, a + 0.3), 1 - ramp(t, b - 0.15, b));
    return full * Math.max(k(MARKS.open[1], MARKS.riser[0]), k(bar(19), MARKS.curtain[0] + 0.2));
  };

  async function frame(n: number): Promise<void> {
    const t = n / FPS;

    // the footage: the shot on now, or under the end cards the last frame of the film, blurred
    const on = shotAt(t);
    const tail = t >= MARKS.title[0] - BEAT * 2 && !on;
    const shot = on?.shot ?? (tail ? lastShot : t >= MARKS.curtain[0] && t < MARKS.curtain[1] ? SHOTS.find((s) => s.id === 'star') : undefined);
    const count = shot ? counts[shot.id] ?? 0 : 0;
    let src = '';
    if (shot && count) {
      const f = on ? Math.min(on.frame, count - 1) : count - 3;
      src = `/__frames/${fmt}/${shot.id}/${String(Math.max(0, f)).padStart(4, '0')}.jpg`;
    }
    show(foot, !!src);
    if (src && !img.src.endsWith(src)) {
      img.src = src;
      await img.decode().catch(() => undefined);
    }
    if (shot) {
      const k = on ? clamp01(on.frame / Math.max(1, shot.len * FPS)) : 1;
      const push = shot.cam ? 1.0 : 1.0 + 0.05 * k;
      // after the drop every beat kicks the picture a little
      const sinceBeat = t >= MARKS.drop && t < MARKS.title[0] ? ((t - MARKS.drop) % BEAT) : 9;
      const kick = 1 + 0.014 * Math.exp(-sinceBeat * 14);
      const blur = tail ? 4 + 10 * ramp(t, MARKS.title[0] - BEAT * 2, MARKS.title[0]) : 0;
      img.style.transform = `scale(${(push * kick).toFixed(4)})`;
      img.style.filter = `${GRADE[shot.grade ?? 'day'].filter}${tail ? ` blur(${blur.toFixed(1)}px) brightness(.45)` : ''}`;
      wash.style.background = GRADE[shot.grade ?? 'day'].wash;
    }
    show(wash, !!src);
    show(vig, !!src);
    show(grain, true);
    if (n % 3 === 0) grainInto(grain, n / 3); // a new grain every third frame: lighter on the encoder, still alive

    const lb = letterbox(t);
    barTop.style.cssText = `top:0;height:${lb.toFixed(1)}px`;
    barBot.style.cssText = `bottom:0;height:${lb.toFixed(1)}px`;
    show(mark, !!on && t > MARKS.open[1] + 0.4 && t < MARKS.title[0] - BEAT * 2);
    mark.style.top = `${lb + 34}px`;

    // lower-thirds
    const c = CAPTIONS.find((x) => t >= x.a && t < x.b);
    show(cap, !!c);
    if (c) {
      const u = t - c.a;
      const left = c.b - t;
      capK.textContent = c.kicker ?? '';
      show(capK, !!c.kicker);
      capM.textContent = c.text;
      capM.style.setProperty('--tone', TONE[c.tone ?? 'gold']);
      capM.style.color = c.tone === 'red' ? '#ff6a5c' : '#fff';
      const reveal = outCubic(u / 0.32);
      capM.style.clipPath = `inset(0 ${((1 - reveal) * 100).toFixed(1)}% 0 0)`;
      capK.style.opacity = String(ramp(u, 0.12, 0.35));
      capK.style.transform = `translateX(${((1 - outCubic((u - 0.1) / 0.3)) * -30).toFixed(1)}px)`;
      cap.style.opacity = String(ramp(left, 0, 0.18));
      cap.style.transform = `translateX(${((1 - ramp(left, 0, 0.18)) * -24).toFixed(1)}px)`;
      cap.style.bottom = fmt === 'land' ? `${Math.max(lb, 0) + H * 0.085}px` : `${H * 0.16}px`;
    }

    // full-screen words
    const s = SLAMS.find((x) => t >= x.a && t < x.b);
    show(slam, !!s);
    show(slamDim, !!s);
    if (s) {
      const u = t - s.a;
      slam.textContent = s.text;
      slam.style.color = TONE[s.tone ?? 'white'];
      slam.style.transform = `scale(${(1.35 - 0.35 * outCubic(u / 0.16)).toFixed(3)}) translateX(${(Math.sin(u * 90) * 6 * Math.exp(-u * 12)).toFixed(1)}px)`;
      slam.style.opacity = String(ramp(u, 0, 0.05));
      slamDim.style.opacity = String(0.5 * ramp(u, 0, 0.08));
    }

    // the disclaimer that opens the film
    const [o0, o1] = MARKS.open;
    show(open, t < o1);
    if (t < o1) {
      const fade = 1 - ramp(t, o1 - 0.4, o1);
      openK.style.opacity = String(ramp(t, 0.15, 0.6) * fade);
      openLines.forEach((l, i) => {
        const a = 0.55 + i * 0.55;
        l.style.opacity = String(ramp(t, a, a + 0.5) * fade);
        l.style.transform = `translateY(${((1 - outCubic((t - a) / 0.6)) * 14).toFixed(1)}px)`;
      });
      openSmall.style.opacity = String(ramp(t, 1.9, 2.4) * fade);
      void o0;
    }

    // the riser: conduct falls, the stamp, then the drop
    const [r0, r1] = MARKS.riser;
    show(riser, t >= r0 && t < r1);
    if (t >= r0 && t < r1) {
      const u = t - r0;
      const val = Math.round(75 - 63 * outCubic(u / (BAR * 0.55)));
      riserNum.textContent = String(val);
      const red = ramp(u, BAR * 0.2, BAR * 0.55);
      riserNum.style.color = `rgb(255,${Math.round(255 - 200 * red)},${Math.round(255 - 210 * red)})`;
      const split = (2 + 10 * ramp(u, BAR * 0.5, BAR)) * (0.6 + 0.4 * Math.sin(u * 50));
      riserNum.style.textShadow = `${split.toFixed(1)}px 0 rgba(0,200,255,.7),${(-split).toFixed(1)}px 0 rgba(255,0,60,.7)`;
      riserNum.style.transform = `translate(${(Math.sin(u * 77) * split * 0.6).toFixed(1)}px,${(Math.cos(u * 61) * split * 0.4).toFixed(1)}px)`;
      riserLab.style.opacity = String(ramp(u, 0, 0.2));
      const st = u - BAR * 0.58;
      riserLow.style.opacity = String(ramp(st, 0, 0.04));
      riserLow.style.transform = `rotate(-5deg) scale(${(1.8 - 0.8 * outCubic(st / 0.14)).toFixed(3)})`;
      riser.style.background = `radial-gradient(ellipse at center,rgba(${Math.round(110 * red * (0.6 + 0.4 * Math.sin(u * 16)))},0,0,1),#000 70%)`;
    }

    // the curtain: Blue and Orange slam shut, hold on the cup's name, open on the floodlights
    const [c0, c1] = MARKS.curtain;
    const close01 = t < c0 ? 0 : t < c0 + 0.28 ? inCubic(ramp(t, c0, c0 + 0.28)) : t < c1 - 0.32 ? 1 : 1 - outCubic(ramp(t, c1 - 0.32, c1));
    show(curL, close01 > 0);
    show(curR, close01 > 0);
    show(curT, close01 > 0.999 || (t > c0 && t < c1 - 0.32));
    curL.style.transform = `translateX(${((close01 - 1) * 105).toFixed(2)}%)`;
    curR.style.transform = `translateX(${((1 - close01) * 105).toFixed(2)}%)`;
    if (t > c0 + 0.2 && t < c1) {
      const u = t - c0 - 0.24;
      curT.style.opacity = String(ramp(u, 0, 0.05) * (1 - ramp(t, c1 - 0.34, c1 - 0.25)));
      curT.style.transform = `scale(${(1.25 - 0.25 * outBack(u / 0.3)).toFixed(3)})`;
    }

    // the title, over the last picture blurred
    const [t0, t1] = MARKS.title;
    show(title, t >= t0 && t < t1);
    if (t >= t0 && t < t1) {
      const u = t - t0;
      titleH.style.letterSpacing = `${(0.32 - 0.3 * outCubic(u / 0.9)).toFixed(3)}em`;
      titleH.style.opacity = String(ramp(u, 0, 0.25));
      titleOut.style.opacity = String(ramp(u, BEAT * 2, BEAT * 2 + 0.08));
      titleOut.style.transform = `skewX(-10deg) scale(${(1.3 - 0.3 * outCubic((u - BEAT * 2) / 0.15)).toFixed(3)})`;
      titleUrl.style.opacity = String(ramp(u, BEAT * 3.5, BEAT * 4.2));
      title.style.opacity = String(1 - ramp(t, t1 - 0.25, t1));
    }

    // the closing card
    const [k0, k1] = MARKS.close;
    show(close, t >= k0);
    if (t >= k0) {
      const u = t - k0;
      const fade = 1 - ramp(t, k1 - 0.5, k1 - 0.05);
      closeH.style.opacity = String(ramp(u, 0.1, 0.5) * fade);
      closeUrl.style.opacity = String(ramp(u, 0.3, 0.7) * fade);
      closeRule.style.width = `${(outCubic((u - 0.3) / 0.8) * 30).toFixed(1)}%`;
      closeRule.style.opacity = String(fade);
      closeSmall.style.opacity = String(ramp(u, 0.7, 1.2) * fade);
    }

    // white pops on the hardest cuts and as the drop lands
    const since = Math.min(...pops.map((p) => (t >= p ? t - p : 9)));
    flash.style.opacity = String(since < 0.3 ? (since === t - MARKS.drop ? 0.9 : 0.45) * Math.exp(-since * 14) : 0);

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
    el('div', '', wrap, 'The trailer is rendered with <code>npm run trailer</code>; this build does not carry the video yet.');
  };
  const back = el('a', '', wrap, '← Back to the game');
  back.href = location.pathname;
  back.style.color = '#f5c542';
}
