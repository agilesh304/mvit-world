import React, { useEffect, useRef, useState } from 'react';
import type * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { PLAYER_REST_HEIGHT } from '../characters/AvatarKit';
import { livePlayer } from '../controller/livePlayer';
import { useStore } from '../activities/store';
import { useCopy } from '../copy/VibeContext';
import type { CampusNPC } from '../npcs/mockRoster';
import { crowd, setMyPose } from './campusNet';
import { isMuted, mutedCards } from '../chat/chatClient';
import { BELL, BUMP, GIFT_ACT, HOP_ACT, LAST_ACT, NY_CHEER_ACT, NY_CHEERS, NY_CRACKER_ACT, NY_LANTERN_ACT, NY_WISHES, PHRASE, PHRASES, QUICK_LINES, SAY_SECONDS, SNAP_FLASH, packPose, type LivePerson, type SnapState } from './crowd';
import { nyYear } from '../../seasons/newYear/schedule';
import { nyLocal } from '../../seasons/newYear/bridge';
import { pillionLive } from './pillion';
import { sleighLive } from '../../seasons/christmas/sleighRide';
import { SELFIE, SELFIE_POSES, selfieOn, selfiePose, selfieReach, selfieRig } from '../selfie/selfie';
import { dropGreeting, greetMove, liveBody, liveSeat, playerAct, playerSay, santaHat } from './flair';
import { GREET, greetOf, meetSpot, type GreetShow } from './greet';
import { greetingNear, myGreeting } from './greetHere';
import type { Copy } from '../copy/dictionary';
import { bikeLive } from '../world/bicycle';
import { sfx } from '../audio/sfx';

/** Close enough to wave at: about 4 m (1 unit = 1.2 m) */
export const WAVE_REACH = 3.4;
const TAG_REACH = 26;
const MOST_TAGS = 6;

export interface WaveTarget {
  kind: 'live' | 'npc';
  id: string;
  name: string;
}

/** Selfie Mode as the others see it: the phone up, the pose and the stick, and every shutter press (selfieRig.shots) */
const mySnap: SnapState = { pose: 0, stick: false, shots: 0 };
function snapNow(): SnapState | null {
  if (!selfieOn.get()) return null;
  mySnap.pose = Math.max(0, SELFIE_POSES.indexOf(selfiePose.get()));
  mySnap.stick = selfieReach.get() === 'stick';
  mySnap.shots = selfieRig.shots;
  return mySnap;
}

/** An act (crowd.ts) in the reader's own voice: a line, a phrase, a greeting's offer or yes, a bell */
export function actLine(t: Copy['person'], act: number): string {
  if (act < QUICK_LINES) return t.lines[act] ?? '';
  if (act === BUMP) return '🤜🤛';
  if (act < PHRASE + PHRASES) return t.phrases[act - PHRASE] ?? '';
  if (act === BELL) return t.bell;
  if (act === HOP_ACT) return t.hop;
  if (act === GIFT_ACT) return t.gift;
  if (act >= NY_LANTERN_ACT && act < NY_LANTERN_ACT + NY_WISHES) return t.ny.wishes[act - NY_LANTERN_ACT] ?? '';
  if (act === NY_CRACKER_ACT.chakkar) return t.ny.chakkar;
  if (act === NY_CRACKER_ACT.pot) return t.ny.pot;
  if (act === NY_CRACKER_ACT.rocket) return t.ny.rocket;
  if (act >= NY_CHEER_ACT && act < NY_CHEER_ACT + NY_CHEERS) return t.ny.cheers[act - NY_CHEER_ACT]?.(nyYear(Date.now())) ?? '';
  const g = act <= LAST_ACT ? greetOf(act) : null;
  return g ? (g.yes ? t.greet[g.kind].yes : t.greet[g.kind].offer) : '';
}

/** What somebody just said, over their head, in the reader's own voice */
const SayBubble: React.FC<{ act: number }> = ({ act }) => {
  const t = useCopy().person;
  return <span className="say-bubble">{actLine(t, act)}</span>;
};

const _mine: GreetShow = { kind: null, amount: 0, together: false, t: 0, partner: null };
/**
 * The player's own part in a move together (greet.ts), for Player to follow: whoever met the offer steps in to the right spot, whoever made
 * it turns to them. Two offers that crossed both turned into yeses: each turns to the other where they stand
 */
function steerGreeting(): void {
  if (greetMove.left) {
    greetMove.left = false;
    dropGreeting();
  }
  const g = myGreeting(_mine);
  greetMove.on = false;
  if (!g.together || !g.kind) return;
  const yes = greetOf(playerAct.act)?.yes === true;
  const partner = (g.partner as LivePerson | null) ?? (g.kind === 'selfie' ? null : greetingNear(g.kind));
  if (!partner) return;
  if (g.kind === 'selfie') {
    // the host's phone comes up on its own screen; the guest steps in beside them, turned to their lens
    if (!yes) return;
    const spot = meetSpot('selfie', livePlayer, partner, SELFIE.side);
    Object.assign(greetMove, { on: true, walk: true, x: spot.x, z: spot.z, yaw: spot.yaw });
    return;
  }
  if (yes && g.partner) {
    const spot = meetSpot(g.kind, livePlayer, partner, 0);
    Object.assign(greetMove, { on: true, walk: true, x: spot.x, z: spot.z, yaw: spot.yaw });
  } else Object.assign(greetMove, { on: g.t < GREET.together[g.kind], walk: false, yaw: Math.atan2(partner.x - livePlayer.x, partner.z - livePlayer.z) });
}

