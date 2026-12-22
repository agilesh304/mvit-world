import { createStore } from '../../core/activities/store';

/**
 * Between Pongal's layer (index.tsx, inside the Canvas) and App (the action button, the fortune's toast, the cheer sent to everyone near).
 * Without the season nothing here ever happens
 */
/** `at` the pot (the action button offers it), `by` it (its name shows, a cheer boils it over), or away */
export const pongalPlace = createStore<'at' | 'by' | 'away'>('away');
/**
 * The layer fills in `boil`: the milk comes over, with steam, flower petals and the women's kulavai. false while it is still coming over from
 * the last time. `quiet`: somebody else's cheer, softer
 */
export const pongal: { boil: (quiet?: boolean) => boolean } = { boil: () => false };
