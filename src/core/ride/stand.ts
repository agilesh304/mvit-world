/**
 * Where the Campus Ride starts: a scooter and an auto parked by the gate wall, just right of the Main Gate as you arrive. Part of the campus's
 * own vehicles (build/props.ts), so they cost no draw call; the spot answers between them (spots.ts), its ring and map dot come with it
 * (playables.ts)
 */
export const RIDE_STAND = {
  x: 14.6,
  z: 15.7,
  reach: 2.3,
  /** x, z, the way the nose points */
  scooter: [13, 14.55, 1.75],
  auto: [17.2, 14.35, 1.62],
} as const;
/** Set down beside it by the map, looking at it and near enough for it to answer at once */
export const RIDE_ARRIVAL: readonly [number, number, number] = [14.6, 0.95, 17.6];
/** One shadow square over the whole route, drawn once: at a rider's pace the usual one round the player would be redrawn every second */
export const RIDE_SHADOW = { x: 4, z: 48, half: 116 } as const;
