import { MAX_JUMP_BOOST, MAX_SPEED_BOOST, isJuice, snackById, type Snack, type SnackId } from './snacks';

export interface ActivePerk {
  id: SnackId;
  /** seconds */
  left: number;
  total: number;
}

export interface PerkEffect {
  speed: number;
  jump: number;
  /** a juice at work: no sway in any game */
  steady: boolean;
}
export const NO_PERK: PerkEffect = { speed: 1, jump: 1, steady: false };

/** Eating the same thing again starts its time afresh */
export const eatSnack = (active: ActivePerk[], snack: Snack): ActivePerk[] =>
  [...active.filter((p) => p.id !== snack.id), { id: snack.id, left: snack.seconds, total: snack.seconds }];

export const tickPerks = (active: ActivePerk[], seconds: number): ActivePerk[] =>
  active.length && seconds > 0 ? active.map((p) => ({ ...p, left: p.left - seconds })).filter((p) => p.left > 0) : active;

/** The strongest boost of each kind counts. They are not multiplied, so a full plate cannot break the limits in snacks.ts */
export function perkEffect(active: readonly ActivePerk[]): PerkEffect {
  const out = { ...NO_PERK };
  for (const { id } of active) {
    const s = snackById(id);
    if (!s) continue;
    out.speed = Math.min(MAX_SPEED_BOOST, Math.max(out.speed, s.speed));
    out.jump = Math.min(MAX_JUMP_BOOST, Math.max(out.jump, s.jump));
    out.steady ||= isJuice(s);
  }
  return out;
}
