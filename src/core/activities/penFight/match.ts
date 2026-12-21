import { penById, type PenId } from '../../data/pens';
import type { MatchReport } from '../../data/types';
import { BotMind, seeded, tierById, type TierId } from './bots';
import { STEP, applyFlick, edgeRoom, isStill, newBody, stepPens, type Flick, type Hit, type PenBody } from './physics';

export interface MatchSetup {
  /** solo: against a bot. duo: two on one phone. online: a duel with a live player (core/duel), each on their own screen */
  mode: 'solo' | 'duo' | 'online';
  /** solo only */
  tier: TierId;
  /** The pen of the left player. In a duo both use it */
  pen: PenId;
  seed: number;
  /** online: the right player's pen */
  rivalPen?: PenId;
  /** online: which side this screen plays (0 the one who invited and hosts, 1 the one who accepted) */
  side?: Side;
  /** online: the two names, left and right */
  names?: [string, string];
  /** online: the private room both screens meet in (core/duel) */
  room?: string;
}

/** A pen as the host's screen left it when a flick settled: the online guest takes it over (`applySettle`) */
export type PenState = Omit<PenBody, 'spec'>;
export interface SettleSnap {
  /** the flick it settles (`flicks` before it) */
  n: number;
  pens: [PenState, PenState];
}

export type Side = 0 | 1;
export type CalloutKind = 'direct' | 'whip' | 'edge' | 'ko' | 'self' | 'double' | 'miss';

export type MatchEvent =
  | { type: 'round'; round: number }
  | { type: 'turn'; side: Side }
  | { type: 'flick'; side: Side; power: number }
  | { type: 'hit'; hit: Hit }
  | { type: 'tip'; side: Side }
  | { type: 'land'; side: Side }
  | { type: 'callout'; kind: CalloutKind; side: Side }
  | { type: 'over'; winner: Side }
  /** online, the host: flick `n` has settled (its snapshot goes to the guest) */
  | { type: 'settled'; n: number };

/**
 * - ready: the banner of a new round or, in a duo, of the next player. Runs out by itself
 * - aim: waits for `flick()`
 * - think: a bot makes up its mind
 * - roll: pens are moving
 * - rest: the round is decided, the pen lies on the ground
 */
export type Phase = 'ready' | 'aim' | 'think' | 'roll' | 'rest' | 'over';

export const ROUNDS_TO_WIN = 2;
/** The first round leaves time to look at the arena before the camera goes over the bench */
export const READY_SECONDS = { opening: 2.4, round: 1.5, handoff: 0.95, next: 0.25 };
const OVER_THE_BENCH = 1.2;
const REST_SECONDS = 1.5;
const THINK_SECONDS = 0.9;
/** A blow this hard gets a shout */
const HARD_HIT = 0.75;
/** This close to the edge, and still on the bench */
export const CLUTCH_ROOM = 0.055;

/** Best of three on one bench. No three.js and no clock of its own: the scene, the bots and the checks all drive it with step() */
export class PenMatch {
  phase: Phase = 'ready';
  turn: Side = 0;
  round = 1;
  readonly score: [number, number] = [0, 0];
  pens: [PenBody, PenBody];
  events: MatchEvent[] = [];
  flicks = 0;
  /** Style of the left player, for the bonus */
  edgeSaves = 0;
  winner: Side | null = null;
  /** online: the other screen's side, whose flicks come over the link (`remoteFlick`) */
  readonly remote: Side | null;
  /** online, the one who accepted: waits for the host's word on where every flick ended (`applySettle`) */
  readonly follower: boolean;
  private queued: { flick: Flick; n: number } | null = null;
  private pendingSettle: SettleSnap | null = null;
  private wait = READY_SECONDS.opening;
  private mind: BotMind | null = null;
  private choice: Flick | null = null;
  private late = 0;
  private struck = false;
  private shouted = false;
  private before: [number, number] = [0, 0];
  private readonly rand: () => number;

  constructor(readonly setup: MatchSetup) {
    this.rand = seeded(setup.seed);
    const online = setup.mode === 'online';
    this.remote = online ? ((setup.side ?? 0) === 0 ? 1 : 0) : null;
    this.follower = online && setup.side === 1;
    this.pens = this.layOut();
    this.events.push({ type: 'round', round: 1 });
  }

