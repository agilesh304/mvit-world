import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { createHeroRig, heroFace, poseHero, type HeroPose, type HeroRig } from '../characters/heroRig';
import { emoteCode } from '../presence/emotes';
import { Locomotion, newMotion } from './gait';
import { FRAMINGS, TAB_SHOT, THUMB_PX, poseIn, studioDraft, studioLens, studioReady, studioStage, studioTab, thumbs, type Framing, type StudioDraft, type ThumbJob } from './studio';

/** The stage's height over the ground and size: the avatar stands on it */
const PODIUM = { radius: 0.82, height: 0.07 } as const;
/** A thumbnail at most this often, seconds: the avatar on the stage keeps moving smoothly in between */
const THUMB_EVERY = 0.05;
/** The studio's own exposure, whatever hour it is outside */
const EXPOSURE = 1.06;

/** Behind everything: a dark hall with a warm light behind the avatar, and slow rings. Drawn over the whole canvas, no depth */
function backdrop(): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uAt: { value: new THREE.Vector2(0, 0) }, uTall: { value: 1 }, uAspect: { value: 1 } },
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `
      varying vec2 v; uniform vec2 uAt; uniform float uTall; uniform float uAspect;
      void main(){
        vec2 p = (v - uAt) * vec2(uAspect, 1.0) / uTall;
        float r = length(p - vec2(0.0, 0.12));
        vec3 c = mix(vec3(0.235, 0.318, 0.345), vec3(0.075, 0.098, 0.115), smoothstep(0.0, 1.55, r));
        c += vec3(0.20, 0.145, 0.05) * exp(-r * r * 3.2);
        float ring = smoothstep(0.012, 0.0, abs(r - 0.86)) + 0.6 * smoothstep(0.008, 0.0, abs(r - 1.04));
        c += vec3(0.95, 0.75, 0.3) * ring * 0.09;
        // a halftone fading out from the light, like a printed poster
        vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p * 26.0;
        float dot2 = smoothstep(0.34, 0.26, length(fract(q) - 0.5));
        c += vec3(0.5, 0.62, 0.66) * dot2 * 0.035 * smoothstep(0.45, 1.3, r);
        c *= 1.0 - 0.35 * smoothstep(-0.55, -1.15, p.y);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
/** The turntable under the feet: one disc with its gold rim, and the avatar's soft shadow on it */
function podium(): THREE.Mesh {
  const { radius: R, height: H } = PODIUM;
  const g = new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(R * 0.5, 0), new THREE.Vector2(R, 0), new THREE.Vector2(R + 0.02, -0.015), new THREE.Vector2(R + 0.02, -H), new THREE.Vector2(R * 1.5, -H)], 56);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: { uR: { value: R }, uH: { value: H } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 p; uniform float uR; uniform float uH;
      void main(){
        float r = length(p.xz);
        if (p.y > -0.004) {
          vec3 c = mix(vec3(0.30, 0.36, 0.385), vec3(0.16, 0.20, 0.225), smoothstep(0.0, uR, r));
          c = mix(c, vec3(0.93, 0.72, 0.28), smoothstep(0.012, 0.004, abs(r - uR * 0.9)));
          float tick = smoothstep(0.16, 0.1, abs(fract(atan(p.x, p.z) * 48.0 / 6.28318) - 0.5)) * step(uR * 0.93, r) * step(r, uR * 0.975);
          c += vec3(0.5, 0.42, 0.22) * tick * 0.5;
          float shade = smoothstep(0.42, 0.06, length(p.xz * vec2(1.0, 1.25)));
          gl_FragColor = vec4(c * (1.0 - 0.62 * shade), 1.0);
        } else if (r < uR + 0.03) gl_FragColor = vec4(mix(vec3(0.10, 0.125, 0.14), vec3(0.26, 0.30, 0.31), smoothstep(-uH, 0.0, p.y)), 1.0);
        else gl_FragColor = vec4(0.0, 0.0, 0.0, 0.42 * smoothstep(uR * 1.5, uR, r));
      }`,
  });
  return new THREE.Mesh(g, m);
}

