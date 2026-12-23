import { createStore } from '../activities/store';
import type { AvatarStyle } from '../characters/avatarMesh';
import { PRESETS, defaultLook, packLook, randomLook, sameLook, type AvatarLookSpec, type LookField } from './spec';

/**
 * The avatar studio, as plain numbers: what is being made, which part of it is open and how the lens frames it. ui/studio/AvatarStudio.tsx
 * is the panel, StudioScene.tsx the stage; they meet in the stores below, as they live in two separate React trees.
 */
export interface StudioDraft {
  style: AvatarStyle;
  /** null: the department's colour */
  shirt: string | null;
  look: AvatarLookSpec;
}

export const STUDIO_TABS = ['quick', 'base', 'face', 'hair', 'beard', 'glasses', 'outfit', 'gear'] as const;
export type StudioTab = (typeof STUDIO_TABS)[number];
/** Which framing each part is made in: a portrait of the face, or the whole of them */
export const TAB_SHOT: Record<StudioTab, 'face' | 'body'> = { quick: 'body', base: 'body', face: 'face', hair: 'face', beard: 'face', glasses: 'face', outfit: 'body', gear: 'body' };

/** What the lens looks at: the middle's height, and how tall and wide a piece of the stage must be in the picture (units) */
export interface Framing {
  y: number;
  h: number;
  w: number;
  /** how far the lens stands: a portrait from nearer, but never so near that the nose grows */
  d: number;
}
export const FRAMINGS = {
  face: { y: 1.29, h: 0.58, w: 0.46, d: 2.7 },
  body: { y: 0.76, h: 1.78, w: 0.96, d: 4.6 },
  /** thumbnails */
  head: { y: 1.275, h: 0.54, w: 0.54, d: 2.7 },
  portrait: { y: 1.29, h: 0.4, w: 0.4, d: 2.6 },
  eyes: { y: 1.325, h: 0.18, w: 0.18, d: 2.4 },
  nose: { y: 1.3, h: 0.2, w: 0.2, d: 2.4 },
  mouth: { y: 1.262, h: 0.16, w: 0.16, d: 2.4 },
  whole: { y: 0.76, h: 1.66, w: 0.9, d: 4.6 },
  torso: { y: 0.93, h: 0.98, w: 0.98, d: 4.2 },
  feet: { y: 0.13, h: 0.56, w: 0.56, d: 3 },
} as const satisfies Record<string, Framing>;
export type FramingId = keyof typeof FRAMINGS;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface StudioLens {
  /** degrees, over the whole canvas */
  fov: number;
  /** how far the picture is moved so the framing's middle sits in the middle of the stage's box, pixels (PerspectiveCamera.setViewOffset) */
  dx: number;
  dy: number;
}
/** The lens for a framing shown in `stage`, a part of a `W` x `H` canvas: the panel covers the rest */
export function studioLens(f: Framing, stage: Box, W: number, H: number): StudioLens {
  const w = Math.max(40, stage.w);
  const h = Math.max(40, stage.h);
  const tall = Math.max(f.h, (f.w * h) / w);
  const all = (tall * Math.max(1, H)) / h;
  return { fov: (2 * Math.atan(all / 2 / f.d) * 180) / Math.PI, dx: W / 2 - (stage.x + w / 2), dy: H / 2 - (stage.y + h / 2) };
}

/** The turntable: a drag of the stage's whole width is a full turn; let go, it runs on a little */
export const TURNTABLE = { perPixel: 0.0115, friction: 3.2, most: 9, tilt: 0.0022, tiltMost: 0.24, rest: 0.34 } as const;
export class Turntable {
  turn: number = TURNTABLE.rest;
  tilt = 0;
  private speed = 0;
  private goal: number | null = null;
  private held = false;

  drag(dx: number, dy: number, dt: number): void {
    this.held = true;
    this.goal = null;
    const step = dx * TURNTABLE.perPixel;
    this.turn += step;
    this.tilt = Math.min(TURNTABLE.tiltMost, Math.max(-TURNTABLE.tiltMost, this.tilt + dy * TURNTABLE.tilt));
    if (dt > 0) this.speed = Math.max(-TURNTABLE.most, Math.min(TURNTABLE.most, this.speed * 0.6 + (step / dt) * 0.4));
  }
  release(): void {
    this.held = false;
  }
  /** Turn round to `to` by itself (the back, when a bag goes on), the short way */
  face(to: number): void {
    this.speed = 0;
    this.goal = this.turn + Math.atan2(Math.sin(to - this.turn), Math.cos(to - this.turn));
  }
  step(dt: number): void {
    if (this.held) {
      this.speed *= Math.exp(-dt * 12); // held still before letting go: no throw
      return;
    }
    if (this.goal !== null) {
      this.turn += (this.goal - this.turn) * (1 - Math.exp(-dt * 6));
      if (Math.abs(this.goal - this.turn) < 1e-3) this.goal = null;
    } else {
      this.turn += this.speed * dt;
      this.speed *= Math.exp(-dt * TURNTABLE.friction);
    }
    this.tilt *= Math.exp(-dt * 1.6);
  }
}

