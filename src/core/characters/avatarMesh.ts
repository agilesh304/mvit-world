import * as THREE from 'three';
import { GeoBuilder, type P3 } from '../world/geo';
import { sharedUniforms } from '../world/materials';
import { LOBBY_LAMPS_GLSL } from '../world/lobbyLamps';

export type HairStyle = 'crop' | 'part' | 'bun' | 'wavy';
/** The player's own pick on the landing card. Sets the hair and the cut, and how Local mode talks to them */
export type AvatarStyle = 'boy' | 'girl' | 'neutral';
export const AVATAR_STYLES: readonly AvatarStyle[] = ['boy', 'girl', 'neutral'];
export const isAvatarStyle = (v: unknown): v is AvatarStyle => AVATAR_STYLES.includes(v as AvatarStyle);

/** Everything that differs between two people; one instanced mesh draws them all */
export interface AvatarLook {
  shirt: string;
  trouser: string;
  hair: string;
  skin: string;
  hairStyle: HairStyle;
  backpack: boolean;
  kurta: boolean;
  /** the college ID on a lanyard round the neck */
  lanyard?: boolean;
  /** a Santa hat, for a while (seasons/christmas) */
  hat?: boolean;
}

/** Sole of the shoe to the top of the hair, in world units (1 unit = 1.2 m) */
export const AVATAR_HEIGHT = 1.48;

// Limb codes: +0.5 marks the lower half (forearm, shin)
const BODY = 0;
const HEAD = 1;
const ARM_L = 2;
const ARM_R = 3;
const LEG_L = 4;
const LEG_R = 5;
// Colour slots
const FIXED = 0;
const SHIRT = 1;
const TROUSER = 2;
const HAIR = 3;
const SKIN = 4;
// Optional parts
const ALWAYS = 0;
const LONG_HAIR = 1;
const BACKPACK = 2;
const KURTA = 3;
const BUN = 4;
const LANYARD = 5;
const HAT = 6;

const HIP_Y = 0.71;
const KNEE_Y = 0.39;
const SHOULDER_Y = 1.12;
const ELBOW_Y = 0.87;
const NECK_Y = 1.18;
const ARM_X = 0.187;
/** Sideways shift of the sleeve per unit of height above the elbow: its top sits on the shoulder, not beside it */
const SLEEVE_LEAN = 0.16;
/** Seated: thighs forward and a little down, shins upright */
const SIT_HIP = 1.36;
const SIT_KNEE = 1.36;
/** A seated body is drawn this far above the seat, measured from its soles: the thighs rest on the bench */
export const SEATED_LIFT = 0.07 - HIP_Y;

let geometry: THREE.BufferGeometry | null = null;

/** The shirt, as [radius, height] rings, pressed flat by TORSO_DEPTH. Whatever is worn over it takes its shape from here */
export const TORSO: ReadonlyArray<readonly [number, number]> = [[0.142, 0.68], [0.132, 0.84], [0.166, 1.03], [0.168, 1.1], [0.115, 1.17], [0.058, 1.2]];
export const TORSO_DEPTH = 0.66;
/** How far the front of the shirt stands out at this height, `x` away from the middle */
export function chestZ(x: number, y: number): number {
  const i = Math.max(1, TORSO.findIndex(([, h]) => h >= y));
  const [[r0, y0], [r1, y1]] = [TORSO[i - 1], TORSO[i]];
  const r = r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  return TORSO_DEPTH * Math.sqrt(Math.max(0, r * r - x * x));
}
/** Air between shirt and strap. A flat strap laid through the round chest came out of it in dark slivers seen from close by */
export const STRAP_AIR = 0.011;
/** Half the width of a strap. Wide enough to cover whole pixels on a phone at a low resolution, so its edges do not crawl */
const STRAP_HALF = 0.023;

