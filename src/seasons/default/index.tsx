import type { SeasonPlugin } from '../types';
import { SeasonTeaser } from '../teaser';

export const defaultSeason: SeasonPlugin = {
  id: 'default',
  label: 'Campus Everyday',
  PropsLayer: SeasonTeaser,
};