/** What a tap on Pose shows, in this order: the wave first, then the new legs, then the reactions */
export const POSES = [
  { id: 'wave', seconds: 2.2 },
  { id: 'run', seconds: 2.8 },
  { id: 'hype', seconds: 2.4 },
  { id: 'point', seconds: 2.2 },
  { id: 'laugh', seconds: 2.4 },
] as const;
export type PoseId = (typeof POSES)[number]['id'];
/** How far in a pose is, 0..1, `t` seconds after the tap */
export function poseIn(id: PoseId, t: number): number {
  const s = POSES.find((p) => p.id === id)!.seconds;
  const ease = (x: number) => {
    const k = Math.min(1, Math.max(0, x));
    return k * k * (3 - 2 * k);
  };
  return t < 0 || t >= s ? 0 : Math.min(ease(t / 0.28), ease((s - t) / 0.35));
}

// ---- the draft and its undo
export const sameDraft = (a: StudioDraft, b: StudioDraft): boolean => a.style === b.style && a.shirt === b.shirt && sameLook(a.look, b.look);
export const draftKey = (d: StudioDraft, dept: string): string => `${d.style}|${d.shirt ?? dept}|${packLook(d.look)}`;
export const withField = (d: StudioDraft, field: LookField, value: number): StudioDraft => ({ ...d, look: { ...d.look, [field]: value } });
/** Another silhouette: whatever was picked by hand stays; a look still at its silhouette's default moves on to the new one's */
export function withStyle(d: StudioDraft, style: AvatarStyle): StudioDraft {
  if (style === d.style) return d;
  const fresh = sameLook({ ...d.look, id: 1 }, { ...defaultLook(d.style), id: 1 });
  return { ...d, style, look: fresh ? { ...defaultLook(style), id: d.look.id } : { ...d.look, beard: style === 'girl' ? 0 : d.look.beard } };
}
/** One tap, a whole new person. The ID stays as it is: that is between the player and the guards */
export function shuffled(d: StudioDraft, rand?: () => number): StudioDraft {
  const r = randomLook(rand);
  return { style: r.style, shirt: r.shirt, look: { ...r.look, id: d.look.id } };
}
export function fromPreset(d: StudioDraft, key: string): StudioDraft {
  const p = PRESETS.find((x) => x.key === key);
  return p ? { style: p.style, shirt: p.shirt, look: { ...p.look, id: d.look.id } } : d;
}
export const UNDO_STEPS = 30;

// ---- between the panel and the stage
export const studioOpen = createStore<boolean>(false);
export const studioDraft = createStore<{ draft: StudioDraft; dept: string; wear: number } | null>(null);
export const studioTab = createStore<StudioTab>('quick');
/** The stage has its programs and its first picture: the curtain may open */
export const studioReady = createStore<boolean>(false);
export const studioStage = {
  /** the free part of the screen the avatar stands in, CSS pixels */
  box: { x: 0, y: 0, w: 0, h: 0 } as Box,
  table: new Turntable(),
  pose: { id: 'wave' as PoseId, at: -1e9 },
  /** pinched or wheeled nearer, 1..1.6 */
  zoom: 1,
  /** a moment's grin after a new look, seconds of performance.now() */
  smileUntil: 0,
};

// ---- thumbnails: every option drawn on the player's own avatar, one every few frames, kept while the page is open
export interface ThumbJob {
  key: string;
  draft: StudioDraft;
  dept: string;
  framing: FramingId;
  /** which way the avatar faces */
  turn: number;
  canvas: HTMLCanvasElement;
}
/** Thumbnails are drawn at this many device pixels a side */
export const THUMB_PX = 144;
const MOST_KEPT = 120;
const kept = new Map<string, HTMLCanvasElement>();
const queue: ThumbJob[] = [];
const copyInto = (from: CanvasImageSource, to: HTMLCanvasElement) => {
  to.width = THUMB_PX;
  to.height = THUMB_PX;
  to.getContext('2d')?.drawImage(from, 0, 0);
  to.dataset.drawn = '1';
};
export const thumbs = {
  /** Ask for one: at once if it was drawn before, else when the stage gets to it. A canvas waits for one picture at a time */
  want(job: ThumbJob): void {
    thumbs.drop(job.canvas);
    const old = kept.get(job.key);
    if (old) copyInto(old, job.canvas);
    else queue.push(job);
  },
  drop(canvas: HTMLCanvasElement): void {
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].canvas === canvas) queue.splice(i, 1);
  },
  next: (): ThumbJob | null => queue.shift() ?? null,
  waiting: (): number => queue.length,
  done(job: ThumbJob, draw: (g: CanvasRenderingContext2D) => void): void {
    const c = document.createElement('canvas');
    c.width = c.height = THUMB_PX;
    const g = c.getContext('2d');
    if (!g) return;
    draw(g);
    kept.set(job.key, c);
    if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value as string);
    copyInto(c, job.canvas);
  },
  clear(): void {
    queue.length = 0;
    kept.clear();
  },
};
