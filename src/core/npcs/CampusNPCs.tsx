import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { SEATED_LIFT, createAvatarMesh, createBlobMesh, setAvatarCarry, setAvatarLean, setAvatarLook, setAvatarSit, setAvatarStride, setAvatarWave } from '../characters/avatarMesh';
import { makeWay, newAside, type Aside } from '../ride/makeWay';
import { newTumble, tumbleAt } from '../ride/tumble';
import { SEATS } from '../world/bicycle';
import { PLAYER_REST_HEIGHT, figureLook, playerLook } from '../characters/AvatarKit';
import { useStore } from '../activities/store';
import type { FigureCrowd, FigureDress } from '../avatar/crowd';
import type { MotionInput } from '../avatar/gait';
import { figureKit, wantFigures } from '../avatar/kit';
import type { FigurePose } from '../avatar/rig';
import { livePlayer } from '../controller/livePlayer';
import { figureOf, isFigure, specOf } from '../data/figure';
import { lookOf } from '../data/look';
import { HERO_REMOTES, HeroCrowd, heroLookOf, remoteSelfieHand } from '../characters/heroCrowd';
import { SELFIE, outOfPicture } from '../selfie/selfie';
import { heroEnabled } from '../characters/heroRig';
import { useCopy } from '../copy/VibeContext';
import { crowd } from '../presence/campusNet';
import { MAX_CROWD } from '../presence/crowd';
import { npcWaveNow, waveAmount } from '../presence/flair';
import { emoteCode, emoteKind } from '../presence/emotes';
import { accusedSanta } from '../presence/emoteHere';
import { newOldEmote, oldEmote } from '../characters/emotePose';
import { GREET_HAND, greetHandMotion, type GreetShow } from '../presence/greet';
import { theirGreeting } from '../presence/greetHere';
import { PHONE_HIDE, SHUTTER_FLASH } from '../characters/AvatarKit';
import { Greeter, isGreeted } from './greeter';
import { CHALLENGER_ID, MOCK_NPC_ROSTER, npcInView, npcPose, type CampusNPC, type NpcPose } from './mockRoster';

interface CampusNPCsProps {
  /** The student named on the "Talk to ..." button. The button already says who it is, so they get no name plate on top of it */
  talkNpcId: string | null;
  selectedNpcId: string | null;
  isTouchDevice?: boolean;
  onSelectNpc: (npc: CampusNPC) => void;
  /** a tap on another live student */
  onTapLive: (id: string) => void;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  /** `invite`: the friend at the pen fight bench waves and calls. `quiet`: waves without the bubble. `away`: the rival has taken their place */
  challenger: 'invite' | 'quiet' | 'idle' | 'away';
  /** Mutable array updated every frame with each NPC's live [x, z] for proximity checks */
  livePositionsRef: React.MutableRefObject<Array<{ npc: CampusNPC; x: number; z: number }>>;
}

const CALLER = MOCK_NPC_ROSTER.find((n) => n.id === CHALLENGER_ID);

/** Live students farther than this are not drawn */
const LIVE_REACH = 75;
// padded past any pose (a wave's hand over the head, the hat, a stride): a live student never pops out at the screen's edge
const _ball = new THREE.Sphere(new THREE.Vector3(), 1.35);
const _dummy = new THREE.Object3D();
const _frustum = new THREE.Frustum();
const _viewProjection = new THREE.Matrix4();
const _pose: NpcPose = { x: 0, z: 0, yaw: 0, stride: 0, phase: 0 };
const _phoneHand = new THREE.Vector3();
const _greetHand = new THREE.Vector3();
const _oldEmote = newOldEmote();
const _tumble = newTumble();
const LAUGH = emoteCode('laugh');
const _greet: GreetShow = { kind: null, amount: 0, together: false, t: 0, partner: null };
/** A figure looks back at this player from this near, when they are not turned away */
const LOOKS_BACK = { near: 4.5, wide: 1.9 } as const;
const _look = { yaw: 0, pitch: 0 };
const _move: MotionInput = { speed: 0, yaw: 0, moving: false };
/** Another player's selfie on the old body (no phone arm to aim): the wave for the wave pose, else the arm held out at shoulder height */
const SNAP_ARM = 4.5;

