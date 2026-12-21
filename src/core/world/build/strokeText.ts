import type { GeoBuilder, P3 } from '../geo';

/**
 * Painted lettering as geometry: each letter is a few strokes in a 1 x 1 box (x right, y up), each stroke a thin quad just proud of the
 * surface. Used for the numbered tree plates on the Black Steps walk, the speed sign's "10" and the Rock Beach bus's destination board.
 * It goes into whatever chunk it is drawn in: no texture, no draw call
 */
type Stroke = ReadonlyArray<readonly [number, number]>;
const FONT: Record<string, ReadonlyArray<Stroke>> = {
  A: [[[0, 0], [0.5, 1], [1, 0]], [[0.22, 0.42], [0.78, 0.42]]],
  B: [[[0, 0], [0, 1], [0.75, 1], [1, 0.82], [1, 0.62], [0.75, 0.5], [0, 0.5]], [[0.75, 0.5], [1, 0.36], [1, 0.14], [0.75, 0], [0, 0]]],
  C: [[[1, 1], [0, 1], [0, 0], [1, 0]]],
  D: [[[0, 0], [0, 1], [0.65, 1], [1, 0.72], [1, 0.28], [0.65, 0], [0, 0]]],
  E: [[[1, 1], [0, 1], [0, 0], [1, 0]], [[0, 0.5], [0.75, 0.5]]],
  G: [[[1, 1], [0, 1], [0, 0], [1, 0], [1, 0.45], [0.55, 0.45]]],
  H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]],
  I: [[[0.5, 0], [0.5, 1]], [[0.2, 1], [0.8, 1]], [[0.2, 0], [0.8, 0]]],
  K: [[[0, 0], [0, 1]], [[1, 1], [0, 0.42]], [[0.34, 0.6], [1, 0]]],
  L: [[[0, 1], [0, 0], [1, 0]]],
  M: [[[0, 0], [0, 1], [0.5, 0.42], [1, 1], [1, 0]]],
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]],
  O: [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]],
  P: [[[0, 0], [0, 1], [1, 1], [1, 0.5], [0, 0.5]]],
  R: [[[0, 0], [0, 1], [1, 1], [1, 0.5], [0, 0.5]], [[0.4, 0.5], [1, 0]]],
  S: [[[1, 1], [0, 1], [0, 0.5], [1, 0.5], [1, 0], [0, 0]]],
  T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]],
  U: [[[0, 1], [0, 0], [1, 0], [1, 1]]],
  Y: [[[0, 1], [0.5, 0.5], [1, 1]], [[0.5, 0.5], [0.5, 0]]],
  '0': [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]],
  '1': [[[0.25, 0.8], [0.55, 1], [0.55, 0]]],
  '2': [[[0, 1], [1, 1], [1, 0.5], [0, 0.5], [0, 0], [1, 0]]],
  '3': [[[0, 1], [1, 1], [1, 0], [0, 0]], [[0.3, 0.5], [1, 0.5]]],
  '4': [[[0, 1], [0, 0.45], [1, 0.45]], [[0.75, 1], [0.75, 0]]],
  '5': [[[1, 1], [0, 1], [0, 0.5], [1, 0.5], [1, 0], [0, 0]]],
  '6': [[[1, 1], [0, 1], [0, 0], [1, 0], [1, 0.5], [0, 0.5]]],
  '7': [[[0, 1], [1, 1], [0.4, 0]]],
  '8': [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]], [[0, 0.5], [1, 0.5]]],
  '9': [[[1, 0.5], [0, 0.5], [0, 1], [1, 1], [1, 0], [0, 0]]],
  '-': [[[0.15, 0.5], [0.85, 0.5]]],
  '!': [[[0.5, 1], [0.5, 0.3]], [[0.5, 0.1], [0.5, 0]]],
  ' ': [],
};

/** The letters this font can draw (verify checks every sign's text against it) */
export const strokeGlyphs = (): string[] => Object.keys(FONT);

export interface StrokeStyle {
  /** letter height and width (world units) */
  h: number;
  w?: number;
  /** space between letters, and the stroke's width */
  gap?: number;
  stroke?: number;
  /** how far off the surface along right x up */
  lift?: number;
}

/**
 * Draw `text` centred on `o`, along `right`, with `up` as the letters' up; the strokes face `right x up`. Unknown letters draw nothing.
 * Set the material first (`b.mat(...)`)
 */
export function strokeText(b: GeoBuilder, text: string, o: P3, right: P3, up: P3, style: StrokeStyle): void {
  const h = style.h;
  const w = style.w ?? h * 0.62;
  const gap = style.gap ?? h * 0.24;
  const sw = style.stroke ?? h * 0.15;
  const lift = style.lift ?? 0.004;
  const out: P3 = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]];
  const at = (u: number, v: number): P3 => [o[0] + right[0] * u + up[0] * v + out[0] * lift, o[1] + right[1] * u + up[1] * v + out[1] * lift, o[2] + right[2] * u + up[2] * v + out[2] * lift];
  const u0 = -(text.length * w + (text.length - 1) * gap) / 2;
  [...text].forEach((letter, i) => {
    for (const stroke of FONT[letter] ?? []) {
      for (let k = 0; k < stroke.length - 1; k++) {
        const [x0, y0] = [u0 + i * (w + gap) + stroke[k][0] * w, -h / 2 + stroke[k][1] * h];
        const [x1, y1] = [u0 + i * (w + gap) + stroke[k + 1][0] * w, -h / 2 + stroke[k + 1][1] * h];
        const l = Math.hypot(x1 - x0, y1 - y0) || 1;
        const [du, dv] = [((x1 - x0) / l) * (sw / 2), ((y1 - y0) / l) * (sw / 2)];
        const [nu, nv] = [-dv, du];
        b.quad(at(x0 - du - nu, y0 - dv - nv), at(x1 + du - nu, y1 + dv - nv), at(x1 + du + nu, y1 + dv + nv), at(x0 - du + nu, y0 - dv + nv));
      }
    }
  });
}
