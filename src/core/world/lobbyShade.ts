import { FINISH, HEIGHTS, LOBBY_LIGHT, RING, SIGNS } from './build/mainBlock/lobbyPlan';
import { LAMP_REACH, LOBBY_MAP_BOX } from './build/mainBlock/lobbyLight';
import { toCampus, units } from './build/mainBlock/footprint';
import { STONES } from './surfaces';

/**
 * The main block's lobby, shaded: one GLSL function for its shell (seen through the glass, in the campus's surface shader), the room itself, the
 * room's mirror image and the polished floor over that (materials.ts). The room lights itself: no three.js lamp, no sun, no shadow map. What
 * reaches a point comes from the small light map seen from above (lobbyLight.ts) and from where it stands: daylight through the glass by day,
 * then the recessed lamps' pools, the ring and the glow under the desk as it gets dark (`uNight`).
 *
 * Needs `uNight`, `uNoise`, the sky uniforms, `uSurfArray`, `aaLine`, `cHash` and the surface varyings
 */
const LB = LOBBY_LIGHT;
const f = (n: number): string => n.toFixed(4);
const is = (k: keyof typeof FINISH): string => `fin == ${FINISH[k]}`;

/** Campus units: a hanging sign starts to thin out with the camera this near its middle, and is gone at the second */
const SIGN_FADE = [2.5, 1.7] as const;
const HANGING = Object.values(SIGNS).map((s) => { const [x, z] = toCampus(s.at); return `vec3(${f(x)}, ${f(LB.floor + units((s.h[0] + s.h[1]) / 2))}, ${f(z)})`; });
/**
 * Vertex shader: how much is left of the wing sign hanging at `at` (1 where there is none). The camera follows you down a corridor through the sign
 * over its mouth: without this the sign's back fills the screen at C's closed doors
 */
export const HANGING_GLSL = /* glsl */ `
  float signLeft(vec3 at) {
    vec3 signs[${HANGING.length}] = vec3[${HANGING.length}](${HANGING.join(', ')});
    float left = 1.0;
    for (int i = 0; i < ${HANGING.length}; i++) if (distance(at, signs[i]) < ${f(units(0.93))}) left = min(left, smoothstep(${f(SIGN_FADE[1])}, ${f(SIGN_FADE[0])}, distance(cameraPosition, signs[i])));
    return left;
  }
`;
/** Its steel frame goes at once, behind the lens, while the print on it fades */
export const HANGING_FRAME = `if (abs(surf.y - ${FINISH.steel}.0) < 0.5 && signLeft(vSWorld) < 0.98) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);`;