/** Both straps of the backpack: up the chest, over the shoulder and down to the bag, always outside the shirt */
function straps(b: GeoBuilder): void {
  for (const s of [-1, 1]) {
    const row = (y: number, x: number, z?: number): [P3, P3] => {
      // Over the shoulder `z` is a minimum: the shirt's own slope, plus the air, wins wherever it stands out further
      const at = (u: number): P3 => {
        const out = chestZ(u, y) + STRAP_AIR;
        return [s * u, y, z === undefined ? out : Math.sign(z) * Math.max(Math.abs(z), out)];
      };
      return s > 0 ? [at(x - STRAP_HALF), at(x + STRAP_HALF)] : [at(x + STRAP_HALF), at(x - STRAP_HALF)];
    };
    const rows = [row(0.86, 0.098), row(0.945, 0.096), row(1.03, 0.094), row(1.1, 0.09), row(1.145, 0.086), row(1.17, 0.0845), row(1.194, 0.083, 0.034), row(1.194, 0.083, -0.044), row(1.12, 0.086, -0.118)];
    for (let i = 0; i < rows.length - 1; i++) b.quad(rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]);
  }
}

/** The lanyard rides this much further out than a strap, so where the two cross at the shoulder the cord lies on top */
export const CORD_AIR = STRAP_AIR + 0.006;
const CORD_HALF = 0.0085;
/** The ID card: centre x, top and bottom, and its front, which hangs flat in front of the chest */
export const ID_CARD = { halfWidth: 0.032, top: 0.985, bottom: 0.895, front: 0.0 };
ID_CARD.front = chestZ(0, ID_CARD.top) + CORD_AIR + 0.006;

/** The college ID: a cord from the clip up both sides of the collar and round the back of the neck, and the card on the chest */
function lanyard(b: GeoBuilder, cardColour: (slot: number, hex: string) => void): void {
  cardColour(FIXED, '#b3202c');
  for (const s of [-1, 1]) {
    const row = (y: number, x: number, z?: number): [P3, P3] => {
      const at = (u: number): P3 => {
        const out = chestZ(Math.abs(u), y) + CORD_AIR;
        return [s * u, y, z === undefined ? out : Math.sign(z) * Math.max(Math.abs(z), z > 0 ? out : 0)];
      };
      return s > 0 ? [at(x - CORD_HALF), at(x + CORD_HALF)] : [at(x + CORD_HALF), at(x - CORD_HALF)];
    };
    const rows = [row(ID_CARD.top + 0.004, 0.013), row(1.04, 0.026), row(1.1, 0.039), row(1.145, 0.047), row(1.172, 0.052), row(1.192, 0.056, 0.032), row(1.2, 0.05, -0.045), row(1.205, 0.012, -0.062)];
    for (let i = 0; i < rows.length - 1; i++) b.quad(rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]);
  }
  const { halfWidth: w, top, bottom, front } = ID_CARD;
  // clip, card, the department band in the shirt colour, the photo and two lines of print
  cardColour(FIXED, '#3a3f45');
  b.box(0, top - 0.004, front - 0.003, 0.016, 0.014, 0.008);
  cardColour(FIXED, '#f5f4ef');
  b.box(0, bottom, front - 0.002, w * 2, top - bottom - 0.006, 0.004, { bottom: true });
  const face = front + 0.0012;
  const flat = (x0: number, y0: number, x1: number, y1: number) => b.quad([x0, y0, face], [x1, y0, face], [x1, y1, face], [x0, y1, face]);
  cardColour(SHIRT, '#ffffff');
  flat(-w, top - 0.026, w, top - 0.008);
  cardColour(FIXED, '#b08560');
  flat(-w + 0.008, bottom + 0.022, -w + 0.03, top - 0.032);
  cardColour(FIXED, '#3d4248');
  flat(-0.002, bottom + 0.04, w - 0.007, bottom + 0.046);
  flat(-0.002, bottom + 0.026, w - 0.014, bottom + 0.032);
}

