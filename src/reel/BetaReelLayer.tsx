import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { cameraShot } from '../core/controller/cameraShot';
import { MOCK_NPC_ROSTER, npcPose, type NpcPose } from '../core/npcs/mockRoster';
import { sharedUniforms } from '../core/world/materials';
import { BETA_SHOTS, DISSOLVE, HANDLE, rideAt, RIDE_SPEED, type BetaReel, type BetaShot, type Lens } from './beta';
import { createChaser } from './chaser';
import { createPasses, DEPTH_FAR } from './passes';
import { createSantaBike, MASK_LAYER } from './santaBike';

/**
 * The Beta reels inside the campus's own Canvas (`?reel=santa|xmas`, Preview and local copies only; a lazy chunk, so the game never loads
 * it). It places Santa, PT Sir and the lens from one clock. Opened in a browser it plays the reel over and over, with the HUD out of
 * sight. The recorder (`scripts/reels/capture.py`, with `scripts/trailer/clock.js` holding the page's time) takes one shot a page
 * (`&shot=N`): `__reel.at(t)`, one step of the clock, then `__reel.grab()`.
 */
const GROUND = 0.05;
/** The shader clock at a shot's first frame: a fixed one, so the lights twinkle the same in every take */
const CLOCK0 = 240;
/** Where a recorded picture is looked at to tell whether it is all there (0..1, from the top left) */
const POINTS = Array.from({ length: 112 }, (_, i) => [((i % 7) + 0.5) / 7, (Math.floor(i / 7) + 0.5) / 16] as const);

export interface ReelGrab {
  /** the picture, JPEG, and the packed depth and mask, PNG (`passes.ts`); base64 without the data URL's head */
  beauty: string;
  depth: string;
  /** the picture has holes in it (a GPU short of memory): draw the same moment again, a step of no time, and ask again */
  blank: boolean;
  meta: { t: number; /** the film's own clock, slowed where the shot is: the snow falls by it */ clock: number; world: number[]; projection: number[]; fov: number; near: number; far: number; focus: number; santa: number[] | null; lamp: number[] | null };
}
export interface ReelHooks {
  reel: BetaReel;
  shots: Array<{ id: string; len: number }>;
  handle: number;
  dissolve: number;
  depthFar: number;
  /** the recorder has the clock: the film stands at `t` seconds into the shot (or into shot number `shot`) from the next frame on */
  at(t: number, shot?: number): void;
  grab(width: number, height: number, quality: number): ReelGrab;
  /** steps on without drawing: a recording that was cut off catches up to where it stopped, everybody on campus where they were */
  blind(on: boolean): void;
  /** look-dev: another lens in place of the shot's own, without a build; null gives it back */
  look(lens: Lens | null, exposure?: number): void;
}

const _m = new THREE.Matrix4();
const _eye = new THREE.Vector3();
const _look = new THREE.Vector3();
const _roll = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const AXIS = new THREE.Vector3(0, 0, 1);

const HOMES = MOCK_NPC_ROSTER.map((n) => n.homeAnchor[1]);
const _walk: NpcPose = { x: 0, z: 0, yaw: 0, stride: 0, phase: 0 };
/** How far (x, z) is from the line between two points on the ground */
function offLine(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const [dx, dz] = [bx - ax, bz - az];
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * k - x, az + dz * k - z);
}
/**
 * The students walk about as ever, but whoever would cross close before the lens, or Santa's way, at any moment of this shot is away for
 * the whole of it (their home put far under the ground; `null` brings everybody back). `now` is the campus clock at the shot's own zero.
 */
function clearTheWay(shot: BetaShot | null, now: number): void {
  MOCK_NPC_ROSTER.forEach((npc, i) => {
    npc.homeAnchor[1] = HOMES[i];
    if (!shot) return;
    for (let t = 0; t <= shot.len + HANDLE; t += 0.1) {
      const l = shot.lens(t);
      const to = l.focus ?? l.look;
      npcPose(npc, now + t, _walk);
      const ride = shot.ride === null ? null : rideAt(shot.ride + (shot.clock?.(t) ?? t));
      const before = l.pos[1] < 3 && offLine(_walk.x, _walk.z, l.pos[0], l.pos[2], to[0], to[2]) < 1.1;
      if (before || (ride && Math.hypot(ride.x - _walk.x, ride.z - _walk.z) < 1.5)) {
        npc.homeAnchor[1] = -60;
        return;
      }
    }
  });
}

