import { createStore } from '../activities/store';
import type { PenId } from '../data/pens';
import { sameCard, type LiveCard, type LivePerson } from '../presence/crowd';
import { duelToken, type DuelGame, type DuelWire } from './wire';

/**
 * Direct 1v1 duels from a live player's card (ui/LiveCard.tsx): ✏️ Pen Fight, ⚡ 1v1 Ground League or 🎯 Last Bench Dodge (only to a
 * card with `dodge: 1`: an older app has no such game). One invite at a time, on the campus
 * channel (presence/campusNet.ts `sendDuel`, duel/wire.ts), answered within DUEL.answerMs or it lapses; the same player can be asked again
 * only after DUEL.cooldownMs. Whoever is in a match, a window or another invite answers `busy` without a tap. A player who leaves the channel
 * (or goes into a match) ends the invite on both screens; a hub hand-over that gives them a new id does not (they are found again by
 * their card, presence/crowd.ts `sameCard`).
 *
 * On a yes both screens get `go`: the one who invited hosts the private room (`room`), the other joins it. App starts the game and clears it.
 * No React, no clock and no network of its own (`DuelIO`), so verify plays both ends against each other
 */
export const DUEL = {
  /** an invite waits this long for its answer */
  answerMs: 15000,
  /** before the same player can be asked again */
  cooldownMs: 18000,
} as const;

export type DuelNote = 'declined' | 'busy' | 'timeout' | 'cancelled' | 'gone' | 'missed';

export type DuelState =
  | { phase: 'idle'; note: { kind: DuelNote; name: string; game: DuelGame } | null }
  /** waiting for their answer */
  | { phase: 'inviting'; id: string; game: DuelGame; peer: string; card: LiveCard; room: string; until: number }
  /** asked, by `peer`: Accept or Decline */
  | { phase: 'invited'; id: string; game: DuelGame; peer: string; card: LiveCard; room: string; until: number; rivalPen: PenId | null }
  /** agreed: App starts the game (host: this player invited and hosts the room) */
  | { phase: 'go'; id: string; game: DuelGame; peer: string; card: LiveCard; room: string; role: 'host' | 'guest'; rivalPen: PenId | null };

export interface DuelIO {
  now(): number;
  send(to: string, d: DuelWire): void;
  /** everyone on the channel now */
  people(): Iterable<LivePerson>;
  /** this player is in a match, a window, a sheet that has the screen, or asleep: an invite is answered `busy` */
  busy(): boolean;
  /** muted by this player (chat/chatClient.ts): their invites are turned down without a word */
  muted(card: LiveCard): boolean;
  /** the pen this player fights with */
  pen(): PenId;
  token?(): string;
  /** the channel's hub passes duels on (an older hub drops them); left out: it does */
  hubOk?(): boolean;
  /** this build plays Last Bench Dodge duels (left out: it does; a test can say no) */
  dodge?(): boolean;
}

/** Why the ✏️ and ⚡ buttons on a card are off now, or null when they may be pressed */
export type DuelBlock = 'hub' | 'old' | 'away' | 'match' | 'muted' | 'busy' | 'pending' | 'cooldown';

const cardKey = (c: LiveCard) => `${c.name}|${c.dept}|${c.colour}|${c.style}`;