/** Faces +Z, soles on y = 0 */
export function getAvatarGeometry(): THREE.BufferGeometry {
  if (geometry) return geometry;
  const b = new GeoBuilder();
  const option: number[] = [];
  const part = (limb: number, slot: number, opt: number, hex: string, draw: () => void) => {
    b.mat(limb, hex, slot);
    draw();
    while (option.length < b.vertexCount) option.push(opt);
  };

  part(BODY, SHIRT, ALWAYS, '#ffffff', () =>
    b.lathe(0, 0, TORSO, 8, 1, TORSO_DEPTH));
  part(BODY, TROUSER, ALWAYS, '#ffffff', () => b.lathe(0, 0, [[0.08, 0.63], [0.122, 0.72]], 6, 1, 0.6));
  part(BODY, SHIRT, KURTA, '#f4f4f4', () => b.lathe(0, 0, [[0.212, 0.43], [0.186, 0.6], [0.142, 0.84]], 7, 1, 0.76));
  part(BODY, FIXED, BACKPACK, '#39414d', () => {
    b.ellipsoid(0, 0.97, -0.165, 0.132, 0.19, 0.098, 6, 3);
    straps(b);
  });

  part(BODY, FIXED, LANYARD, '#ffffff', () => lanyard(b, (slot, hex) => b.mat(BODY, hex, slot)));

  part(HEAD, SKIN, ALWAYS, '#ffffff', () => {
    b.cyl(0, 1.15, 0, 0.054, 0.05, 0.09, 5, { top: false });
    b.ellipsoid(0, 1.325, 0.006, 0.122, 0.142, 0.13, 8, 5);
  });
  part(HEAD, FIXED, ALWAYS, '#191614', () => {
    for (const s of [-1, 1]) b.quad([s * 0.046 - 0.014, 1.318, 0.1275], [s * 0.046 + 0.014, 1.318, 0.1275], [s * 0.046 + 0.014, 1.349, 0.1255], [s * 0.046 - 0.014, 1.349, 0.1255]);
  });
  part(HEAD, HAIR, ALWAYS, '#ffffff', () => {
    b.pushMatrix(new THREE.Matrix4().makeTranslation(0, 1.335, -0.012).multiply(new THREE.Matrix4().makeRotationX(-0.42)));
    b.lathe(0, 0, [[0.136, -0.016], [0.139, 0.036], [0.1, 0.11], [0, 0.142]], 8, 1, 1.06);
    b.pop();
  });
  part(HEAD, HAIR, LONG_HAIR, '#ffffff', () => {
    b.ellipsoid(0, 1.235, -0.072, 0.122, 0.18, 0.075, 6, 4);
  });
  part(HEAD, HAIR, BUN, '#ffffff', () => b.ellipsoid(0, 1.41, -0.142, 0.062, 0.06, 0.056, 5, 3));
  // the Santa hat: tilted with the hair under it, a white brim, the red cone and its bobble
  for (const [hex, draw] of [
    ['#f6f2ea', () => b.lathe(0, 0, [[0.146, 0.018], [0.164, 0.044], [0.15, 0.074]], 8, 1, 1.06)],
    ['#c81f33', () => b.lathe(0, 0, [[0.15, 0.07], [0.118, 0.15], [0.056, 0.235], [0, 0.28]], 7, 1, 1.06)],
    ['#f6f2ea', () => b.ellipsoid(0, 0.285, 0, 0.036, 0.036, 0.036, 5, 3)],
  ] as Array<[string, () => void]>)
    part(HEAD, FIXED, HAT, hex, () => {
      b.pushMatrix(new THREE.Matrix4().makeTranslation(0, 1.335, -0.012).multiply(new THREE.Matrix4().makeRotationX(-0.42)));
      draw();
      b.pop();
    });

  for (const [limb, s] of [[ARM_L, -1], [ARM_R, 1]] as const) {
    const x = s * ARM_X;
    part(limb, SHIRT, ALWAYS, '#ffffff', () => {
      // Leans in towards the neck, so the top of the sleeve meets the shirt instead of standing off the shoulder.
      // The hem turns in under itself to a cuff narrower than the forearm: no dark ring to see from below
      b.pushMatrix(new THREE.Matrix4().set(1, -s * SLEEVE_LEAN, 0, s * SLEEVE_LEAN * ELBOW_Y, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1));
      b.lathe(x, 0, [[0.03, ELBOW_Y - 0.002], [0.047, ELBOW_Y - 0.007], [0.053, SHOULDER_Y - 0.03], [0.04, SHOULDER_Y + 0.02], [0, SHOULDER_Y + 0.045]], 6);
      b.pop();
    });
    part(limb + 0.5, SKIN, ALWAYS, '#ffffff', () => {
      b.cyl(x, 0.67, 0.005, 0.029, 0.036, ELBOW_Y - 0.65, 5, { top: false });
      b.ellipsoid(x, 0.635, 0.012, 0.03, 0.054, 0.038, 4, 3);
    });
  }
  for (const [limb, s] of [[LEG_L, -1], [LEG_R, 1]] as const) {
    const x = s * 0.074;
    part(limb, TROUSER, ALWAYS, '#ffffff', () => b.cyl(x, KNEE_Y - 0.015, 0, 0.062, 0.077, HIP_Y - KNEE_Y, 5, { top: false }));
    part(limb + 0.5, TROUSER, ALWAYS, '#ffffff', () => b.cyl(x, 0.06, 0, 0.052, 0.062, KNEE_Y - 0.05, 5, { top: false }));
    part(limb + 0.5, FIXED, ALWAYS, '#eceae4', () => b.box(x, 0.0, 0.032, 0.096, 0.08, 0.215, { back: true, bottom: false }));
  }

  const g = b.build();
  g.setAttribute('rig', g.attributes.surf);
  g.setAttribute('part', new THREE.Float32BufferAttribute(option, 1));
  g.deleteAttribute('surf');
  g.deleteAttribute('uv');
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.75, 0), 1.0);
  geometry = g;
  return g;
}

