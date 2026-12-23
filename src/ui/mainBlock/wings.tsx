import React from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { FLOOR_IDS, WING_COLOURS, type FloorId, type Wing } from '../../core/data/mainBlockRooms';

/** A wing's letter in its own colour and the shape it has on the college's signs: two opposite corners round */
export const WingTag: React.FC<{ wing: Wing }> = ({ wing }) => (
  <span className="mb-wing" style={{ backgroundColor: WING_COLOURS[wing] }} aria-hidden="true">
    {wing}
  </span>
);

/** One button per floor, as in the lift. `topFirst`: from the top down, as on the lift's panel */
export const FloorButtons: React.FC<{ floor: FloorId; onPick: (f: FloorId) => void; label: string; topFirst?: boolean; className: string }> = ({ floor, onPick, label, topFirst = false, className }) => {
  const names = useCopy().lobby.floors;
  return (
    <div role="group" aria-label={label} className={className}>
      {(topFirst ? [...FLOOR_IDS].reverse() : FLOOR_IDS).map((f) => (
        <button key={f} type="button" aria-pressed={f === floor} aria-label={names[f]} onClick={() => onPick(f)} className={`mb-floor ${f === floor ? 'mb-floor-on' : ''}`}>
          {f}
        </button>
      ))}
    </div>
  );
};
