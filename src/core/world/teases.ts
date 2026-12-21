import { AUDITORIUM_SPEC, BUS_YARD, COLLEGE_BUS, PARKING_LOT, RIGHT_FRONT, RIGHT_FRONT_SEGMENTS, ROCK_BEACH_BUS, STAIR_TOWERS } from './layout';
import { AUD, DINING } from './build/auditorium';
import { ROCK_BEACH_CARD, TRIP_ORDER, doorCard, rideCard, tripCard, type DoorId, type RideId, type TripId } from '../data/hypeBook';

export type { DoorId, RideId, TripId };

/**
 * "Opening soon" at closed doors, and a trip to another campus at every bus in the Bus Yard: the Main Block tease's pattern
 * (ui/classroom/MainBlockTease.tsx) at more places. Walk up and a card says what is coming and takes a vote (data/hype.ts). HTML only:
 * nothing is added to the campus's geometry, colliders or draw calls. Pure: verify checks every point.
 */
export type Tease = { kind: 'door'; id: DoorId; card: string } | { kind: 'bus'; id: TripId; card: string } | { kind: 'ride'; id: RideId; card: string } | { kind: 'beach'; card: string };
export interface TeaseSpot {
  tease: Tease;
  /** where the card shows: the nearest spot within `reach` */
  x: number;
  z: number;
  reach: number;
  /** a bus's middle: a friend's share link stands them at the spot facing it (busArrival) */
  face?: [number, number];
}

const door = (id: DoorId): Tease => ({ kind: 'door', id, card: doorCard(id) });
const trip = (id: TripId): Tease => ({ kind: 'bus', id, card: tripCard(id) });

/** Every bus parked in the yard: the line-up in its painted bays, and the one out on the sand. The first BUS_COUNT trips of TRIP_ORDER get one */
export const BUS_COUNT = BUS_YARD.count + 1;
export const BUS_TRIPS: readonly TripId[] = TRIP_ORDER.slice(0, BUS_COUNT);

/** The auditorium's frame (AUDITORIUM_SPEC), in the hall's own metres: x along the hall, z out to the avenue */
const onHall = (x: number, z: number): [number, number] => {
  const { position: [ax, , az], scale: s } = AUDITORIUM_SPEC;
  return [ax + x * s, az + z * s];
};
/** The hall's door bays (build/auditorium.ts draws a doorway and steps at `veranda.stepBays`) */
const hallBays = (() => {
  const { fins, finPitch, scale } = AUDITORIUM_SPEC;
  const pitch = finPitch / scale;
  return Array.from({ length: fins - 1 }, (_, i) => (i + 1 - (fins - 1) / 2) * pitch - pitch / 2);
})();
/** In front of the grey door under the crimson stair (right wing, bay RIGHT_FRONT.stairBay), out on the terrace */
const labsDoor = ((): [number, number] => {
  const { a, b } = RIGHT_FRONT_SEGMENTS.bays[RIGHT_FRONT.stairBay];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [dx, dz] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  return [a[0] + dx * 1.85 - dz * 1.5, a[1] + dz * 1.85 + dx * 1.5];
})();
/** The stair tower at the back of the Main Block, on the avenue */
const rearTower = STAIR_TOWERS.find((t) => t.z < -40)!;

const doorSpot = (id: DoorId, [x, z]: [number, number], reach: number): TeaseSpot => ({ tease: door(id), x, z, reach });

/**
 * The auditorium's middle doorway, out on its steps: where `?play=hall` (core/devFlags.ts) stands the player before the parked Hype Stage
 * prototype. Not a spot: on foot this doorway keeps its vote tease (DOOR_SPOTS)
 */
export const HALL_DOOR_SPOT = (() => {
  const [x, z] = onHall(hallBays[AUD.veranda.stepBays[1]], 3.6);
  return { x, z, reach: 2.6 };
})();

export const DOOR_SPOTS: TeaseSpot[] = [
  // the middle and east doorways of the auditorium's veranda (the west one is by the campus board and the canteen, busy enough)
  doorSpot('auditorium', onHall(hallBays[AUD.veranda.stepBays[1]], 3.6), 3),
  doorSpot('auditorium', onHall(hallBays[AUD.veranda.stepBays[2]], 3.6), 2.2),
  // the hostel's dining hall, the tan block across the veranda's east end
  doorSpot('dining', onHall(DINING.x0 - 0.7, DINING.doorZ), 1.8),
  doorSpot('labs', labsDoor, 2),
  doorSpot('library', [rearTower.x, rearTower.z - rearTower.r - 1.3], 2.6),
  // across the east road at the avenue's end, at the edge of the walk facing the twin-tower hostel (hostel-1)
  doorSpot('hostel', [57.6, -61.4], 2.6),
];

