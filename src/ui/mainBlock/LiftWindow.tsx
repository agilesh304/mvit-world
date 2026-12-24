import React, { useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { DIRECTORY, WING_IDS, roomLabel, type FloorId } from '../../core/data/mainBlockRooms';
import { BellPanel, CarolCard, useCarol } from '../festive/CarolCard';
import { Sheet } from '../Sheet';
import { FloorButtons, WingTag } from './wings';

interface LiftWindowProps {
  /** straight into the classroom that can be played: its Digital Board, or the last bench */
  onClass: (view: 'board' | 'bench') => void;
  onClose: () => void;
  start?: FloorId;
  /** Christmas week (seasons/christmas/fun.ts): the Lift Carol has a card here, with whose score it is */
  carol?: { name: string; isTouchDevice: boolean } | null;
}

/**
 * The twin lifts' floor selector. Only what exists can be entered: the classroom. Every other floor wears a quiet "Phase 2" over the list of its real
 * rooms (core/data/mainBlockRooms.ts); no empty corridor is put behind a button. The classroom's card always comes first and never moves; while the
 * carol is played the five buttons are its bells, and Stop or its end makes them floors again
 */
export const LiftWindow: React.FC<LiftWindowProps> = ({ onClass, onClose, start = 'G', carol: singer = null }) => {
  const t = useCopy().lobby;
  const [floor, setFloor] = useState<FloorId>(start);
  const carol = useCarol();
  const bells = singer !== null && carol.playing;
  const pick = (f: FloorId) => {
    setFloor(f);
    carol.stop(); // a score that has been read makes room for the floor's rooms
  };
  const here = floor === 'G';
  return (
    <Sheet title={t.lift.title} intro={t.lift.intro} closeLabel={t.lift.close} tone="gold" compact onClose={onClose}>
      <div className="mb-lift">
        {bells ? <BellPanel carol={carol} /> : <FloorButtons floor={floor} onPick={pick} label={t.lift.floors} topFirst className="mb-panel" />}
        <div className="mb-lift-body">
          <section className="tac-card tac-card-hot" aria-label={t.lift.classroom}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="tac-card-title">{t.lift.classroom}</h3>
              <span className="tac-soon mb-open">{t.lift.open}</span>
            </div>
            <p className="tac-card-text">{t.lift.classroomNote}</p>
            <div className="mb-lift-go">
              <button type="button" className="tac-cta" onClick={() => onClass('board')}>
                {t.lift.concept}
              </button>
              <button type="button" className="tac-cta" onClick={() => onClass('bench')}>
                {t.lift.dodge}
              </button>
            </div>
          </section>
          {singer && <CarolCard carol={carol} {...singer} />}
          <section className="tac-card" aria-label={t.floors[floor]} aria-live="polite">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="tac-card-title">{t.floors[floor]}</h3>
              <span className={`tac-soon ${here ? '' : 'mb-later'}`}>{here ? t.lift.here : t.lift.soon}</span>
            </div>
            <p className="tac-card-text">{here ? t.lift.hereNote : t.lift.soonNote}</p>
            <ul className="mb-lift-wings">
              {WING_IDS.map((w) => (
                <li key={w}>
                  <WingTag wing={w} />
                  <span className="tac-card-text">{[...DIRECTORY[floor][w].rooms.map(roomLabel), ...DIRECTORY[floor][w].unnumbered].join(' · ')}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </Sheet>
  );
};
