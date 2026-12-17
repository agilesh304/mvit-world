import type { AvatarStyle } from '../characters/avatarMesh';
import { WEAR_MASK } from '../data/wardrobe';

/**
 * The other live students on campus, without three.js or a network: what a message may hold, and how everyone is eased between messages.
 * Everything here comes from strangers' browsers, so every field is checked before it is kept. verify plays it through.
 */
export interface LiveCard {
  name: string;
  dept: string;
  colour: string;
  style: AvatarStyle;
  /** 0 the photo-mapped hero (with the 'boy' look), 1 the classic body (`?hero=0`). Older clients send none: the hero */
  skin: number;
  /** the hero's wardrobe, as bits (data/wardrobe.ts `wearBits`). Older clients send none: nothing worn */
  wear: number;
}
/** This bit of a place: in Ground League, so not to be seen on campus */
export const AWAY = 4;
/** x, y (soles), z, yaw, bits (1 Santa hat, 2 sitting, 4 away) */
export type PoseRow = [number, number, number, number, number];

export interface LivePerson {
  id: string;
  card: LiveCard;
  x: number;
  y: number;
  z: number;
  yaw: number;
  to: PoseRow;
  /** a first position has come in: only then are they drawn */
  placed: boolean;
  away: boolean;
  hat: boolean;
  sit: boolean;
  stride: number;
  phase: number;
  /** seconds since their last wave began */
  waved: number;
  /** their last quick-chat line or fist bump (an `Act`), and the seconds since */
  said: number;
  saidAgo: number;
}

/** A quick chat is a number: 0 to 3 is a line of `person.lines`, printed in the reader's own voice; BUMP is a fist bump */
export const QUICK_LINES = 4;
export const BUMP = QUICK_LINES;
/** How long a speech bubble stays up */
export const SAY_SECONDS = 4.5;
export const readAct = (raw: unknown): number | null => (Number.isInteger(raw) && (raw as number) >= 0 && (raw as number) <= BUMP ? (raw as number) : null);

/** Others on one campus channel; the hub sends the next one on to the next channel */
export const MAX_LIVE = 15;
const STYLES: readonly AvatarStyle[] = ['boy', 'girl', 'neutral'];

/** Letters, digits and a little punctuation of any script, on one line */
export function cleanText(raw: unknown, max: number): string {
  return typeof raw === 'string' ? raw.slice(0, 200).replace(/[^\p{L}\p{M}\p{N} .&'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max).trim() : '';
}
export function readCard(raw: unknown): LiveCard {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    name: cleanText(r.name, 16) || 'Student',
    dept: cleanText(r.dept, 10) || 'MVIT',
    colour: typeof r.colour === 'string' && /^#[0-9a-f]{6}$/i.test(r.colour) ? r.colour : '#2d6a9f',
    style: STYLES.includes(r.style as AvatarStyle) ? (r.style as AvatarStyle) : 'neutral',
    skin: r.skin === 1 ? 1 : 0,
    wear: typeof r.wear === 'number' && Number.isInteger(r.wear) ? r.wear & WEAR_MASK : 0,
  };
}
export function readPose(raw: unknown): PoseRow | null {
  if (!Array.isArray(raw) || raw.length < 5 || !raw.slice(0, 5).every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [x, y, z, yaw, bits] = raw as number[];
  if (Math.abs(x) > 400 || Math.abs(z) > 400 || y < -5 || y > 40) return null;
  return [x, y, z, yaw, bits & 7];
}
export const packPose = (x: number, y: number, z: number, yaw: number, hat: boolean, sit: boolean): PoseRow => {
  const r = (n: number) => Math.round(n * 100) / 100;
  return [r(x), r(y), r(z), r(yaw), (hat ? 1 : 0) + (sit ? 2 : 0)];
};

/** Farther than this in one message is a teleport, not a walk */
const JUMP = 7;

export class LiveCrowd {
  readonly people = new Map<string, LivePerson>();

  /** Everyone on the channel; whoever is missing has left */
  roster(list: ReadonlyArray<{ id: string; card: LiveCard }>): void {
    const ids = new Set(list.map((p) => p.id));
    for (const id of [...this.people.keys()]) if (!ids.has(id)) this.people.delete(id);
    for (const { id, card } of list) {
      const old = this.people.get(id);
      if (old) old.card = card;
      else if (this.people.size < MAX_LIVE) this.people.set(id, { id, card, x: 0, y: 0, z: 0, yaw: 0, to: [0, 0, 0, 0, 0], placed: false, away: false, hat: false, sit: false, stride: 0, phase: 0, waved: 1e9, said: -1, saidAgo: 1e9 });
    }
  }

  place(id: string, row: PoseRow): void {
    const p = this.people.get(id);
    if (!p) return;
    p.away = (row[4] & AWAY) !== 0;
    if (p.away) {
      p.placed = false;
      return;
    }
    if (!p.placed || Math.hypot(row[0] - p.x, row[2] - p.z) > JUMP) [p.x, p.y, p.z, p.yaw] = row;
    p.placed = true;
    p.to = row;
    p.hat = (row[4] & 1) === 1;
    p.sit = (row[4] & 2) === 2;
  }

  wave(id: string): LivePerson | null {
    const p = this.people.get(id);
    if (!p?.placed) return null;
    p.waved = 0;
    return p;
  }

  /** They said a line, or held a fist out (the hand goes up for that) */
  act(id: string, act: number): LivePerson | null {
    const p = this.people.get(id);
    if (!p?.placed) return null;
    p.said = act;
    p.saidAgo = 0;
    if (act === BUMP) p.waved = 0;
    return p;
  }

  clear(): void {
    this.people.clear();
  }

  step(delta: number): void {
    const dt = Math.min(delta, 0.1);
    if (!(dt > 0)) return;
    const k = 1 - Math.exp(-9 * dt);
    for (const p of this.people.values()) {
      p.waved += dt;
      p.saidAgo += dt;
      const [px, pz] = [p.x, p.z];
      p.x += (p.to[0] - p.x) * k;
      p.y += (p.to[1] - p.y) * k;
      p.z += (p.to[2] - p.z) * k;
      p.yaw += Math.atan2(Math.sin(p.to[3] - p.yaw), Math.cos(p.to[3] - p.yaw)) * k;
      // the legs follow the ground that really went by: a walk, then a run
      const speed = Math.hypot(p.x - px, p.z - pz) / dt;
      const goal = speed < 0.25 || p.sit ? 0 : Math.min(1.25, 0.35 + speed * 0.14);
      p.stride += (goal - p.stride) * (1 - Math.exp(-10 * dt));
      p.phase += dt * Math.min(11.5, 3.5 + speed);
    }
  }
}
