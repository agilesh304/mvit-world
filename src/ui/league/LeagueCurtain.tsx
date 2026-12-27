import React from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { CURTAIN } from '../../core/league/arenaLayout';
import type { CurtainPhase } from '../../core/league/leagueState';

export type CurtainScene = 'league' | 'class' | 'hall' | 'ride';
interface LeagueCurtainProps {
  phase: CurtainPhase;
  /** Going back to campus: the card says so */
  leaving: boolean;
  /** Whose curtain: Ground League's Blue and Orange, or in the outdoor HUD's obsidian, crimson and gold the classroom's, the hall's, the ride's */
  scene?: CurtainScene;
}

/**
 * The swap between campus and arena: a Blue panel from the left and an Orange one from the right meet on a chalk line, the title card
 * holds while the worlds change behind it, then both slide away. About 0.8 s in all (`CURTAIN`); with reduced motion it simply cuts
 */
export const LeagueCurtain: React.FC<LeagueCurtainProps> = ({ phase, leaving, scene = 'league' }) => {
  const copy = useCopy();
  if (phase === 'off') return null;
  const own = scene === 'hall' ? copy.hall : scene === 'ride' ? copy.ride : copy.classroom;
  const closing = phase === 'closing';
  const seconds = closing ? CURTAIN.close : CURTAIN.open;
  const anim = (name: string) => (phase === 'held' ? undefined : { animation: `${name}-${closing ? 'in' : 'out'} ${seconds}s ${closing ? 'cubic-bezier(.2,.8,.3,1)' : 'cubic-bezier(.6,0,.8,.3)'} both` });
  return (
    <div className={`league-curtain ${scene !== 'league' ? 'class-curtain' : ''} pointer-events-auto fixed inset-0 z-[60] overflow-hidden`} aria-live="polite">
      <div className="league-curtain-blue" style={anim('curtain-left')} />
      <div className="league-curtain-orange" style={anim('curtain-right')} />
      <div className="league-curtain-card" style={phase === 'held' ? undefined : { animation: `curtain-card-${closing ? 'in' : 'out'} ${seconds}s ease both` }}>
        {scene !== 'league' ? (
          // the outdoor HUD's place badge, large: crimson edge, the name in capitals, a gold rule, the sub-line in steel
          <div className="class-curtain-badge">
            <div className="class-curtain-title">{own.name}</div>
            <div className="class-curtain-rule" />
            <div className="class-curtain-sub">{leaving ? own.curtain.back : own.curtain.sub}</div>
          </div>
        ) : (
          <>
            <div className="font-display text-[clamp(26px,7vw,52px)] leading-none font-extrabold tracking-wide">{copy.league.name.toUpperCase()}</div>
            <div className="mt-2 text-[clamp(13px,3.4vw,18px)] font-semibold opacity-90">{leaving ? copy.league.curtain.back : copy.league.curtain.sub}</div>
          </>
        )}
      </div>
    </div>
  );
};
