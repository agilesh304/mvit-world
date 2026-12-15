import React from 'react';
import { listActivities } from '../core/activities/registry';
import { useStore } from '../core/activities/store';
import { voice, type Copy, type Vibe } from '../core/copy/dictionary';
import { useVibe } from '../core/copy/VibeContext';
import { hype, rankHype } from '../core/data/hype';
import { MOCK_NPC_ROSTER } from '../core/npcs/mockRoster';

const SHOWN = 3;

/** Everything that takes votes: the board's sneak peeks and the students' stories, with the name to print. Votes for anything else don't count */
function hypeCards(copy: Copy, vibe: Vibe): Map<string, string> {
  return new Map([
    ...listActivities().filter((a) => a.status !== 'open' || !a.Scene).map((a): [string, string] => [a.id, voice(a.title, vibe)]),
    ...MOCK_NPC_ROSTER.filter((n) => !n.opens).map((n): [string, string] => [n.id, copy.hype.story(n.name.split(' ')[0])]),
  ]);
}

/** On top of the Campus Board: every vote on campus together, and which features lead */
export const HypeTotal: React.FC = () => {
  const { vibe, copy } = useVibe();
  const t = copy.hype;
  const names = hypeCards(copy, vibe);
  const { total, top } = rankHype(useStore(hype).book, [...names.keys()]);
  return (
    <section className="hype-total" aria-label={t.total}>
      <div className="hype-total-sum">
        <span className="hype-total-label">🔥 {t.total}</span>
        {/* keyed by the number, so each new vote bumps it */}
        <strong key={total} className="hype-total-number">
          {total}
        </strong>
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