/**
 * The carrying arm (the +X arm, the one that waves), radians: elbow bend forward, shoulder swing (negative = forward), twist in across the body.
 * `hold` keeps a snack upright in front of the belt, `mouth` lifts it to the lips, `offer` holds it out low in front (to the counter, to the dog),
 * `aim` holds the arm out straight at shoulder height and a little out to the side (Ground League: the rubber band, the bottle, a balloon about to go). The channel runs
 * 0 none, 1 hold, 2 mouth, 3.5 offer, 4.5 aim
 */
export const CARRY = {
  hold: { elbow: 1.6, shoulder: -0.1, twist: 0.3 },
  mouth: { elbow: 2.35, shoulder: -0.62, twist: 0.7 },
  offer: { elbow: 0.35, shoulder: -1.0, twist: 0.05 },
  // twisted out, not in: from the Follow camera behind you the band shows beside the shoulder instead of hiding behind your back
  aim: { elbow: 0.12, shoulder: -1.42, twist: -0.42 },
  /** what is left of the arm swing while carrying */
  swing: 0.08,
} as const;
/** Below this height the body (trousers, a kurta's hem) stays with the legs when the upper body leans */
const LEAN_FROM = 0.6;
/** A number as a GLSL float literal */
const glf = (n: number): string => n.toFixed(4);
/** Middle of the palm of the carrying hand, standing, arm hanging */
const PALM: P3 = [ARM_X, 0.625, 0.012];

