import * as THREE from 'three';
import { GeoBuilder, type P3 } from '../world/geo';
import { carryHand, createAvatarMesh, createBlobMesh, setAvatarCarry, setAvatarFade, setAvatarShirt, setAvatarSit, setAvatarStride, type AvatarLook } from '../characters/avatarMesh';
import { DRUM, TEAM_COLOURS, type Team } from './arenaLayout';
import { GEAR_KIND, createGearMaterial, getGearGeometry } from './gearMesh';
import { GEAR, MATCH, SPLASH } from './leagueRules';
import type { MatchEvent, MatchState } from './leagueMatch';

/**
 * Everything of a match that moves, as plain three.js (MatchScene.tsx mounts it, `npm run verify` counts it): seven draw calls whatever
 * happens on the ground.
 * - the seven bots: one instanced avatar mesh (the campus students' own), their ground shadows, their gear in hand
 * - splashes in the air: one instanced mesh (paper darts, pichkari drops, balloons)
 * - splash clouds, the crate's glow and the teammate markers: one instanced additive billboard mesh
 * - Pop-Up Exam Desks and the Colour-Splash drums: one instanced mesh each
 * - over every student of the other team: a Cleanliness bar framed in their team colour with a team tag under it (one instanced mesh,
 *   drawn after the scene, hidden by cover like everything else)
 */
export const MAX_PIECES = 96;
export const MAX_FX = 64;
export const MAX_DESKS = 8;
const BOTS = 7;
const CROUCH_DROP = 0.3;

const HAIR = ['#231d1a', '#2b211c', '#1a1514', '#3a2a20'];
const SKIN = ['#c98f68', '#a8714f', '#d9a47e', '#8e5d3f', '#b98260'];
const GIRLS = new Set(['Divya', 'Meena', 'Priya']);

/** A bot's kit: the team jersey, track pants, no bag */
export function botLook(team: Team, name: string, i: number): AvatarLook {
  const girl = GIRLS.has(name);
  return {
    shirt: TEAM_COLOURS[team].jersey,
    trouser: i % 2 ? '#22262e' : '#2c3442',
    hair: HAIR[i % HAIR.length],
    skin: SKIN[(i * 3) % SKIN.length],
    hairStyle: girl ? (i % 2 ? 'bun' : 'wavy') : i % 3 ? 'crop' : 'part',
    backpack: false,
    kurta: false,
  };
}

// ---------------------------------------------------------------- Geometry
function pieceGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const kind: number[] = [];
  const tint: number[] = [];
  const part = (k: number, t: number, hex: string, draw: () => void) => {
    b.mat(0, hex);
    draw();
    while (kind.length < b.vertexCount) {
      kind.push(k);
      tint.push(t);
    }
  };
  // a folded paper V, nose along +Z
  part(0, 0, '#fbf9f2', () => {
    const F: P3 = [0, 0, 0.09];
    const L: P3 = [-0.045, -0.006, -0.05];
    const R: P3 = [0.045, -0.006, -0.05];
    const T: P3 = [0, 0.035, -0.05];
    const i = b.vert(F, [0, 1, 0], 0, 0);
    b.vert(L, [0, 1, 0], 0, 0);
    b.vert(T, [0, 1, 0], 0, 0);
    b.vert(R, [0, 1, 0], 0, 0);
    b.tri(i, i + 1, i + 2).tri(i, i + 2, i + 1).tri(i, i + 2, i + 3).tri(i, i + 3, i + 2);
  });
  // a drop of coloured water, drawn out along its flight
  part(1, 1, '#ffffff', () => b.ellipsoid(0, 0, 0, 0.05, 0.05, 0.11, 6, 3));
  // a balloon
  part(2, 1, '#ffffff', () => b.ellipsoid(0, 0, 0, 0.1, 0.1, 0.11, 8, 5));
  const g = b.build();
  g.setAttribute('pieceKind', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('pieceTint', new THREE.Float32BufferAttribute(tint, 1));
  g.deleteAttribute('uv');
  g.deleteAttribute('surf');
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.2);
  return g;
}

