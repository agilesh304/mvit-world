import * as THREE from 'three';
import { GeoBuilder, type P3 } from '../world/geo';
import { SPLASH } from './leagueRules';
import type { HandPose } from './combatFeel';

/**
 * The splash kit in the hand, all three in one geometry (one draw call): the shader keeps the piece asked for and folds the others into a
 * point. In the hand's own frame: the palm at the origin, +Z where the avatar faces, +Y up.
 * - 0 the Paper Shot: two fingers up in a V, the rubber band from both back to the folded paper bullet with its ink-dipped nose; `pull` draws it back
 * - 1 the squeeze bottle: a mineral-water bottle with a hole in its cap, pinched at the waist, the ink-water in it in the team's splash colour
 * - 2 two water balloons in the team's splash colour, with a highlight
 * The player's own copy takes uniforms (`setGear`); the bots share an instanced copy with `iGear` = (kind, pull, team).
 */
export const GEAR_KIND = { paper: 0, bottle: 1, balloon: 2 } as const;
/** How far back the band draws the paper at a full pull */
export const BAND_DRAW = 0.17;

/**
 * What only the eyes see (the player's own copy, `getHandsGeometry`): the arms that hold the piece, sleeve and wristband and all, and the burst
 * at its mouth. `EYES_KIND + k` goes with gear k, `ARM_KIND` with all three, `BURST_KIND` shows for a blink as a splash leaves.
 * `TINT`: what colours a part: nothing, the team's splash, the player's own skin, the jersey
 */
export const EYES_KIND = 10;
export const ARM_KIND = 13;
export const BURST_KIND = 14;
const TINT = { none: 0, splash: 1, skin: 2, jersey: 3 } as const;
/** Where the burst sits, per gear: the band's front, the cap's hole, the balloons */
const MOUTH = { paper: [0, 0.118, 0.075], bottle: [0, 0.035, 0.16], balloon: [0.015, 0.09, 0.14] } as const;

let geometry: THREE.BufferGeometry | null = null;
let hands: THREE.BufferGeometry | null = null;

/** The kit alone: the bots' shared mesh, and the measure of the corner view */
export function getGearGeometry(): THREE.BufferGeometry {
  return (geometry ??= buildGear(false));
}
/** The kit with the arms and the burst: the player's own mesh */
export function getHandsGeometry(): THREE.BufferGeometry {
  return (hands ??= buildGear(true));
}