  isBot(side: Side): boolean {
    return this.setup.mode === 'solo' && side === 1;
  }

  /** Nothing has happened yet, and there is a moment to show who plays where */
  get presenting(): boolean {
    return this.phase === 'ready' && this.round === 1 && this.flicks === 0 && this.wait > OVER_THE_BENCH;
  }

  /** The player may aim now */
  get canAim(): boolean {
    return this.phase === 'aim';
  }

  /** This screen may aim now: its own turn (online the other side's turn is played on the other screen) */
  get myTurn(): boolean {
    return this.phase === 'aim' && this.turn !== this.remote;
  }

  private layOut(): [PenBody, PenBody] {
    const { mode, pen, tier } = this.setup;
    const tilt = () => Math.PI / 2 + (this.rand() - 0.5) * 0.7;
    const z = (this.rand() - 0.5) * 0.24;
    const right = mode === 'duo' ? pen : mode === 'online' ? (this.setup.rivalPen ?? pen) : tierById(tier).pen;
    return [newBody(penById(pen), -0.4, z, tilt()), newBody(penById(right), 0.4, -z, tilt())];
  }

  flick(flick: Flick): boolean {
    if (!this.myTurn || !finiteFlick(flick)) return false;
    this.launch(flick);
    return true;
  }

  /**
   * Online: the other screen's flick number `n` (`flicks` before it). Played at once if this screen is ready for it, else as soon as its
   * turn comes up here (the two screens' banners never end at quite the same moment)
   */
  remoteFlick(flick: Flick, n: number): void {
    if (this.remote === null || !finiteFlick(flick) || n !== this.flicks) return;
    if (this.phase === 'aim' && this.turn === this.remote) this.launch(flick);
    else this.queued = { flick, n };
  }

  /**
   * Online, the guest: the host's word on where flick `n` left both pens. Taken over the moment this screen has played that flick, so the
   * score, the turn and the next round are decided on the same pens on both screens, whatever small difference the two simulations had
   */
  applySettle(snap: SettleSnap): void {
    if (!this.follower || snap.n < this.flicks - 1) return;
    this.pendingSettle = snap;
    this.takeSettle();
  }

  private takeSettle(): void {
    const s = this.pendingSettle;
    if (!s || this.phase !== 'roll' || s.n !== this.flicks - 1) return;
    this.pendingSettle = null;
    this.pens.forEach((p, i) => Object.assign(p, s.pens[i], { fall: s.pens[i].fall && { ...s.pens[i].fall } }));
    this.settle();
  }

  /** The host's pens, as the guest takes them over */
  snapshot(): SettleSnap {
    const state = (b: PenBody): PenState => ({ x: b.x, z: b.z, a: b.a, vx: b.vx, vz: b.vz, w: b.w, fall: b.fall && { ...b.fall } });
    return { n: this.flicks - 1, pens: [state(this.pens[0]), state(this.pens[1])] };
  }

  private launch(flick: Flick): void {
    applyFlick(this.pens[this.turn], flick);
    this.phase = 'roll';
    this.late = 0;
    this.struck = this.shouted = false;
    this.before = [edgeRoom(this.pens[0]), edgeRoom(this.pens[1])];
    this.flicks++;
    this.events.push({ type: 'flick', side: this.turn, power: flick.power });
  }

  /** `seconds` of match time. Bots use the call to think, so keep calling it every frame */
  step(seconds: number): void {
    if (!(seconds > 0)) return;
    switch (this.phase) {
      case 'ready':
        this.wait -= seconds;
        if (this.wait <= 0) this.startTurn();
        return;
      case 'think':
        this.wait -= seconds;
        this.choice ??= this.mind!.think(3);
        if (this.choice && this.wait <= 0) this.launch(this.choice);
        return;
      case 'roll':
        this.roll(seconds);
        return;
      case 'rest':
        this.roll(seconds); // the fallen pen comes to rest
        this.wait -= seconds;
        if (this.wait <= 0) this.nextRound();
        return;
    }
  }