export const BUS_SPOTS: TeaseSpot[] = (() => {
  const sand: [number, number] = [COLLEGE_BUS.position[0], COLLEGE_BUS.position[2] + COLLEGE_BUS.width / 2 + 1.1];
  // just off each bus's end in the line-up, nearer it than the bus on the sand in front
  const line = Array.from({ length: BUS_YARD.count }, (_, i): [number, number] => [BUS_YARD.x0 + i * BUS_YARD.pitch, BUS_YARD.z + COLLEGE_BUS.length / 2 + 0.9]);
  // the bus on the sand is the first one you meet: it takes the first trip
  const middles: Array<[number, number]> = [[COLLEGE_BUS.position[0], COLLEGE_BUS.position[2]], ...line.map(([x]): [number, number] => [x, BUS_YARD.z])];
  return [sand, ...line].map(([x, z], i) => ({ tease: trip(BUS_TRIPS[i]), x, z, reach: i === 0 ? 2.6 : 1.75, face: middles[i] }));
})();

/**
 * West Parking's own rides, "Coming soon": in front of the two rows of two-wheelers (their middles) and behind two of the cars, out in the
 * lot. The cycle stand beside the first row (bicycle.ts) is the ride that is already here
 */
export const RIDE_SPOTS: TeaseSpot[] = (() => {
  const ride = (id: RideId): Tease => ({ kind: 'ride', id, card: rideCard(id) });
  // `along` 0 at the row's first bike, 1 at its last; along the row (cos rot, -sin rot), `out` in front of it towards the lot
  const row = (i: number, along: number, out: number): [number, number] => {
    const [x, z, rot, count] = PARKING_LOT.bikes[i];
    const at = (count - 1) * 0.72 * along;
    return [x + Math.cos(rot) * at + Math.sin(rot) * out, z - Math.sin(rot) * at + Math.cos(rot) * out];
  };
  const car = (i: number, back: number): [number, number] => {
    const [x, z, rot] = PARKING_LOT.cars[i];
    return [x - Math.sin(rot) * back, z - Math.cos(rot) * back];
  };
  return [
    // the first row's far end from the cycle stand, and the middle of the row by the south fence
    { tease: ride('bikes'), x: row(0, 0.8, -1.25)[0], z: row(0, 0.8, -1.25)[1], reach: 1.5 },
    { tease: ride('bikes'), x: row(1, 0.5, 1.25)[0], z: row(1, 0.5, 1.25)[1], reach: 1.5 },
    { tease: ride('cars'), x: car(2, 2.45)[0], z: car(2, 2.45)[1], reach: 1.6 },
    { tease: ride('cars'), x: car(5, -2.45)[0], z: car(5, -2.45)[1], reach: 1.6 },
  ];
})();

/** The Rock Beach tourist bus across the west road from the Black Steps: its card shows in front of its nose */
export const BEACH_SPOT: TeaseSpot = { tease: { kind: 'beach', card: ROCK_BEACH_CARD }, x: ROCK_BEACH_BUS.spot[0], z: ROCK_BEACH_BUS.spot[1], reach: ROCK_BEACH_BUS.reach, face: [ROCK_BEACH_BUS.x, ROCK_BEACH_BUS.z] };
export const TEASE_SPOTS: readonly TeaseSpot[] = [...DOOR_SPOTS, ...BUS_SPOTS, ...RIDE_SPOTS, BEACH_SPOT];
/** Every card a tease takes a vote for: the server must know them all (hypeBook.ts VOTE_CARDS) */
export const TEASE_CARDS: readonly string[] = [...new Set(TEASE_SPOTS.map((s) => s.tease.card))];

/** The tease whose card shows here, if any */
export function teaseNear(x: number, z: number): TeaseSpot | null {
  let best: TeaseSpot | null = null;
  let nearest = Infinity;
  for (const s of TEASE_SPOTS) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < s.reach && d < nearest) {
      nearest = d;
      best = s;
    }
  }
  return best;
}

/** A friend's link to one bus (the card's Share): opens the game and, on arrival, stands them at that bus with its card up */
export const busLink = (base: string, id: TripId): string => `${base}/?bus=${id}`;
/** The bus a link asks for: only a trip that has a bus in the yard, anything else is ignored */
export function readBus(search: string): TeaseSpot | null {
  const id = new URLSearchParams(search).get('bus');
  return BUS_SPOTS.find((s) => s.tease.kind === 'bus' && s.tease.id === id) ?? null;
}
/** Where a bus link's friend arrives: on the card's spot, facing the bus (the player's yaw, as `movePlayer` takes it) */
export function busArrival(spot: TeaseSpot): { position: [number, number, number]; yaw: number } {
  const [fx, fz] = spot.face ?? [spot.x, spot.z - 1];
  return { position: [spot.x, 0.9, spot.z], yaw: Math.atan2(-(fx - spot.x), -(fz - spot.z)) };
}

/**
 * The once-per-device toast "New: Last Bench Dodge at the Main Block doors" (App): seen, or the classroom already visited. Kept on the device;
 * where storage is blocked it counts as seen, so it never repeats on every visit
 */
const CLASS_NEWS_KEY = 'mvit_world_class_news_v1';
export function classNewsSeen(): boolean {
  try {
    return window.localStorage.getItem(CLASS_NEWS_KEY) === '1';
  } catch {
    return true;
  }
}
export function markClassNews(): void {
  try {
    window.localStorage.setItem(CLASS_NEWS_KEY, '1');
  } catch {
    // storage blocked: it was shown once this visit, which is enough
  }
}