function buildGear(withHands: boolean): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const kind: number[] = [];
  const pull: number[] = [];
  const tint: number[] = [];
  const part = (k: number, p: number, t: number, hex: string, draw: () => void) => {
    b.mat(0, hex);
    draw();
    while (kind.length < b.vertexCount) {
      kind.push(k);
      pull.push(p);
      tint.push(t);
    }
  };
  // ---- 0: the rubber band shot: two fingers held up in a V out of the fist, the band looped round them under the tips
  // (the player's own hand takes the player's skin: white here)
  const SKIN = withHands ? '#ffffff' : '#c98f68';
  const V = withHands ? TINT.skin : TINT.none;
  const tipL: P3 = [-0.042, 0.112, 0.036];
  const tipR: P3 = [0.04, 0.112, 0.036];
  part(0, 0, V, SKIN, () => {
    b.ellipsoid(0, 0.004, 0.012, 0.042, 0.04, 0.038, 7, 4);
    for (const [tip, s] of [[tipL, -1], [tipR, 1]] as const) {
      const knuckle: P3 = [s * 0.016, 0.03, 0.018];
      const end: P3 = [tip[0] + s * 0.008, tip[1] + 0.028, tip[2] + 0.004];
      b.bar(knuckle, end, 0.021, 5);
      b.ellipsoid(end[0], end[1], end[2], 0.012, 0.013, 0.012, 5, 3);
    }
    // the thumb over the two folded fingers
    b.bar([-0.03, 0.008, 0.044], [0.022, 0.018, 0.05], 0.019, 5);
  });
  part(0, 0, 0, '#b8342c', () => {
    for (const tip of [tipL, tipR]) b.cyl(tip[0], tip[1] - 0.005, tip[2], 0.0145, 0.0145, 0.01, 6, { top: false, bottom: false });
  });
  const P: P3 = [0, 0.115, -0.02];
  const t = 0.006;
  // the band: from each fingertip to the pull point, both faces; only its back end moves with the pull
  for (const tip of [tipL, tipR]) {
    part(0, 0, 0, '#b8342c', () => {
      b.vert([tip[0], tip[1] - t, tip[2]], [0, 1, 0], 0, 0);
      b.vert([tip[0], tip[1] + t, tip[2]], [0, 1, 0], 0, 0);
    });
    const i = b.vertexCount;
    part(0, 1, 0, '#b8342c', () => {
      b.vert([P[0], P[1] + t, P[2]], [0, 1, 0], 0, 0);
      b.vert([P[0], P[1] - t, P[2]], [0, 1, 0], 0, 0);
    });
    b.tri(i - 2, i - 1, i).tri(i - 2, i, i + 1).tri(i - 2, i, i - 1).tri(i - 2, i + 1, i);
  }
  // the folded paper bullet in the band, pointing forward
  part(0, 1, 0, '#f7f5ee', () => {
    const F: P3 = [P[0], P[1], P[2] + 0.04];
    const L: P3 = [P[0] - 0.02, P[1] - 0.004, P[2] - 0.02];
    const R: P3 = [P[0] + 0.02, P[1] - 0.004, P[2] - 0.02];
    const T: P3 = [P[0], P[1] + 0.016, P[2] - 0.02];
    const i = b.vert(F, [0, 1, 0], 0, 0);
    b.vert(L, [0, 1, 0], 0, 0);
    b.vert(T, [0, 1, 0], 0, 0);
    b.vert(R, [0, 1, 0], 0, 0);
    b.tri(i, i + 1, i + 2).tri(i, i + 2, i + 1).tri(i, i + 2, i + 3).tri(i, i + 3, i + 2);
  });
  // the ink it was dipped in, at its nose
  part(0, 1, 1, '#ffffff', () => b.ellipsoid(P[0], P[1] + 0.003, P[2] + 0.034, 0.007, 0.006, 0.011, 4, 2));
  // ---- 1: the squeeze bottle, lying along +Z with its punctured cap in front: thin clear plastic pinched in at the waist where the hand
  // squeezes, ink-water in the back half, a torn label
  const along = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const lay = (rings: Array<[number, number]>) => {
    b.push(0, 0.035, 0);
    b.pushMatrix(along);
    b.lathe(0, 0, rings, 10);
    b.pop();
    b.pop();
  };
  part(1, 0, 0, '#d6ebf5', () => lay([[0, -0.148], [0.03, -0.15], [0.036, -0.138], [0.034, -0.126]]));
  part(1, 0, 1, '#ffffff', () => lay([[0.034, -0.126], [0.0375, -0.112], [0.034, -0.096], [0.0375, -0.08], [0.034, -0.062], [0.03, -0.044]]));
  part(1, 0, 0, '#f5f7f4', () => lay([[0.03, -0.044], [0.0255, -0.016]]));
  part(1, 0, 0, '#12908a', () => lay([[0.0265, -0.018], [0.0265, 0.012]]));
  part(1, 0, 0, '#f5f7f4', () => lay([[0.0255, 0.01], [0.031, 0.036]]));
  part(1, 0, 0, '#e3f2f9', () => lay([[0.031, 0.036], [0.037, 0.056], [0.034, 0.078], [0.014, 0.104], [0.013, 0.114]]));
  part(1, 0, 0, '#1c63c9', () => lay([[0.013, 0.11], [0.0175, 0.111], [0.0175, 0.132], [0.004, 0.134]]));
  // the hole in the cap, a drop of ink always at it
  part(1, 0, 1, '#ffffff', () => b.ellipsoid(0, 0.035, 0.137, 0.006, 0.006, 0.009, 5, 3));
  // ---- 2: the double water-balloon, two in the hand with their knots: one big in front, its twin tucked behind
  part(2, 0, 1, '#ffffff', () => {
    b.ellipsoid(0, 0.08, 0.05, 0.078, 0.09, 0.078, 9, 6);
    b.cyl(0, -0.014, 0.05, 0.006, 0.017, 0.02, 5);
    b.ellipsoid(0.058, 0.06, -0.03, 0.058, 0.066, 0.058, 8, 5);
    b.cyl(0.058, -0.012, -0.03, 0.005, 0.014, 0.016, 5);
  });
  part(2, 0, 0, '#ffffff', () => b.ellipsoid(-0.026, 0.118, 0.098, 0.016, 0.022, 0.012, 4, 2));
  if (withHands) drawHands(b, part);

  const g = b.build();
  g.setAttribute('gearKind', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('gearPull', new THREE.Float32BufferAttribute(pull, 1));
  g.setAttribute('gearTint', new THREE.Float32BufferAttribute(tint, 1));
  g.deleteAttribute('uv');
  g.deleteAttribute('surf');
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.05, 0), 0.4);
  return g;
}

