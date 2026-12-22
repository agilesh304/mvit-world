import * as THREE from 'three';
import { createStore } from '../activities/store';
import { ENTRANCE_ARCH_SPEC, GAZEBO_SPEC, AUDITORIUM_SPEC, APJ_SPACE_SPEC, ROTUNDA_SPEC, detectDistrict, type DistrictZone } from '../world/layout';

/**
 * The campus postcard: the camera button's other mode (selfie.ts is the phone in the hand). The lens stands a few steps in front of the hero,
 * at chest height, so the whole avatar is on one side of the picture and the place they were looking at fills the rest: the Buddha, the red
 * tower, the Christmas tree, the gate. Two shapes, both caught by one press of the shutter: a 9:16 Story and a 16:9 landscape.
 * Everything here is plain numbers, so verify can check the framing; Player.tsx moves the camera, capture.ts takes the picture and
 * ui/selfie/postcardCard.ts prints the stamp on it.
 */
export type SnapMode = 'card' | 'selfie';
export type CardFormat = 'story' | 'wide';
export const CARD_FORMATS: readonly CardFormat[] = ['story', 'wide'];
/** The finished pictures, pixels */
export const CARD_SIZE: Record<CardFormat, { width: number; height: number }> = { story: { width: 1080, height: 1920 }, wide: { width: 1920, height: 1080 } };
export const cardAspect = (f: CardFormat): number => CARD_SIZE[f].width / CARD_SIZE[f].height;

export const CARD = {
  /** lens to face, units: far enough for the whole body */
  reach: { start: 3.5, min: 2.4, max: 5.2 },
  /** a wall behind the lens brings it in, never closer than this */
  minReach: 1.1,
  /** the hero stands turned a little into the picture, radians */
  side: 0.24,
  /** the lens a little under the face: the campus stands tall behind */
  pitch: { start: -0.12, min: -0.24, max: 0.5 },
  /** vertical field of view of the finished picture, degrees */
  fov: { story: 62, wide: 46 } as Record<CardFormat, number>,
  /** where the face is in the finished picture (-1..1 from the centre, x right, y up): the right third, the stamp has the left */
  place: { story: [0.36, 0.0], wide: [0.42, 0.2] } as Record<CardFormat, readonly [number, number]>,
  /** the landmark stands this far to the left of the face, seen from the lens, radians */
  beside: 0.21,
  /** how far off the player's own view a landmark may be and still be the one they mean, radians */
  look: 1.2,
  /** other bearings and heights to try when a wall, a bush or somebody is in the way of the best one, radians */
  sidestep: [0, 0.3, -0.3, 0.6, -0.6, 1.0, -1.0, 1.5, -1.5, 2.2, -2.2, Math.PI],
  climb: [-0.12, 0.16, 0.4],
  /** this much room is enough: the picture is still head to toe */
  room: 2.7,
} as const;

/**
 * A postcard of a standoff (presence/emotes.ts, the three Spider-Men): the lens stands off the group's middle instead of the hero, everybody in
 * the middle of the picture with room for the shout over their heads, and nobody lets go of their pose. `bearings` (the best first) are tried
 * with `sidestep` and `climb` round them for one with room
 */
export interface CardGroup {
  x: number;
  z: number;
  bearings: number[];
  /** the shout printed over them, in the player's own voice */
  shout: string;
}
export const CARD_GROUP = {
  reach: 4.1,
  sidestep: [0, 0.22, -0.22, 0.45, -0.45, 0.75, -0.75],
  climb: [0.05, 0.26],
  fov: { story: 60, wide: 41 } as Record<CardFormat, number>,
  place: { story: [0, 0.25], wide: [0.14, 0.1] } as Record<CardFormat, readonly [number, number]>,
} as const;

// ---- What the camera button opens, and the shape, kept on this device
const MODE_KEY = 'mvit_world_snap_mode';
const FORMAT_KEY = 'mvit_world_card_format';
function saved<T extends string>(key: string, from: readonly T[], fallback: T): T {
  try {
    const v = typeof window === 'undefined' ? null : window.localStorage.getItem(key);
    return from.includes(v as T) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}
function keep(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode: the choice lasts this visit */
  }
}
export const snapMode = createStore<SnapMode>(saved(MODE_KEY, ['card', 'selfie'], 'card'));
export const cardFormat = createStore<CardFormat>(saved(FORMAT_KEY, CARD_FORMATS, 'story'));
/** The player's own choice; a selfie together sets the mode for once without this (App) */
export function chooseSnapMode(mode: SnapMode): void {
  snapMode.set(mode);
  keep(MODE_KEY, mode);
}
/** Back to that choice once the camera is put away */
export const restoreSnapMode = (): void => snapMode.set(saved(MODE_KEY, ['card', 'selfie'], 'card'));
export function chooseCardFormat(format: CardFormat): void {
  cardFormat.set(format);
  keep(FORMAT_KEY, format);
}

