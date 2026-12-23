import React, { useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { DIRECTORY, WING_IDS, type FloorId } from '../../core/data/mainBlockRooms';
import { Sheet } from '../Sheet';
import { FloorButtons, WingTag } from './wings';

/**
 * The lobby's directory board, up close: every floor and room of the main block, from core/data/mainBlockRooms.ts. A room whose name nobody has
 * read shows its number and nothing else
 */
export const DirectoryWindow: React.FC<{ onClose: () => void; start?: FloorId }> = ({ onClose, start = 'G' }) => {
  const t = useCopy().lobby;
  const [floor, setFloor] = useState<FloorId>(start);
  return (
    <Sheet title={t.directory.title} intro={t.directory.intro} closeLabel={t.directory.close} tone="slate" compact wide onClose={onClose}>
      <div className="mb-floorbar">
        <FloorButtons floor={floor} onPick={setFloor} label={t.directory.floors} className="mb-floors" />
        <h3 className="tac-card-title">{t.floors[floor]}</h3>
      </div>
      <div className="mb-wings">
        {WING_IDS.map((w) => {
          const { rooms, unnumbered } = DIRECTORY[floor][w];
          return (
            <section key={w} className="tac-card" aria-label={t.wing(w)}>
              <h4 className="mb-wing-head">
                <WingTag wing={w} />
                {t.wing(w)}
              </h4>
              <ul className="mb-rooms">
                {rooms.map((r) => (
                  <li key={r.no}>
                    <b>{r.no}</b>
                    {r.name && <span>{r.name}</span>}
                  </li>
                ))}
              </ul>
              {unnumbered.length > 0 && (
                <>
                  <p className="tac-label">{t.directory.also}</p>
                  <p className="tac-card-text">{unnumbered.join(' · ')}</p>
                </>
              )}
            </section>
          );
        })}
      </div>
      {WING_IDS.some((w) => DIRECTORY[floor][w].rooms.some((r) => !r.name)) && <p className="tac-card-text mt-2.5">{t.directory.note}</p>}
    </Sheet>
  );
};