/** The Pop-Up Exam Desk: a modesty board facing +Z (the cover), the sloped writing top behind it, steel legs, a question paper on top */
function deskGeometry(): THREE.BufferGeometry {
  const { width: W, height: H } = MATCH.desk;
  const b = new GeoBuilder();
  b.mat(0, '#8a5a34').box(0, 0.08, 0, W, H - 0.1, 0.06);
  b.mat(0, '#6b4426').box(0, 0.08, 0.035, W - 0.12, 0.05, 0.01).box(0, H * 0.55, 0.035, W - 0.12, 0.05, 0.01);
  b.push(0, H - 0.04, -0.2);
  b.pushMatrix(new THREE.Matrix4().makeRotationX(-0.1));
  b.mat(0, '#a7774b').box(0, 0, 0, W + 0.06, 0.04, 0.48);
  b.mat(0, '#f4f2ea').box(-0.12, 0.04, 0.02, 0.32, 0.006, 0.4);
  b.mat(0, '#2a2d33').box(0.3, 0.04, 0.05, 0.14, 0.012, 0.012);
  b.pop();
  b.pop();
  b.mat(0, '#7c8389');
  for (const x of [-W / 2 + 0.06, W / 2 - 0.06]) {
    b.bar([x, 0, 0], [x, H, -0.02], 0.035, 4);
    b.bar([x, 0, -0.42], [x, H - 0.06, -0.42], 0.035, 4);
    b.bar([x, 0.12, 0], [x, 0.12, -0.42], 0.03, 4);
  }
  const g = b.build();
  g.deleteAttribute('uv');
  g.deleteAttribute('surf');
  return g;
}

/** A gulal drum: a white body (tinted per drum), grey hoops, a heap of powder on the open top */
function drumGeometry(seg: number): THREE.BufferGeometry {
  const { radius: r, height: h } = DRUM;
  const b = new GeoBuilder();
  b.mat(0, '#ffffff').lathe(0, 0, [[0, 0], [r * 0.92, 0.0], [r, 0.08], [r * 1.02, h * 0.5], [r, h - 0.06], [r * 0.95, h]], seg);
  b.mat(0, '#5c6166');
  for (const y of [0.18, h * 0.5, h - 0.2]) b.cyl(0, y, 0, r * 1.035, r * 1.035, 0.05, seg, { top: false, bottom: false });
  b.mat(0, '#ffffff').lathe(0, 0, [[r * 0.93, h - 0.03], [r * 0.6, h + 0.06], [0, h + 0.12]], seg);
  const g = b.build();
  g.deleteAttribute('uv');
  g.deleteAttribute('surf');
  return g;
}

// ---------------------------------------------------------------- Materials
const glsl = (hex: string) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

function pieceMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.name = 'league-pieces';
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float pieceKind;\nattribute float pieceTint;\nattribute vec2 iPiece;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;\nif (abs(pieceKind - iPiece.x) > 0.5) transformed = vec3(0.0);`)
      .replace('#include <color_vertex>', `#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, iPiece.y < 0.5 ? ${glsl(SPLASH.blue)} : ${glsl(SPLASH.orange)}, pieceTint);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.45;');
  };
  m.customProgramCacheKey = () => 'league-pieces';
  return m;
}

