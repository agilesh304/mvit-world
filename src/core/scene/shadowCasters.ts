import type * as THREE from 'three';

/**
 * The shadow map draws only what is on this layer (`configureSunShadow` gives the sun's shadow camera this layer alone), and the view
 * draws only layer 0. So the shadow pass has casters of its own: one merged proxy of all static architecture and two tree meshes refilled
 * for the area the sun covers, 3 draw calls in place of 15.
 *
 * Something new that should cast: `mesh.layers.enable(SHADOW_LAYER)` with `castShadow`, and `requestShadowRedraw()` once it stands
 * (the map is cached, see Lookdev). Better still, merge it into a caster that already exists.
 */
export const SHADOW_LAYER = 1;

type Refresh = (camera: THREE.OrthographicCamera) => void;
const listeners = new Set<Refresh>();
let wanted = false;

/** Called with the sun's shadow camera, aimed and up to date, just before the map is drawn again */
export function onShadowRefresh(f: Refresh): () => void {
  listeners.add(f);
  wanted = true;
  return () => {
    listeners.delete(f);
  };
}

/** Counts the map's redraws, for the frame meter (`?fps=1`) to mark the frames that drew it */
export const shadowStats = { redraws: 0 };

export function refreshShadowCasters(camera: THREE.OrthographicCamera): void {
  shadowStats.redraws++;
  for (const f of listeners) f(camera);
}

/** Ask for the cached map to be drawn again on the next frame (a caster appeared or moved) */
export function requestShadowRedraw(): void {
  wanted = true;
}

export function takeShadowRequest(): boolean {
  const w = wanted;
  wanted = false;
  return w;
}