const BetaReelLayer: React.FC<{ reel: BetaReel }> = ({ reel }) => {
  const { gl, scene, camera } = useThree();
  const shots = BETA_SHOTS[reel];
  const asked = useMemo(() => new URLSearchParams(window.location.search).get('shot'), []);
  const run = useRef({ shot: Math.max(0, Math.min(shots.length - 1, Math.floor(Number(asked)) || 0)), t: 0, held: false, focus: 10, cleared: -1, zero: 0, look: null as { lens: Lens; exposure: number } | null });
  const santa = useMemo(() => (reel === 'santa' ? createSantaBike() : null), [reel]);
  const chaser = useMemo(() => (reel === 'santa' ? createChaser() : null), [reel]);

  const lens = (l: Lens, exposure: number) => {
    const position = new THREE.Vector3(...l.pos);
    _m.lookAt(position, _look.set(...l.look), UP);
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(_m);
    if (l.roll) quaternion.multiply(_roll.setFromAxisAngle(AXIS, l.roll));
    cameraShot.current = { position, quaternion, fov: l.fov, showsPlayer: false, cut: true, snap: true };
    run.current.focus = position.distanceTo(_look.set(...(l.focus ?? l.look)));
    gl.toneMappingExposure = exposure;
  };

  // before anything else this frame: where the film stands, and its lens (Player hands `cameraShot` to the camera)
  useFrame(({ clock }, delta) => {
    const r = run.current;
    if (!r.held) {
      r.t += Math.min(0.1, delta);
      if (r.t >= shots[r.shot].len) {
        r.t = 0;
        if (asked === null) r.shot = (r.shot + 1) % shots.length;
      }
    }
    // a new shot, or a jump within one: who would walk through it from here?
    const zero = clock.elapsedTime - r.t;
    if (r.cleared !== r.shot || Math.abs(zero - r.zero) > 0.3) clearTheWay(shots[(r.cleared = r.shot)], (r.zero = zero));
    lens(r.look?.lens ?? shots[r.shot].lens(r.t), r.look?.exposure ?? shots[r.shot].exposure);
  }, -2);
  // after the campus set the clock and Player the camera: the lights' own time, and the riders (the sparks turn to the lens)
  useFrame(({ camera: eye }) => {
    const r = run.current;
    const shot = shots[r.shot];
    sharedUniforms.uTime.value = CLOCK0 + r.shot * 20 + r.t;
    if (!santa || !chaser) return;
    const on = shot.ride !== null;
    santa.group.visible = on;
    chaser.mesh.visible = on && !!shot.chase;
    if (!on) return;
    eye.updateMatrixWorld();
    const gone = shot.clock?.(r.t) ?? r.t;
    const u = shot.ride! + gone;
    santa.place(u, eye, GROUND);
    if (shot.chase) {
      const p = rideAt(u, shot.chase.gap + shot.chase.loses * gone);
      chaser.place(gone + 3, p.x + Math.cos(p.yaw) * 0.35, GROUND, p.z - Math.sin(p.yaw) * 0.35, p.yaw, RIDE_SPEED - shot.chase.loses);
    }
  });

  useEffect(() => {
    // the film has no HUD: only the canvas shows
    const style = document.createElement('style');
    style.textContent = 'body, body * { visibility: hidden !important; } canvas { visibility: visible !important; }';
    document.head.append(style);
    const passes = createPasses(MASK_LAYER);
    const paper = document.createElement('canvas');
    const bare = (url: string) => url.slice(url.indexOf(',') + 1);
    const eye = camera as THREE.PerspectiveCamera;
    const draw = gl.render;
    const hooks: ReelHooks = {
      reel,
      shots: shots.map(({ id, len }) => ({ id, len })),
      handle: HANDLE,
      dissolve: DISSOLVE[reel],
      depthFar: DEPTH_FAR,
      at(t, shot) {
        run.current.held = true;
        run.current.t = t;
        if (shot !== undefined && shots[shot]) run.current.shot = shot;
      },
      blind(on) {
        gl.render = on ? () => {} : draw;
      },
      look(l, exposure) {
        run.current.look = l && { lens: l, exposure: exposure ?? shots[run.current.shot].exposure };
      },
      grab(width, height, quality) {
        // the picture first, read out before the depth pass draws anything else (the canvas keeps nothing after that). A few points of
        // it come straight from the GPU: that makes it finish the frame, and tells whether the copy below is the whole picture
        const raw = gl.getContext();
        const [bw, bh] = [raw.drawingBufferWidth, raw.drawingBufferHeight];
        const dot = new Uint8Array(4);
        gl.setRenderTarget(null);
        raw.bindFramebuffer(raw.FRAMEBUFFER, null);
        const lit = POINTS.map(([x, y]) => {
          raw.readPixels(Math.floor(x * bw), Math.floor((1 - y) * bh), 1, 1, raw.RGBA, raw.UNSIGNED_BYTE, dot);
          return dot[0] + dot[1] + dot[2];
        });
        paper.width = width;
        paper.height = height;
        const pen = paper.getContext('2d', { alpha: false, willReadFrequently: true })!;
        pen.imageSmoothingQuality = 'high';
        pen.drawImage(gl.domElement, 0, 0, width, height);
        const lost = () =>
          POINTS.filter(([x, y], i) => {
            const [r, g, b] = pen.getImageData(Math.floor(x * width), Math.floor(y * height), 1, 1).data;
            return lit[i] > 24 && r + g + b === 0;
          }).length;
        if (lost()) {
          // the copy has holes: the long way, every pixel read by hand
          const all = new Uint8Array(bw * bh * 4);
          raw.readPixels(0, 0, bw, bh, raw.RGBA, raw.UNSIGNED_BYTE, all);
          const whole = document.createElement('canvas');
          whole.width = bw;
          whole.height = bh;
          const image = new ImageData(bw, bh);
          for (let y = 0; y < bh; y++) image.data.set(all.subarray((bh - 1 - y) * bw * 4, (bh - y) * bw * 4), y * bw * 4);
          for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
          whole.getContext('2d', { willReadFrequently: true })!.putImageData(image, 0, 0);
          pen.drawImage(whole, 0, 0, width, height);
        }
        const beauty = bare(paper.toDataURL('image/jpeg', quality));
        const depth = bare(passes.depth(gl, scene, eye, width >> 1, height >> 1));
        const on = santa && santa.group.visible;
        return {
          beauty,
          depth,
          // the evening on campus is blue: a picture without light was never drawn
          blank: lit.filter((l) => l === 0).length > 40 || lost() > 0,
          meta: {
            t: run.current.t,
            clock: shots[run.current.shot].clock?.(run.current.t) ?? run.current.t,
            world: eye.matrixWorld.toArray(),
            projection: eye.projectionMatrix.toArray(),
            fov: eye.fov,
            near: eye.near,
            far: eye.far,
            focus: run.current.focus,
            santa: on ? _eye.setFromMatrixPosition(santa.body.matrixWorld).toArray() : null,
            lamp: on ? santa.lamp.toArray() : null,
          },
        };
      },
    };
    const host = window as unknown as { __reel?: ReelHooks };
    host.__reel = hooks;
    return () => {
      style.remove();
      gl.render = draw;
      passes.dispose();
      delete host.__reel;
      cameraShot.current = null;
      clearTheWay(null, 0);
    };
    // the lens, scene and renderer live as long as the Canvas this layer is mounted in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reel]);
  useEffect(() => () => santa?.dispose(), [santa]);

  return (
    <>
      {santa && <primitive object={santa.group} />}
      {chaser && <primitive object={chaser.mesh} />}
    </>
  );
};

export default BetaReelLayer;