/** Additive billboards: 0 a soft splash cloud with blotches, 1 a glow, 2 a teammate's diamond */
function fxMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 iFx; // size, strength, kind, seed
      attribute vec3 iTint;
      varying vec2 vCorner;
      varying vec3 vTint;
      varying vec2 vKind;
      void main() {
        vCorner = position.xy * 2.0;
        vTint = iTint * iFx.y;
        vKind = iFx.zw;
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy * 2.0 * iFx.x;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vCorner;
      varying vec3 vTint;
      varying vec2 vKind;
      void main() {
        float d = length(vCorner);
        float a;
        if (vKind.x < 0.5) {
          // a cloud of colour: a soft disc broken into blotches that turn with the seed
          float ang = atan(vCorner.y, vCorner.x);
          float blot = 0.78 + 0.22 * sin(ang * 5.0 + vKind.y * 6.3) * sin(ang * 3.0 - vKind.y * 4.1);
          a = 1.0 - smoothstep(0.35 * blot, 1.0 * blot, d);
        } else if (vKind.x < 1.5) {
          a = pow(max(0.0, 1.0 - d), 2.0);
        } else {
          float k = abs(vCorner.x) + abs(vCorner.y);
          a = 1.0 - smoothstep(0.62, 0.75, k);
          a *= 0.55 + 0.45 * step(k, 0.42);
        }
        if (a < 0.003) discard;
        gl_FragColor = vec4(vTint * a, 1.0);
      }`,
  });
}

/**
 * Overhead tags, turned to the camera: a Cleanliness bar (green, yellow, pink as it drops) in a frame of the team's colour, and a small team
 * chevron pointing down at the head. A little bigger with distance so it still reads across the ground
 */
function tagMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 iTag; // cleanliness 0..1, team 0 blue / 1 orange, alpha
      varying vec2 vUv;
      varying vec3 vTag;
      void main() {
        vUv = uv;
        vTag = iTag;
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float s = clamp(-mv.z * 0.05, 1.0, 2.6);
        mv.xy += position.xy * vec2(0.66, 0.24) * s;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vTag;
      void main() {
        vec3 team = vTag.y < 0.5 ? ${glsl(TEAM_COLOURS.blue.jersey)} : ${glsl(TEAM_COLOURS.orange.jersey)};
        vec4 c = vec4(0.0);
        if (vUv.y > 0.46) {
          // the bar: a team-coloured frame, a dark track, the fill
          vec2 p = vec2(vUv.x, (vUv.y - 0.46) / 0.54);
          bool frame = p.x < 0.035 || p.x > 0.965 || p.y < 0.16 || p.y > 0.84;
          if (frame) c = vec4(team, 0.95);
          else {
            float x = (p.x - 0.035) / 0.93;
            float k = vTag.x;
            vec3 fill = k > 0.6 ? vec3(0.37, 0.83, 0.54) : k > 0.3 ? vec3(0.94, 0.77, 0.11) : vec3(1.0, 0.42, 0.54);
            c = x < k ? vec4(fill, 0.95) : vec4(0.07, 0.09, 0.11, 0.72);
          }
        } else if (vUv.y < 0.4) {
          // the team chevron, pointing down at the head
          float w = (vUv.y / 0.4) * 0.09;
          if (abs(vUv.x - 0.5) < w) c = vec4(team, 0.95);
        }
        c.a *= vTag.z;
        if (c.a < 0.01) discard;
        gl_FragColor = c;
      }`,
  });
}

// ---------------------------------------------------------------- The visuals
interface Fx {
  x: number;
  y: number;
  z: number;
  size: number;
  grow: number;
  strength: number;
  life: number;
  age: number;
  kind: number;
  colour: THREE.Color;
  seed: number;
}

export interface MatchVisuals {
  group: THREE.Group;
  /** Pose everything from the match. `events` are this step's, before the caller clears them */
  update(m: MatchState, events: readonly MatchEvent[], dt: number, time: number): void;
  dispose(): void;
}

const _m = new THREE.Matrix4();
const _hand = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _c2 = new THREE.Color();
const _z = new THREE.Vector3(0, 0, 1);
const _v = new THREE.Vector3();
const _spin = new THREE.Quaternion();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * `names`: every athlete of the match in id order. `meId`: the one this screen plays (drawn by Player, not here; 0 except for a guest in
 * a Squad Lobby room). Everyone else, bots and other real players alike, is one instance of the same avatar draw call
 */
