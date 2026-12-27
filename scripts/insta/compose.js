/**
 * The reels' cutting room (`insta/compose.html?reel=<id>`, driven by `scripts/insta.mjs`): one 1080 x 1920 canvas, one picture at a time and
 * always the same for the same time. A reel (`reels/<id>.mjs`) is a list of cuts over the filmed takes plus a `draw(k, t)` for everything on
 * top; `k`, the kit, is what is below. Words stay clear of what Instagram draws over a reel: the top 250, the bottom 430, the right 120
 * beside the buttons.
 */
const [W, H, FPS] = [1080, 1920, 30];
const canvas = document.getElementById('c');
const g = canvas.getContext('2d', { alpha: false });
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const out = (x, p = 3) => 1 - (1 - clamp(x)) ** p;
const into = (x, p = 3) => clamp(x) ** p;
const span = (t, a, b) => clamp((t - a) / (b - a));
/** past the mark and back, once */
const spring = (x) => ((x = clamp(x)), 1 - Math.exp(-6.5 * x) * Math.cos(9.5 * x) * (1 - x));
const noise = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const F = {
  head: (px, w = 800) => `${w} ${px}px Bricolage, sans-serif`,
  body: (px, w = 600) => `${w} ${px}px 'DM Sans', sans-serif`,
  narrow: (px, w = 700) => `${w} ${px}px Bahnschrift, 'Arial Narrow', sans-serif`,
  serif: (px, s = 'italic 400') => `${s} ${px}px Georgia, serif`,
};

// ---------------------------------------------------------------- pictures

const images = new Map();
const metas = {};
/** while collecting, drawing asks for its pictures instead of drawing them */
let wanted = null;
const urlOf = (take, t) => {
  const n = clamp(Math.floor(t * FPS + 1e-4), 0, (metas[take]?.frames ?? 1) - 1);
  return `/__takes/${take}/${String(n).padStart(4, '0')}.jpg`;
};
const load = (url) =>
  new Promise((ok) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = url;
  });

const glowCanvas = document.createElement('canvas');
[glowCanvas.width, glowCanvas.height] = [W / 6, H / 6];
const gg = glowCanvas.getContext('2d');
const stack = document.createElement('canvas');
[stack.width, stack.height] = [W, H];
const sg = stack.getContext('2d', { alpha: false });
const grainTile = document.createElement('canvas');
[grainTile.width, grainTile.height] = [540, 540];
{
  const d = grainTile.getContext('2d');
  const px = d.createImageData(540, 540);
  for (let i = 0, a = 9; i < px.data.length; i += 4) {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    const v = 128 + ((a >>> 24) - 128) * 0.55;
    px.data[i] = px.data[i + 1] = px.data[i + 2] = v;
    px.data[i + 3] = 255;
  }
  d.putImageData(px, 0, 0);
}