/**
 * The arms, in the gear's own frame (the palm at the origin, +Z into the picture, so the arm runs back along -Z and down out of the corner).
 * The right one holds the piece: a fist round the bottle's waist, a cupped palm under the balloons, the V of the Paper Shot is the kit's own.
 * The left one pinches the paper in the band and goes back with it. Bare hands are white here and take the player's skin in the shader
 */
function drawHands(b: GeoBuilder, part: (k: number, p: number, t: number, hex: string, draw: () => void) => void): void {
  const SKIN = '#ffffff';
  /** a limb between two points, thicker towards the elbow */
  const limb = (from: P3, to: P3, r0: number, r1: number, sides = 7) => {
    const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(...from), q, new THREE.Vector3(1, 1, 1)));
    b.cyl(0, 0, 0, r0, r1, len, sides, { top: false, bottom: false });
    b.pop();
  };
  const along = (from: P3, to: P3, t: number): P3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
  // ---- the right arm, with every piece: wrist, a sweatband in the team colour, forearm, the jersey's cuff
  const wrist: P3 = [-0.004, -0.012, -0.018];
  const elbow: P3 = [-0.062, -0.16, -0.27];
  part(ARM_KIND, 0, TINT.skin, SKIN, () => limb(wrist, along(wrist, elbow, 0.8), 0.029, 0.044));
  part(ARM_KIND, 0, TINT.splash, '#ffffff', () => limb(along(wrist, elbow, 0.17), along(wrist, elbow, 0.29), 0.0365, 0.0385));
  part(ARM_KIND, 0, TINT.jersey, '#ffffff', () => limb(along(wrist, elbow, 0.72), elbow, 0.053, 0.058));
  // ---- the left hand on the band: thumb and finger pinch the paper, the arm comes up from under the picture
  const pinch: P3 = [0.004, 0.1, -0.052];
  const left: P3 = [0.17, -0.13, -0.27];
  part(EYES_KIND, 1, TINT.skin, SKIN, () => {
    b.ellipsoid(pinch[0] + 0.012, pinch[1] - 0.024, pinch[2] - 0.022, 0.034, 0.03, 0.034, 7, 4);
    b.bar([pinch[0] + 0.018, pinch[1] - 0.014, pinch[2] - 0.006], [pinch[0] - 0.004, pinch[1] + 0.012, pinch[2] + 0.03], 0.02, 5);
    b.bar([pinch[0] + 0.03, pinch[1] - 0.022, pinch[2]], [pinch[0] + 0.012, pinch[1] + 0.002, pinch[2] + 0.034], 0.019, 5);
    limb([pinch[0] + 0.022, pinch[1] - 0.036, pinch[2] - 0.03], along(pinch, left, 0.8), 0.027, 0.043);
  });
  part(EYES_KIND, 1, TINT.jersey, '#ffffff', () => limb(along(pinch, left, 0.72), left, 0.052, 0.057));
  // ---- the fist round the bottle: four fingers over the waist, the thumb along the other side
  part(EYES_KIND + 1, 0, TINT.skin, SKIN, () => {
    b.ellipsoid(-0.012, 0.004, -0.006, 0.034, 0.027, 0.04, 7, 4);
    for (let i = 0; i < 4; i++) {
      const z = 0.03 - i * 0.021;
      b.bar([-0.034, 0.012, z], [-0.032, 0.05, z + 0.003], 0.021, 5);
      b.bar([-0.033, 0.047, z + 0.002], [0.002, 0.069, z + 0.004], 0.02, 5);
    }
    b.bar([0.02, 0.008, -0.012], [0.036, 0.044, 0.026], 0.022, 5);
  });
  // ---- the palm under the balloons, fingers curled up round the front one
  part(EYES_KIND + 2, 0, TINT.skin, SKIN, () => {
    b.ellipsoid(0.004, -0.022, 0.022, 0.047, 0.021, 0.052, 8, 4);
    for (let i = 0; i < 4; i++) {
      const x = -0.032 + i * 0.022;
      b.bar([x, -0.016, 0.062], [x * 1.12, 0.018, 0.112], 0.02, 5);
    }
    b.bar([-0.04, -0.012, 0.02], [-0.072, 0.034, 0.052], 0.022, 5);
  });
  // ---- the burst: a comic-book splat, eight uneven points of the team's colour with a white heart, facing you
  const star = (z: number, scale: number) => {
    const mid = b.vert([0, 0, z], [0, 0, -1], 0, 0);
    const points = 16;
    for (let i = 0; i <= points; i++) {
      const a = (i / points) * Math.PI * 2;
      const r = scale * (i % 2 ? 0.42 : 0.8 + 0.2 * Math.sin(i * 2.7));
      b.vert([Math.cos(a) * r, Math.sin(a) * r, z], [0, 0, -1], 0, 0);
    }
    for (let i = 0; i < points; i++) b.tri(mid, mid + 2 + i, mid + 1 + i);
  };
  part(BURST_KIND, 0, TINT.splash, '#ffffff', () => star(0, 0.15));
  part(BURST_KIND, 0, TINT.none, '#ffffff', () => star(-0.006, 0.075));
}