/** Another player's cycle bell carries this far */
const BELL_HEARD = 24;

interface LiveLayerProps {
  liveNpcPositionsRef: React.MutableRefObject<Array<{ npc: CampusNPC; x: number; z: number }>>;
  onNear: (target: WaveTarget | null) => void;
}

/**
 * The live students' clock and name tags. Their bodies are drawn by CampusNPCs, in the students' own instanced mesh, so they add no draw
 * call. Mount it before CampusNPCs: it moves them first
 */
export const LiveLayer: React.FC<LiveLayerProps> = ({ liveNpcPositionsRef, onNear }) => {
  const [tags, setTags] = useState<LivePerson[]>([]);
  const groups = useRef(new Map<string, THREE.Group>());
  const mine = useStore(playerSay);
  useStore(mutedCards); // a mute hides their bubbles at once
  const own = useRef<THREE.Group>(null);
  const s = useRef({ clock: 0, key: '', near: '' });
  useEffect(() => () => onNear(null), [onNear]);

  useFrame((_, delta) => {
    // this screen's own bike while riding: a passenger on its back seat is seated on it as it is drawn (presence/pillion.ts)
    crowd.step(delta, bikeLive.on ? bikeLive.pose : null);
    // a cycle's bell rung near you (crowd.act has just put it in): heard, a little softer than your own
    for (const p of crowd.people.values())
      if (p.said === BELL && p.placed && p.saidAgo <= Math.min(delta, 0.1) + 1e-4 && Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z) < BELL_HEARD) sfx.cycleBell(true);
    steerGreeting();
    setMyPose(packPose(livePlayer.x, livePlayer.y - PLAYER_REST_HEIGHT, livePlayer.z, liveBody.yaw, santaHat.get(), liveBody.sit > 0.5, snapNow(), liveSeat, bikeLive.on, pillionLive.on, sleighLive.on ? sleighLive.seat : -1, nyLocal.sparkler));
    for (const [id, g] of groups.current) {
      const p = crowd.people.get(id);
      if (p) g.position.set(p.x, p.y + 1.85, p.z);
    }
    own.current?.position.set(livePlayer.x, livePlayer.y - PLAYER_REST_HEIGHT + 1.75, livePlayer.z);
    s.current.clock += delta;
    if (s.current.clock < 0.2) return;
    s.current.clock = 0;
    const away = (p: { x: number; z: number }) => Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z);
    const around = [...crowd.people.values()].filter((p) => p.placed && away(p) < TAG_REACH).sort((a, b) => away(a) - away(b)).slice(0, MOST_TAGS);
    const key = around.map((p) => `${p.id}${p.card.name}${p.card.dept}${p.saidAgo < SAY_SECONDS ? p.said : ''}${p.snapOn ? 's' : ''}${p.snapAgo < SNAP_FLASH ? `f${p.snapShots}` : ''}`).sort().join();
    if (key !== s.current.key) {
      s.current.key = key;
      setTags(around);
    }
    // another player first, then a student of the campus
    let near: WaveTarget | null = around[0] && away(around[0]) < WAVE_REACH ? { kind: 'live', id: around[0].id, name: around[0].card.name } : null;
    if (!near) {
      let best = WAVE_REACH;
      for (const n of liveNpcPositionsRef.current) {
        const d = away(n);
        if (d < best) {
          best = d;
          near = { kind: 'npc', id: n.npc.id, name: n.npc.name.split(' ')[0] };
        }
      }
    }
    const nearKey = near ? near.id + near.name : '';
    if (nearKey !== s.current.near) {
      s.current.near = nearKey;
      onNear(near);
    }
    // first of the frame (priority -1, after a remount too): the crowd is eased before Player seats a passenger on a rider's carrier
  }, -1);

  return (
    <>
      {tags.map((p) => (
        <group
          key={p.id}
          ref={(g) => {
            if (g) groups.current.set(p.id, g);
            else groups.current.delete(p.id);
          }}
        >
          <Html center zIndexRange={[8, 0]} pointerEvents="none">
            <span className={`name-plate relative${isMuted(p.card) ? ' is-muted' : ''}`}>
              {p.saidAgo < SAY_SECONDS && !isMuted(p.card) && <SayBubble act={p.said} />}
              {p.snapOn && <span key={p.snapAgo < SNAP_FLASH ? `flash${p.snapShots}` : 'up'} className={`name-plate-snap${p.snapAgo < SNAP_FLASH ? ' is-flash' : ''}`} aria-hidden>📸</span>}
              <span className="name-plate-dot" style={{ backgroundColor: p.card.colour }} />
              <span className="font-semibold">{p.card.name}</span>
              <span className="opacity-65">· {p.card.dept}</span>
            </span>
          </Html>
        </group>
      ))}
      {mine && (
        <group ref={own}>
          <Html zIndexRange={[9, 0]} pointerEvents="none">
            <SayBubble act={mine.act} />
          </Html>
        </group>
      )}
    </>
  );
};