// ---- The picture's own frame inside the screen
export interface GuideFrame {
  width: number;
  height: number;
}
/** The largest frame of the format in the middle of the screen: what is inside it is the picture, the rest is dimmed */
export function guideFrame(screenW: number, screenH: number, format: CardFormat): GuideFrame {
  const a = cardAspect(format);
  const width = Math.min(screenW, screenH * a);
  return { width, height: width / a };
}
/** The live camera's vertical field of view: the frame inside the screen shows exactly what the shutter takes */
export function guideFov(screenW: number, screenH: number, format: CardFormat): number {
  const share = guideFrame(screenW, screenH, format).height / Math.max(1, screenH);
  return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(cardView(format).fov) / 2) / Math.max(0.05, share)));
}

// ---- What the picture is of
export type LandmarkId = 'buddha' | 'tower' | 'tree' | 'gate' | 'gazebo' | 'auditorium';
export interface Landmark {
  id: LandmarkId;
  x: number;
  z: number;
  /** from the player: nearer than `min` it is beside them, past `max` too small to be the picture */
  min: number;
  max: number;
}
const LANDMARKS: readonly Landmark[] = [
  { id: 'buddha', x: 0, z: 0, min: 5, max: 16 },
  { id: 'tower', x: ROTUNDA_SPEC.position[0], z: ROTUNDA_SPEC.position[2], min: 7, max: 44 },
  { id: 'gate', x: ENTRANCE_ARCH_SPEC.position[0], z: ENTRANCE_ARCH_SPEC.position[2], min: 4.5, max: 22 },
  { id: 'gazebo', x: GAZEBO_SPEC.position[0], z: GAZEBO_SPEC.position[2], min: 4.5, max: 20 },
  { id: 'auditorium', x: AUDITORIUM_SPEC.position[0], z: AUDITORIUM_SPEC.position[2], min: 16, max: 46 },
];
const TREE_MARK: Landmark = { id: 'tree', x: APJ_SPACE_SPEC.center[0], z: APJ_SPACE_SPEC.center[2], min: 3.2, max: 20 };
/** The tree is there only while Christmas is */
export const landmarks = (christmas: boolean): readonly Landmark[] => (christmas ? [TREE_MARK, ...LANDMARKS] : LANDMARKS);

const turn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/**
 * The landmark the player means: the one they look towards (`yaw`: the follow camera's bearing, its view goes the other way), the nearer the
 * better; null when they look at none (the postcard then keeps their own view)
 */
export function landmarkInView(x: number, z: number, yaw: number, all: readonly Landmark[]): Landmark | null {
  let best: Landmark | null = null;
  let bestScore = Infinity;
  for (const l of all) {
    const d = Math.hypot(l.x - x, l.z - z);
    if (d < l.min || d > l.max) continue;
    const off = Math.abs(turn(Math.atan2(l.x - x, l.z - z) - yaw - Math.PI));
    if (off > CARD.look) continue;
    const score = off * 1.6 + d / 26;
    if (score < bestScore) {
      bestScore = score;
      best = l;
    }
  }
  return best;
}
/** The lens's bearing from the hero that puts the landmark `CARD.beside` to the left of them in the picture */
export function cardBearing(x: number, z: number, mark: { x: number; z: number }, reach: number): number {
  let yaw = Math.atan2(x - mark.x, z - mark.z);
  for (let i = 0; i < 8; i++) {
    const px = x + Math.sin(yaw) * reach;
    const pz = z + Math.cos(yaw) * reach;
    yaw = Math.atan2(mark.x - px, mark.z - pz) - CARD.beside - Math.PI;
  }
  return turn(yaw);
}

/** Something the lens would look through: a bush */
export interface Post {
  x: number;
  z: number;
  r: number;
  top: number;
}
/** Free way for a lens from the face along a unit ray, short of the posts beside it */
export function roomPast(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, reach: number, posts: Iterable<Post>): number {
  let free = reach;
  const flat = Math.hypot(dir.x, dir.z) || 1e-6;
  for (const p of posts) {
    const dx = p.x - from.x;
    const dz = p.z - from.z;
    if (Math.abs(dx) > reach + 2 || Math.abs(dz) > reach + 2) continue;
    const along = (dx * dir.x + dz * dir.z) / flat; // on the ground
    if (along < 0.35 || along - p.r > reach * flat) continue;
    if (Math.abs(dx * dir.z - dz * dir.x) / flat > p.r + 0.22) continue;
    if (from.y + (along / flat) * dir.y > p.top + 0.15) continue; // the lens looks over it
    free = Math.min(free, Math.max(0, (along - p.r - 0.25) / flat));
  }
  return free;
}
/**
 * A student at (x, z) would fill the picture, or hide the player in it: between the lens and the player, or right beside the lens. The campus's own
 * students then step out of it for the photo (npcs/CampusNPCs.tsx), so the lens keeps the bearing with the landmark in it
 */
