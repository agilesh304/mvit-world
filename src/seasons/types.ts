import type React from 'react';
import type { CampusAnchors } from '../core/world/anchors';
import type { WorldPalette } from '../core/world/palette';

export type SeasonId = 'default' | 'christmas' | 'newyear' | 'pongal';

export interface SeasonPlugin {
  id: SeasonId;
  label: string;
  badgeText?: string;
  palettePatch?: Partial<WorldPalette>;
  /** `highDetail`: the campus's tier. Props drawn with `createSurfaceMaterial` must pass it on, or High compiles the building shader twice */
  PropsLayer?: React.FC<{ anchors: CampusAnchors; highDetail?: boolean }>;
  VfxLayer?: React.FC<{ anchors: CampusAnchors }>;
  Interactables?: React.FC<{ anchors: CampusAnchors }>;
}
