import type { TwoVoices } from '../data/types';
import { PARKING_LOT } from './layout';

/**
 * Prof. Bora and his lime-green hatchback in West Parking: an original, silent and very fussy lecturer. His car is
 * parked one bay clear of the three neutral cars, nose towards the west road for the Campus Road Drive of V2, and he stands in that empty bay
 * beside the driver's door (right-hand drive, so the door faces the bay). Plain data: `npm run verify` checks every place here.
 */
const [, , ROW_ROT] = PARKING_LOT.cars[4];
/** The neutral row steps this far from car to car */
const ROW_STEP: readonly [number, number] = [PARKING_LOT.cars[5][0] - PARKING_LOT.cars[4][0], PARKING_LOT.cars[5][1] - PARKING_LOT.cars[4][1]];

export const PATTANI_CAR = {
  x: PARKING_LOT.cars[4][0] - ROW_STEP[0] * 2,
  z: PARKING_LOT.cars[4][1] - ROW_STEP[1] * 2,
  rotY: ROW_ROT,
  /** body: half width, half length, roof height */
  halfWidth: 0.72,
  halfLength: 1.55,
  height: 1.36,
  plate: { front: 'PY 01 BN', rear: 'PY 01 BN' },
};

/** From the car's own axes (right-hand side is -x, the nose is +z) to the campus */
export function fromCar(lx: number, lz: number): [number, number] {
  const { x, z, rotY } = PATTANI_CAR;
  const [c, s] = [Math.cos(rotY), Math.sin(rotY)];
  return [x + lx * c + lz * s, z - lx * s + lz * c];
}

/** Where he stands: beside the driver's door, in the empty bay */
const [STAND_X, STAND_Z] = fromCar(-1.32, 0.15);
export const PATTANI = {
  x: STAND_X,
  z: STAND_Z,
  /** looks along the car towards the west road when nobody is about */
  yaw: ROW_ROT,
  /** E or a tap here: he shows you what he lost */
  reach: 1.9,
};
/** E or a tap in front of the bonnet: the horn */
const [HORN_X, HORN_Z] = fromCar(0, 2.35);
export const HORN_SPOT = { x: HORN_X, z: HORN_Z, reach: 1.6 };
/** Orange cones at the front corners */
export const PATTANI_CONES: Array<[number, number]> = [fromCar(-0.62, 2.0), fromCar(0.66, 2.05)];
/** Where his little knitted elephant sits when all is well: on the dashboard, passenger side, in the car's own axes and height */
export const DASH_SEAT: readonly [number, number, number] = [0.3, 0.95, 0.4];

export interface HidingSpot {
  id: string;
  x: number;
  z: number;
  /** what the card says while you look */
  hint: TwoVoices;
}

/** Six tucked-away places round West Parking. Each run hides the elephant in one of them, never the same one twice in a row */
export const HIDING_SPOTS: readonly HidingSpot[] = [
  {
    id: 'between-cars',
    x: -31.9, z: -39.3,
    hint: { general: 'Find Kutty: low down, behind the parked cars', local: 'Kutty enga? Parked car pinnaadi, keezha paaru' },
  },
  {
    id: 'scooters',
    x: -38.5, z: -22.9,
    hint: { general: 'Find Kutty: near the row of scooters', local: 'Kutty enga? Scooter line pakkathula thedu' },
  },
  {
    id: 'wing-wall',
    x: -29.3, z: -18.4,
    hint: { general: 'Find Kutty: against the wall where the cars nose in', local: 'Kutty enga? Car munnaadi nikkura wall kitta' },
  },
  {
    id: 'lamp-post',
    x: -42.3, z: -47.0,
    hint: { general: 'Find Kutty: at the foot of a lamp post by the west road', local: 'Kutty enga? West road lamp post keezha' },
  },
  {
    id: 'far-end',
    x: -34.6, z: -47.4,
    hint: { general: 'Find Kutty: in the shade at the far end of the car park', local: 'Kutty enga? Parking kadaisi la, nizhal la' },
  },
  {
    id: 'road-kerb',
    x: -42.0, z: -26.6,
    hint: { general: 'Find Kutty: where the car park meets the west road', local: 'Kutty enga? Parking um west road um serura idam' },
  },
];
/** How close counts as found */
export const FIND_REACH = 1.4;

const MEEP: TwoVoices = { general: 'Meep meep!', local: 'Peep peep!' };
/** What the screen says when you press his horn or talk to him. He himself never says a word */
export const PATTANI_LINES = {
  horn: {
    title: MEEP,
    body: {
      general: 'The doors are padlocked and Prof. Bora keeps the only key. Campus Road Drive arrives in V2.',
      local: 'Door ku padlock potturukku, key Bora Sir pocket la. Campus Road Drive V2 la varum, wait pannu machi!',
    },
  },
  /** once you hold the Car Key */
  hornWithKey: {
    title: MEEP,
    body: {
      general: 'You hold the spare key now. Campus Road Drive opens in V2, and the first ride is yours.',
      local: 'Spare key unkitta irukku. V2 la Campus Road Drive open aagum, first ride unakku thaan!',
    },
  },
  remind: {
    title: { general: 'Prof. Bora points, silently', local: 'Bora Sir pointing mattum thaan' },
    body: {
      general: 'Still no Kutty. He taps the empty dashboard twice, then looks at you meaningfully.',
      local: 'Innum Kutty varala. Empty dashboard ah rendu thadava thatti, unna serious ah paakuraaru.',
    },
  },
  busy: {
    title: { general: 'Prof. Bora raises one eyebrow', local: 'Bora Sir oru puruvam thookuraaru' },
    body: { general: 'Finish the errand you are on first.', local: 'Modhalla ippo panra velaiya mudi, apram vaa.' },
  },
};
