import { penById, type PenId } from '../../data/pens';
import type { MatchReport } from '../../data/types';
import { BotMind, seeded, tierById, type TierId } from './bots';
import { STEP, applyFlick, edgeRoom, isStill, newBody, stepPens, type Flick, type Hit, type PenBody } from './physics';

export interface MatchSetup {
  mode: 'solo' | 'duo';
  /** solo only */
  tier: TierId;
  /** The pen of the left player. In a duo both use it */
  pen: PenId;
  seed: number;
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
  | { type: 'over'; winner: Side };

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

  private layOut(): [PenBody, PenBody] {
    const { mode, pen, tier } = this.setup;
    const tilt = () => Math.PI / 2 + (this.rand() - 0.5) * 0.7;
    const z = (this.rand() - 0.5) * 0.24;
    return [newBody(penById(pen), -0.4, z, tilt()), newBody(penById(mode === 'duo' ? pen : tierById(tier).pen), 0.4, -z, tilt())];
  }

  flick(flick: Flick): boolean {
    if (this.phase !== 'aim' || ![flick.grip, flick.dx, flick.dz, flick.power].every(Number.isFinite)) return false;
    this.launch(flick);
    return true;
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
      // A pen still sliding may follow the one that fell, so wait for both
      if (this.phase === 'roll' && this.pens.every((p) => p.fall || isStill(p))) {
        this.settle();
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
    this.wait = this.setup.mode === 'duo' ? READY_SECONDS.handoff : READY_SECONDS.next;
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

  report(): MatchReport {
    return { mode: this.setup.mode, tier: this.setup.tier, won: this.winner === 0, score: [...this.score], edgeSaves: this.edgeSaves };
  }
}