  private startTurn(): void {
    this.events.push({ type: 'turn', side: this.turn });
    this.choice = null;
    if (!this.isBot(this.turn)) {
      this.phase = 'aim';
      const q = this.queued;
      if (q && this.turn === this.remote && q.n === this.flicks) {
        this.queued = null;
        this.launch(q.flick);
      }
      return;
    }
    this.phase = 'think';
    this.wait = THINK_SECONDS;
    this.mind = new BotMind(this.pens, this.turn, tierById(this.setup.tier), this.rand);
  }

  private shout(kind: CalloutKind, side: Side): void {
    this.events.push({ type: 'callout', kind, side });
  }

  private roll(seconds: number): void {
    this.late = Math.min(0.1, this.late + seconds);
    while (this.late >= STEP) {
      this.late -= STEP;
      const was = this.pens.map((p) => [p.fall !== null, p.fall?.landed ?? false]);
      const hit = stepPens(this.pens);
      if (hit && hit.force > 0.02) {
        this.struck = true;
        this.events.push({ type: 'hit', hit });
        if (!this.shouted && hit.force > HARD_HIT * 0.5 && this.phase === 'roll') {
          const whip = hit.spin[this.turn] > 0.55;
          if (whip || hit.force > HARD_HIT) {
            this.shouted = true;
            this.shout(whip ? 'whip' : 'direct', this.turn);
          }
        }
      }
      this.pens.forEach((p, i) => {
        if (p.fall && !was[i][0]) this.events.push({ type: 'tip', side: i as Side });
        if (p.fall?.landed && !was[i][1]) this.events.push({ type: 'land', side: i as Side });
      });
      // the guest of a duel: the host's word, as soon as it has come
      if (this.follower && this.phase === 'roll') {
        this.takeSettle();
        if (this.phase !== 'roll') return;
        continue;
      }
      // A pen still sliding may follow the one that fell, so wait for both
      if (this.phase === 'roll' && this.pens.every((p) => p.fall || isStill(p))) {
        this.settle();
        if (this.remote !== null) this.events.push({ type: 'settled', n: this.flicks - 1 });
        return;
      }
    }
  }

  private settle(): void {
    const [left, right] = this.pens.map((p) => p.fall !== null);
    if (left || right) {
      this.phase = 'rest';
      this.wait = REST_SECONDS;
      if (left && right) this.shout('double', this.turn);
      else {
        const loser: Side = left ? 0 : 1;
        this.score[loser ? 0 : 1]++;
        this.shout(loser === this.turn ? 'self' : 'ko', loser === this.turn ? loser : this.turn);
        this.turn = loser; // and the loser opens the next round
      }
      return;
    }
    this.pens.forEach((p, i) => {
      const room = edgeRoom(p);
      if (room >= CLUTCH_ROOM || Math.abs(room - this.before[i]) < 0.02) return;
      if (i === 0) this.edgeSaves++;
      this.shout('edge', i as Side);
    });
    if (!this.struck) this.shout('miss', this.turn);
    this.turn = this.turn ? 0 : 1;
    this.phase = 'ready';
    this.wait = this.setup.mode === 'solo' ? READY_SECONDS.next : READY_SECONDS.handoff;
  }

  private nextRound(): void {
    const winner = this.score.findIndex((s) => s >= ROUNDS_TO_WIN);
    if (winner >= 0) {
      this.winner = winner as Side;
      this.phase = 'over';
      this.events.push({ type: 'over', winner: this.winner });
      return;
    }
    this.round = this.score[0] + this.score[1] + 1;
    this.pens = this.layOut();
    this.phase = 'ready';
    this.wait = READY_SECONDS.round;
    this.events.push({ type: 'round', round: this.round });
  }

  /** Online it is booked as a duo (no coins: a duel is for the fun of it, never a farm) and `won` is this screen's side */
  report(): MatchReport {
    const mine = this.setup.mode === 'online' ? (this.setup.side ?? 0) : 0;
    return { mode: this.setup.mode === 'solo' ? 'solo' : 'duo', tier: this.setup.tier, won: this.winner === mine, score: [...this.score], edgeSaves: this.edgeSaves };
  }
}

const finiteFlick = (f: Flick): boolean => [f.grip, f.dx, f.dz, f.power].every(Number.isFinite);
