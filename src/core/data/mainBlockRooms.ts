import RAW from '../../../docs/main-block-spec/main_block_rooms.json';

/**
 * Every room of the main block, straight from `docs/main-block-spec/main_block_rooms.json` (read off the college's own signs). The one place
 * the lobby's board, the hanging wing signs, the Directory window and the lift get their words from. A room whose name nobody has read has
 * `name: null` and is shown by its number alone: never fill one in here
 */
export const FLOOR_IDS = ['G', '1', '2', '3', '4'] as const;
export type FloorId = (typeof FLOOR_IDS)[number];
export const WING_IDS = ['A', 'B', 'C'] as const;
export type Wing = (typeof WING_IDS)[number];

export interface Room {
  no: string;
  name: string | null;
}
export interface WingRooms {
  /** in the order of their numbers */
  rooms: readonly Room[];
  /** seen on a sign, but with no number of their own */
  unnumbered: readonly string[];
}

type RawWing = { rooms: Room[]; unnumbered?: string[] };
const raw = RAW.floors as unknown as Record<FloorId, Record<Wing, RawWing>>;
const table = <T>(cell: (floor: FloorId, wing: Wing) => T): Record<FloorId, Record<Wing, T>> =>
  Object.fromEntries(FLOOR_IDS.map((f) => [f, Object.fromEntries(WING_IDS.map((w) => [w, cell(f, w)]))])) as Record<FloorId, Record<Wing, T>>;

export const DIRECTORY = table((f, w): WingRooms => ({
  rooms: raw[f][w].rooms.map(({ no, name }) => ({ no, name })),
  // "(number not seen)" is a note to us, not a name
  unnumbered: (raw[f][w].unnumbered ?? []).map((n) => n.replace(/\s*\(number not seen\)$/, '')),
}));

/** The printed board in the lobby, floor by floor. It is older than the wing signs in places: both say what the college's own signs say */
export const LOBBY_BOARD = table((f, w): readonly string[] => (RAW.directoryBoard as unknown as Record<FloorId, Record<Wing, string[]>>)[f][w]);

/** The wings' colours on the signs; C's tag on the lobby's board is a yellower green than its hanging sign */
export const WING_COLOURS: Record<Wing, string> = { A: RAW.signColours.A, B: RAW.signColours.B, C: RAW.signColours.C };
export const BOARD_COLOURS: Record<Wing, string> = { ...WING_COLOURS, C: RAW.signColours.lobbyBoardC };

/** "G01 Conference Hall"; the number alone when nobody has read the name */
export const roomLabel = ({ no, name }: Room): string => (name ? `${no} ${name}` : no);

/** A wing's numbered rooms on a floor, first to last: "G01 – G06" */
export const wingRange = (wing: Wing, floor: FloorId = 'G'): string => {
  const { rooms } = DIRECTORY[floor][wing];
  return `${rooms[0].no} – ${rooms[rooms.length - 1].no}`;
};
