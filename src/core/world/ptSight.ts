import { createStore } from '../activities/store';

/**
 * What PT Sir can see during a chase (ptSir.ts runs it), for the player's nerves only: it never changes how he runs. A cone ahead of him, closed
 * by walls. In it, a red mark points to where he is; round a corner it goes grey and the screen says so once. Plain numbers, so verify can play it
 */
export const PT_SIGHT = {
  /** how far he sees, and half the width of the cone, radians */
  range: 42,
  half: 1.2,
  /** seconds out of the cone before he has lost sight of the player, and in it before he has them again */
  lostAfter: 0.35,
  seenAfter: 0.2,
  /** the first moment, when he blows the whistle: the mark is at its loudest */
  spotted: 1.3,
  /** nearly caught: he came this near, and then the player got this far away again */
  close: 3.4,
  clear: 6.5,
  /** seconds between two callouts, so a chase round a pillar does not shout all the way */
  calloutGap: 4.5,
} as const;

export type PtSightState = 'off' | 'spotted' | 'seen' | 'hidden';
export type PtSightEvent = 'spotted' | 'lost-sight' | 'seen-again' | 'close-call';
export type PtCallout = 'lost-sight' | 'close-call';

export interface PtSightInput {
  dt: number;
  /** he whistles or runs */
  chasing: boolean;
  /** him, and which way he faces (0 looks along +Z) */
  px: number;
  pz: number;
  yaw: number;
  /** the player */
  x: number;
  z: number;
  /** nothing stands between them */
  clear: () => boolean;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** In his cone, whatever stands between */
export function inPtCone(px: number, pz: number, yaw: number, x: number, z: number): boolean {
  const d = Math.hypot(x - px, z - pz);
  return d < 0.6 || (d <= PT_SIGHT.range && Math.abs(wrap(Math.atan2(x - px, z - pz) - yaw)) <= PT_SIGHT.half);
}

export class PtSight {
  state: PtSightState = 'off';
  /** where he is, for the mark on the screen */
  x = 0;
  z = 0;
  /** seconds since he appeared */
  t = 0;
  private flip = 0;
  private nearest = Infinity;
  private sinceCallout = Infinity;

  tick(i: PtSightInput): PtSightEvent[] {
    const out: PtSightEvent[] = [];
    if (!i.chasing || ![i.px, i.pz, i.x, i.z].every(Number.isFinite)) {
      this.state = 'off';
      return out;
    }
    const dt = Math.min(0.25, Math.max(0, Number.isFinite(i.dt) ? i.dt : 0));
    this.x = i.px;
    this.z = i.pz;
    if (this.state === 'off') {
      this.state = 'spotted';
      this.t = this.flip = 0;
      this.nearest = Infinity;
      this.sinceCallout = Infinity;
      out.push('spotted');
      return out;
    }
    this.t += dt;
    this.sinceCallout += dt;
    if (this.state === 'spotted') {
      if (this.t >= PT_SIGHT.spotted) this.state = 'seen';
      return out;
    }
    const sees = inPtCone(i.px, i.pz, i.yaw, i.x, i.z) && i.clear();
    this.flip = sees === (this.state === 'seen') ? 0 : this.flip + dt;
    if (this.state === 'seen' && this.flip >= PT_SIGHT.lostAfter) {
      this.state = 'hidden';
      this.flip = 0;
      if (this.callout()) out.push('lost-sight');
    } else if (this.state === 'hidden' && this.flip >= PT_SIGHT.seenAfter) {
      this.state = 'seen';
      this.flip = 0;
      out.push('seen-again');
    }
    const d = Math.hypot(i.x - i.px, i.z - i.pz);
    this.nearest = Math.min(this.nearest, d);
    if (this.nearest < PT_SIGHT.close && d > PT_SIGHT.clear) {
      this.nearest = Infinity;
      if (this.callout()) out.push('close-call');
    }
    return out;
  }

  private callout(): boolean {
    if (this.sinceCallout < PT_SIGHT.calloutGap) return false;
    this.sinceCallout = 0;
    return true;
  }
}

/** For the HUD: the state as it changes, his place read live from `ptSight`, and the last callout (a new `n` plays it again) */
export const ptSight = new PtSight();
export const ptSightState = createStore<PtSightState>('off');
export const ptCallout = createStore<{ n: number; kind: PtCallout } | null>(null);
