import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CampusPlan } from '../ui/CampusMap';
import { FILM, FILM_FPS, FILM_LENGTH, filmAt, type FilmShot } from './film';
import { renderFilmScoreWav } from './filmScore';

/**
 * `?teaser=film`: the gameplay film's compositor, driven frame by frame by `scripts/film.mjs`. No 3D: the footage is the frames the
 * recorder captured (`/__frames/<shot>/NNNN.jpg`, with `/__frames/manifest.json`: frame counts, where the player and the camera were on
 * every frame, the knockout's frame). Over them: a light grade, the campus map in a ring at the bottom left (the game's own plan,
 * turning with the camera, the player's arrow in the middle), the place's name as a shot opens, a friend coming online, the knockout's
 * shout, and the address at the end. `frame(n)` paints frame n and resolves; the same n always gives the same picture.
 */
type View = [number, number, number, number, number, number];
interface Manifest {
  [shot: string]: { frames: number; views: View[]; knock: number };
}

const W = 1920;
const H = 1080;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const FONT = `Bahnschrift,'Segoe UI',Arial,sans-serif`;

/** The campus plan as one picture: world x and z map to pixels at PX a unit from the plan's corner */
const PLAN = { x: -160, z: -260, w: 340, h: 420 };
const PX = 6;
async function planImage(): Promise<HTMLImageElement> {
  const inner = renderToStaticMarkup(createElement(CampusPlan));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${PLAN.x} ${PLAN.z} ${PLAN.w} ${PLAN.h}" width="${PLAN.w * PX}" height="${PLAN.h * PX}">${inner}</svg>`;
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await img.decode();
  return img;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function mountFilm(root: HTMLElement): void {
  document.body.style.margin = '0';
  document.body.style.background = '#000';
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.style.display = 'block';
  root.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  let manifest: Manifest = {};
  let plan: HTMLImageElement | null = null;

  const radar = (v: View, alpha: number) => {
    if (!plan || alpha <= 0) return;
    const R = 122;
    const cx = 56 + R;
    const cy = H - 56 - R;
    const span = 38; // units from the middle to the rim
    const k = R / span;
    const [px, pz, fx, fz, yaw] = v;
    // turn the plan so the camera's way across the ground points up
    const theta = -Math.PI / 2 - Math.atan2(fz, fx);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(cx, cy, R + 7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12,16,20,0.78)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(theta);
    ctx.filter = 'saturate(0.85) brightness(0.92)';
    ctx.drawImage(plan, (PLAN.x - px) * k, (PLAN.z - pz) * k, PLAN.w * k, PLAN.h * k);
    ctx.filter = 'none';
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = alpha;
    // the rim, and north on it
    ctx.beginPath();
    ctx.arc(cx, cy, R + 1.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    const north = theta - Math.PI / 2; // world -z, turned with the plan
    const nx = cx + Math.cos(north) * (R + 1);
    const ny = cy + Math.sin(north) * (R + 1);
    ctx.beginPath();
    ctx.arc(nx, ny, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#1c2328';
    ctx.fill();
    ctx.font = `700 17px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 1);
    // the player: the game's yellow arrow, along the body
    const facing = Math.atan2(Math.cos(yaw), Math.sin(yaw)) + theta;
    ctx.translate(cx, cy);
    ctx.rotate(facing + Math.PI / 2);
    ctx.scale(3.1, 3.1);
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.6, 4);
    ctx.lineTo(0, 2);
    ctx.lineTo(-3.6, 4);
    ctx.closePath();
    ctx.fillStyle = '#f0c51c';
    ctx.strokeStyle = '#1c2328';
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  /** a place's name, low on the right as the shot opens */
  const title = (s: FilmShot, t: number) => {
    if (!s.title) return;
    const local = t - s.at;
    const a = smooth(0.2, 0.55, local) * (1 - smooth(2.3, 2.8, local));
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `italic 700 58px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    const x = W - 76 + (1 - smooth(0.2, 0.6, local)) * 24;
    const y = H - 92;
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(s.title, x, y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(s.title, x, y);
    ctx.restore();
  };

  /** a friend coming online, top left */
  const feed = (s: FilmShot, t: number) => {
    if (!s.feed) return;
    const local = t - s.at - s.feed.at;
    const a = smooth(0, 0.3, local) * (1 - smooth(2.8, 3.2, local));
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = a;
    const x = 56 - (1 - smooth(0, 0.35, local)) * 40;
    const y = 64;
    ctx.font = `600 30px ${FONT}`;
    const text = `${s.feed.name} ${s.feed.text}`;
    const w = ctx.measureText(text).width + 92;
    ctx.fillStyle = 'rgba(12,16,20,0.78)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.arc(x + 36, y + 32, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 64, y + 33);
    ctx.restore();
  };

  /** the knockout: the picture drains of colour and the classroom's shout comes up */
  const knock = (s: FilmShot, frame: number) => {
    const m = manifest[s.id];
    if (!s.knock || !m || m.knock < 0) return 0;
    const since = (frame - m.knock) / FILM_FPS;
    const a = smooth(0.15, 0.45, since);
    if (a > 0) {
      ctx.save();
      ctx.globalAlpha = a;
      const scale = 1 + 0.35 * (1 - smooth(0.15, 0.4, since));
      ctx.translate(W / 2, H * 0.2);
      ctx.rotate(-0.04);
      ctx.scale(scale, scale);
      ctx.font = `800 96px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = 'GOT YOU!';
      const w = ctx.measureText(label).width + 80;
      ctx.fillStyle = '#a3173a';
      ctx.beginPath();
      ctx.roundRect(-w / 2, -66, w, 132, 14);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, 0, 6);
      ctx.restore();
    }
    return smooth(0, 0.5, since);
  };

  /** the address over the last shot */
  const outro = (s: FilmShot, t: number) => {
    const local = t - s.at;
    const a = smooth(0.5, 1.3, local);
    if (a <= 0) return;
    ctx.save();
    const g = ctx.createLinearGradient(0, H * 0.35, 0, H);
    g.addColorStop(0, 'rgba(8,10,14,0)');
    g.addColorStop(1, `rgba(8,10,14,${0.78 * a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = a;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.font = `800 132px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('MVIT WORLD', W / 2, H - 290 + (1 - a) * 20);
    const b = smooth(1.1, 1.8, local);
    ctx.globalAlpha = b;
    ctx.font = `700 60px ${FONT}`;
    ctx.fillStyle = '#ffc93c';
    ctx.fillText('mvit-world.pages.dev', W / 2, H - 196);
    const c = smooth(1.6, 2.3, local);
    ctx.globalAlpha = c * 0.92;
    ctx.font = `500 30px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Free in your browser  ·  your campus, with friends, live', W / 2, H - 140);
    ctx.restore();
  };

  const frame = async (n: number) => {
    const t = n / FILM_FPS;
    const at = filmAt(t);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    if (!at) return;
    const { shot } = at;
    const m = manifest[shot.id];
    const i = m ? Math.min(at.frame, m.frames - 1) : -1;
    let grey = 0;
    if (i >= 0) {
      const img = await loadImage(`/__frames/${shot.id}/${String(i).padStart(4, '0')}.jpg`);
      if (img) {
        // knockout: the colour drains (computed first, the grade takes it)
        if (shot.knock && m.knock >= 0) grey = smooth(0, 0.5, (i - m.knock) / FILM_FPS) * 0.75;
        ctx.filter = `contrast(1.06) saturate(${(1.1 * (1 - grey)).toFixed(3)}) brightness(${(1 - grey * 0.08).toFixed(3)})`;
        ctx.drawImage(img, 0, 0, W, H);
        ctx.filter = 'none';
      }
    }
    // the lens: a soft vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, `rgba(0,0,0,${(0.34 + grey * 0.3).toFixed(3)})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    if (shot.radar && m?.views[i]) radar(m.views[i], 1);
    title(shot, t);
    feed(shot, t);
    knock(shot, i);
    if (shot.id === 'outro') outro(shot, t);
    // in from black, and out to it
    const black = Math.max(1 - smooth(0, 0.6, t), smooth(FILM_LENGTH - 0.9, FILM_LENGTH - 0.05, t));
    if (black > 0) {
      ctx.fillStyle = `rgba(0,0,0,${black.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
  };

  const api = { ready: false, frame, length: FILM_LENGTH, shots: FILM.length };
  (window as unknown as { __film: typeof api }).__film = api;
  (window as unknown as { __renderFilmScore: typeof renderFilmScoreWav }).__renderFilmScore = renderFilmScoreWav;
  void (async () => {
    try {
      manifest = (await (await fetch('/__frames/manifest.json', { cache: 'no-store' })).json()) as Manifest;
    } catch {
      manifest = {};
    }
    plan = await planImage();
    await document.fonts.ready;
    api.ready = true;
  })();
}
