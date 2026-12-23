import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { SEATED_LIFT, createAvatarMesh, createBlobMesh, setAvatarCarry, setAvatarLean, setAvatarLook, setAvatarSit, setAvatarStride, setAvatarWave } from '../characters/avatarMesh';
import { BIKE } from '../world/bicycle';
import { PLAYER_REST_HEIGHT, playerLook } from '../characters/AvatarKit';
import { HERO_REMOTES, HeroCrowd, remoteSelfieHand, type HeroDress } from '../characters/heroCrowd';
import { crowdLook } from '../avatar/crowdLook';
import { packLook, sameLook, type AvatarLookSpec } from '../avatar/spec';
import type { MotionInput } from '../avatar/gait';
import { livePlayer } from '../controller/livePlayer';
import { SELFIE, outOfPicture } from '../selfie/selfie';
import { heroEnabled, type HeroPose } from '../characters/heroRig';
import { useCopy } from '../copy/VibeContext';
import { crowd } from '../presence/campusNet';
import { MAX_CROWD, type LivePerson } from '../presence/crowd';
import { npcWaveNow, waveAmount } from '../presence/flair';
import { emoteKind } from '../presence/emotes';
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
const _greet: GreetShow = { kind: null, amount: 0, together: false, t: 0, partner: null };
/** What each live student looks like: what their page says, or a look of their own from their id while it says nothing (an older page) */
const looks = new Map<string, { sent: AvatarLookSpec | null; style: string; look: AvatarLookSpec }>();
function lookOf(p: LivePerson): AvatarLookSpec {
  let known = looks.get(p.id);
  if (!known || known.style !== p.card.style || !sameLook(known.sent, p.look)) {
    if (looks.size > 200) looks.clear();
    known = { sent: p.look, style: p.card.style, look: p.look ?? crowdLook(p.id, p.card.style) };
    looks.set(p.id, known);
  }
  return known.look;
}
/** They look back at this player from this near, when they are not turned away */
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

  // Live students are drawn as the articulated avatar in their own look, the nearest HERO_REMOTES of them in the picture: one draw call
  // each. The rest, and everyone with `?hero=0` here, stay in the instanced mesh, in the same colours
  const heroes = useMemo(() => (heroEnabled() ? new HeroCrowd(HERO_REMOTES) : null), []);
  useEffect(() => () => heroes?.dispose(), [heroes]);
  const heroPose = useMemo<HeroPose>(() => ({ phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0, idle: 0, steady: false }), []);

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
    const nearest = [...crowd.people.values()].filter((p) => p.placed).sort((a, b) => Math.hypot(a.x - camera.position.x, a.z - camera.position.z) - Math.hypot(b.x - camera.position.x, b.z - camera.position.z));
    for (const p of nearest) {
      if (slot >= slots.length) continue;
      _ball.center.set(p.x, p.y + 0.9, p.z);
      const away = camera.position.distanceTo(_ball.center);
      if (away > LIVE_REACH || !_frustum.intersectsSphere(_ball)) continue;
      const look = lookOf(p);
      const key = `${p.id}|${p.card.colour}|${p.card.style}|${p.hat}|${packLook(look)}`;
      if (slots[slot] !== -1 || dress[slot] !== key) {
        slots[slot] = -1;
        dress[slot] = key;
        liveIds[slot] = p.id;
        setAvatarLook(bodies, slot, playerLook(p.card.colour, p.card.style, look.id === 1, p.hat, look), p.id.length + p.id.charCodeAt(0));
      }
      // on a cycle (world/bicycle.ts) the old body sits up on the saddle as on a bench; the hero's own pose lifts it (heroRig.ts `ride`)
      // a quick reaction (presence/emotes.ts), as on their own screen
      const show = p.emoteShow;
      const old = show.w > 0 ? oldEmote(show.code, show.t, show.w, _oldEmote) : null;
      _dummy.position.set(p.x, p.y + (BIKE.saddle[1] + SEATED_LIFT) * p.rideOn + (old ? old.hop : 0), p.z);
      _dummy.rotation.set(0, p.yaw, 0);
      _dummy.updateMatrix();
      bodies.setMatrixAt(slot, _dummy.matrix);
      _dummy.position.y = p.y;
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
      setAvatarSit(bodies, slot, Math.max(p.sit ? 1 : 0, 0.85 * p.rideOn));
      if (heroes && p.card.skin === 0) {
        Object.assign(heroPose, {
          sit: p.sit ? 1 : 0,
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
          ride: p.rideOn,
          rideCrank: p.rideParts.crank,
          rideSteer: p.rideParts.steer,
          emote: show.code,
          emoteW: show.w,
          emoteT: show.t,
        });
        if (greetArm > 0 && greet.kind && greet.kind !== 'selfie') {
          const at = GREET_HAND[greet.kind];
          const m = greetHandMotion(greet.kind, greet.together, greet.t);
          heroPose.greetHand = _greetHand.set(at.x, at.y + m.dy, at.z + m.dz);
        }
        // their own look, in their own shirt; their phone in the hand (the whole selfie long: here it is not the lens), on the stick, flashing
        // at each shutter press
        const dress: HeroDress = { look, style: p.card.style, shirt: p.card.colour, hat: p.hat, wear: p.card.wear, phone: snap > 1 - PHONE_HIDE ? 1 : 0, stick: p.snapStick ? 1 : 0, shutter: Math.max(0, 1 - p.snapAgo / SHUTTER_FLASH) };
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
        const rig = heroes.draw(p.id, _dummy.position, p.yaw, heroPose, dress, away, true, _move, delta);
        if (rig) {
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
      {heroes && (
        <primitive
          object={heroes.group}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            const id = e.object.userData.liveId;
            if (typeof id === 'string') onTapLive(id);
          }}
        />
      )}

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