export function createDuels(io: DuelIO) {
  const state = createStore<DuelState>({ phase: 'idle', note: null });
  /** when each player (by card: ids change over a hand-over) was last asked by this one */
  const asked = new Map<string, number>();
  const token = () => (io.token ? io.token() : duelToken());

  const idle = (note: { kind: DuelNote; name: string; game: DuelGame } | null = null): void => state.set({ phase: 'idle', note });

  /** The person this duel is with, on their current id (a hub hand-over gives everyone a new one), or null if they have gone */
  function find(peer: string, card: LiveCard): LivePerson | null {
    let same: LivePerson | null = null;
    for (const p of io.people()) {
      if (p.id === peer && sameCard(p.card, card)) return p;
      if (!same && sameCard(p.card, card)) same = p;
    }
    return same;
  }

  /**
   * Why `p` cannot be asked now, or null. `free`: as if this player were back on campus (Pen Fight's lobby lists the players to challenge
   * while its own window keeps this player busy; the invite goes out once it closes)
   */
  function block(p: LivePerson, free = false, game?: DuelGame): DuelBlock | null {
    if (io.hubOk && !io.hubOk()) return 'hub';
    if (p.card.duel !== 1 || (game === 'dodge' && p.card.dodge !== 1)) return 'old';
    if (p.away) return 'away';
    if (p.inMatch) return 'match';
    if (io.muted(p.card)) return 'muted';
    if (!free && io.busy()) return 'busy';
    if (state.get().phase !== 'idle') return 'pending';
    if (io.now() - (asked.get(cardKey(p.card)) ?? -Infinity) < DUEL.cooldownMs) return 'cooldown';
    return null;
  }

  /** Seconds until `p` can be asked again (0: now) */
  const cooldownLeft = (p: LivePerson): number => Math.max(0, Math.ceil((DUEL.cooldownMs - (io.now() - (asked.get(cardKey(p.card)) ?? -Infinity))) / 1000));

  /** ✏️ or ⚡ on their card. The invite goes out and this screen waits; null, or why not */
  function invite(peer: string, game: DuelGame): DuelBlock | null {
    const p = [...io.people()].find((q) => q.id === peer);
    if (!p) return 'away';
    const why = block(p, false, game);
    if (why) return why;
    const s = { phase: 'inviting' as const, id: token(), game, peer, card: p.card, room: token(), until: io.now() + DUEL.answerMs };
    asked.set(cardKey(p.card), io.now());
    state.set(s);
    io.send(peer, { k: 'invite', id: s.id, g: game, room: s.room, pen: io.pen() });
    return null;
  }

  /** Never mind (the one who invited) */
  function cancel(): void {
    const s = state.get();
    if (s.phase !== 'inviting') return;
    const p = find(s.peer, s.card);
    if (p) io.send(p.id, { k: 'cancel', id: s.id, g: s.game, room: s.room });
    idle();
  }

  /** Yes: both screens go */
  function accept(): void {
    const s = state.get();
    if (s.phase !== 'invited') return;
    const p = find(s.peer, s.card);
    if (!p || p.away || p.inMatch) return idle({ kind: 'gone', name: s.card.name, game: s.game });
    io.send(p.id, { k: 'accept', id: s.id, g: s.game, room: s.room, pen: io.pen() });
    state.set({ phase: 'go', id: s.id, game: s.game, peer: p.id, card: s.card, room: s.room, role: 'guest', rivalPen: s.rivalPen });
  }

  /** No thanks */
  function decline(): void {
    const s = state.get();
    if (s.phase !== 'invited') return;
    const p = find(s.peer, s.card);
    if (p) io.send(p.id, { k: 'decline', id: s.id, g: s.game, room: s.room });
    idle();
  }

  /** A duel message from `from` (the hub's word for who sent it) */
  function receive(from: LivePerson, d: DuelWire): void {
    const s = state.get();
    if (d.k === 'invite') {
      // muted: turned down without a word on this screen; in a match, a window or another invite: busy, said for this player
      if (io.muted(from.card)) return io.send(from.id, { k: 'decline', id: d.id, g: d.g, room: d.room });
      if (s.phase !== 'idle' || io.busy() || from.away) return io.send(from.id, { k: 'busy', id: d.id, g: d.g, room: d.room });
      if (d.g === 'dodge' && io.dodge && !io.dodge()) return io.send(from.id, { k: 'decline', id: d.id, g: d.g, room: d.room });
      state.set({ phase: 'invited', id: d.id, game: d.g, peer: from.id, card: from.card, room: d.room, until: io.now() + DUEL.answerMs, rivalPen: d.pen ?? null });
      return;
    }
    // every answer belongs to one invite, from the one it was with
    if (s.phase === 'idle' || s.phase === 'go' || d.id !== s.id || !sameCard(from.card, s.card)) return;
    if (s.phase === 'inviting') {
      if (d.k === 'accept') state.set({ phase: 'go', id: s.id, game: s.game, peer: from.id, card: s.card, room: s.room, role: 'host', rivalPen: d.pen ?? null });
      else if (d.k === 'decline' || d.k === 'busy') idle({ kind: d.k === 'busy' ? 'busy' : 'declined', name: s.card.name, game: s.game });
    } else if (s.phase === 'invited' && d.k === 'cancel') idle({ kind: 'cancelled', name: s.card.name, game: s.game });
  }

  /**
   * Every half second or so, and whenever the channel changes: an answer that never came, an invite left unanswered, or the other player
   * gone (left the page, into a match): the invite ends on this screen, which never waits on somebody who is not there
   */
  function tick(): void {
    const s = state.get();
    if (s.phase !== 'inviting' && s.phase !== 'invited') return;
    const p = find(s.peer, s.card);
    if (!p || p.away || p.inMatch) {
      if (p && s.phase === 'inviting') io.send(p.id, { k: 'cancel', id: s.id, g: s.game, room: s.room });
      return idle({ kind: 'gone', name: s.card.name, game: s.game });
    }
    if (s.peer !== p.id) state.set({ ...s, peer: p.id }); // the same player on a new id (a hub hand-over)
    // this player went into a match or a window meanwhile: the invite ends on both screens
    if (io.busy()) {
      io.send(p.id, s.phase === 'inviting' ? { k: 'cancel', id: s.id, g: s.game, room: s.room } : { k: 'busy', id: s.id, g: s.game, room: s.room });
      return idle();
    }
    if (io.now() < s.until) return;
    if (s.phase === 'inviting') {
      io.send(p.id, { k: 'cancel', id: s.id, g: s.game, room: s.room });
      idle({ kind: 'timeout', name: s.card.name, game: s.game });
    } else {
      io.send(p.id, { k: 'decline', id: s.id, g: s.game, room: s.room });
      idle({ kind: 'missed', name: s.card.name, game: s.game });
    }
  }

  /** App has started the game (or could not): back to idle, the note read */
  const done = (): void => idle();
  const clearNote = (): void => {
    const s = state.get();
    if (s.phase === 'idle' && s.note) idle();
  };

  return { state, invite, cancel, accept, decline, receive, tick, block, cooldownLeft, done, clearNote };
}
export type Duels = ReturnType<typeof createDuels>;
