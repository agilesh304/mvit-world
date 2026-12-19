import { buildWorldPalette, type WorldPalette } from '../world/palette';

/**
 * The classroom is a morning class, whatever the clock says on campus (as Ground League is always an evening fixture). Still one sun and
 * one hemisphere (AGENTS.md): the "sun" is the daylight through the right wall's windows, low and warm, so it falls on the door wall and
 * the desk tops; the hemisphere is the tube lights and the bounce off cream walls and a grey floor. No fog to speak of in a 10 m room.
 */
export function classroomPalette(seasonPatch?: Partial<WorldPalette>): WorldPalette {
  const day = buildWorldPalette('10:30', seasonPatch);
  return {
    ...day,
    // from the window side (+x) and a little behind the students: the light crosses the room onto the door wall and the front wall
    sunPosition: [70, 50, 30],
    sunColor: '#fff4e4',
    sunIntensity: 0.85,
    // a bright, even, near-neutral fill: tube lights and daylight bouncing off cream walls and a grey floor (no orange cast)
    hemiSky: '#fbf8f2',
    hemiGround: '#e2ddd5',
    hemiIntensity: 1.45,
    fogDensity: 0.0008,
    timeLabel: 'Class in session',
  };
}
