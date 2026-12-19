import React from 'react';
import { listActivities } from '../core/activities/registry';
import { useStore } from '../core/activities/store';
import { voice, type Copy, type Vibe } from '../core/copy/dictionary';
import { useVibe } from '../core/copy/VibeContext';
import { DOOR_IDS, MAIN_BLOCK_CARD, RIDE_IDS, STORY_CARD, doorCard, hype, rankHype, rideCard, tripCard, upvoteCount } from '../core/data/hype';
import { BUS_TRIPS } from '../core/world/teases';

const SHOWN = 3;

/**
 * Everything that takes votes: the board's sneak peeks, the students' stories (all one feature), the closed doors on campus and the trips
 * the Bus Yard's buses tease (world/teases.ts), with the name to print. Votes for anything else (the ⚙ drawer's upvotes) don't count
 */
function hypeCards(copy: Copy, vibe: Vibe): Map<string, string> {
  return new Map([
    ...listActivities().filter((a) => a.status !== 'open' || !a.Scene).map((a): [string, string] => [a.id, voice(a.title, vibe)]),
    [STORY_CARD, copy.hype.stories],
    [MAIN_BLOCK_CARD, copy.classroom.tease.title],
    ...DOOR_IDS.map((id): [string, string] => [doorCard(id), copy.teases.doors[id].title]),
    ...BUS_TRIPS.map((id): [string, string] => [tripCard(id), copy.teases.busTitle(copy.teases.buses[id].name)]),
    ...RIDE_IDS.map((id): [string, string] => [rideCard(id), copy.teases.rides[id].title]),
  ]);
}

/**
 * On top of the Campus Board: every vote on campus together, which features lead, and MVIT World's upvotes, the same number the ⚙ drawer
 * shows (everyone who voted for anything, once each: hypeBook.ts upvoters)
 */
export const HypeTotal: React.FC = () => {
  const { vibe, copy } = useVibe();
  const t = copy.hype;
  const names = hypeCards(copy, vibe);
  const { book } = useStore(hype);
  const { total, top } = rankHype(book, [...names.keys()]);
  const upvotes = upvoteCount(book);
  return (
    <section className="hype-total" aria-label={t.total}>
      <div className="hype-total-sum">
        <span className="hype-total-label">🔥 {t.total}</span>
        {/* keyed by the number, so each new vote bumps it */}
        <strong key={total} className="hype-total-number">
          {total}
        </strong>
        <span className="hype-total-upvotes" aria-live="polite">
          {t.upvotes(upvotes)}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="hype-top-title">{t.top}</h3>
        {top.length === 0 ? (
          <p className="tac-card-text">{t.none}</p>
        ) : (
          <ol className="flex flex-col gap-1">
            {top.slice(0, SHOWN).map(({ card, votes }) => (
              <li key={card} className="hype-top-row">
                <span className="hype-top-bar" style={{ width: `${(votes / top[0].votes) * 100}%` }} aria-hidden="true" />
                <span className="relative min-w-0 flex-1 truncate">{names.get(card)}</span>
                <span className="relative shrink-0">{t.count(votes)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
};
