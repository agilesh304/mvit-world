import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { sfx } from '../../audio/sfx';
import { playReaction } from '../../audio/voiceClips';
import { useVibe } from '../../copy/VibeContext';
import { createAvatarMesh, createBlobMesh, setAvatarStride, type AvatarLook } from '../../characters/avatarMesh';
import { cameraShot } from '../../controller/cameraShot';
import { aimSway, steadiness } from '../../data/freshness';
import { PEN_BENCH, PLAYER_SPOT, RIVAL_SPOT, RIVAL_YAW, toBench } from '../../world/penBench';
import type { ActivitySceneProps } from '../types';
import { BenchFx } from './benchFx';
import { arenaShot, benchShot } from './benchShot';
import type { TierId } from './bots';
import { gameOf } from './game';
import type { MatchEvent } from './match';
import { createPenGeometry, penMaterial } from './penMesh';
import { ghostPath, type Flick, type PenBody } from './physics';
import { readPenMsg } from './penWire';
import { CANCEL_PX, aimed, gripAt, pullBack, type Pull } from './slingshot';

/** Freshness a round costs. Ten rounds bring a rested hand to where it begins to wander */
const TIRE_PER_ROUND = 4;
/** A pen that goes over the edge does so in slow motion, for this long */
const SLOW = { seconds: 0.55, rate: 0.32 };
/** How far from the pen a press still counts */
const REACH_PX = { touch: 58, mouse: 34 };
const CALLOUT_SECONDS = 1.5;

/** Who stands across the bench */
const RIVALS: Record<TierId, AvatarLook> = {
  fresher: { shirt: '#e8e4d8', trouser: '#34415c', hair: '#1d1917', skin: '#b87f58', hairStyle: 'crop', backpack: true, kurta: false },
  hostel: { shirt: '#3f8f7b', trouser: '#5b5f63', hair: '#241d1a', skin: '#9a6642', hairStyle: 'wavy', backpack: false, kurta: false },
  legend: { shirt: '#16181b', trouser: '#2b3038', hair: '#1a1614', skin: '#a8714b', hairStyle: 'part', backpack: false, kurta: false },
};

const CANARY = new THREE.Color('#f0c51c');
const CRIMSON = new THREE.Color('#e0294f');
const SHADE = new THREE.Color('#1a0f0c');
const CHALK = new THREE.Color('#f4efe2');
const INKS = [new THREE.Color('#6fa0ff'), new THREE.Color('#ff7d9a')];
const _tint = new THREE.Color();
const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -PEN_BENCH.y);
const _point = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _turn = new THREE.Quaternion();
const _tip = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

