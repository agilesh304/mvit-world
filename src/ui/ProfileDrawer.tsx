import React, { useEffect } from 'react';
import { useCopy } from '../core/copy/VibeContext';
import type { CampusNPC } from '../core/npcs/mockRoster';
import { HypeCount, HypeVote } from './HypeVote';
import { STORY_CARD } from '../core/data/hype';

interface ProfileDrawerProps {
  npc: CampusNPC | null;
  /** the player's Campus Conduct is low: students tease instead of their usual line */
  teasing?: boolean;
  /** raises the player's hand; the student waves back */
  onWave: (npc: CampusNPC) => void;
  onClose: () => void;
}

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({ npc, teasing = false, onWave, onClose }) => {
  const copy = useCopy();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!npc) return null;

  const { bio } = copy.npcs[npc.id];
  // Each student keeps to one tease, so it reads like them and not like a slot machine
  const tease = copy.guards.tease[[...npc.id].reduce((n, c) => n + c.charCodeAt(0), 0) % copy.guards.tease.length];
  const quote = teasing ? tease : copy.npcs[npc.id].quote;
  const firstName = npc.name.split(' ')[0];
  const story = copy.person.story(firstName);

  return (
    <>
      {/* Mobile tap-outside backdrop */}
      <div
        data-ui-control="true"
        onClick={onClose}
        className="clear-strip pointer-events-auto fixed inset-0 z-40 bg-[#12171a]/40 sm:hidden"
        aria-hidden="true"
      />
      <section
        data-ui-control="true"
        aria-label={`${npc.name}, student profile`}
        className="person-card panel pointer-events-auto"
      >
        {/* the name and ✕ stay put, the rest scrolls under them */}
        <div className="person-head">
          <div className="flex min-w-0 items-center gap-3.5">
            {/* Student badge in their shirt colour */}
            <div
              className="person-badge"
              style={{ backgroundColor: npc.look.shirt, boxShadow: 'inset 0 5px 0 rgb(255 255 255 / 0.28)' }}
            >
              {npc.name
                .split(' ')
                .map((w) => w[0])
                .slice(0, 2)
                .join('')}
            </div>
            <div className="min-w-0">
              <h2 className="person-name">{npc.name}</h2>
              <p className="text-steel-dim mt-0.5 text-[13px]">
                {npc.dept}, {npc.year}
              </p>
              {npc.club && <p className="text-[13px] font-medium">{npc.club}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.person.close}
            className="person-close hover:bg-slate-line"
          >
            ✕
          </button>
        </div>

        <div className="person-body">
        <blockquote className="person-quote">“{quote}”</blockquote>
        <p className="person-bio text-steel-dim">{bio}</p>

        {/* the conversation and quest that are not built yet: every student's support counts in one feature, NPC Stories & Quests */}
        {!npc.opens && (
          <div className="tac-card story-card mt-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="tac-card-title">
                {story.title}
                <HypeCount card={STORY_CARD} />
              </h3>
              <span className="tac-soon">{copy.person.soon}</span>
            </div>
            <p className="tac-card-text">{story.body}</p>
            <HypeVote story={npc.id} />
          </div>
        )}

        <button type="button" onClick={() => onWave(npc)} className="action-button mt-3 w-full text-[15px]">
          👋 {copy.person.wave}
        </button>
        </div>
      </section>
    </>
  );
};
