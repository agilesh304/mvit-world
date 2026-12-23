import { LAYOUT } from './footprint';

/**
 * One canvas holds every printed thing in the lobby: the directory board, the three wing signs, the plates by the lifts, the brass letters, the
 * notices and the glass's faint sheen. Here is where each lies on it, in pixels of a 2048 sheet; textures.ts paints it, lobbySigns.ts hangs it up
 */
export const LOBBY_SHEET = 2048;
const E = LAYOUT.lobby;
const board = E.directoryBoard;
const boardW = Math.hypot(board.base[1][0] - board.base[0][0], board.base[1][1] - board.base[0][1]);
const [name, institute] = E.nameWall.lettering;
/** The two raised lines as one plate on the name wall: metres along it and up */
export const LETTERING = { s: [institute.s[0], institute.s[1]], h: [institute.h[0], name.h[1]] } as const;

const BOARD_H = 1924;
export const LOBBY_ART = {
  board: [0, 0, Math.round((BOARD_H * boardW) / board.height), BOARD_H],
  lift1: [0, 1932, 220, 112],
  lift2: [228, 1932, 220, 112],
  indicator: [456, 1932, 160, 112],
  reception: [624, 1932, 376, 112],
  signA: [1016, 0, 1032, 469],
  signB: [1016, 477, 1032, 469],
  signC: [1016, 954, 1032, 469],
  // clear all round it: from across the lobby its small mip levels would pull its neighbours' edges in as thin dark lines
  lettering: [1032, 1439, 1000, Math.round((1000 * (LETTERING.h[1] - LETTERING.h[0])) / (LETTERING.s[1] - LETTERING.s[0]))],
  // the small plates over the closed corridors' doors
  plateA: [1016, 1648, 336, 136],
  plateB: [1364, 1648, 336, 136],
  plateC: [1712, 1908, 336, 136],
  notices: [1712, 1648, 336, 252],
  picture: [1016, 1828, 200, 212],
  call: [1224, 1828, 96, 160],
  glass: [1328, 1828, 128, 212],
  tv: [1464, 1828, 240, 129],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type LobbyArt = keyof typeof LOBBY_ART;

/** [u0, v0, u1, v1] of a piece, half a pixel in so that its neighbour never bleeds over the edge */
export function artUv(id: LobbyArt): readonly [number, number, number, number] {
  const [x, y, w, h] = LOBBY_ART[id];
  const s = LOBBY_SHEET;
  return [(x + 0.5) / s, 1 - (y + h - 0.5) / s, (x + w - 0.5) / s, 1 - (y + 0.5) / s];
}
