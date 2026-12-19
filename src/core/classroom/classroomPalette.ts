import { buildWorldPalette, type WorldPalette } from '../world/palette';

/**
 * The classroom is a morning class, whatever the clock says on campus (as Ground League is always an evening fixture). Still one sun and
 * one hemisphere (AGENTS.md): the "sun" is the daylight through the right wall's windows, low and warm, so it falls on the door wall and
 * the desk tops; the hemisphere is the tube lights and the bounce off peach walls and a grey floor. No fog to speak of in a 10 m room.
 */
export function classroomPalette(seasonPatch?: Partial<WorldPalette>): WorldPalette {
  const day = buildWorldPalette('10:30', seasonPatch);
  return {
    ...day,
    // from the window side (+x), above the sill: the light comes in across the room
    sunPosition: [70, 46, -12],
    sunColor: '#fff0d8',
    sunIntensity: 0.95,
    hemiSky: '#fff3e6',
    hemiGround: '#e8d8c8',
    hemiIntensity: 1.35,
    fogDensity: 0.0008,
    timeLabel: 'Class in session',
  };
}