const RIG_PARS = /* glsl */ `
  attribute vec2 rig;
  attribute float part;
  attribute vec3 iShirt;
  attribute vec3 iTrouser;
  attribute vec3 iHair;
  attribute vec3 iSkin;
  attribute vec3 iPose; // 1 solid .. 0 gone; hand raised to wave; sitting
  varying float vFade;
  attribute vec4 iAnim; // stride phase, stride amount 0..1, look bits, idle phase
  uniform float uTime;
  varying vec3 vAvatarColor;
  varying vec3 vSWorld;
  void swing(inout vec3 p, inout vec3 n, float pivotY, float a) {
    float c = cos(a);
    float s = sin(a);
    p.y -= pivotY;
    p.yz = mat2(c, s, -s, c) * p.yz;
    p.y += pivotY;
    n.yz = mat2(c, s, -s, c) * n.yz;
  }
  /** Turn about the upright through x = pivotX: the hand comes in across the body */
  void twist(inout vec3 p, inout vec3 n, float pivotX, float a) {
    float c = cos(a);
    float s = sin(a);
    vec2 q = vec2(p.x - pivotX, p.z);
    p.x = c * q.x - s * q.y + pivotX;
    p.z = s * q.x + c * q.y;
    n.xz = vec2(c * n.x - s * n.z, s * n.x + c * n.z);
  }
  /** The same to the side, about a joint at (pivotX, pivotY) */
  void swingOut(inout vec3 p, inout vec3 n, vec2 pivot, float a) {
    float c = cos(a);
    float s = sin(a);
    p.xy = mat2(c, s, -s, c) * (p.xy - pivot) + pivot;
    n.xy = mat2(c, s, -s, c) * n.xy;
  }
  void pose(inout vec3 p, inout vec3 n) {
    // iAnim.w is the idle phase; from 1000 up (the player in a match) it packs a lean and a hip turn instead (setAvatarLean)
    float packed = step(999.0, iAnim.w);
    float pv = max(iAnim.w - 1000.0, 0.0) + 0.5;
    float lean = packed * (floor(pv / 256.0) / 127.0 - 1.0);
    float hipTurn = packed * (floor(mod(pv, 256.0)) / 127.0 - 1.0);
    float idle = iAnim.w * (1.0 - packed);
    float y0 = p.y;
    float limb = floor(rig.x + 0.01);
    float lower = step(0.25, rig.x - limb);
    float amt = iAnim.y;
    float sit = iPose.z;
    float side = (limb == ${ARM_L}.0 || limb == ${LEG_L}.0) ? 1.0 : -1.0;
    float st = sin(iAnim.x) * side;
    float breath = sin(uTime * 1.9 + idle);
    if (limb >= ${LEG_L}.0) {
      if (lower > 0.5) swing(p, n, ${KNEE_Y}, (0.12 + 1.05 * max(0.0, cos(iAnim.x) * side)) * amt);
      swing(p, n, ${KNEE_Y}, ${SIT_KNEE} * sit * lower);
      swing(p, n, ${HIP_Y}, -0.62 * st * amt - ${SIT_HIP} * sit);
    } else if (limb >= ${ARM_L}.0) {
      // iPose.y: above 0 the hand waves; below 0 it carries a snack (canteen/carry.ts, carryArm below: keep the two in step)
      float wave = limb == ${ARM_R}.0 ? max(iPose.y, 0.0) : 0.0;
      float cy = limb == ${ARM_R}.0 ? max(-iPose.y, 0.0) : 0.0;
      float hold = min(cy, 1.0);
      float k2 = cy > 2.25 ? 0.0 : clamp(cy - 1.0, 0.0, 1.0);
      float k3 = cy > 2.25 ? clamp(cy - 2.5, 0.0, 1.0) : 0.0;
      float k4 = clamp(cy - 3.5, 0.0, 1.0);
      float cElbow = mix(mix(mix(${glf(CARRY.hold.elbow)}, ${glf(CARRY.mouth.elbow)}, k2), ${glf(CARRY.offer.elbow)}, k3), ${glf(CARRY.aim.elbow)}, k4);
      float cShoulder = mix(mix(mix(${glf(CARRY.hold.shoulder)}, ${glf(CARRY.mouth.shoulder)}, k2), ${glf(CARRY.offer.shoulder)}, k3), ${glf(CARRY.aim.shoulder)}, k4);
      float cTwist = mix(mix(mix(${glf(CARRY.hold.twist)}, ${glf(CARRY.mouth.twist)}, k2), ${glf(CARRY.offer.twist)}, k3), ${glf(CARRY.aim.twist)}, k4);
      if (lower > 0.5) {
        swing(p, n, ${ELBOW_Y}, mix(-(0.16 + (0.35 + 0.3 * max(0.0, -st)) * amt + 0.75 * sit), -cElbow, hold) * (1.0 - wave));
        swingOut(p, n, vec2(${ARM_X}, ${ELBOW_Y}), wave * (0.25 + 0.55 * sin(uTime * 9.0)));
      }
      swing(p, n, ${SHOULDER_Y}, mix(0.55 * st * amt + 0.03 * breath * (1.0 - amt) - 0.5 * sit, cShoulder + ${glf(CARRY.swing)} * st * amt - 0.5 * sit, hold) * (1.0 - wave) - 0.22 * wave);
      twist(p, n, ${ARM_X}, cTwist * hold);
      swingOut(p, n, vec2(${ARM_X}, ${SHOULDER_Y}), wave * (2.55 + 0.1 * sin(uTime * 9.0)));
      p.x -= side * 0.004 * breath;
    } else {
      if (limb == ${HEAD}.0) {
        float look = sin(uTime * 0.55 + idle * 3.0) * 0.35 * (1.0 - amt) * (1.0 - iPose.y) * (1.0 - packed);
        float c = cos(look);
        float s = sin(look);
        p.xz = mat2(c, -s, s, c) * p.xz;
        n.xz = mat2(c, -s, s, c) * n.xz;
      }
      p.z += max(0.0, p.y - ${HIP_Y}) * 0.07 * amt; // lean into the stride
      p.xz *= 1.0 + 0.012 * breath * step(0.85, p.y) * step(p.y, ${NECK_Y});
    }
    p.y += abs(cos(iAnim.x)) * 0.035 * amt;
    if (packed > 0.5) {
      // strafing: the legs turn towards where the body goes while the chest keeps facing the aim
      if (limb >= ${LEG_L}.0) {
        float c = cos(hipTurn);
        float s = sin(hipTurn);
        p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z);
        n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z);
      } else if (limb != ${BODY}.0 || y0 > ${glf(LEAN_FROM)}) {
        // the upper body bends at the hips: down with the aim, forward into a sprint
        swing(p, n, ${HIP_Y}, lean);
      }
    }
  }
`;

