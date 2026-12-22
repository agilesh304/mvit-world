import { buildWorldPalette, type PalettePatch, type WorldPalette } from '../world/palette';

/**
 * Ground League is an evening fixture under the floodlights, whatever the clock says on campus. There is still one sun and one hemisphere
 * (AGENTS.md): the night sky, fog and lit windows come from the 20:00 palette, and the "sun" becomes the floodlight banks: a cool white key
 * light high over the pitch, with a warm bounce off the earth in the hemisphere. Lamps (`SURF.LAMP`) glow, so the floodlight heads do too.
 */
export function leaguePalette(seasonPatch?: PalettePatch): WorldPalette {
  const night = buildWorldPalette('20:00', seasonPatch);
  return {
    ...night,
    // a little over the 20:00 moon, cool white; the pitch itself is lifted by the floodlight pools (arena-glow), so it reads lit while the
    // night sky and the dark skyline stay night
    sunColor: '#e4ebff',
    sunIntensity: 0.85,
    // from the south-west mast's side, high: short, crisp shadows as under a bank of lamps
    sunPosition: [-34, 78, 26],
    hemiSky: '#3d5490',
    hemiGround: '#4f3a2e',
    hemiIntensity: 0.95,
    fogDensity: 0.0038,
    lampBulbIntensity: 2.6,
    windowEmissiveIntensity: 1.0,
    timeLabel: 'Floodlit fixture',
  };
}
