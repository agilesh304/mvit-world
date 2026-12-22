import { buildWorldPalette, type PalettePatch, type WorldPalette } from '../world/palette';

/**
 * The classroom is a morning class, whatever the clock says on campus (as Ground League is always an evening fixture). Still one sun and
 * one hemisphere (AGENTS.md): the "sun" is the daylight through the right wall's windows, low and warm, so it falls on the door wall and
 * the desk tops; the hemisphere is the tube lights and the bounce off the walls and the grey floor. No fog to speak of in a 10 m room.
 */
export function classroomPalette(seasonPatch?: PalettePatch): WorldPalette {
  const day = buildWorldPalette('10:30', seasonPatch);
  return {
    ...day,
    // warm daylight from the window side (+x), high and a touch from the front, so it lands on the floor, the desk tops and the door wall
    // while the front wall (facing the students) stays in the room's own shade; buildClassroom bakes the falloff away from the windows
    sunPosition: [62, 58, -10],
    sunColor: '#ffe6c8',
    sunIntensity: 1.4,
    // a low, warm fill: what the tubes and the bounce off peach walls give; the floor's darker bounce keeps the undersides in shade
    hemiSky: '#f3ede5',
    hemiGround: '#a69f96',
    hemiIntensity: 2.6,
    fogDensity: 0.0008,
    timeLabel: 'Class in session',
  };
}
