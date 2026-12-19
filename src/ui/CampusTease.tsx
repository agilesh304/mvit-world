import React from 'react';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { hype, hypeCount } from '../core/data/hype';
import { BUS_TRIPS, type Tease } from '../core/world/teases';
import { tripCard } from '../core/data/hypeBook';
import { HypeCount, HypeVote } from './HypeVote';

/** Where this trip stands among the yard's trips by votes: 1 is the most hyped (ties share a place), null before anyone voted for any */
export function racePlace(book: Record<string, string[]>, card: string): number | null {
  const counts = BUS_TRIPS.map((id) => hypeCount(book, tripCard(id)));
  if (counts.every((n) => n === 0)) return null;
  const mine = hypeCount(book, card);
  return 1 + counts.filter((n) => n > mine).length;
}

/** The race line under a bus's card: live, as votes arrive from the campus channel and the vote server */
const Race: React.FC<{ card: string }> = ({ card }) => {
  const t = useCopy().teases;
  const place = racePlace(useStore(hype).book, card);
  return <p className="mb-tease-race">{place === null ? t.raceNone : t.race(place, BUS_TRIPS.length)}</p>;
};

/**
 * A closed door ("Opening soon") or a bus in the yard (a trip to another campus): the Main Block tease's card (MainBlockTease.tsx), the same
 * dark glass and crimson edge, with a vote. HTML only
 */
export const CampusTease: React.FC<{ tease: Tease }> = ({ tease }) => {
  const t = useCopy().teases;
  const bus = tease.kind === 'bus';
  const { title, body } = tease.kind === 'bus' ? { title: t.busTitle(t.buses[tease.id].name), body: t.buses[tease.id].line } : t.doors[tease.id];
  return (
    <section data-ui-control="true" aria-label={title} className="mb-tease toast-in pointer-events-auto">
      <div className="mb-tease-card" key={tease.card}>
        <p className="mb-tease-tag">{bus ? t.busTag : t.doorTag}</p>
        <h2 className="mb-tease-title">
          {title}
          <HypeCount card={tease.card} />
        </h2>
        <p className="mb-tease-body">{body}</p>
        {bus && <Race card={tease.card} />}
        <HypeVote card={tease.card} />
      </div>
    </section>
  );
};
