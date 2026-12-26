/**
 * What is printed south of the junction, all on one sheet of 1024 x 1024 (`getSouthSignTexture`, textures.ts; half that on a phone): the places of
 * its pictures [x, y, width, height], y down. Boards are solid; `rusiRoof` is cut-out letters with nothing behind them
 */
export const SOUTH_SHEET = 1024;
export const SOUTH_ART = {
  gateEnglish: [0, 0, 1024, 224],
  gateTamil: [0, 224, 1024, 224],
  hospital: [0, 448, 1024, 72],
  college: [0, 520, 1024, 72],
  rusi: [0, 592, 632, 168],
  rusiRoof: [0, 760, 632, 92],
  melting: [0, 852, 260, 87],
  nandhini: [260, 852, 372, 80],
  medical: [260, 932, 186, 92],
  wayTo: [640, 592, 128, 432],
  pylon: [768, 592, 128, 432],
  thanks: [896, 592, 128, 432],
} as const satisfies Record<string, readonly [number, number, number, number]>;
