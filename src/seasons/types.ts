import type React from 'react';
import type { CampusAnchors } from '../core/world/anchors';
import type { WorldPalette } from '../core/world/palette';

export type SeasonId = 'default' | 'christmas' | 'newyear' | 'pongal';

export interface SeasonPlugin {
  id: SeasonId;
  label: string;
  badgeText?: string;
  palettePatch?: Partial<WorldPalette>;
  PropsLayer?: React.FC<{ anchors: CampusAnchors }>;
  VfxLayer?: React.FC<{ anchors: CampusAnchors }>;
  Interactables?: React.FC<{ anchors: CampusAnchors }>;
}
