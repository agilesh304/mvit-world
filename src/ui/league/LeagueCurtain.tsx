import React from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { CURTAIN } from '../../core/league/arenaLayout';
import type { CurtainPhase } from '../../core/league/leagueState';

interface LeagueCurtainProps {
  phase: CurtainPhase;
  /** Going back to campus: the card says so */
  leaving: boolean;
  /** Whose curtain: Ground League's Blue and Orange, or the classroom's chalkboard green and peach wall */
  scene?: 'league' | 'class';
}

/**
 * The swap between campus and arena: a Blue panel from the left and an Orange one from the right meet on a chalk line, the title card
 * holds while the worlds change behind it, then both slide away. About 0.8 s in all (`CURTAIN`); with reduced motion it simply cuts
 */
export const LeagueCurtain: React.FC<LeagueCurtainProps> = ({ phase, leaving, scene = 'league' }) => {
  const copy = useCopy();
  if (phase === 'off') return null;
  const closing = phase === 'closing';
  const seconds = closing ? CURTAIN.close : CURTAIN.open;
  const anim = (name: string) => (phase === 'held' ? undefined : { animation: `${name}-${closing ? 'in' : 'out'} ${seconds}s ${closing ? 'cubic-bezier(.2,.8,.3,1)' : 'cubic-bezier(.6,0,.8,.3)'} both` });
  return (
    <div className={`league-curtain ${scene === 'class' ? 'class-curtain' : ''} pointer-events-auto fixed inset-0 z-[60] overflow-hidden`} aria-live="polite">
      <div className="league-curtain-blue" style={anim('curtain-left')} />
      <div className="league-curtain-orange" style={anim('curtain-right')} />
      <div className="league-curtain-card" style={phase === 'held' ? undefined : { animation: `curtain-card-${closing ? 'in' : 'out'} ${seconds}s ease both` }}>
        <div className="font-display text-[clamp(26px,7vw,52px)] leading-none font-extrabold tracking-wide">{(scene === 'class' ? copy.classroom.name : copy.league.name).toUpperCase()}</div>
        <div className="mt-2 text-[clamp(13px,3.4vw,18px)] font-semibold opacity-90">
          {scene === 'class' ? (leaving ? copy.classroom.curtain.back : copy.classroom.curtain.sub) : leaving ? copy.league.curtain.back : copy.league.curtain.sub}
        </div>
      </div>
    </div>
  );
};