export function inCardWay(lens: { x: number; z: number }, face: { x: number; z: number }, x: number, z: number): boolean {
  if (Math.hypot(x - lens.x, z - lens.z) < CARD_WAY.lens) return true;
  const dx = lens.x - face.x;
  const dz = lens.z - face.z;
  const long = Math.hypot(dx, dz) || 1e-6;
  const along = ((x - face.x) * dx + (z - face.z) * dz) / long;
  return along > CARD_WAY.near && along < long && Math.abs((x - face.x) * dz - (z - face.z) * dx) / long < CARD_WAY.side;
}
export const CARD_WAY = { lens: 1.4, near: 0.45, side: 0.6 } as const;
/** How good a bearing is: room for the whole body first, then as near to the best one as can be */
export const bearingScore = (free: number, step: number, climb: number, hasMark: boolean): number =>
  Math.min(free, CARD.room) - Math.abs(step) * (hasMark ? 1.3 : 0.5) - Math.abs(climb - CARD.pitch.start) * 0.9;

/** The name printed on the card: the tower and the tree have their own, the rest is the campus's own name for the place */
export type CardPlace = DistrictZone['id'] | 'tower' | 'tree';
const TREE_NAME = 11;
export function cardPlace(x: number, z: number, christmas: boolean): CardPlace {
  if (christmas && Math.hypot(x - TREE_MARK.x, z - TREE_MARK.z) < TREE_NAME) return 'tree';
  // on the steps under the drum, past the Buddha's own circle
  if (Math.hypot(x - ROTUNDA_SPEC.position[0], z - ROTUNDA_SPEC.position[2]) < ROTUNDA_SPEC.radius + 7.6) return 'tower';
  return detectDistrict(x, z).id;
}

/** The postcard while it is on: how far out the lens stands (the wheel moves it), a landmark asked for by name (the courtyard's photo spot),
 *  whether the Christmas tree is up (App), and the standoff it is of, if it is (App sets it; Player lets go of it once the camera is back) */
export const cardRig: { reach: number; want: LandmarkId | null; christmas: boolean; group: CardGroup | null } = { reach: CARD.reach.start, want: null, christmas: false, group: null };
/**
 * The player's own standoff on the screen (presence/emoteHere.ts switches it on, Player.tsx moves the lens): the follow camera comes in on
 * everybody in it, round to a side the pointing reads from, and goes back when it is over. `k` 0..1 how far in; the campus's own students step out
 * of the way of it (selfie.ts outOfPicture)
 */
export const standView = { on: false, x: 0, z: 0, bearings: [] as number[], k: 0, lens: { x: 0, z: 0 } };
export const STAND_VIEW = {
  /** seconds to come in and to go back */
  blend: 0.75,
  reach: 4,
  minReach: 1.7,
  pitch: 0.1,
  /** degrees, a wide screen's; a narrow one opens up until `half` units either side of the middle are in */
  fov: 48,
  half: 1.3,
  /** where their faces are on the screen (-1..1, y up): room for the shout over them and the button under them */
  place: { wide: [-0.04, 0.2], tall: [0, 0.2] },
  /** a campus student this near the middle is standing in it, units; this near the lens, they are a big shoulder at the edge of it */
  clear: 1.3,
  lensClear: 2.4,
} as const;
/** The lens's field of view and place for a screen of this shape */
export function standLens(aspect: number): { fov: number; place: readonly [number, number] } {
  const tan = Math.max(Math.tan(THREE.MathUtils.degToRad(STAND_VIEW.fov / 2)), STAND_VIEW.half / STAND_VIEW.reach / Math.max(0.2, aspect));
  return { fov: THREE.MathUtils.radToDeg(2 * Math.atan(tan)), place: aspect < 1 ? STAND_VIEW.place.tall : STAND_VIEW.place.wide };
}
/** The finished picture's field of view, and where the face (a group: their middle, at the height of a face) is in it */
export function cardView(format: CardFormat): { fov: number; place: readonly [number, number] } {
  const c = cardRig.group ? CARD_GROUP : CARD;
  return { fov: c.fov[format], place: c.place[format] };
}