const k = {
  g, W, H, FPS, F, clamp, lerp, smooth, out, into, span, spring, noise, emblem: null,

  /**
   * one picture of a take, `t` seconds into it; `zoom` round (`cx`, `cy`), pushed by `x`, `y`, turned by `rot`. `layers`: the same take filmed
   * again at other moments of the show, laid over it wherever it is brighter (a double exposure, as firework photographs are made);
   * `trail`: [pictures, seconds apart, how far down] of its own past the same way, so sparks draw lines in the sky
   */
  shot(take, t, { zoom = 1, cx = W / 2, cy = H / 2, x = 0, y = 0, rot = 0, alpha = 1, filter = 'none', glow = 0, flip = false, layers = [], trail = null } = {}) {
    const url = urlOf(take, t);
    const over = [];
    for (const l of [take, ...layers]) {
      if (l !== take) over.push([urlOf(l, t), 1, H]);
      if (trail) for (let j = 1; j <= trail[0]; j++) over.push([urlOf(l, t - j * trail[1]), 0.85 * (1 - j / (trail[0] + 1)), trail[2]]);
    }
    if (wanted) return void [url, ...over.map((o) => o[0])].forEach((u) => wanted.add(u));
    let img = images.get(url);
    if (!img || alpha <= 0) return;
    if (over.length) {
      sg.globalCompositeOperation = 'source-over';
      sg.globalAlpha = 1;
      sg.drawImage(img, 0, 0, W, H);
      sg.globalCompositeOperation = 'lighten';
      for (const [u, a, to] of over) {
        const i = images.get(u);
        if (!i) continue;
        sg.globalAlpha = a;
        sg.drawImage(i, 0, 0, i.width, (i.height * to) / H, 0, 0, W, to);
      }
      img = stack;
    }
    g.save();
    g.globalAlpha = alpha;
    g.translate(cx + x, cy + y);
    g.rotate(rot);
    g.scale(zoom * (flip ? -1 : 1), zoom);
    g.translate(-cx, -cy);
    if (filter !== 'none') g.filter = filter;
    g.drawImage(img, 0, 0, W, H);
    g.filter = 'none';
    if (glow > 0) {
      gg.filter = 'brightness(0.92) contrast(1.9) blur(5px)';
      gg.drawImage(img, 0, 0, glowCanvas.width, glowCanvas.height);
      gg.filter = 'none';
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = alpha * glow;
      g.imageSmoothingQuality = 'high';
      g.drawImage(glowCanvas, 0, 0, W, H);
    }
    g.restore();
  },

  /**
   * The cuts in order: `{ take, at, len, from, speed, map, zoom: [a, b], shake, join, joinFor, filter, glow }`. `join` is how it comes in:
   * a hard cut, `fade` over the one before, `whip` (both smeared sideways), `flash` (a soft white one), `punch` (it lands a little big)
   */
  cuts(list, t, look = {}) {
    let i = 0;
    while (i < list.length - 1 && t >= list[i + 1].at) i++;
    const draw = (c, extra = {}) => {
      const u = t - c.at;
      const [z0, z1] = c.zoom ?? [1, 1];
      const zoom = lerp(z0, z1, c.ease ? c.ease(clamp(u / c.len)) : clamp(u / c.len)) * (extra.zoom ?? 1);
      const src = c.map ? c.map(u) : (c.from ?? 0) + u * (c.speed ?? 1);
      const s = (typeof c.shake === 'function' ? c.shake(u) : (c.shake ?? 0)) * 1;
      k.shot(c.take, src, {
        ...look, ...c, x: (c.x ?? 0) + (extra.x ?? 0) + (s ? (noise(Math.floor(t * FPS) + 3) - 0.5) * s : 0), y: (c.y ?? 0) + (s ? (noise(Math.floor(t * FPS) + 77) - 0.5) * s : 0),
        zoom: s ? zoom * (1 + s / W) : zoom, alpha: extra.alpha ?? 1,
      });
    };
    const c = list[i];
    const u = t - c.at;
    const d = c.joinFor ?? { fade: 0.6, whip: 0.26, flash: 0.22, punch: 0.3 }[c.join] ?? 0;
    if (c.join === 'fade' && i > 0 && u < d) {
      draw(list[i - 1]);
      draw(c, { alpha: smooth(u / d) });
    } else if (c.join === 'whip' && u < d) {
      const p = 1 - out(u / d, 3);
      const way = c.way ?? 1;
      if (i > 0) draw(list[i - 1], { x: -way * (1 - p) * 420, zoom: 1.25 });
      for (let j = 0; j < 7; j++) draw(c, { x: way * p * 760 + way * p * j * 46, alpha: 1 / (j + 1), zoom: 1 + p * 0.25 });
    } else if (c.join === 'punch' && u < d) draw(c, { zoom: 1 + 0.13 * (1 - out(u / d, 4)) });
    else draw(c);
    if (c.join === 'flash' && u < d && !wanted) k.wash('#fff', 0.75 * (1 - out(u / d, 2)));
    return c;
  },

  wash(colour, alpha) {
    if (wanted || alpha <= 0) return;
    g.save();
    g.globalAlpha = clamp(alpha);
    g.fillStyle = colour;
    g.fillRect(0, 0, W, H);
    g.restore();
  },
  /** dark corners, and a soft floor for words at the top (`top`) or lower down (`foot`) */
  vignette(amount = 0.35, { top = 0, foot = 0 } = {}) {
    if (wanted) return;
    g.save();
    const r = g.createRadialGradient(W / 2, H * 0.48, H * 0.28, W / 2, H * 0.48, H * 0.66);
    r.addColorStop(0, 'rgba(0,0,0,0)');
    r.addColorStop(1, `rgba(0,0,0,${amount})`);
    g.fillStyle = r;
    g.fillRect(0, 0, W, H);
    for (const [a, y0, y1] of [[top, 0, 760], [foot, H, H - 900]]) {
      if (!a) continue;
      const l = g.createLinearGradient(0, y0, 0, y1);
      l.addColorStop(0, `rgba(4,6,14,${a})`);
      l.addColorStop(1, 'rgba(4,6,14,0)');
      g.fillStyle = l;
      g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
    }
    g.restore();
  },
  grain(t, amount = 0.08) {
    if (wanted) return;
    const n = Math.floor(t * FPS);
    g.save();
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = amount;
    const [ox, oy] = [Math.floor(noise(n) * 540), Math.floor(noise(n + 50) * 540)];
    for (let y = -oy; y < H; y += 540) for (let x = -ox; x < W; x += 540) g.drawImage(grainTile, x, y);
    g.restore();
  },

  /** width of a line with its letter spacing */
  wide(s, font, track = 0) {
    g.font = font;
    g.letterSpacing = `${track}px`;
    const w = g.measureText(s).width - track;
    g.letterSpacing = '0px';
    return w;
  },
  text(s, x, y, { font = F.head(80), fill = '#fff', align = 'center', track = 0, alpha = 1, shadow = 0.55, blur = 24, stroke = 0, strokeFill = 'rgba(8,10,20,.9)', scale = 1, rot = 0 } = {}) {
    if (wanted || alpha <= 0) return;
    g.save();
    g.globalAlpha = clamp(alpha);
    g.translate(x, y);
    g.rotate(rot);
    g.scale(scale, scale);
    g.font = font;
    g.textBaseline = 'alphabetic';
    const w = k.wide(s, font, track);
    g.letterSpacing = `${track}px`;
    g.textAlign = 'left';
    const x0 = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
    if (shadow) {
      g.shadowColor = `rgba(0,0,0,${shadow})`;
      g.shadowBlur = blur;
      g.shadowOffsetY = 4;
    }
    if (stroke) {
      g.lineJoin = 'round';
      g.lineWidth = stroke;
      g.strokeStyle = strokeFill;
      g.strokeText(s, x0, 0);
      g.shadowColor = 'transparent';
    }
    g.fillStyle = fill;
    g.fillText(s, x0, 0);
    g.restore();
  },
  /** lines that come in word by word; *a starred word* is in the accent */
  words(t, lines, { at = 0, until = 99, y = 520, x = W / 2, font = F.head(92), size = 92, gap = 1.12, fill = '#fff', accent = '#ffd23f', every = 0.07, align = 'center', stroke = 0, rise = 26, leave = 0.18, shadow = 0.6, track = 0 } = {}) {
    if (wanted || t < at || t > until) return;
    const gone = until < 90 ? span(t, until - leave, until) : 0;
    let n = 0;
    lines.forEach((line, li) => {
      const parts = line.split(' ');
      const plain = parts.map((p) => p.replace(/\*/g, ''));
      const space = k.wide('a a', font, track) - k.wide('aa', font, track);
      const widths = plain.map((p) => k.wide(p, font, track));
      const total = widths.reduce((a, b) => a + b, 0) + space * (parts.length - 1);
      let px = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
      parts.forEach((p, i) => {
        const u = span(t, at + n * every, at + n * every + 0.24);
        const s = 0.7 + 0.3 * spring(u);
        if (u > 0) k.text(plain[i], px + widths[i] / 2, y + li * size * gap + (1 - out(u)) * rise - gone * 20, { font, fill: p.includes('*') ? accent : fill, alpha: out(u * 1.6) * (1 - gone), scale: s, stroke, shadow, track });
        px += widths[i] + space;
        n++;
      });
    });
  },
  panel(x, y, w, h, { fill = '#0c1020', slant = 0, alpha = 1, r = 0 } = {}) {
    if (wanted || alpha <= 0) return;
    g.save();
    g.globalAlpha = clamp(alpha);
    g.fillStyle = fill;
    g.beginPath();
    if (r) g.roundRect(x, y, w, h, r);
    else {
      g.moveTo(x + slant, y);
      g.lineTo(x + w + slant, y);
      g.lineTo(x + w, y + h);
      g.lineTo(x, y + h);
      g.closePath();
    }
    g.fill();
    g.restore();
  },

  /** the last seconds: the name, what it is, where it is */
  end(t, at, { line = 'Walk it on your phone. Free, no download.', kicker = '', dim = 0.72, tint = '#070914' } = {}) {
    if (t < at) return;
    const u = t - at;
    k.wash(tint, dim * smooth(u / 0.45));
    if (wanted) return;
    const e = spring(span(u, 0.1, 0.75));
    if (k.emblem) {
      const s = 300 * (0.7 + 0.3 * e);
      g.save();
      g.globalAlpha = out(span(u, 0.1, 0.35));
      g.shadowColor = 'rgba(255,79,168,.55)';
      g.shadowBlur = 70;
      g.drawImage(k.emblem, W / 2 - s / 2, 690 - s / 2, s, s);
      g.restore();
    }
    if (kicker) k.words(u, [kicker], { at: 0.2, y: 470, font: F.body(44, 700), size: 44, every: 0.04, accent: '#ffd23f' });
    k.text('MVIT World', W / 2, 985, { font: F.head(140), alpha: out(span(u, 0.22, 0.5)), scale: 0.92 + 0.08 * out(span(u, 0.22, 0.6)), shadow: 0.5 });
    k.text(line, W / 2, 1062, { font: F.body(41, 500), fill: 'rgba(255,255,255,.86)', alpha: out(span(u, 0.4, 0.7)), shadow: 0.4 });
    const w = k.wide('mvit-world.pages.dev', F.body(50, 700)) + 92;
    const a = out(span(u, 0.55, 0.85));
    k.panel(W / 2 - w / 2, 1132 + (1 - a) * 24, w, 104, { fill: '#ffd23f', r: 52, alpha: a });
    k.text('mvit-world.pages.dev', W / 2, 1202 + (1 - a) * 24, { font: F.body(50, 700), fill: '#141017', alpha: a, shadow: 0 });
  },
};

// ---------------------------------------------------------------- the reel

const id = new URLSearchParams(location.search).get('reel');
window.__film = { ready: false, error: null };
try {
  const film = await import(`/__insta/reels/${id}.mjs`);
  await Promise.all([F.head(80), F.body(40), F.body(40, 700), F.body(40, 500), 'italic 500 40px "DM Sans"'].map((f) => document.fonts.load(f, 'MVIT 2027')));
  await Promise.all(film.takes.map(async (t) => (metas[t] = await fetch(`/__takes/${t}/meta.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null))));
  k.emblem = await load('/favicon.svg');
  const paint = (t) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    film.draw(k, t);
  };
  window.__film.picture = async (t, q) => {
    wanted = new Set();
    paint(t);
    const need = [...wanted];
    wanted = null;
    await Promise.all(need.filter((u) => !images.has(u)).map(async (u) => images.set(u, await load(u))));
    for (const u of images.keys()) if (images.size > 60 && !need.includes(u)) images.delete(u);
    paint(t);
    return canvas.toDataURL('image/jpeg', q);
  };
  window.__film.ready = true;
} catch (e) {
  window.__film.error = String(e?.stack ?? e);
}
