import { LOBBY_LIGHT, ROOM } from './build/mainBlock/lobbyPlan';
import { toCampus } from './build/mainBlock/footprint';
import type { P2 } from './geo';

const f = (n: number) => n.toFixed(3);
const { room, glass, top } = LOBBY_LIGHT;

/** The room's outline pulled tight, counter-clockwise from above: nobody walks between it and the room (the block is solid there) */
export const LAMP_EDGE: P2[] = ((): P2[] => {
  const pts = ROOM.map(toCampus).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]): P2[] => {
    const out: P2[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-6) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(pts), ...half([...pts].reverse())];
})();
/** How far inside every edge a point is (negative outside): the shader's own sum */
export const insideLamps = (x: number, z: number): number =>
  Math.min(...LAMP_EDGE.map(([ax, az], i) => {
    const [bx, bz] = LAMP_EDGE[(i + 1) % LAMP_EDGE.length];
    return ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / Math.hypot(bx - ax, bz - az);
  }));

const edges = LAMP_EDGE.map(([ax, az], i) => {
  const [bx, bz] = LAMP_EDGE[(i + 1) % LAMP_EDGE.length];
  const l = Math.hypot(bx - ax, bz - az);
  const [nx, nz] = [-(bz - az) / l, (bx - ax) / l];
  return `d = min(d, dot(p.xz, vec2(${f(nx)}, ${f(nz)})) - ${f(ax * nx + az * nz)});`;
}).join('\n  ').replace(/- -/g, '+ ');

/**
 * The main block's lobby lights its own walls in the shader (SURF.INDOOR, materials.ts); this is the same lamp light for whoever walks in: the
 * players, the students, Biscuit and PT Sir. No light object, and nothing outside gets brighter. Used in a fragment shader after `uNight` is
 * declared: `totalEmissiveRadiance += diffuseColor.rgb * lobbyLamps(vViewPosition, vNormal);`
 */
export const LOBBY_LAMPS_GLSL = /* glsl */ `
vec3 lobbyLamps(vec3 toEye, vec3 n) {
  vec3 p = cameraPosition - toEye * mat3(viewMatrix); // the point in the world
  if (abs(p.x - ${f((room.x[0] + room.x[1]) / 2)}) > ${f((room.x[1] - room.x[0]) / 2)} || abs(p.z - ${f((room.z[0] + room.z[1]) / 2)}) > ${f((room.z[1] - room.z[0]) / 2)} || p.y > ${f(top)}) return vec3(0.0);
  float d = 9.0;
  ${edges}
  float inside = step(0.0, d) * smoothstep(${f(-glass - 0.2)}, ${f(-glass + 1.0)}, -p.z);
  float up = dot(normalize(n), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  return mix(vec3(0.3, 0.3, 0.29), vec3(0.6, 0.57, 0.5), uNight) * (0.85 + 0.15 * up) * inside;
}`.replace(/- -/g, '+ ');
