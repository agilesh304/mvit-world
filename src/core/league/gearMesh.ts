import * as THREE from 'three';
import { GeoBuilder, type P3 } from '../world/geo';
import { SPLASH } from './leagueRules';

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

let geometry: THREE.BufferGeometry | null = null;

export function getGearGeometry(): THREE.BufferGeometry {
  if (geometry) return geometry;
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
  const SKIN = '#c98f68';
  const tipL: P3 = [-0.042, 0.112, 0.036];
  const tipR: P3 = [0.04, 0.112, 0.036];
  part(0, 0, 0, SKIN, () => {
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

  const g = b.build();
  g.setAttribute('gearKind', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('gearPull', new THREE.Float32BufferAttribute(pull, 1));
  g.setAttribute('gearTint', new THREE.Float32BufferAttribute(tint, 1));
  g.deleteAttribute('uv');
  g.deleteAttribute('surf');
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.05, 0), 0.4);
  geometry = g;
  return g;
}

const glsl = (hex: string) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

/** One material per use: `instanced` for the bots' shared mesh */
export function createGearMaterial(instanced: boolean): THREE.MeshLambertMaterial {
  const uniforms = { uKind: { value: 0 }, uPull: { value: 0 }, uTeam: { value: new THREE.Color(SPLASH.blue) } };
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
         uniform vec3 uTeam;
         #define G_KIND uKind
         #define G_PULL uPull
         #define G_TEAM uTeam`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float gearKind;\nattribute float gearPull;\nattribute float gearTint;\n${head}`)
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position;
        transformed.z -= gearPull * G_PULL * ${BAND_DRAW.toFixed(3)};
        if (abs(gearKind - G_KIND) > 0.5) transformed = vec3(0.0);`
      )
      .replace('#include <color_vertex>', `#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, G_TEAM, gearTint);`);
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
export const VIEWMODEL = { depth: 0.5, scale: 0.58, right: 0.74, down: 0.74, maxShare: 0.12 } as const;
const _vmPos = new THREE.Vector3();
const _vmRot = new THREE.Quaternion();
const _vmTilt = new THREE.Euler();
const _vmScale = new THREE.Vector3();
/** The gear's matrix in the lens's own frame, for a vertical lens of `fov` degrees and a picture `aspect` wide. `rest` 0 aiming .. 1 lowered: it sinks and dips its nose */
export function viewmodelMatrix(out: THREE.Matrix4, fov: number, aspect: number, rest = 0): THREE.Matrix4 {
  const halfH = VIEWMODEL.depth * Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const halfW = halfH * aspect;
  // lower right, pointing into the picture (the gear's +Z away from the lens), the band drawn back towards you; a narrow screen shrinks it more
  const s = VIEWMODEL.scale * Math.min(1, Math.max(0.55, aspect / 1.4));
  _vmPos.set(halfW * VIEWMODEL.right, -halfH * (VIEWMODEL.down + 0.14 * rest), -VIEWMODEL.depth);
  _vmRot.setFromEuler(_vmTilt.set(0.1 - 0.5 * rest, Math.PI - 0.18, -0.12));
  return out.compose(_vmPos, _vmRot, _vmScale.set(s, s, s));
}

/** The player's own piece: which one, how far the band is drawn, the team colour */
export function setGear(material: THREE.MeshLambertMaterial, kind: number, pull: number, team: string): void {
  const u = material.userData.uniforms as { uKind: { value: number }; uPull: { value: number }; uTeam: { value: THREE.Color } };
  u.uKind.value = kind;
  u.uPull.value = Math.max(0, Math.min(1, pull));
  u.uTeam.value.set(team);
}
