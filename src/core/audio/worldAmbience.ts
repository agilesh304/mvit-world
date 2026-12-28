import { useEffect } from 'react';
import { roamAmbience, type Mix } from './ambience';
import { sfx } from './sfx';

/**
 * The campus as you walk it, synthesised (no files): a Pondicherry breeze and birds by day, crickets in the evening with a wind-chime
 * shimmer near APJ Space at Christmas, and the floodlit ground's crowd with a festival drum in Ground League. It starts on the first tap or
 * key (browsers allow sound only then), follows the mute switch, steps aside while a bench plays its own (`null`), and is silent in a
 * hidden tab.
 * Rain (core/weather) lies over the campus's two, and quiets the birds.
 */
export type WorldScene = 'day' | 'night' | 'arena';

const SCENES: Record<WorldScene, Mix> = {
  day: { breeze: 0.55, leaves: 0.3, water: 0, crickets: 0, birds: 0.6, murmur: 0, chimes: 0 },
  night: { breeze: 0.35, leaves: 0.18, water: 0, crickets: 0.75, birds: 0, murmur: 0, chimes: 0 },
  arena: { breeze: 0.22, leaves: 0, water: 0, crickets: 0.15, birds: 0, murmur: 0, crowd: 0.9, drum: 0, chimes: 0 },
};

/** Live layers: the chimes near APJ, the drum in a tense moment */
export const worldMood = { chimes: 0, drum: 0, rain: 0 };

export function useWorldAmbience(scene: WorldScene | null): void {
  useEffect(() => {
    if (!scene) return;
    let started = false;
    const begin = () => {
      if (started || !sfx.bus()) return;
      started = true;
      roamAmbience.start({ ...SCENES[scene], chimes: scene === 'night' ? worldMood.chimes : 0, ...(scene === 'arena' ? { drum: worldMood.drum } : { rain: worldMood.rain, birds: birdsIn(scene) }) });
    };
    begin();
    // before the first tap there is no sound at all: start with it
    const onGesture = () => window.setTimeout(begin, 0);
    window.addEventListener('pointerdown', onGesture);
    window.addEventListener('keydown', onGesture);
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
      if (started) roamAmbience.stop();
    };
  }, [scene]);
}

const birdsIn = (scene: WorldScene): number => SCENES[scene].birds * (1 - 0.85 * Math.min(1, worldMood.rain * 2));

/** Rain over the campus (0..1) */
export function setRain(level: number): void {
  if (worldMood.rain === level) return;
  worldMood.rain = level;
  roamAmbience.tune({ rain: level });
}

/** Wind chimes near APJ Space (0..1) */
export function setChimes(level: number): void {
  if (worldMood.chimes === level) return;
  worldMood.chimes = level;
  roamAmbience.tune({ chimes: level });
}

/** The arena's drum (0..1): driving in the countdown and when a side is close to winning */
export function setDrum(level: number): void {
  if (worldMood.drum === level) return;
  worldMood.drum = level;
  roamAmbience.tune({ drum: level });
}