let material: THREE.MeshLambertMaterial | null = null;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The carry pose for one value of the arm channel (see carryPose in canteen/carry.ts) */
export function carryArm(c: number): { hold: number; elbow: number; shoulder: number; twist: number; mouth: number } {
  const v = Number.isFinite(c) ? Math.max(0, c) : 0;
  const k2 = v > 2.25 ? 0 : Math.min(1, Math.max(0, v - 1));
  const k3 = v > 2.25 ? Math.min(1, Math.max(0, v - 2.5)) : 0;
  const k4 = Math.min(1, Math.max(0, v - 3.5));
  const { hold: h, mouth: m, offer: o, aim: a } = CARRY;
  return {
    hold: Math.min(v, 1),
    elbow: mix(mix(mix(h.elbow, m.elbow, k2), o.elbow, k3), a.elbow, k4),
    shoulder: mix(mix(mix(h.shoulder, m.shoulder, k2), o.shoulder, k3), a.shoulder, k4),
    twist: mix(mix(mix(h.twist, m.twist, k2), o.twist, k3), a.twist, k4),
    mouth: k2,
  };
}

/** A lowered arm in a match: it hangs and swings with the walk, the elbow a little bent round the gear */
const REST_CARRY = 0.3;
/**
 * The carry channel for a match arm raised by `r`: 0 hanging, 1 out to aim. The channel itself runs past the lips (2), so this goes from
 * `hold` (1) to the same pose at 2.5 and on to `aim` from there
 */
export function raisedArm(r: number): number {
  const v = Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0;
  return v < 0.25 ? mix(REST_CARRY, 1, v / 0.25) : mix(2.5, 4.5, (v - 0.25) / 0.75);
}
/** How far the gear in that hand tips down, radians: along the aim when raised, along the leg when lowered */
export function raisedTilt(r: number): number {
  const v = Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0;
  return v < 0.25 ? mix(1.05, 0.35, v / 0.25) : mix(0.35, 0, (v - 0.25) / 0.75);
}

/**
 * Where the palm of the carrying hand is, in the avatar's own frame (soles at 0, facing +Z), worked out exactly as the shader poses it.
 * The held snack is placed here every frame, so it never lags behind the hand. Breathing (under 1 mm here) is left out
 */
export function carryHand(out: THREE.Vector3, arm: number, stridePhase: number, strideAmount: number, sit: number, lean = 0): THREE.Vector3 {
  const a = carryArm(arm);
  const amt = Number.isFinite(strideAmount) ? strideAmount : 0;
  const st = Math.sin(stridePhase) * -1; // the +X arm swings against the stride, as `side` = -1 in the shader
  const elbow = mix(-(0.16 + (0.35 + 0.3 * Math.max(0, -st)) * amt + 0.75 * sit), -a.elbow, a.hold);
  const shoulder = mix(0.55 * st * amt - 0.5 * sit, a.shoulder + CARRY.swing * st * amt - 0.5 * sit, a.hold);
  let [x, y, z] = PALM;
  const turn = (pivot: number, ang: number) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const yy = y - pivot;
    [y, z] = [c * yy - s * z + pivot, s * yy + c * z];
  };
  turn(ELBOW_Y, elbow);
  turn(SHOULDER_Y, shoulder);
  const t = a.twist * a.hold;
  const qx = x - ARM_X;
  [x, z] = [Math.cos(t) * qx - Math.sin(t) * z + ARM_X, Math.sin(t) * qx + Math.cos(t) * z];
  y += Math.abs(Math.cos(stridePhase)) * 0.035 * amt;
  if (lean) turn(HIP_Y, lean);
  return out.set(x, y, z);
}

