import type { MatchPayout } from '../../data/progressRules';
import type { MatchReport } from '../../data/types';
import { createStore, type Store } from '../store';
import type { ActivitySession } from '../types';
import { PenMatch, type CalloutKind, type MatchSetup, type Phase, type Side } from './match';

/** What the HUD over the bench needs to know. The scene writes it, the overlay reads it */
export interface PenView {
  phase: Phase;
  turn: Side;
  round: number;
  score: [number, number];
  /** `pick` chooses among the lines in the dictionary, so a switch of language keeps the line */
  callout: { id: number; kind: CalloutKind; side: Side; pick: number } | null;
  aim: { style: 'ram' | 'spin' | 'cancel'; power: number } | null;
  /** Nobody has flicked yet in this match */
  untouched: boolean;
  result: { won: boolean; report: MatchReport; payout: MatchPayout | null; pick: number } | null;
}

const freshView = (): PenView => ({ phase: 'ready', turn: 0, round: 1, score: [0, 0], callout: null, aim: null, untouched: true, result: null });

/** Lives in session.memory, so a match survives a remount of the Canvas (Android tab resume) */
export class PenGame {
  match: PenMatch;
  readonly view: Store<PenView> = createStore(freshView());
  booked = false;

  constructor(private readonly setup: Omit<MatchSetup, 'seed'>) {
    this.match = this.deal();
  }

  private deal(): PenMatch {
    return new PenMatch({ ...this.setup, seed: (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0 });
  }

  rematch(): void {
    this.match = this.deal();
    this.booked = false;
    this.view.set(freshView());
  }

  patch(change: Partial<PenView>): void {
    const now = this.view.get();
    for (const k of Object.keys(change) as Array<keyof PenView>) {
      if (JSON.stringify(now[k]) !== JSON.stringify(change[k])) {
        this.view.set({ ...now, ...change });
        return;
      }
    }
  }
}

const DEFAULT: Omit<MatchSetup, 'seed'> = { mode: 'solo', tier: 'fresher', pen: 'ballpoint' };

export const gameOf = (session: ActivitySession): PenGame =>
  (session.memory.game ??= new PenGame({ ...DEFAULT, ...(session.memory.options as Partial<MatchSetup> | undefined) })) as PenGame;