const glsl = (hex: string) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

/** One material per use: `instanced` for the bots' shared mesh */
export function createGearMaterial(instanced: boolean): THREE.MeshLambertMaterial {
  const uniforms = {
    uKind: { value: 0 },
    uPull: { value: 0 },
    uTeam: { value: new THREE.Color(SPLASH.blue) },
    /** the arms and the burst: only from the eyes */
    uEyes: { value: 0 },
    uFlash: { value: 0 },
    uSkin: { value: new THREE.Color('#c98f68') },
    uJersey: { value: new THREE.Color('#2f6fd0') },
    uMouth: { value: new THREE.Vector3() },
  };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = instanced ? 'league-gear-bots' : 'league-gear';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const head = instanced
      ? `attribute vec3 iGear;
         #define G_KIND iGear.x
         #define G_PULL iGear.y
         #define G_TEAM (iGear.z < 0.5 ? ${glsl(SPLASH.blue)} : ${glsl(SPLASH.orange)})`
      : `uniform float uKind;
         uniform float uPull;
         uniform float uEyes;
         uniform float uFlash;
         uniform vec3 uTeam;
         uniform vec3 uSkin;
         uniform vec3 uJersey;
         uniform vec3 uMouth;
         #define G_KIND uKind
         #define G_PULL uPull
         #define G_TEAM uTeam`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float gearKind;\nattribute float gearPull;\nattribute float gearTint;\n${head}`)
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position;
        transformed.z -= gearPull * G_PULL * ${BAND_DRAW.toFixed(3)};
        ${
          instanced
            ? 'if (abs(gearKind - G_KIND) > 0.5) transformed = vec3(0.0);'
            : `if (gearKind > ${(BURST_KIND - 0.5).toFixed(1)}) transformed = uEyes > 0.5 && uFlash > 0.01 ? position * (0.45 + 0.75 * uFlash) + uMouth : vec3(0.0);
        else if (gearKind > ${(EYES_KIND - 0.5).toFixed(1)}) { if (uEyes < 0.5 || (gearKind < ${(ARM_KIND - 0.5).toFixed(1)} && abs(gearKind - ${EYES_KIND.toFixed(1)} - uKind) > 0.5)) transformed = vec3(0.0); }
        else if (abs(gearKind - G_KIND) > 0.5) transformed = vec3(0.0);`
        }`
      )
      .replace(
        '#include <color_vertex>',
        instanced
          ? `#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, G_TEAM, gearTint);`
          : `#include <color_vertex>\nvColor.rgb = gearTint < 0.5 ? vColor.rgb : gearTint < 1.5 ? G_TEAM : vColor.rgb * (gearTint < 2.5 ? uSkin : uJersey);`
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.22;'
    );
  };
  material.customProgramCacheKey = () => (instanced ? 'league-gear-i' : 'league-gear');
  material.userData.uniforms = uniforms;
  return material;
}

