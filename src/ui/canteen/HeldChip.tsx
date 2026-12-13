import React from 'react';
import { snackById, type SnackId } from '../../core/canteen/snacks';
import { isDrink } from '../../core/canteen/heldSnack';
import { useCopy } from '../../core/copy/VibeContext';
import { SnackIcon } from './SnackIcon';

/** The snack in your hand: tap (or Q) to have it yourself. Feeding Biscuit is the action button next to the dog */
export const HeldChip: React.FC<{ held: SnackId | null; isTouchDevice: boolean; onEat: () => void }> = ({ held, isTouchDevice, onEat }) => {
  const copy = useCopy();
  const snack = held ? snackById(held) : undefined;
  if (!held || !snack) return null;
  return (
    <button
      type="button"
      data-ui-control="true"
      onClick={(e) => {
        e.currentTarget.blur(); // or Space would press it again instead of jumping
        onEat();
      }}
      title={copy.carry.hint(snack.name)}
      aria-label={`${isDrink(held) ? copy.carry.drink : copy.carry.eat}: ${copy.carry.hint(snack.name)}`}
      className="panel panel-button toast-in pointer-events-auto min-h-[40px] gap-1.5 rounded-full py-1 pr-3 pl-1.5"
    >
      <SnackIcon id={held} size={24} />
      <span className="text-[13px] font-semibold">{isDrink(held) ? copy.carry.drink : copy.carry.eat}</span>
      {!isTouchDevice && <kbd className="key">Q</kbd>}
    </button>
  );
};
