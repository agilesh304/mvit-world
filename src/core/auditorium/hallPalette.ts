import { buildWorldPalette, type PalettePatch, type WorldPalette } from '../world/palette';

/**
 * The auditorium is always a Culturals evening, whatever the hour on campus. Still one sun and one hemisphere (AGENTS.md): the "sun" is the
 * stage wash from the truss over the stage's front, warm and from the audience's side so it lights the stage and the front rows; the
 * hemisphere is the white ceiling's LED strips and their bounce off the terrazzo. No fog to speak of indoors.
 */
export function hallPalette(seasonPatch?: PalettePatch): WorldPalette {
  const day = buildWorldPalette('18:30', seasonPatch);
  return {
    ...day,
    sunPosition: [8, 60, 70],
    sunColor: '#ffe2c0',
    sunIntensity: 1.25,
    hemiSky: '#f4f1ff',
    hemiGround: '#9c968f',
    hemiIntensity: 2.4,
    fogDensity: 0.0006,
    timeLabel: 'Culturals night',
  };
}