interface Speck {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface Hold {
  pointer: number;
  grip: number;
  start: { x: number; y: number };
  now: { x: number; y: number };
  plane: [number, number, number, number];
}

function placePen(mesh: THREE.Mesh, b: PenBody): void {
  _turn.setFromAxisAngle(UP, b.a);
  if (b.fall) _turn.premultiply(_tip.setFromAxisAngle(_axis.set(b.fall.nz, 0, -b.fall.nx), b.fall.tilt));
  mesh.quaternion.copy(_turn);
  mesh.position.set(b.x, b.fall ? b.fall.y : b.spec.radius, b.z);
}

/** The match on the real bench: pens, aim, rival, sounds and the camera. The rules are in match.ts */
export const PenFightScene: React.FC<ActivitySceneProps> = ({ session, paused, vitals, tire, teleport, playerPosRef, onMatch }) => {
  const { vibe } = useVibe();
  const game = gameOf(session);
  const { mode, tier } = game.match.setup;
  const { gl, camera, size } = useThree();
  const calm = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  const pieces = useMemo(() => {
    const pens = game.match.pens.map((p, i) => {
      const mesh = new THREE.Mesh(createPenGeometry(p.spec, i as 0 | 1), penMaterial());
      mesh.name = `pen-${i}`;
      return mesh;
    });
    const fx = new BenchFx();
    const group = new THREE.Group();
    group.position.set(PEN_BENCH.x, PEN_BENCH.y, PEN_BENCH.z);
    group.rotation.y = PEN_BENCH.rotationY;
    group.add(...pens, fx.mesh);
    const rival = mode === 'solo' ? createAvatarMesh([RIVALS[tier]]) : null;
    const rivalShade = rival && createBlobMesh(1);
    if (rival && rivalShade) {
      rival.setMatrixAt(0, _m.makeRotationY(RIVAL_YAW).setPosition(...RIVAL_SPOT));
      rivalShade.setMatrixAt(0, _m.setPosition(RIVAL_SPOT[0], RIVAL_SPOT[1] + 0.03, RIVAL_SPOT[2]));
      rival.frustumCulled = rivalShade.frustumCulled = false;
    }
    return { pens, fx, group, rival, rivalShade };
  }, [game, mode, tier]);
  useEffect(
    () => () => {
      pieces.pens.forEach((p) => p.geometry.dispose());
      pieces.fx.dispose();
      pieces.rival?.dispose();
      pieces.rivalShade?.geometry.dispose();
      (pieces.rivalShade?.material as THREE.Material | undefined)?.dispose();
      pieces.rivalShade?.dispose();
    },
    [pieces]
  );

  // The camera belongs to the match: the arena first, then down over the bench, and back out for the result
  const shots = useMemo(() => {
    const aspect = size.width / Math.max(1, size.height);
    return { arena: arenaShot(aspect), bench: benchShot(aspect, mode) };
  }, [size.width, size.height, mode]);
  useEffect(() => {
    const { x, z } = playerPosRef.current;
    // Started from the campus board: be there. Whoever walked up stays where they stand
    if (Math.hypot(x - PEN_BENCH.x, z - PEN_BENCH.z) > 4) teleport(PLAYER_SPOT, PEN_BENCH.rotationY, true);
    return () => {
      cameraShot.current = null;
    };
    // once per match
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // online: the other screen's flicks and the host's word on where they settled come in here; the link's state goes to the overlay, and a
  // link that closes before the end means the other player left (both go back to campus, nothing is booked)
  useEffect(() => {
    const link = game.link;
    if (!link) return;
    link.onMessage = (raw) => {
      const m = readPenMsg(raw);
      if (!m) return;
      if (m.t === 'f') game.match.remoteFlick(m.f, m.n);
      else game.match.applySettle(m.s);
    };
    const show = () => {
      const now = link.status.get();
      game.patch({ link: now, left: now === 'closed' && game.match.phase !== 'over' });
    };
    show();
    const off = link.status.subscribe(show);
    return () => {
      off();
      link.onMessage = () => {};
    };
  }, [game]);

  const hold = useRef<Hold | null>(null);
  const clock = useRef({ time: 0, slow: 0, callout: 0, cheer: 0, calloutId: 0 });
  const specks = useRef<Speck[]>([]);
  const live = useRef({ vitals, paused });
  live.current = { vitals, paused };

  const pullNow = (h: Hold): Pull => pullBack(h.grip, h.start, h.now, h.plane, { width: size.width, height: size.height });
  const flickNow = (pull: Pull): Flick => aimed(pull, aimSway(steadiness(live.current.vitals), clock.current.time));
  const actions = useRef({ pullNow, flickNow });
  actions.current = { pullNow, flickNow };

  useEffect(() => {
    const dom = gl.domElement;
    const local = (e: PointerEvent) => {
      const r = dom.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    };
    /** Spot on the slab under a pixel */
    const onBench = (x: number, y: number, w: number, h: number): [number, number] | null => {
      _ray.setFromCamera(_ndc.set((x / w) * 2 - 1, 1 - (y / h) * 2), camera);
      return _ray.ray.intersectPlane(_plane, _point) ? toBench(_point.x, _point.z) : null;
    };
    const onDown = (e: PointerEvent) => {
      sfx.unlock();
      const { match } = game;
      if (hold.current || !match.myTurn || live.current.paused || e.button > 0) return;
      const p = local(e);
      const here = onBench(p.x, p.y, p.w, p.h);
      const right = onBench(p.x + 8, p.y, p.w, p.h);
      const down = onBench(p.x, p.y + 8, p.w, p.h);
      if (!here || !right || !down) return;
      const plane: Hold['plane'] = [(right[0] - here[0]) / 8, (right[1] - here[1]) / 8, (down[0] - here[0]) / 8, (down[1] - here[1]) / 8];
      const { grip, away } = gripAt(match.pens[match.turn], here[0], here[1]);
      const perPixel = Math.hypot(plane[0], plane[1]);
      if (!(away / perPixel < (e.pointerType === 'touch' ? REACH_PX.touch : REACH_PX.mouse))) return;
      hold.current = { pointer: e.pointerId, grip, start: p, now: p, plane };
      sfx.tick();
    };
    const onMove = (e: PointerEvent) => {
      if (hold.current?.pointer === e.pointerId) hold.current.now = local(e);
    };
    const onUp = (e: PointerEvent) => {
      const h = hold.current;
      if (h?.pointer !== e.pointerId) return;
      h.now = local(e);
      hold.current = null;
      const pull = actions.current.pullNow(h);
      if (pull.px < CANCEL_PX) return;
      const flick = actions.current.flickNow(pull); // exactly what the arrow showed
      const n = game.match.flicks;
      // online: the same flick on the other screen (numbers only, duel/duelLink.ts)
      if (game.match.flick(flick)) game.link?.send({ t: 'f', n, f: flick });
    };
    const onCancel = (e: PointerEvent) => {
      if (hold.current?.pointer === e.pointerId) hold.current = null;
    };
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [gl, camera, game]);

  const dust = (x: number, z: number, force: number) => {
    const n = Math.round(4 + 10 * Math.min(1, force));
    for (let i = 0; i < n && specks.current.length < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.1 + Math.random() * 0.5) * (0.4 + force);
      specks.current.push({ x, y: 0.02, z, vx: Math.cos(a) * v, vy: 0.25 + Math.random() * 0.5, vz: Math.sin(a) * v, life: 0.35 + Math.random() * 0.3 });
    }
  };

  const react = (e: MatchEvent) => {
    const c = clock.current;
    const { match } = game;
    switch (e.type) {
      case 'round':
        if (e.round > 1) tire(TIRE_PER_ROUND);
        break;
      case 'turn':
        if (!match.isBot(e.side)) sfx.tick();
        break;
      case 'flick':
        sfx.flick(e.power);
        game.patch({ untouched: false });
        break;
      case 'hit': {
        const force = Math.min(1, e.hit.force / 1.6);
        const specs = match.pens.map((p) => p.spec);
        sfx.clack(force, (specs[0].radius + specs[1].radius) / 0.03, specs.some((s) => s.id === 'metal'));
        dust(e.hit.x, e.hit.z, force);
        if (force > 0.75) playReaction('pens/hit', vibe); // a recorded shout, once there is one (voiceClips.ts)
        if (force > 0.25) {
          sfx.buzz(Math.round(8 + 22 * force));
          if (!calm) cameraShot.shake = Math.max(cameraShot.shake, 0.012 * force);
        }
        break;
      }
      case 'tip':
        sfx.slip();
        if (!calm) c.slow = SLOW.seconds;
        break;
      case 'land':
        sfx.drop();
        sfx.buzz(18);
        if (e.side === 0 && mode === 'solo') c.cheer = 1.2; // the rival is pleased
        break;
      case 'callout':
        c.callout = CALLOUT_SECONDS;
        game.patch({ callout: { id: ++c.calloutId, kind: e.kind, side: e.side, pick: Math.floor(Math.random() * 997) } });
        break;
      case 'settled':
        // online, the host: where the pens lie now is the word for both screens
        if (game.link && !match.follower) game.link.send({ t: 's', s: match.snapshot() });
        break;
      case 'over':
        tire(TIRE_PER_ROUND);
        if (!game.booked) {
          game.booked = true;
          const report = match.report();
          sfx.result(report.won || mode === 'duo');
          game.patch({ callout: null, result: { won: report.won, report, payout: onMatch(report), pick: Math.floor(Math.random() * 997) } });
        }
        break;
    }
  };

  useFrame((_, delta) => {
    const { match } = game;
    const c = clock.current;
    cameraShot.current = match.phase === 'over' || (match.presenting && !calm) ? shots.arena : shots.bench;
    // online: the bench waits for the other screen (and stops if it goes)
    const waiting = game.link !== null && game.link.status.get() !== 'open' && match.phase !== 'over';
    const dt = paused || waiting ? 0 : Math.min(0.05, Math.max(0, Number.isFinite(delta) ? delta : 0));
    c.time += dt;
    c.slow = Math.max(0, c.slow - dt);
    match.step(dt * (c.slow > 0 ? SLOW.rate : 1));
    for (const e of match.events.splice(0)) react(e);
    if (c.callout > 0 && (c.callout -= dt) <= 0) game.patch({ callout: null });

    match.pens.forEach((p, i) => placePen(pieces.pens[i], p));
    if (pieces.rival) {
      c.cheer = Math.max(0, c.cheer - dt);
      const hop = calm ? 0 : Math.abs(Math.sin(c.cheer * 9)) * 0.1 * Math.min(1, c.cheer * 2);
      pieces.rival.position.y = hop;
      setAvatarStride(pieces.rival, 0, c.time * 10, c.cheer > 0 && !calm ? 0.35 * Math.min(1, c.cheer * 2) : 0);
    }

    // ---- Flat things on the slab
    const { fx } = pieces;
    fx.begin();
    for (const p of match.pens) {
      if (p.fall) continue;
      fx.halo(p.x + 0.006, p.z + 0.004, p.a, p.spec.half - p.spec.radius, 0, p.spec.radius * 2.1, 0.003, SHADE, 0.62, 0);
    }
    const h = hold.current;
    if (h && !match.myTurn) hold.current = null;
    let aim: { style: 'ram' | 'spin' | 'cancel'; power: number } | null = null;
    if (match.myTurn) {
      const me = match.pens[match.turn];
      const beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(c.time * 5);
      const pull = h && pullNow(h);
      if (!pull || pull.px < CANCEL_PX) {
        fx.halo(me.x, me.z, me.a, me.spec.half - me.spec.radius, me.spec.radius + 0.012 + beat * 0.008, me.spec.radius + 0.026 + beat * 0.012, 0.004, mode === 'solo' ? CANARY : INKS[match.turn], 0.9, 0.55);
        if (pull) aim = { style: 'cancel', power: 0 };
      } else {
        const flick = flickNow(pull);
        const steady = steadiness(vitals);
        const spin = Math.abs(pull.grip * Math.sin(Math.atan2(-flick.dz, flick.dx) - me.a));
        aim = { style: spin > 0.3 ? 'spin' : 'ram', power: Math.round(pull.power * 10) };
        _tint.copy(CANARY).lerp(CRIMSON, pull.power * pull.power);
        // Where the pen will go and how it will turn; a steady hand sees further
        const ghosts = ghostPath(me, flick, 0.16 + 0.1 * steady + (vitals.steady ? 0.12 : 0), 0.035);
        ghosts.forEach((g, i) => {
          const fade = 0.34 * (1 - i / ghosts.length);
          const [gx, gz] = [Math.cos(g.a) * me.spec.half, -Math.sin(g.a) * me.spec.half];
          fx.line(g.x - gx, g.z - gz, g.x + gx, g.z + gz, me.spec.radius * 1.3, 0.004, CHALK, fade);
        });
        const gx = me.x + Math.cos(me.a) * pull.grip * me.spec.half;
        const gz = me.z - Math.sin(me.a) * pull.grip * me.spec.half;
        const long = 0.1 + 0.42 * pull.power;
        const start = 0.035;
        const [tx, tz] = [gx + flick.dx * (start + long), gz + flick.dz * (start + long)];
        const y = me.spec.radius * 2 + 0.006;
        fx.line(gx + flick.dx * start, gz + flick.dz * start, tx, tz, 0.02, y, _tint, 0.45, 0.95);
        const [nx, nz] = [-flick.dz * 0.034, flick.dx * 0.034];
        fx.quad([[tx + nx, tz + nz], [tx - nx, tz - nz], [tx + flick.dx * 0.07, tz + flick.dz * 0.07], [tx + flick.dx * 0.07, tz + flick.dz * 0.07]], y, _tint, [0.95, 0.95, 0.95, 0.95]);
        // The rubber band behind the finger, and the spot it holds
        fx.line(gx, gz, gx - pull.dx * long * 0.75, gz - pull.dz * long * 0.75, 0.008, y, CHALK, 0.8, 0.15);
        fx.halo(gx, gz, 0, 0, 0, 0.017, y + 0.001, CHALK, 1, 0.75);
      }
    }
    specks.current = specks.current.filter((s) => (s.life -= dt) > 0);
    for (const s of specks.current) {
      s.vy -= 2.6 * dt;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.y = Math.max(0.004, s.y + s.vy * dt);
      const r = 0.006;
      fx.quad([[s.x - r, s.z], [s.x, s.z - r], [s.x + r, s.z], [s.x, s.z + r]], s.y, CHALK, [0.8, 0.8, 0.8, 0.8].map((a) => a * Math.min(1, s.life * 4)) as [number, number, number, number]);
    }
    fx.end();

    game.patch({ phase: match.phase, turn: match.turn, round: match.round, score: [match.score[0], match.score[1]], aim });
  });

  return (
    <>
      <primitive object={pieces.group} />
      {pieces.rival && <primitive object={pieces.rival} />}
      {pieces.rivalShade && <primitive object={pieces.rivalShade} />}
    </>
  );
};
