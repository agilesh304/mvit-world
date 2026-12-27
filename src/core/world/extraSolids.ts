/**
 * What a season stands on the campus for a while and a walker's colliders stop at (a tree, a pot, a star on its trestle), as circles for whatever drives
 * there too (ride/campusGround.ts). A season puts its own up with its scene and takes them down again
 */
export interface Round {
  x: number;
  z: number;
  r: number;
}
export const extraSolids: { list: readonly Round[]; version: number } = { list: [], version: 0 };
export function standSolids(list: readonly Round[]): () => void {
  extraSolids.list = [...extraSolids.list, ...list];
  extraSolids.version++;
  return () => {
    extraSolids.list = extraSolids.list.filter((r) => !list.includes(r));
    extraSolids.version++;
  };
}