/**
 * From the eyes the gear is drawn tucked into the lower right corner of the picture (AvatarKit places it at draw time with this), small:
 * verify projects every piece and holds it under VIEWMODEL.maxShare of the screen on a laptop and on a phone either way up
 */
export const VIEWMODEL = { depth: 0.5, scale: 0.86, right: 0.6, down: 0.62, maxShare: 0.12 } as const;
const _vmPos = new THREE.Vector3();
const _vmRot = new THREE.Quaternion();
const _vmTilt = new THREE.Euler();
const _vmScale = new THREE.Vector3();
/**
 * The gear's matrix in the lens's own frame, for a vertical lens of `fov` degrees and a picture `aspect` wide. `rest` 0 aiming .. 1 lowered: it
 * sinks and dips its nose. `hand` is what the moment adds (combatFeel.ts): the kick, the sway, the step, a new piece coming up
 */
export function viewmodelMatrix(out: THREE.Matrix4, fov: number, aspect: number, rest = 0, hand?: HandPose): THREE.Matrix4 {
  const halfH = VIEWMODEL.depth * Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const halfW = halfH * aspect;
  // lower right, pointing into the picture (the gear's +Z away from the lens), the band drawn back towards you; a narrow screen shrinks it more
  const s = VIEWMODEL.scale * Math.min(1, Math.max(0.55, aspect / 1.4));
  _vmPos.set(halfW * VIEWMODEL.right, -halfH * (VIEWMODEL.down + 0.14 * rest), -VIEWMODEL.depth);
  _vmTilt.set(0.1 - 0.5 * rest, Math.PI - 0.18, -0.12);
  if (hand) {
    _vmPos.x += halfH * hand.x;
    _vmPos.y += halfH * hand.y;
    _vmPos.z += hand.back;
    _vmTilt.x += hand.pitch;
    _vmTilt.y += hand.yaw;
    _vmTilt.z += hand.roll;
  }
  _vmRot.setFromEuler(_vmTilt);
  return out.compose(_vmPos, _vmRot, _vmScale.set(s, s, s));
}

interface GearUniforms {
  uKind: { value: number };
  uPull: { value: number };
  uTeam: { value: THREE.Color };
  uEyes: { value: number };
  uFlash: { value: number };
  uSkin: { value: THREE.Color };
  uJersey: { value: THREE.Color };
  uMouth: { value: THREE.Vector3 };
}
/** The player's own piece: which one, how far the band is drawn, the team colour */
export function setGear(material: THREE.MeshLambertMaterial, kind: number, pull: number, team: string): void {
  const u = material.userData.uniforms as GearUniforms;
  u.uKind.value = kind;
  u.uPull.value = Math.max(0, Math.min(1, pull));
  u.uTeam.value.set(team);
}
/** The player's own arms round it, from the eyes: shown or not, the burst 0..1, their skin and the jersey as it is now */
export function setHands(material: THREE.MeshLambertMaterial, kind: number, on: boolean, flash: number, skin: THREE.Color, jersey: THREE.Color): void {
  const u = material.userData.uniforms as GearUniforms;
  u.uEyes.value = on ? 1 : 0;
  u.uFlash.value = on ? flash : 0;
  u.uSkin.value.copy(skin);
  u.uJersey.value.copy(jersey);
  const at = kind === GEAR_KIND.bottle ? MOUTH.bottle : kind === GEAR_KIND.balloon ? MOUTH.balloon : MOUTH.paper;
  u.uMouth.value.set(at[0], at[1], at[2]);
}