export function createMatchVisuals(names: Array<{ team: Team; name: string }>, highDetail: boolean, meId = 0): MatchVisuals {
  const group = new THREE.Group();
  group.name = 'league-match';
  const owned: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(o: T): T => {
    owned.push(o);
    return o;
  };
  const add = <T extends THREE.Object3D>(o: T, name: string, order = 0): T => {
    o.name = name;
    o.frustumCulled = false;
    o.renderOrder = order;
    group.add(o);
    return o;
  };

  // everyone but me: up to seven (athletes in id order, skipping `meId`)
  // the body buffers are the students' own, shared: only the per-bot ones go with the match
  const othersOf = names.map((n, id) => ({ ...n, id })).filter((n) => n.id !== meId).slice(0, BOTS);
  const slotOf = new Map<number, number>(othersOf.map((n, i) => [n.id, i]));
  const bots = add(createAvatarMesh(othersOf.map((n, i) => botLook(n.team, n.name, i))), 'league-bots');
  owned.push({ dispose: () => bots.dispose() });
  const blobs = add(createBlobMesh(BOTS), 'league-bot-shadows', 7);
  owned.push({ dispose: () => blobs.dispose() }, blobs.geometry, blobs.material as THREE.Material);
  const gearGeo = getGearGeometry();
  // shares the player's gear buffers: never disposed here (that would drop the player's copy too)
  const botGearGeo = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(gearGeo.attributes)) botGearGeo.setAttribute(name, attr);
  botGearGeo.setIndex(gearGeo.index);
  const gearAttr = new THREE.InstancedBufferAttribute(new Float32Array(BOTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  botGearGeo.setAttribute('iGear', gearAttr);
  const botGear = add(new THREE.InstancedMesh(botGearGeo, own(createGearMaterial(true)), BOTS), 'league-bot-gear');
  botGear.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // splashes in the air
  const pieceGeo = own(pieceGeometry());
  const pieceAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PIECES * 2), 2).setUsage(THREE.DynamicDrawUsage);
  pieceGeo.setAttribute('iPiece', pieceAttr);
  const pieces = add(new THREE.InstancedMesh(pieceGeo, own(pieceMaterial()), MAX_PIECES), 'league-pieces');
  pieces.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pieces.count = 0;

  // clouds, glows and markers
  const fxGeo = own(new THREE.PlaneGeometry(1, 1));
  const fxData = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const fxTint = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  fxGeo.setAttribute('iFx', fxData);
  fxGeo.setAttribute('iTint', fxTint);
  const fx = add(new THREE.InstancedMesh(fxGeo, own(fxMaterial()), MAX_FX), 'league-fx', 8);
  fx.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fx.count = 0;

  // desks and drums
  const desks = add(new THREE.InstancedMesh(own(deskGeometry()), own(new THREE.MeshLambertMaterial({ vertexColors: true })), MAX_DESKS), 'league-desks');
  desks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  desks.count = 0;
  desks.receiveShadow = true;
  const drumMaterial = own(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.12 }));
  const drums = add(new THREE.InstancedMesh(own(drumGeometry(highDetail ? 16 : 10)), drumMaterial, 4), 'league-drums');
  drums.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // Cleanliness bars and team tags over the other team
  const tagGeo = own(new THREE.PlaneGeometry(1, 1));
  const tagData = new THREE.InstancedBufferAttribute(new Float32Array(BOTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  tagGeo.setAttribute('iTag', tagData);
  const tags = add(new THREE.InstancedMesh(tagGeo, own(tagMaterial()), BOTS), 'league-tags', 9);
  tags.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tags.count = 0;

  // per-bot smoothing and the stride
  const crouch = new Float32Array(BOTS);
  const down = new Float32Array(BOTS);
  const phase = new Float32Array(BOTS).map((_, i) => i * 1.3);
  const stride = new Float32Array(BOTS);
  const drumScale = new Float32Array(4).fill(1);
  const live: Fx[] = [];
  const spawn = (f: Omit<Fx, 'age' | 'colour' | 'seed'> & { colour: string }) => {
    if (live.length >= MAX_FX - 12) live.shift();
    live.push({ ...f, age: 0, colour: new THREE.Color(f.colour), seed: Math.random() });
  };

  return {
    group,
    update(m, events, dt, time) {
      // ---- new clouds from this step's events
      for (const e of events) {
        if (e.kind === 'land') spawn({ x: e.x, y: e.y, z: e.z, size: 0.32, grow: 1.6, strength: 0.75, life: 0.4, kind: 0, colour: SPLASH[m.athletes[e.by].team] });
        else if (e.kind === 'splat') spawn({ x: e.x, y: e.y + 0.05, z: e.z, size: e.gear === 'balloon' ? 0.7 : 0.18, grow: e.gear === 'balloon' ? 2.2 : 1.2, strength: e.gear === 'balloon' ? 0.7 : 0.4, life: e.gear === 'balloon' ? 0.6 : 0.25, kind: 0, colour: SPLASH[e.team] });
        else if (e.kind === 'soak') {
          const a = m.athletes[e.who];
          spawn({ x: a.x, y: a.y + 0.9, z: a.z, size: 0.9, grow: 1.4, strength: 0.8, life: 0.7, kind: 0, colour: SPLASH[m.athletes[e.by].team] });
        } else if (e.kind === 'drum') {
          const d = m.drums[e.i];
          for (let k = 0; k < 3; k++) spawn({ x: d.x + (k - 1) * 0.5, y: 0.9 + k * 0.4, z: d.z + (k % 2) * 0.4, size: 1.6, grow: 0.9, strength: 0.55, life: MATCH.drum.cloud, kind: 0, colour: d.colour });
        } else if (e.kind === 'highFive') {
          const a = m.athletes[e.who];
          spawn({ x: a.x, y: a.y + 1.3, z: a.z, size: 0.5, grow: 1.5, strength: 0.9, life: 0.6, kind: 1, colour: '#ffe9a8' });
        } else if (e.kind === 'crate') {
          spawn({ x: m.crate.x, y: 1.6, z: m.crate.z, size: 1.4, grow: 1.6, strength: 0.9, life: 0.8, kind: 1, colour: '#ffd75a' });
        }
      }

      // ---- bots
      for (let i = 0; i < BOTS; i++) {
        const a = i < othersOf.length ? m.athletes[othersOf[i].id] : undefined;
        if (!a) {
          blobs.setMatrixAt(i, ZERO);
          botGear.setMatrixAt(i, ZERO);
          continue;
        }
        const k = 1 - Math.exp(-12 * dt);
        crouch[i] += ((a.state === 'down' ? 1 : a.crouch ? 1 : 0) - crouch[i]) * k;
        down[i] += ((a.state === 'down' ? 1 : 0) - down[i]) * (1 - Math.exp(-8 * dt));
        const amount = Math.min(1.25, a.speed / 4.2);
        stride[i] += (amount - stride[i]) * k;
        phase[i] += dt * (a.speed > 4 ? 11.5 : 7 + a.speed);
        if (a.state === 'out') {
          bots.setMatrixAt(i, ZERO);
          blobs.setMatrixAt(i, ZERO);
          botGear.setMatrixAt(i, ZERO);
          continue;
        }
        _p.set(a.x, a.y - CROUCH_DROP * crouch[i], a.z);
        _q.setFromEuler(_e.set(0.38 * down[i], a.heading, 0, 'YXZ'));
        _m.compose(_p, _q, _s.set(1, 1, 1));
        bots.setMatrixAt(i, _m);
        setAvatarStride(bots, i, phase[i], stride[i]);
        setAvatarSit(bots, i, crouch[i]);
        setAvatarFade(bots, i, 1);
        const arm = a.state === 'down' ? 2 : a.aim > 0 ? (crouch[i] > 0.5 ? 3.5 : 4.5) : 1;
        setAvatarCarry(bots, i, arm);
        _c.set(TEAM_COLOURS[a.team].jersey).lerp(_c2.set(SPLASH[a.splashedBy]), Math.min(0.85, (1 - a.clean / 100) * 0.85));
        setAvatarShirt(bots, i, _c.r, _c.g, _c.b);
        blobs.setMatrixAt(i, _m.makeTranslation(a.x, a.y + 0.02, a.z));
        if (a.state === 'down') botGear.setMatrixAt(i, ZERO);
        else {
          carryHand(_v, arm, phase[i], stride[i], crouch[i]);
          _m.compose(_p, _q, _s.set(1, 1, 1)).multiply(_hand.makeTranslation(_v.x, _v.y, _v.z));
          botGear.setMatrixAt(i, _m);
          const g = GEAR[a.gear];
          const pull = a.gear === 'paper' ? 1 - a.cool / g.cooldown : 0;
          gearAttr.setXYZ(i, GEAR_KIND[a.gear], pull, a.team === 'blue' ? 0 : 1);
        }
      }
      bots.instanceMatrix.needsUpdate = true;
      blobs.instanceMatrix.needsUpdate = true;
      botGear.instanceMatrix.needsUpdate = true;
      gearAttr.needsUpdate = true;

      // ---- splashes in the air
      let n = 0;
      for (const p of m.pieces) {
        if (n >= MAX_PIECES) break;
        _v.set(p.vx, p.vy, p.vz).normalize();
        _q.setFromUnitVectors(_z, _v);
        if (p.kind === 'balloon') _q.multiply(_spin.setFromAxisAngle(_z, time * 9));
        pieces.setMatrixAt(n, _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(1, 1, 1)));
        pieceAttr.setXY(n, GEAR_KIND[p.kind], p.team === 'blue' ? 0 : 1);
        n++;
      }
      pieces.count = n;
      pieces.instanceMatrix.needsUpdate = true;
      pieceAttr.needsUpdate = true;

      // ---- desks
      let d = 0;
      for (const desk of m.desks) {
        if (d >= MAX_DESKS) break;
        const open = desk.open;
        _q.setFromEuler(_e.set(-(1 - open) * 1.2, desk.heading, 0, 'YXZ'));
        desks.setMatrixAt(d++, _m.compose(_p.set(desk.x, desk.y, desk.z), _q, _s.set(1, Math.max(0.02, open), 1)));
      }
      desks.count = d;
      desks.instanceMatrix.needsUpdate = true;

      // ---- drums: a pop when they burst, a grow when they come back
      m.drums.forEach((dr, i) => {
        drumScale[i] += ((dr.up ? 1 : 0) - drumScale[i]) * (1 - Math.exp(-(dr.up ? 4 : 18) * dt));
        const s = drumScale[i];
        drums.setMatrixAt(i, s < 0.02 ? ZERO : _m.compose(_p.set(dr.x, 0, dr.z), _q.identity(), _s.set(s, s, s)));
        drums.setColorAt(i, _c.set(dr.colour));
      });
      drums.instanceMatrix.needsUpdate = true;
      if (drums.instanceColor) drums.instanceColor.needsUpdate = true;

      // ---- clouds, the crate's glow, teammate markers
      let f = 0;
      const put = (x: number, y: number, z: number, size: number, strength: number, kind: number, colour: THREE.Color, seed: number) => {
        if (f >= MAX_FX) return;
        fx.setMatrixAt(f, _m.makeTranslation(x, y, z));
        fxData.setXYZW(f, size, strength, kind, seed);
        fxTint.setXYZ(f, colour.r, colour.g, colour.b);
        f++;
      };
      for (let i = live.length - 1; i >= 0; i--) {
        const c = live[i];
        c.age += dt;
        if (c.age >= c.life) {
          live.splice(i, 1);
          continue;
        }
        const t = c.age / c.life;
        put(c.x, c.y + t * 0.3, c.z, c.size * (1 + (c.grow - 1) * Math.sqrt(t)), c.strength * (1 - t) * (1 - t * 0.3), c.kind, c.colour, c.seed);
      }
      if (m.crate.ready && m.phase === 'play') put(m.crate.x, 2.1 + Math.sin(time * 3) * 0.12, m.crate.z, 1.1 + Math.sin(time * 5) * 0.15, 0.85, 1, _c.set('#ffd75a'), 0);
      for (const a of m.athletes) {
        if (a.id === meId || a.team !== m.athletes[meId].team || a.state === 'out') continue;
        const kneel = a.state === 'down';
        put(a.x, a.y + (kneel ? 1.45 : 1.85), a.z, kneel ? 0.2 + Math.sin(time * 6) * 0.04 : 0.11, kneel ? 1 : 0.8, 2, _c.set(kneel ? '#ffe066' : TEAM_COLOURS[a.team].jersey), 0);
      }
      fx.count = f;
      fx.instanceMatrix.needsUpdate = true;
      fxData.needsUpdate = true;
      fxTint.needsUpdate = true;

      // ---- over the other team: Cleanliness and the team tag (bots only; the player's own meter is the HUD's)
      let n2 = 0;
      const mine = m.athletes[meId].team;
      for (const a of m.athletes) {
        if (a.id === meId || a.team === mine || a.state !== 'play' || n2 >= BOTS) continue;
        const i = slotOf.get(a.id) ?? 0;
        const top = a.y + MATCH.body.stand - CROUCH_DROP * (crouch[i] ?? 0) + 0.42;
        tags.setMatrixAt(n2, _m.makeTranslation(a.x, top, a.z));
        tagData.setXYZ(n2, Math.max(0, Math.min(1, a.clean / 100)), a.team === 'blue' ? 0 : 1, 1);
        n2++;
      }
      tags.count = n2;
      tags.instanceMatrix.needsUpdate = true;
      tagData.needsUpdate = true;
    },
    dispose() {
      owned.forEach((o) => o.dispose());
    },
  };
}
