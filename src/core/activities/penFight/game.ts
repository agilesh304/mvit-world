import type { MatchPayout } from '../../data/progressRules';
import type { MatchReport } from '../../data/types';
import { createStore, type Store } from '../store';
import type { ActivitySession } from '../types';
import { PenMatch, type CalloutKind, type MatchSetup, type Phase, type Side } from './match';
import { openDuelLink, type DuelLink, type LinkStatus } from '../../duel/duelLink';
import { duelSeed } from '../../duel/wire';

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
  /** online: the link to the other screen (the match waits while it is connecting) */
  link: LinkStatus | null;
  /** online: the other player left before the end */
  left: boolean;
}

const freshView = (link: LinkStatus | null = null): PenView => ({ phase: 'ready', turn: 0, round: 1, score: [0, 0], callout: null, aim: null, untouched: true, result: null, link, left: false });

/** Lives in session.memory, so a match survives a remount of the Canvas (Android tab resume) */
export class PenGame {
  match: PenMatch;
  readonly view: Store<PenView>;
  booked = false;
  /** online: straight to the other screen (duel/duelLink.ts); closed when the session ends (App) */
  readonly link: DuelLink | null;

  constructor(private readonly setup: Omit<MatchSetup, 'seed'>) {
    const online = setup.mode === 'online' && typeof setup.room === 'string';
    this.link = online ? openDuelLink(setup.room!, setup.side === 1 ? 'guest' : 'host') : null;
    this.view = createStore(freshView(this.link ? this.link.status.get() : null));
    this.match = this.deal();
  }

  /** online, both screens deal the same bench from the room's code; otherwise a fresh one every time */
  private deal(): PenMatch {
    const seed = this.link ? duelSeed(this.setup.room!) : (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0;
    return new PenMatch({ ...this.setup, seed });
  }

  /** The session ended: the link goes (the other screen sees it close) */
  close(): void {
    this.link?.close();
  }

  rematch(): void {
    if (this.link) return; // a duel is one match: both go back to campus after it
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