const restPose = (): HeroPose => ({ phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0.6, idle: 0.6, steady: false });

/** The studio's own little world, three.js only (verify counts its draw calls): the avatar on its turntable, and another one for thumbnails */
export class StudioStage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  readonly hero: HeroRig = createHeroRig(false);
  private readonly small: HeroRig = createHeroRig(true);
  private readonly smallScene = new THREE.Scene();
  private readonly smallCamera = new THREE.PerspectiveCamera(20, 1, 0.1, 30);
  private readonly back = backdrop();
  private readonly floor = podium();
  private readonly walk = new Locomotion(0.6);
  private readonly pose = restPose();
  private readonly at: Framing = { ...FRAMINGS.body };
  private time = 0;
  private started = false;

  constructor() {
    this.scene.add(this.back, this.floor, this.hero.mesh);
    this.smallScene.add(this.small.mesh);
    for (const rig of [this.hero, this.small]) {
      rig.uniforms.uStudio.value = 1;
      rig.uniforms.uFade.value = 1;
      rig.mesh.receiveShadow = false;
    }
    this.hero.mesh.name = 'studio-hero';
  }

  dress(draft: StudioDraft, dept: string, wear: number): void {
    this.hero.dress({ look: draft.look, style: draft.style, shirt: draft.shirt ?? dept, cap: dept, wear });
  }

  /** One frame: the turntable, the momentum, the pose asked for, and the lens on its way to the open tab's framing */
  step(dt: number, now: number, W: number, H: number): void {
    const s = studioStage;
    this.time += dt;
    s.table.step(dt);
    const posing = poseIn(s.pose.id, now - s.pose.at);
    const goal = posing > 0 ? FRAMINGS.body : FRAMINGS[TAB_SHOT[studioTab.get()]];
    const k = this.started ? 1 - Math.exp(-dt * 5.2) : 1;
    this.started = true;
    this.at.y += (goal.y - this.at.y) * k;
    this.at.h += (goal.h - this.at.h) * k;
    this.at.w += (goal.w - this.at.w) * k;
    this.at.d += (goal.d - this.at.d) * k;

    // ---- the lens
    const z = Math.max(1, s.zoom);
    const lens = studioLens({ y: this.at.y, h: this.at.h / z, w: this.at.w / z, d: this.at.d }, s.box, W, H);
    const c = this.camera;
    c.fov = lens.fov;
    c.aspect = W / Math.max(1, H);
    c.setViewOffset(W, H, lens.dx, lens.dy, W, H);
    const tilt = 0.05 + s.table.tilt;
    c.position.set(0, this.at.y + Math.sin(tilt) * this.at.d, Math.cos(tilt) * this.at.d);
    c.lookAt(0, this.at.y, 0);
    c.updateProjectionMatrix();
    const u = (this.back.material as THREE.ShaderMaterial).uniforms;
    u.uAt.value.set((-lens.dx / W) * 2, (lens.dy / Math.max(1, H)) * 2);
    u.uTall.value = Math.max(0.4, s.box.h / Math.max(1, H));
    u.uAspect.value = c.aspect;

    // ---- the avatar
    const run = s.pose.id === 'run' ? posing : 0;
    const wrapped = Math.atan2(Math.sin(-s.table.turn), Math.cos(-s.table.turn));
    const facing = Math.abs(wrapped) < 1.75;
    const m = this.walk.step(dt, { speed: 6.2 * run, yaw: s.table.turn * 0.35, moving: run > 0.05, look: facing ? { yaw: wrapped * 0.8, pitch: 0 } : null, mood: now < s.smileUntil ? 'grin' : 'normal' });
    // the turntable carries them round: feet still, only what trails a turn shows
    m.pivot = 0;
    m.bank = 0;
    const emote = s.pose.id === 'hype' || s.pose.id === 'point' || s.pose.id === 'laugh' ? s.pose.id : null;
    Object.assign(this.pose, {
      motion: m,
      phase: m.phase,
      amount: 0.85 * m.amount,
      speed: m.speed,
      time: this.time,
      wave: s.pose.id === 'wave' ? posing : 0,
      emote: emote ? emoteCode(emote) : 0,
      emoteW: emote ? posing : 0,
      emoteT: now - s.pose.at,
    });
    poseHero(this.hero, this.pose);
    heroFace(this.hero.uniforms, m, posing > 0.3 && s.pose.id !== 'run');
    this.hero.mesh.rotation.y = s.table.turn;
    this.floor.rotation.y = s.table.turn;
  }

  render(gl: THREE.WebGLRenderer): void {
    const was = gl.toneMappingExposure;
    gl.toneMappingExposure = EXPOSURE;
    gl.render(this.scene, this.camera);
    gl.toneMappingExposure = was;
  }

  /** One thumbnail: drawn small in the canvas's corner (the same program, no target of its own), copied out, and painted over by the stage */
  thumb(gl: THREE.WebGLRenderer, job: ThumbJob, W: number, H: number): void {
    const f = FRAMINGS[job.framing];
    this.small.dress({ look: job.draft.look, style: job.draft.style, shirt: job.draft.shirt ?? job.dept });
    const c = this.smallCamera;
    c.fov = (2 * Math.atan(Math.max(f.h, f.w) / 2 / f.d) * 180) / Math.PI;
    c.position.set(0, f.y + 0.12, f.d);
    c.lookAt(0, f.y, 0);
    c.updateProjectionMatrix();
    poseHero(this.small, { ...restPose(), motion: newMotion() });
    heroFace(this.small.uniforms, null, false);
    this.small.mesh.rotation.y = job.turn;
    const size = THUMB_PX / gl.getPixelRatio();
    const was = gl.toneMappingExposure;
    gl.toneMappingExposure = EXPOSURE;
    gl.setViewport(0, 0, size, size);
    gl.setScissor(0, 0, size, size);
    gl.setScissorTest(true);
    gl.render(this.smallScene, c);
    const canvas = gl.domElement;
    thumbs.done(job, (g) => g.drawImage(canvas, 0, canvas.height - THUMB_PX, THUMB_PX, THUMB_PX, 0, 0, THUMB_PX, THUMB_PX));
    gl.setScissorTest(false);
    gl.setViewport(0, 0, W, H);
    gl.toneMappingExposure = was;
  }

  dispose(): void {
    this.hero.dispose();
    this.small.dispose();
    for (const m of [this.back, this.floor]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}

/**
 * The studio's stage, mounted inside the Canvas while the studio is open. It takes the picture over: with a frame callback of a positive
 * priority R3F leaves the render to it, so the campus behind is not drawn at all (nor its shadow map), and comes back as it was.
 */
export default function StudioScene(): React.ReactElement | null {
  const { gl, size } = useThree();
  const stage = useMemo(() => new StudioStage(), []);
  const local = useMemo(() => ({ thumb: 0, compiled: false, drawn: 0 }), []);
  useEffect(() => {
    let gone = false;
    gl.compileAsync(stage.scene, stage.camera)
      .catch(() => undefined) // a lost context: the first render compiles instead
      .then(() => {
        if (!gone) local.compiled = true;
      });
    return () => {
      gone = true;
      studioReady.set(false);
      stage.dispose();
    };
  }, [gl, stage, local]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = performance.now() / 1000;
    const d = studioDraft.get();
    if (d) stage.dress(d.draft, d.dept, d.wear);
    stage.step(dt, now, size.width, size.height);
    if (!local.compiled) {
      gl.clear();
      return;
    }
    // (a finger on the stage has every frame to itself)
    local.thumb += dt;
    if (local.drawn > 2 && local.thumb >= THUMB_EVERY && thumbs.waiting() > 0) {
      local.thumb = 0;
      const job = thumbs.next();
      if (job) stage.thumb(gl, job, size.width, size.height);
    }
    stage.render(gl);
    if (++local.drawn === 3) studioReady.set(true);
  }, 1);
  return null;
}