export function getAvatarMaterial(): THREE.Material {
  if (material) return material;
  material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'campus-avatar';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${RIG_PARS}`)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 posed = position;
        pose(posed, objectNormal);
        {
          // look bits: 1 long hair, 2 backpack, 4 kurta, 8 bun, 16 lanyard, 32 Santa hat
          float bits = iAnim.z;
          float shown = 1.0;
          if (part > 0.5) shown = step(1.0, mod(floor(bits / exp2(part - 1.0) + 0.01), 2.0));
          posed = mix(vec3(0.0, 0.9, 0.0), posed, shown);
        }`
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = posed;
        vSWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vFade = iPose.x;
        vAvatarColor = color.rgb * (rig.y < 0.5 ? vec3(1.0) : rig.y < 1.5 ? iShirt : rig.y < 2.5 ? iTrouser : rig.y < 3.5 ? iHair : iSkin);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAvatarColor;
        varying float vFade;
        varying vec3 vSWorld;
        uniform vec3 uSkyLight;
        uniform float uNight;
        ${LOBBY_LAMPS_GLSL}`
      )
      .replace('#include <color_fragment>', `// screen-door fade: no sorting and no blending
        if (vFade < 0.99 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= vFade) discard;
        diffuseColor.rgb = vAvatarColor;`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 3.0);
          totalEmissiveRadiance += diffuseColor.rgb * uSkyLight * (0.06 + 0.45 * rim);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7, 0.42) * uNight * 0.16;
          totalEmissiveRadiance += diffuseColor.rgb * lobbyLamps(vViewPosition, vNormal);
        }`
      );
  };
  material.customProgramCacheKey = () => 'campus-avatar';
  return material;
}

const _c = new THREE.Color();

/** Instanced crowd of `count` people sharing one draw call. Set poses with setAvatarPose() */
export function createAvatarMesh(looks: readonly AvatarLook[]): THREE.InstancedMesh {
  const base = getAvatarGeometry();
  const g = new THREE.BufferGeometry();
  // Share the body buffers, own the per-person ones
  for (const name of ['position', 'normal', 'color', 'rig', 'part']) g.setAttribute(name, base.attributes[name]);
  g.setIndex(base.index);
  g.boundingSphere = base.boundingSphere!.clone();
  const n = looks.length;
  const attr = (name: string, size: number) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
    g.setAttribute(name, a);
    return a;
  };
  for (const name of ['iShirt', 'iTrouser', 'iHair', 'iSkin']) attr(name, 3);
  const pose = attr('iPose', 3);
  for (let i = 0; i < n; i++) pose.setX(i, 1);
  attr('iAnim', 4).setUsage(THREE.DynamicDrawUsage);
  const mesh = new THREE.InstancedMesh(g, getAvatarMaterial(), n);
  looks.forEach((l, i) => setAvatarLook(mesh, i, l, i * 1.7));
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.receiveShadow = true;
  mesh.name = 'avatars';
  return mesh;
}

/** Dress instance slot `i` as this person */
export function setAvatarLook(mesh: THREE.InstancedMesh, i: number, l: AvatarLook, idlePhase: number): void {
  const a = mesh.geometry.attributes as Record<string, THREE.InstancedBufferAttribute>;
  for (const [name, hex] of [['iShirt', l.shirt], ['iTrouser', l.trouser], ['iHair', l.hair], ['iSkin', l.skin]]) {
    _c.set(hex);
    a[name].setXYZ(i, _c.r, _c.g, _c.b);
    a[name].needsUpdate = true;
  }
  const bits = (l.hairStyle === 'wavy' ? 1 : 0) + (l.backpack ? 2 : 0) + (l.kurta ? 4 : 0) + (l.hairStyle === 'bun' ? 8 : 0) + (l.lanyard ? 16 : 0) + (l.hat ? 32 : 0);
  a.iAnim.setXYZW(i, 0, 0, bits, idlePhase);
  a.iAnim.needsUpdate = true;
}