export const CampusNPCs: React.FC<CampusNPCsProps> = ({
  talkNpcId,
  selectedNpcId,
  isTouchDevice = false,
  onSelectNpc,
  onTapLive,
  livePositionsRef,
  playerPosRef,
  challenger,
}) => {
  const copy = useCopy();
  const calm = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const greeter = useMemo(() => new Greeter(), []);
  /** The player is near enough to be called over. Looked up a few times a second */
  const [greeted, setGreeted] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const plateRef = useRef<THREE.Group>(null);

  /** instance slot -> roster index, or -1 for a live student (`dress` says who, and in what). The slots after the roster's are theirs */
  const slots = useMemo(() => [...MOCK_NPC_ROSTER.map((_, i) => i), ...Array<number>(MAX_CROWD).fill(-1)], []);
  const dress = useMemo(() => Array<string>(MOCK_NPC_ROSTER.length + MAX_CROWD).fill(''), []);
  const liveIds = useMemo(() => Array<string>(MOCK_NPC_ROSTER.length + MAX_CROWD).fill(''), []);
  const { bodies, blobs } = useMemo(() => {
    const mesh = createAvatarMesh([...MOCK_NPC_ROSTER.map((n) => n.look), ...Array.from({ length: MAX_CROWD }, () => MOCK_NPC_ROSTER[0].look)]);
    const shadow = createBlobMesh(MOCK_NPC_ROSTER.length + MAX_CROWD);
    // Instances move every frame: one campus-sized sphere instead of recomputing bounds for culling and raycasts
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(4, 1, -44), 220); // live students walk everywhere
    shadow.frustumCulled = false;
    return { bodies: mesh, blobs: shadow };
  }, []);

  // Live students are drawn as the OG's rig, or as the girl's and the neutral character's (core/avatar, loaded when the first of them is in the
  // picture), the nearest HERO_REMOTES of them: one draw call each. The rest, and everyone with `?hero=0` here, stay in the instanced mesh
  const heroes = useMemo(() => (heroEnabled() ? new HeroCrowd(HERO_REMOTES) : null), []);
  useEffect(() => () => heroes?.dispose(), [heroes]);
  const rigs = useStore(figureKit);
  const figures = useMemo<FigureCrowd | null>(() => (rigs && heroEnabled() ? new rigs.FigureCrowd(HERO_REMOTES) : null), [rigs]);
  useEffect(() => () => figures?.dispose(), [figures]);
  const heroPose = useMemo<FigurePose>(() => ({ phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0, idle: 0, steady: false }), []);

  useEffect(() => {
    livePositionsRef.current = MOCK_NPC_ROSTER.map((npc) => ({ npc, x: npc.homeAnchor[0], z: npc.homeAnchor[2] }));
  }, [livePositionsRef]);

  useEffect(
    () => () => {
      bodies.dispose();
      blobs.dispose();
      blobs.geometry.dispose();
      (blobs.material as THREE.Material).dispose();
    },
    [bodies, blobs]
  );

  const asides = useMemo(() => [] as Aside[], []);
  useFrame(({ clock, camera }, delta) => {
    const t = clock.getElapsedTime();
    camera.updateMatrixWorld();
    _frustum.setFromProjectionMatrix(_viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const player = playerPosRef.current;
    greeter.update(delta, challenger === 'invite' || challenger === 'quiet' ? player : null, calm);
    const near = isGreeted(player.x, player.z);
    if (near !== greeted) setGreeted(near);
    let slot = 0; // only students in the picture occupy instance slots, so the others cost nothing
    MOCK_NPC_ROSTER.forEach((npc, i) => {
      npcPose(npc, t, _pose);
      const calling = npc.id === CHALLENGER_ID;
      if (calling) _pose.yaw = greeter.yaw;
      // out of the way of what the player rides, a pace to the side
      const aside = makeWay((asides[i] ??= newAside()), _pose.x, _pose.z, Math.min(delta, 0.05));
      _pose.x += aside.x;
      _pose.z += aside.z;
      if (aside.pace > 0.3) {
        _pose.stride = Math.max(_pose.stride, Math.min(0.3, aside.pace * 0.12));
        _pose.phase += Math.hypot(aside.x, aside.z) * 3;
      }
      const live = livePositionsRef.current[i];
      if (live) {
        live.x = _pose.x;
        live.z = _pose.z;
      }
      if (calling && challenger === 'away') return;
      if (!npcInView(npc, _pose.x, _pose.z, camera.position, _frustum) || outOfPicture(_pose.x, _pose.z)) return;
      if (slots[slot] !== i) {
        slots[slot] = i;
        dress[slot] = '';
        setAvatarLook(bodies, slot, npc.look, i * 1.7);
      }
      _dummy.position.set(_pose.x, npc.homeAnchor[1] + 0.06, _pose.z);
      // waved at: they turn to the player and wave back
      const back = npcWaveNow(npc.id);
      if (back > 0) {
        const to = Math.atan2(player.x - _pose.x, player.z - _pose.z);
        _pose.yaw += Math.atan2(Math.sin(to - _pose.yaw), Math.cos(to - _pose.yaw)) * back;
      }
      _dummy.rotation.set(0, _pose.yaw, 0);
      _dummy.updateMatrix();
      bodies.setMatrixAt(slot, _dummy.matrix);
      setAvatarStride(bodies, slot, _pose.phase, _pose.stride);
      setAvatarWave(bodies, slot, Math.max(back, calling ? greeter.wave : 0));
      setAvatarSit(bodies, slot, 0);
      _dummy.position.y = npc.homeAnchor[1] + 0.085;
      _dummy.updateMatrix();
      blobs.setMatrixAt(slot, _dummy.matrix);
      slot++;
    });
    // the live students share the mesh, so a full campus costs no draw call more (heroes: one each, at most HERO_REMOTES)
    heroes?.begin();
    figures?.begin();
    let rigged = 0;
    const nearest = [...crowd.people.values()].filter((p) => p.placed).sort((a, b) => Math.hypot(a.x - camera.position.x, a.z - camera.position.z) - Math.hypot(b.x - camera.position.x, b.z - camera.position.z));
    for (const p of nearest) {
      if (slot >= slots.length) continue;
      _ball.center.set(p.x, p.y + 0.9, p.z);
      const away = camera.position.distanceTo(_ball.center);
      if (away > LIVE_REACH || !_frustum.intersectsSphere(_ball)) continue;
      const hat = p.hat || accusedSanta(p.id);
      const { style } = p.card;
      const figure = isFigure(style) ? figureOf(style, p.card.look) : null;
      const own = p.card.look && !figure ? lookOf(p.card.look) : undefined;
      const key = `${p.id}|${p.card.colour}|${style}|${hat}|${p.card.look ?? 0}|${figure ? p.card.wear : 0}`;
      if (slots[slot] !== -1 || dress[slot] !== key) {
        slots[slot] = -1;
        dress[slot] = key;
        liveIds[slot] = p.id;
        setAvatarLook(bodies, slot, figure && isFigure(style) ? figureLook(style, figure, p.card.colour, true, hat, p.card.wear) : playerLook(p.card.colour, true, hat, own), p.id.length + p.id.charCodeAt(0));
      }
      // on a cycle (world/bicycle.ts) the old body sits up on the saddle as on a bench; the hero's own pose lifts it (heroRig.ts `ride`)
      // a quick reaction (presence/emotes.ts), as on their own screen
      const show = p.emoteShow;
      const old = show.w > 0 ? oldEmote(show.code, show.t, show.w, _oldEmote) : null;
      // over with their machine after a bend taken too fast (ride/tumble.ts): out beside it, up, laughing, and back on
      const spill = p.down > 0 ? tumbleAt(p.down, 1, p.mount, _tumble) : null;
      const [sx, sz] = spill ? [Math.cos(p.yaw) * spill.x + Math.sin(p.yaw) * spill.z, -Math.sin(p.yaw) * spill.x + Math.cos(p.yaw) * spill.z] : [0, 0];
      const saddled = spill ? p.rideOn * (1 - spill.off) : p.rideOn;
      _dummy.position.set(p.x + sx, p.y + (SEATS[p.mount].top + SEATED_LIFT) * saddled + (old ? old.hop : 0), p.z + sz);
      _dummy.rotation.set(0, p.yaw, 0);
      _dummy.updateMatrix();
      bodies.setMatrixAt(slot, _dummy.matrix);
      _dummy.position.y = p.y - (spill ? 0.3 * spill.crouch : 0);
      if (old?.stride) setAvatarStride(bodies, slot, old.stride.phase, Math.max(p.stride, old.stride.amount));
      else setAvatarStride(bodies, slot, p.phase, p.stride);
      setAvatarLean(bodies, slot, old ? old.lean : null, 0, p.id.length + p.id.charCodeAt(0));
      // Selfie Mode: the phone comes up as it does on their own screen (eased, crowd.ts), the pose with it
      const snap = p.snap * p.snap * (3 - 2 * p.snap);
      // a move together (presence/greet.ts), worked out here as on their screen: the right hand out, or a selfie guest's wave
      const greet = theirGreeting(p, _greet);
      const greetArm = greet.kind === 'shake' || greet.kind === 'bump' ? greet.amount : 0;
      const waved = Math.max(waveAmount(p.waved), greet.kind === 'selfie' ? greet.amount : 0, emoteKind(show.code) === 'wave' ? show.w : 0);
      if (snap > 0.02 && p.snapPose === 1) setAvatarWave(bodies, slot, snap);
      else if (snap > 0.02) setAvatarCarry(bodies, slot, SNAP_ARM * snap);
      else if (greetArm > 0.05 && waved === 0) setAvatarCarry(bodies, slot, 2.5 + greetArm);
      else if (old && old.carry > 0.05 && waved === 0) setAvatarCarry(bodies, slot, old.carry);
      else setAvatarWave(bodies, slot, Math.max(waved, old ? old.wave : 0));
      setAvatarSit(bodies, slot, Math.max(p.sit ? 1 : 0, 0.85 * saddled));
      if (figure && heroes && p.card.skin === 0) wantFigures();
      if (heroes && p.card.skin === 0 && rigged < HERO_REMOTES && (!figure || figures)) {
        Object.assign(heroPose, {
          phase: p.phase,
          amount: p.stride,
          speed: p.stride > 0.35 ? (p.stride - 0.35) / 0.14 : 0,
          sit: p.sit ? 1 : spill ? spill.crouch : 0,
          seat: p.sit ? 1 : 0,
          wave: waved,
          time: t,
          idle: p.id.length + p.id.charCodeAt(0),
          selfie: snap,
          selfiePose: p.snapPose,
          selfiePitch: SELFIE.pitch.start,
          selfieHand: snap > 0 ? remoteSelfieHand(_phoneHand, p.snapStick, PLAYER_REST_HEIGHT + SELFIE.head) : null,
          greet: greetArm,
          greetHand: null,
          ride: saddled,
          rideCrank: p.rideParts.crank,
          rideSteer: p.rideParts.steer,
          rideKind: p.mount,
          emote: spill && spill.laugh > 0 ? LAUGH : show.code,
          emoteW: spill && spill.laugh > 0 ? spill.laugh : show.w,
          emoteT: spill && spill.laugh > 0 ? spill.laughT : show.t,
        });
        if (greetArm > 0 && greet.kind && greet.kind !== 'selfie') {
          const at = GREET_HAND[greet.kind];
          const m = greetHandMotion(greet.kind, greet.together, greet.t);
          heroPose.greetHand = _greetHand.set(at.x, at.y + m.dy, at.z + m.dz);
        }
        // their phone in the hand (the whole selfie long: here it is not the lens), on the stick, flashing at each shutter press
        const phone = { phone: snap > 1 - PHONE_HIDE ? 1 : 0, stick: p.snapStick ? 1 : 0, shutter: Math.max(0, 1 - p.snapAgo / SHUTTER_FLASH) };
        let rig: { mesh: THREE.Object3D } | null;
        if (figure && figures && isFigure(style)) {
          const dress: FigureDress = { look: specOf(style, figure, true, p.card.wear), style, shirt: p.card.colour, wear: p.card.wear, hat, ...phone };
          // the stride, the lean and the turn from the ground they cover on this screen; near this player, they look back
          const afoot = !p.sit && p.rideOn < 0.5 && p.sleighSeat < 0;
          const [tx, tz] = [livePlayer.x - p.x, livePlayer.z - p.z];
          const near = Math.hypot(tx, tz);
          const to = Math.atan2(tx, tz) - p.yaw;
          _look.yaw = Math.atan2(Math.sin(to), Math.cos(to));
          _look.pitch = -Math.atan2(livePlayer.y - PLAYER_REST_HEIGHT - p.y, Math.max(0.6, near));
          _move.speed = afoot ? p.speed : 0;
          _move.yaw = p.yaw;
          _move.moving = afoot && p.speed > 0.3;
          _move.look = near > 0.3 && near < LOOKS_BACK.near && Math.abs(_look.yaw) < LOOKS_BACK.wide && p.speed < 6 ? _look : null;
          rig = figures.draw(p.id, _dummy.position, p.yaw, heroPose, dress, away, true, _move, delta);
        } else {
          // the department colour on the shirt, a look preset of their own: never twelve copies of one student
          rig = heroes.draw(p.id, _dummy.position, p.yaw, heroPose, { shirt: p.card.colour, tint: 1, id: true, hat, wear: p.card.wear, look: heroLookOf(p.id), ...(own ? { own } : {}), ...phone }, away);
        }
        if (rig) {
          rigged++;
          rig.mesh.userData.liveId = p.id;
          bodies.setMatrixAt(slot, HIDDEN); // drawn as the hero: the instance folds away, the blob shadow stays
        }
      }
      _dummy.position.y = p.y + 0.025;
      _dummy.updateMatrix();
      blobs.setMatrixAt(slot, _dummy.matrix);
      slot++;
    }
    heroes?.end();
    figures?.end();
    bodies.count = slot;
    blobs.count = slot;
    bodies.instanceMatrix.needsUpdate = true;
    blobs.instanceMatrix.needsUpdate = true;

    const plate = plateRef.current;
    if (plate && highlighted) {
      const live = livePositionsRef.current[highlighted.index];
      if (live) plate.position.set(live.x, highlighted.npc.homeAnchor[1] + 1.85, live.z);
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId !== 'number') return;
    if (slots[e.instanceId] < 0) return onTapLive(liveIds[e.instanceId]);
    const npc = MOCK_NPC_ROSTER[slots[e.instanceId]];
    if (npc) onSelectNpc(npc);
  };
  const handleRigClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const id = e.object.userData.liveId;
    if (typeof id === 'string') onTapLive(id);
  };
  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId !== 'number' || slots[e.instanceId] < 0 || e.pointerType === 'touch') return; // a finger never hovers, and would leave the plate behind
    setHoveredIdx(slots[e.instanceId]);
    document.body.style.cursor = 'pointer';
  };
  const handlePointerOut = () => {
    setHoveredIdx(null);
    document.body.style.cursor = 'auto';
  };

  // A name plate for the student under the pointer
  const highlighted = useMemo(() => {
    if (hoveredIdx === null || selectedNpcId !== null || MOCK_NPC_ROSTER[hoveredIdx].id === talkNpcId) return null;
    return { npc: MOCK_NPC_ROSTER[hoveredIdx], index: hoveredIdx };
  }, [hoveredIdx, talkNpcId, selectedNpcId]);

  const compact = isTouchDevice || (typeof window !== 'undefined' && window.innerWidth < 640);

  return (
    <group>
      <primitive object={bodies} onClick={handleClick} onPointerOver={handlePointerOver} onPointerOut={handlePointerOut} />
      <primitive object={blobs} />
      {heroes && <primitive object={heroes.group} onClick={handleRigClick} />}
      {figures && <primitive object={figures.group} onClick={handleRigClick} />}

      {CALLER && challenger === 'invite' && greeted && (
        <group position={[CALLER.homeAnchor[0], CALLER.homeAnchor[1] + 2.0, CALLER.homeAnchor[2]]}>
          <Html center zIndexRange={[8, 0]}>
            <button type="button" data-ui-control="true" onClick={() => onSelectNpc(CALLER)} className="call-bubble pointer-events-auto">
              {copy.penFight.invite}
            </button>
          </Html>
        </group>
      )}

      {highlighted && (
        <group ref={plateRef} position={[highlighted.npc.homeAnchor[0], highlighted.npc.homeAnchor[1] + 1.85, highlighted.npc.homeAnchor[2]]}>
          <Html center distanceFactor={compact ? undefined : 11} zIndexRange={[10, 0]}>
            <button
              type="button"
              data-ui-control="true"
              onClick={() => onSelectNpc(highlighted.npc)}
              className="name-plate pointer-events-auto"
            >
              <span className="name-plate-dot" style={{ backgroundColor: highlighted.npc.look.shirt }} />
              <span className="font-semibold">{highlighted.npc.name.split(' ')[0]}</span>
              <span className="opacity-65">{highlighted.npc.dept}</span>
            </button>
          </Html>
        </group>
      )}
    </group>
  );
};

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
