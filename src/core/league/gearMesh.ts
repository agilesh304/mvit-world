import * as THREE from 'three';
import { GeoBuilder, type P3 } from '../world/geo';
import { SPLASH } from './leagueRules';

/**
 * The splash kit in the hand, all three in one geometry (one draw call): the shader keeps the piece asked for and folds the others into a
 * point. In the hand's own frame: the palm at the origin, +Z where the avatar faces, +Y up.
 * - 0 the Paper Shot: a wooden Y-fork in the fist, the band from both prong tips back to the folded paper V; `pull` draws it back
 * - 1 the festival pichkari: a striped barrel with a nozzle and a T handle, the water in it in the team's splash colour
 * - 2 two water balloons in the team's splash colour, with a highlight
 * The player's own copy takes uniforms (`setGear`); the bots share an instanced copy with `iGear` = (kind, pull, team).
 */
export const GEAR_KIND = { paper: 0, pichkari: 1, balloon: 2 } as const;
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
  // ---- 0: the rubber band shot
  const tipL: P3 = [-0.045, 0.125, 0.05];
  const tipR: P3 = [0.04, 0.125, 0.05];
  const base: P3 = [0, 0.03, 0.028];
  // a little wooden Y-fork (the kavan every campus backbencher knows), gripped in the fist: handle down, prongs up to the band
  part(0, 0, 0, '#a8652e', () => {
    b.bar([0, -0.075, 0.024], base, 0.026, 5);
    b.bar(base, tipL, 0.02, 4).bar(base, tipR, 0.02, 4);
  });
  part(0, 0, 0, '#e2b04a', () => {
    b.ellipsoid(tipL[0], tipL[1], tipL[2], 0.014, 0.014, 0.014, 4, 2);
    b.ellipsoid(tipR[0], tipR[1], tipR[2], 0.014, 0.014, 0.014, 4, 2);
  });
  part(0, 0, 0, '#c98f68', () => b.ellipsoid(0, -0.02, 0.022, 0.04, 0.042, 0.042, 6, 3));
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
  // ---- 1: the pichkari, its barrel laid along +Z
  const along = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const lay = (draw: () => void) => {
    b.push(0, 0.035, 0.02);
    b.pushMatrix(along);
    draw();
    b.pop();
    b.pop();
  };
  const stripes = ['#ff4fa8', '#3ac96a', '#ffd23f', '#ff4fa8'];
  stripes.forEach((hex, i) => part(1, 0, 0, hex, () => lay(() => b.cyl(0, -0.13 + i * 0.07, 0, 0.032, 0.032, 0.07, 10, { top: i === 3, bottom: i === 0 }))));
  part(1, 0, 1, '#ffffff', () => lay(() => b.cyl(0, -0.06, 0, 0.0335, 0.0335, 0.06, 10, { top: false, bottom: false })));
  part(1, 0, 0, '#d9a62a', () => lay(() => {
    b.cyl(0, 0.15, 0, 0.028, 0.008, 0.07, 8, { bottom: false });
    b.cyl(0, -0.21, 0, 0.009, 0.009, 0.08, 5);
  }));
  part(1, 0, 0, '#2b2e33', () => b.box(0, 0.027, -0.205, 0.11, 0.018, 0.02));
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
/** The gear's matrix in the lens's own frame, for a vertical lens of `fov` degrees and a picture `aspect` wide */
export function viewmodelMatrix(out: THREE.Matrix4, fov: number, aspect: number): THREE.Matrix4 {
  const halfH = VIEWMODEL.depth * Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const halfW = halfH * aspect;
  // lower right, pointing into the picture (the gear's +Z away from the lens), the band drawn back towards you; a narrow screen shrinks it more
  const s = VIEWMODEL.scale * Math.min(1, Math.max(0.55, aspect / 1.4));
  _vmPos.set(halfW * VIEWMODEL.right, -halfH * VIEWMODEL.down, -VIEWMODEL.depth);
  _vmRot.setFromEuler(_vmTilt.set(0.1, Math.PI - 0.18, -0.12));
  return out.compose(_vmPos, _vmRot, _vmScale.set(s, s, s));
}

/** The player's own piece: which one, how far the band is drawn, the team colour */
export function setGear(material: THREE.MeshLambertMaterial, kind: number, pull: number, team: string): void {
  const u = material.userData.uniforms as { uKind: { value: number }; uPull: { value: number }; uTeam: { value: THREE.Color } };
  u.uKind.value = kind;
  u.uPull.value = Math.max(0, Math.min(1, pull));
  u.uTeam.value.set(team);
}