/** Only the shirt of slot `i` (a jersey taking colour in Ground League), without touching the rest of the look */
export function setAvatarShirt(mesh: THREE.InstancedMesh, i: number, r: number, g: number, b: number): void {
  const a = mesh.geometry.attributes.iShirt as THREE.InstancedBufferAttribute;
  if (Math.abs(a.getX(i) - r) + Math.abs(a.getY(i) - g) + Math.abs(a.getZ(i) - b) < 0.004) return;
  a.setXYZ(i, r, g, b);
  a.needsUpdate = true;
}

export function setAvatarStride(mesh: THREE.InstancedMesh, i: number, phase: number, amount: number): void {
  const a = mesh.geometry.attributes.iAnim as THREE.InstancedBufferAttribute;
  a.setX(i, phase);
  a.setY(i, amount);
  a.needsUpdate = true;
}

/** Packing range of setAvatarLean: radians either way */
export const LEAN_RANGE = 1;
/**
 * The player in a match: the upper body bent at the hips by `lean` (radians, positive forward) and the legs turned by `hipTurn` (radians,
 * positive towards +X), packed into the idle-phase channel (1000 and up; the shader reads it back). `null` gives the idle phase back
 */
export function setAvatarLean(mesh: THREE.InstancedMesh, i: number, lean: number | null, hipTurn = 0, idlePhase = 0): void {
  const a = mesh.geometry.attributes.iAnim as THREE.InstancedBufferAttribute;
  const q = (v: number) => Math.round((Math.max(-LEAN_RANGE, Math.min(LEAN_RANGE, Number.isFinite(v) ? v : 0)) / LEAN_RANGE + 1) * 127);
  const w = lean === null ? idlePhase : 1000 + q(lean) * 256 + q(hipTurn);
  if (a.getW(i) === w) return;
  a.setW(i, w);
  a.needsUpdate = true;
}

function setPose(mesh: THREE.InstancedMesh, i: number, part: 0 | 1 | 2, value: number): void {
  const a = mesh.geometry.attributes.iPose as THREE.InstancedBufferAttribute;
  if (!Number.isFinite(value) || Math.abs(a.getComponent(i, part) - value) < 1e-4) return;
  a.setComponent(i, part, value);
  a.needsUpdate = true;
}
/** 1 = solid, 0 = gone */
export const setAvatarFade = (mesh: THREE.InstancedMesh, i: number, fade: number): void => setPose(mesh, i, 0, fade);
/** 1 = one arm up, hand waving from side to side */
export const setAvatarWave = (mesh: THREE.InstancedMesh, i: number, amount: number): void => setPose(mesh, i, 1, amount);
/** The carrying arm, the value of carryPose(): 0 none, 1 holding, up to 3.5 (4.5: aiming, Ground League). Shares the wave channel, below zero */
export const setAvatarCarry = (mesh: THREE.InstancedMesh, i: number, arm: number): void => setPose(mesh, i, 1, -Math.max(0, arm));
/** 1 = sitting. Place the soles at the height of the seat plus SEATED_LIFT */
export const setAvatarSit = (mesh: THREE.InstancedMesh, i: number, amount: number): void => setPose(mesh, i, 2, amount);

/** Soft oval shadow under each person, stretched away from the sun */
export function createBlobMesh(count: number): THREE.InstancedMesh {
  const g = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
    uniforms: { uSunDir: sharedUniforms.uSunDir, uNight: sharedUniforms.uNight },
    vertexShader: /* glsl */ `
      uniform vec3 uSunDir;
      varying vec2 vP;
      void main() {
        vP = position.xz;
        vec3 w = (modelMatrix * instanceMatrix * vec4(position * 0.3, 1.0)).xyz;
        vec2 away = -normalize(uSunDir.xz + vec2(1e-4));
        float along = dot(position.xz, away);
        w.xz += away * (along + 0.75) * 0.34;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying vec2 vP;
      void main() {
        float d = clamp(1.0 - length(vP), 0.0, 1.0);
        gl_FragColor = vec4(0.05, 0.045, 0.06, smoothstep(0.0, 0.75, d) * mix(0.62, 0.4, uNight));
      }`,
  });
  const mesh = new THREE.InstancedMesh(g, material, count);
  mesh.renderOrder = 7;
  mesh.name = 'avatar-shadows';
  return mesh;
}