export const LOBBY_GLSL = /* glsl */ `
  uniform sampler2D uLobbyMap;
  float sAlpha; // under 1 only on the polished floor: how much of the room's mirror image shows through it
  const float LB_M = ${f(1 / units(1))}; // metres to a unit
  const float LB_FLOOR = ${f(LB.floor)};
  const float LB_U = ${f(HEIGHTS.under)}; // metres: the ceiling under the balcony, and one storey
  const float LB_F = ${f(HEIGHTS.storey)};
  const vec2 LB_RING = vec2(${f(LB.ring.x)}, ${f(LB.ring.z)});
  const float LB_RING_R = ${f((RING.inner + RING.outer) / 2)};

  /** The light map seen from above: \`square\` 0 its lower half, 1 its upper (lobbyLight.ts) */
  vec4 lobbyAt(vec2 xz, float square) {
    vec2 q = clamp((xz - vec2(${f(LOBBY_MAP_BOX.x)}, ${f(LOBBY_MAP_BOX.z)})) * ${(1 / LOBBY_MAP_BOX.side).toFixed(6)}, 0.004, 0.996);
    return textureLod(uLobbyMap, vec2(q.x, (q.y + square) * 0.5), 0.0);
  }
  /** Which texture layer a finish wears, and where on it a point lies, in metres: the plan on floors, along the wall and up on upright faces */
  int lobbyLayer(int fin) {
    return ${is('terrazzo')} ? ${STONES.terrazzo} : (${is('granite')} || ${is('stone')}) ? ${STONES.granite} : ${is('wood')} ? ${STONES.wood} : 0;
  }
  vec2 lobbyUv(int fin) {
    if (${['panel', 'satin', 'wood', 'downlight', 'terrazzo', 'tiles'].map((k) => is(k as keyof typeof FINISH)).join(' || ')}) return vSUv;
    vec3 n = normalize(vSNormal);
    return (abs(n.y) > 0.5 ? vSWorld.xz : vec2(dot(vSWorld.xz, vec2(n.z, -n.x)), vSWorld.y - LB_FLOOR)) * LB_M;
  }
  vec3 lampColour() { return mix(vec3(1.0, 0.955, 0.88), vec3(1.0, 0.86, 0.67), uNight); }

  /** The ceiling's lamps (x) and its ring (y) as a polished face sees them, softer the rougher it is */
  vec2 lampGlint(vec3 p, vec3 r, float rough) {
    float t = (${f(LB.ceiling)} - p.y) / max(r.y, 0.03);
    if (r.y < 0.03 || t < 0.0 || t > 13.0) return vec2(0.0);
    vec2 q = p.xz + r.xz * t;
    float d = lobbyAt(q, 0.0).b * ${f(LAMP_REACH)};
    float s = 0.11 + rough * t * LB_M * 0.4;
    float ring = abs(length(q - LB_RING) * LB_M - LB_RING_R);
    return vec2(exp(-d * d / (s * s)) * min(1.0, 0.0121 / (s * s)) * 9.0, (1.0 - smoothstep(0.1, 0.24 + s, ring)) * 0.5 / (0.28 + s));
  }
  /** The room as a polished face would mirror it, from what is known of its plan: nothing is drawn twice for it */
  vec3 roomEnv(vec3 p, vec3 r, float rough) {
    vec4 here = lobbyAt(p.xz, 1.0);
    float day = 1.0 - uNight;
    vec3 wall = mix(vec3(0.46, 0.455, 0.44), vec3(0.42, 0.27, 0.05), (1.0 - here.g) * 0.85) * (0.5 + 0.5 * day);
    vec3 c = mix(wall, vec3(0.46, 0.45, 0.43) * (0.5 + 0.5 * day), smoothstep(0.08, 0.3 + rough, r.y));
    c = mix(vec3(0.24, 0.23, 0.21) * (0.6 + 0.4 * day), c, smoothstep(-0.3, 0.05, r.y));
    // the glass front: a bright sheet by day, a dark one after sunset
    float t = (${f(LB.glass + units(0.2))} - p.z) / max(r.z, 0.02);
    vec3 g = (p + r * t - vec3(${f(LB.door.x)}, LB_FLOOR, 0.0)) * LB_M;
    float soft = 0.15 + rough * 2.5;
    float pane = step(0.02, r.z) * step(0.0, t) * (1.0 - smoothstep(4.2 - soft, 4.2 + soft, abs(g.x))) * smoothstep(-soft, soft, g.y) * (1.0 - smoothstep(3.3 - soft, 3.3 + soft, g.y));
    c = mix(c, mix(uSkyHorizon, uSkyTop, 0.2) * (0.35 + 0.65 * day), pane * smoothstep(0.12, 0.4, here.b) * 0.9);
    vec2 lamps = lampGlint(p, r, rough);
    lamps.y *= smoothstep(0.12, 0.0, rough); // only stone polished like a mirror shows the ring as a ring
    return c + lampColour() * (lamps.x + lamps.y);
  }

  /** \`tex\`: the finish's own layer (lobbyLayer) at this point */
  void shadeIndoor(inout vec3 col, vec4 tex) {
    int fin = int(vSeed + 0.5);
    vec3 n = normalize(vSNormal);
    vec3 p = vSWorld;
    vec3 v = normalize(p - cameraPosition);
    vec2 uv = lobbyUv(fin);
    float fw = max(fwidth(uv.x), fwidth(uv.y));
    sAlpha = 1.0;
    // under the floor stands the room's mirror image: it is lit as what it mirrors
    if (p.y < LB_FLOOR - 0.0005) {
      p.y = 2.0 * LB_FLOOR - p.y;
      n.y = -n.y;
      v.y = -v.y;
    }
    float day = 1.0 - uNight;
    float h = (p.y - LB_FLOOR) * LB_M;
    vec3 warm = lampColour();
    if (${is('light')}) { // a lamp: white-hot, warmer after dark
      sEmissive = col * mix(vec3(2.3, 2.28, 2.2), vec3(2.6, 2.3, 1.85), uNight);
    } else if (${is('glow')}) { // the strip hidden under the desk's edge, seen on the board behind it
      sEmissive = col * vec3(1.0, 0.58, 0.24) * (0.12 + 0.9 * smoothstep(0.0, 0.3, h)) * mix(0.95, 0.4, day);
    } else if (${is('frosted')}) { // frosted glass: the corridor goes on behind it, its yellow walls, pale floor and row of lamps blurred to soft shapes
      float cloud = texture(uNoise, vSUv * vec2(1.3, 0.22)).r;
      float mid = 1.0 - smoothstep(0.04, 0.44, abs(vSUv.x - 0.5));
      float over = smoothstep(1.1, 2.6, vSUv.y);
      vec3 beyond = mix(vec3(0.44, 0.33, 0.13), vec3(0.42, 0.40, 0.35), max(over * 0.7, mid * 0.65));
      beyond += warm * (0.05 + 0.3 * mid * over);
      sEmissive = col * beyond * (0.84 + 0.32 * cloud) * mix(1.0, 1.1, day);
  #ifndef LOBBY_IMAGE
      vec3 r0 = reflect(v, n);
      sEmissive += roomEnv(p, r0, 0.3) * (0.05 + 0.4 * pow(1.0 - clamp(dot(-v, n), 0.0, 1.0), 5.0));
  #endif
    } else if (${is('outdoors')}) { // only in the floor's mirror image: the bright porch and courtyard past the doors
      vec3 yard = mix(vec3(0.36, 0.34, 0.30), vec3(0.17, 0.22, 0.12), smoothstep(0.7, 1.1, h));
      sEmissive = mix(yard, uSkyHorizon * 0.95, smoothstep(1.5, 2.1, h)) * mix(0.16, 1.0, day);
    } else if (${is('daylight')}) { // the tower's windows from inside: the sky in tall panes
      vec2 e = vec2(0.5 - abs(fract(vSUv.x / 1.3) - 0.5), 0.5 - abs(fract(vSUv.y * 2.0) - 0.5)) * vec2(1.3, 1.2);
      float bars = max(aaLine(e.x, 0.03, fwidth(vSUv.x)), aaLine(e.y, 0.03, fwidth(vSUv.y) * 1.2));
      vec3 sky = mix(uSkyHorizon, uSkyTop, 0.25 + 0.4 * vSUv.y) * mix(1.15, 0.5, uNight) + vec3(0.012, 0.016, 0.03);
      sEmissive = mix(sky, vec3(0.16, 0.17, 0.18) * (0.3 + 0.7 * day), bars);
    } else {
      // ---------------- What light gets here
      vec2 beside = p.xz + n.xz * ${f(units(0.14))};
      vec4 lo = lobbyAt(beside, 0.0);
      vec4 hi = lobbyAt(beside, 1.0);
      float up = n.y;
      float flat_ = smoothstep(0.4, 0.8, abs(up));
      float upper = step(LB_U + 0.02, h);
      // the walls of the open middle pass the balcony's height without a break: there one light fades into the other
      float rise = mix(upper, smoothstep(LB_U - 2.0, LB_U + 1.4, h), smoothstep(0.35, 0.6, hi.g) * (1.0 - flat_));
      // over the storey you stand in; the walls of the open middle go up three of them in one piece
      float level = hi.g > 0.6 || h < LB_F ? h : mod(h - LB_F, LB_F);
      float below = LB_U - h;
      float ground = step(0.5, up) * (1.0 - smoothstep(0.02, 0.08, h));
      float ceiling = step(0.5, -up) * (1.0 - upper) * step(below, 0.35);
      // soft shade where wall meets floor, ceiling and wall, under the balcony's edge, beside whatever stands on the floor
      float occ = (1.0 - 0.36 * exp(-level / 0.16) - 0.16 * exp(-level / 0.8)) * (1.0 - 0.34 * (1.0 - hi.g) * exp(-max(LB_U - level, 0.0) / 0.26));
      occ *= mix(min(1.0, lo.g / 0.674), 1.0, rise);
      if (${is('panel')}) occ = 0.74 + 0.26 * smoothstep(0.0, 0.6, mod(h - LB_U, LB_F)); // the parapets hang free: only their lower edge is in shade
      occ = mix(occ, up > 0.0 ? mix(1.0, lo.r, ground) : mix(0.62, lo.g, max(ceiling, upper)), flat_);

      vec3 light = mix(vec3(0.262, 0.226, 0.176), vec3(0.31, 0.295, 0.262), day) * (0.84 + 0.18 * abs(up));
      light += mix(vec3(0.18, 0.16, 0.125), vec3(0.09, 0.095, 0.1), day) * max(hi.g, upper) * (1.0 - 0.35 * max(up, 0.0)); // the tubes under the third floor
      light += vec3(0.27, 0.28, 0.29) * day * hi.b;
      light *= occ;
      float part = mix(1.0, occ, 0.6);
      vec3 toGlass = normalize(vec3(${f(LB.door.x)} - p.x, ${f(LB.floor + units(3.6))} - p.y, ${f(LB.glass + units(0.8))} - p.z));
      float face = 0.12 + 0.88 * max(dot(n, toGlass), 0.0);
      light += (vec3(0.93, 0.98, 1.03) * day * 0.74 + uSkyHorizon * uNight * 0.22) * hi.b * face * part;
      // the recessed lamps: a cone each, wider and weaker the further down
      float d = lo.b * ${f(LAMP_REACH)};
      if (below > 0.0) {
        float s = 0.2 + below * 0.36;
        float beam = exp(-d * d / (s * s)) / (0.42 + below * below * 0.14);
        light += warm * beam * (max(up, 0.0) + (1.0 - abs(up)) * 0.52) * mix(1.42, 0.74, day) * part * (1.0 - rise);
      }
      // the ring light over the ring in the floor
      vec2 q = p.xz - LB_RING;
      float out1 = length(q) * LB_M;
      float under = exp(-pow(max(out1 - LB_RING_R, 0.0) / 1.9, 2.0)) * step(0.0, below) * (1.0 - rise);
      vec3 toRing = normalize(vec3(-q.x, max(below, 0.2) / LB_M, -q.y));
      light += warm * vec3(0.98, 1.0, 1.05) * under * (0.2 + 0.8 * max(dot(n, toRing), 0.0)) * 0.62 / (0.6 + 0.13 * below * below) * mix(1.0, 0.5, day) * part;
      // ceilings: the glow round every lamp and either side of the ring
      if (ceiling > 0.5) {
        float ring = abs(out1 - LB_RING_R);
        light += warm * (0.55 * exp(-d * d / 0.07) + 0.16 * exp(-d * d / 0.6) + 0.5 * exp(-ring * ring / 0.05) + 0.2 * exp(-ring * ring / 0.6)) * mix(1.0, 0.6, day);
      }
      // what the yellow walls, the orange balcony and the desk's hidden strip throw on their neighbours
      light *= mix(vec3(1.0), vec3(1.10, 0.97, 0.66), lo.a * 0.6 * flat_);
      light *= mix(vec3(1.0), vec3(1.14, 0.94, 0.80), hi.a * 0.5 * flat_ * (1.0 - upper));
      light += vec3(1.0, 0.56, 0.22) * hi.r * ground * mix(0.55, 0.16, day);

  #ifdef LOBBY_IMAGE
      // the room's image in the floor: its colours in this light
      if (${is('wood')}) light = warm * 0.9;
      sEmissive = col * light;
      if (${is('downlight')}) sEmissive = mix(warm * 2.0, sEmissive, step(0.74, length(vSUv)));
  #else
      // ---------------- What the surface makes of it
      vec3 r = reflect(v, n);
      float cosv = clamp(dot(-v, n), 0.0, 1.0);
      float graze = pow(1.0 - cosv, 5.0);
      vec3 shine = vec3(0.0);
      if (${is('terrazzo')}) {
        vec2 e = (0.5 - abs(fract(uv / 0.6) - 0.5)) * 0.6;
        float joint = aaLine(min(e.x, e.y), 0.0022, fw) * (1.0 - smoothstep(0.02, 0.1, fw));
        col *= tex.rgb * 2.0 * (1.0 + (cHash(floor(uv / 0.6)) - 0.5) * 0.05) * (1.0 - 0.3 * joint);
        float mirror = (0.055 + 0.6 * pow(1.0 - cosv, 4.0)) * mix(0.76, 1.06, tex.a) * (1.0 - 0.4 * joint);
  #ifdef LOBBY_FLOOR
        sAlpha = 1.0 - mirror;
        shine = warm * lampGlint(p, r, 0.16).x * mirror * 1.2; // the haze of a lamp round its sharp image
  #else
        vec3 seen = roomEnv(p, r, 0.1);
  #ifndef SURF_HIGH
        // Smooth draws no mirror image: the light map knows where the yellow walls and the orange balcony are, so follow the reflected ray to the
        // height of each and take their colour from there
        vec2 along = r.xz / max(r.y, 0.05);
        seen = mix(seen, vec3(0.66, 0.41, 0.045) * (0.75 + 0.25 * day), lobbyAt(p.xz + along * ${f(units(1.2))}, 0.0).a * 0.8);
        seen = mix(seen, vec3(0.95, 0.24, 0.05) * (0.8 + 0.2 * day), smoothstep(0.1, 0.7, lobbyAt(p.xz + along * ${f(units(HEIGHTS.under + 0.5))}, 1.0).a));
  #endif
        shine = seen * mirror;
        light *= 1.0 - mirror;
  #endif
      } else if (${is('granite')}) {
        col *= mix(vec3(1.0), tex.rgb * 2.0, 0.5);
        float mirror = (0.05 + 0.72 * graze) * mix(1.0, 0.8, float(h > 2.0));
  #ifdef LOBBY_FLOOR
        sAlpha = 1.0 - mirror;
        shine = warm * lampGlint(p, r, 0.16).x * mirror * 1.2;
  #else
        #ifndef SURF_HIGH
        mirror *= 0.45; // dark lines stay dark: Smooth's floor has no dark things to mirror in them
        #endif
        shine = roomEnv(p, r, 0.08) * mirror;
  #endif
      } else if (${is('stone')}) {
        // brown granite in tall slabs, clouded and shot through with darker drifts
        vec4 drift = texture(uNoise, uv * vec2(0.42, 0.3));
        col *= tex.rgb * 2.0 * (0.74 + 0.52 * drift.r);
        col = mix(col, col * vec3(0.42, 0.38, 0.38), smoothstep(0.05, 0.0, abs(drift.g - 0.5)) * 0.3);
        vec2 slab = vec2(0.86, 1.06);
        vec2 e = (0.5 - abs(fract(uv / slab + vec2(0.13, 0.0)) - 0.5)) * slab;
        col *= 1.0 - 0.5 * aaLine(min(e.x, e.y), 0.0025, fw) * (1.0 - smoothstep(0.02, 0.1, fw));
        col *= 1.0 + (cHash(floor(uv / slab + vec2(0.13, 0.0)) + 3.0) - 0.5) * 0.12;
        shine = roomEnv(p, r, 0.06) * (0.05 + 0.34 * graze);
      } else if (${is('tiles')}) {
        // white acoustic tiles, 0.6 m, in a thin steel grid
        vec2 e = (0.5 - abs(fract(uv / 0.6) - 0.5)) * 0.6;
        float line = aaLine(min(e.x, e.y), 0.011, fw) * (1.0 - smoothstep(0.06, 0.3, fw));
        float lip = aaLine(min(e.x, e.y), 0.026, fw) * (1.0 - smoothstep(0.03, 0.16, fw));
        col *= 0.97 + (cHash(floor(uv / 0.6) + 7.0) - 0.5) * 0.045;
  #ifdef SURF_HIGH
        col *= 1.0 - 0.2 * step(0.8, cHash(floor(uv * 62.0))) * (1.0 - smoothstep(0.006, 0.02, fw));
  #endif
        col *= (1.0 - 0.2 * lip) * (1.0 + 0.24 * line);
      } else if (${is('steel')}) {
        // brushed upright: every hair of it catches the room at its own angle
        float hair = texture(uNoise, vec2(uv.x * 2.7, uv.y * 0.035)).g;
        float broad = texture(uNoise, vec2(uv.x * 0.45 + 0.3, uv.y * 0.02)).r;
        col *= 0.72 + 0.36 * hair + 0.3 * broad;
        shine = roomEnv(p, normalize(r + vec3((hair - 0.5) * 0.3, (broad - 0.5) * 0.5, (hair - 0.5) * 0.3)), 0.5) * col * (1.15 + 0.6 * graze);
        light *= 0.66;
      } else if (${is('wood')}) {
        // varnished panels round the lift's cabin, under its own lamp
        col *= tex.rgb * 2.0;
        light = warm * (0.26 + 0.95 * smoothstep(0.1, 2.2, h)) * (0.78 + 0.22 * abs(n.x + n.z));
        shine = warm * (0.05 + 0.5 * graze) * smoothstep(0.6, 2.1, h) * 0.5;
      } else if (${is('panel')}) {
        // clad in painted metal: tall panels, a hair-thin joint between them, no two quite the same tone
        float at = vSUv.x / 1.22;
        float seen = 1.0 - smoothstep(0.04, 0.2, fwidth(vSUv.x));
        col *= mix(vec3(1.0), tex.rgb * 2.0, 0.8) * (1.0 + (cHash(vec2(floor(at), 5.0)) - 0.5) * 0.05);
        col *= 1.0 - 0.42 * aaLine((0.5 - abs(fract(at) - 0.5)) * 1.22, 0.005, fwidth(vSUv.x)) * seen;
        shine = roomEnv(p, r, 0.35) * (0.045 + 0.4 * graze);
      } else if (${is('satin')}) {
        shine = roomEnv(p, r, 0.3) * (0.05 + 0.45 * graze);
      } else {
        // plaster under emulsion paint: trowelled, a little uneven, grain close up
        col *= tex.rgb * 2.0;
  #ifdef SURF_HIGH
        col *= 1.0 + (texture(uNoise, uv * 1.9).b - 0.5) * 0.1 * (1.0 - smoothstep(0.004, 0.02, fw));
  #endif
        shine = vec3(0.5, 0.49, 0.47) * (0.4 + 0.6 * day) * graze * 0.14;
      }
      // a face seen nearly edge on would flash like a mirror: walls let go of their shine there
      shine *= mix(smoothstep(0.02, 0.2, cosv), 1.0, flat_);
      sEmissive = col * light + shine;
      if (${is('downlight')}) { // set into the ceiling: a hot lens, a dark cone, a turned steel rim
        float q1 = length(vSUv);
        float w = fwidth(q1);
        vec3 rim = vec3(0.5, 0.49, 0.47) * (0.55 + 0.5 * dot(vSUv / max(q1, 0.01), vec2(0.6, -0.8))) * mix(0.7, 1.0, day);
        sEmissive = mix(rim, sEmissive, smoothstep(0.92 - w, 0.92 + w, q1));
        sEmissive = mix(warm * mix(2.6, 0.5, smoothstep(0.3, 0.74, q1)), sEmissive, smoothstep(0.74 - w, 0.74 + w, q1));
      }
  #endif
    }
    col = vec3(0.0);
    sRough = 1.0;
  }
`;
