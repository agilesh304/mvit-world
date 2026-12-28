import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { PLAYER_REST_HEIGHT } from '../characters/AvatarKit';
import { livePlayer } from '../controller/livePlayer';
import { useStore } from '../activities/store';
import { useCopy } from '../copy/VibeContext';
import type { CampusNPC } from '../npcs/mockRoster';
import { crowd, setMyPose } from './campusNet';
import { isMuted, mutedCards } from '../chat/chatClient';
import { saidByMe, saidOver } from '../chat/roomChat';
import { BELL, BUMP, GIFT_ACT, HOP_ACT, LAST_ACT, ME, NY_CHEER_ACT, NY_CHEERS, NY_CRACKER_ACT, NY_LANTERN_ACT, NY_WISHES, PHRASE, PHRASES, QUICK_LINES, SAY_SECONDS, SNAP_FLASH, packPose, type LivePerson, type SnapState } from './crowd';
import { nyYear } from '../../seasons/newYear/schedule';
import { nyLocal } from '../../seasons/newYear/bridge';
import { pongal, pongalPlace } from '../../seasons/pongal/bridge';
import { pillionLive } from './pillion';
import { sleighLive } from '../../seasons/christmas/sleighRide';
import { SELFIE, SELFIE_POSES, selfieOn, selfiePose, selfieReach, selfieRig } from '../selfie/selfie';
import { dropGreeting, emoteAgo, emoteNow, emoteState, endEmote, greetMove, liveBody, liveSeat, playerAct, playerEmote, playerSay, santaHat } from './flair';
import { EMOTE_KINDS, POINT, emoteKind } from './emotes';
import { inStandoff, pointReply, standoffsHere, steerEmote, type PointReply } from './emoteHere';
import { xmasFun } from '../../seasons/christmas/fun';
import { StandoffCallout } from '../../ui/StandoffCallout';
import { cardRig } from '../selfie/postcard';
import { GREET, greetOf, meetSpot, type GreetShow } from './greet';
import { greetingNear, myGreeting } from './greetHere';
import type { Copy } from '../copy/dictionary';
import { blowHorn } from '../ride/rideSound';
import { bikeLive, ownKind } from '../world/bicycle';
import type { MountId } from '../ride/drive';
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
  // (a standoff's picture is taken from a few steps off, both hands busy pointing: nobody sees a phone)
  if (!selfieOn.get() || cardRig.group) return null;
  mySnap.pose = Math.max(0, SELFIE_POSES.indexOf(selfiePose.get()));
  mySnap.stick = selfieReach.get() === 'stick';
  mySnap.shots = selfieRig.shots;
  return mySnap;
}

/** An act (crowd.ts) in the reader's own voice: a line, a phrase, a greeting's offer or yes, a bell */
export function actLine(t: Copy['person'], act: number, mount: MountId = 'cycle'): string {
  if (act < QUICK_LINES) return t.lines[act] ?? '';
  if (act === BUMP) return '🤜🤛';
  if (act < PHRASE + PHRASES) return t.phrases[act - PHRASE] ?? '';
  if (act === BELL) return mount === 'cycle' ? t.bell : t.honk[mount];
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

/** A quick reaction's bubble is up this long, seconds */
const EMOTE_BUBBLE = 2.8;
/**
 * The bubbles over a head: what somebody just said, and the word that goes with a quick reaction, in the reader's own voice. The words are
 * handed in: drei's Html draws its children in a React root of its own, where the voice chosen in the settings is not known (they came out in
 * the General voice for everybody)
 */
const Bubble: React.FC<{ text: string }> = ({ text }) => <span className="say-bubble">{text}</span>;
const emoteWord = (t: Copy['person'], code: number, santa: boolean): string => (santa && code === POINT ? t.santa.ask : t.emotes[emoteKind(code) ?? EMOTE_KINDS[0]].say);

/** What comes back to a lone point, in Christmas week to "Who's the real Santa?" */
const pointAnswer = (t: Copy['person'], reply: PointReply, santa: boolean): string => {
  if (reply.who === 'dog') return t.santa.dog;
  const said = santa ? t.santa : t.pointed;
  return reply.who === 'sir' ? said.sir : said.students[reply.line % said.students.length];
};

/** Html's own place for a point in the world, but never off the top: up close on a phone on its side the shout would be over the edge */
const _over = new THREE.Vector3();
const onScreen = (el: THREE.Object3D, camera: THREE.Camera, size: { width: number; height: number }): [number, number] => {
  _over.setFromMatrixPosition(el.matrixWorld).project(camera);
  return [((_over.x + 1) * size.width) / 2, Math.max(((1 - _over.y) * size.height) / 2, size.height < 480 ? 56 : 72)];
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
    endEmote();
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

/** Is this one's reaction to be named over their head? In a standoff the callout speaks for them */
const reacts = (p: LivePerson): boolean => p.emote > 0 && p.emoteAgo < EMOTE_BUBBLE && !inStandoff(p.id);

/** Another player's quick reaction carries this far */
const EMOTE_HEARD = 12;
/** Another player's cycle bell carries this far */
const BELL_HEARD = 24;

/** What this one has just said in the campus chat, if nobody else on campus wears the same name and department: a line is never hung on the wrong head */
const roomWords = (p: LivePerson): string => {
  const said = saidOver(p.card);
  if (!said) return '';
  for (const q of crowd.people.values()) if (q !== p && !q.away && q.card.name === p.card.name && q.card.dept === p.card.dept) return '';
  return said;
};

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
  const standing = useStore(standoffsHere);
  const reply = useStore(pointReply);
  const framing = useStore(selfieOn);
  /** Christmas week: the accused are Santas */
  const santa = useStore(xmasFun);
  const t = useCopy().person;
  /** the player's own reaction while its bubble is up: its code and count */
  const [reaction, setReaction] = useState<{ code: number; turn: number } | null>(null);
  /** the player's own last line in the campus chat */
  const [told, setTold] = useState('');
  const s = useRef({ clock: 0, key: '', near: '', emote: '' });
  useEffect(() => () => onNear(null), [onNear]);

  useFrame(({ camera }, delta) => {
    // this screen's own bike while riding: a passenger on its back seat is seated on it as it is drawn (presence/pillion.ts)
    crowd.step(delta, bikeLive.on ? bikeLive.pose : null);
    // a cycle's bell or a scooter's or an auto's horn near you (crowd.act has just put it in): heard, a little softer than your own
    for (const p of crowd.people.values())
      if (p.said === BELL && p.placed && p.saidAgo <= Math.min(delta, 0.1) + 1e-4 && Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z) < BELL_HEARD) blowHorn(p.mount, 0.6);
    // somebody near has just begun a quick reaction: heard softly, and a shout at the Pongal pot boils it over here too
    for (const p of crowd.people.values()) {
      if (!p.emote || !p.placed || p.emoteAgo > Math.min(delta, 0.1) + 1e-4 || isMuted(p.card) || Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z) > EMOTE_HEARD) continue;
      const kind = emoteKind(p.emote);
      if (kind) sfx.emote(kind, 0.45);
      if (kind === 'pongal' && pongalPlace.get() !== 'away') pongal.boil(true);
    }
    steerGreeting();
    steerEmote(liveNpcPositionsRef.current, camera.position);
    // further down the highway than the room carries places (`readPose`, 400 units) they would stand frozen where they left its reach: there they are put out of everyone's sight instead
    const gone = Math.abs(livePlayer.x) > 396 || Math.abs(livePlayer.z) > 396;
    if (gone) setMyPose(packPose(398, 0, 398, 0, false, false));
    else setMyPose(packPose(livePlayer.x, livePlayer.y - PLAYER_REST_HEIGHT, livePlayer.z, liveBody.yaw, santaHat.get(), liveBody.sit > 0.5, snapNow(), liveSeat, bikeLive.on, pillionLive.on, sleighLive.on ? sleighLive.seat : -1, nyLocal.sparkler, emoteState(), ownKind(), bikeLive.me.fall > 0));
    for (const [id, g] of groups.current) {
      const p = crowd.people.get(id);
      if (p) g.position.set(p.x, p.y + 1.85, p.z);
    }
    own.current?.position.set(livePlayer.x, livePlayer.y - PLAYER_REST_HEIGHT + 1.75, livePlayer.z);
    s.current.clock += delta;
    if (s.current.clock < 0.2) return;
    s.current.clock = 0;
    const away = (p: { x: number; z: number }) => Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z);
    // (in a standoff nobody wears a name plate: the callout speaks for them, and the plates would hide the faces)
    const around = [...crowd.people.values()].filter((p) => p.placed && !inStandoff(p.id) && away(p) < TAG_REACH).sort((a, b) => away(a) - away(b)).slice(0, MOST_TAGS);
    // (nor over the player's own head at the Pongal pot: the shout is over the pot already)
    const mineNow = emoteNow() && emoteAgo() < EMOTE_BUBBLE && !inStandoff(ME) && !pointReply.get() && emoteKind(playerEmote.code) !== 'pongal' ? `${playerEmote.code}:${playerEmote.turn}` : '';
    if (mineNow !== s.current.emote) {
      s.current.emote = mineNow;
      setReaction(mineNow ? { code: playerEmote.code, turn: playerEmote.turn } : null);
    }
    setTold(saidByMe());
    const key = around.map((p) => `${roomWords(p)}${p.id}${p.card.name}${p.card.dept}${p.saidAgo < SAY_SECONDS ? p.said : ''}${reacts(p) ? `e${p.emote}${p.emoteTurn}` : ''}${p.snapOn ? 's' : ''}${p.snapAgo < SNAP_FLASH ? `f${p.snapShots}` : ''}`).sort().join();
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
              {isMuted(p.card) ? null : reacts(p) ? <Bubble key={`${p.emote}${p.emoteTurn}`} text={emoteWord(t, p.emote, santa)} /> : p.saidAgo < SAY_SECONDS ? <Bubble text={actLine(t, p.said, p.mount)} /> : roomWords(p) && <Bubble key={roomWords(p)} text={roomWords(p)} />}
              {p.snapOn && <span key={p.snapAgo < SNAP_FLASH ? `flash${p.snapShots}` : 'up'} className={`name-plate-snap${p.snapAgo < SNAP_FLASH ? ' is-flash' : ''}`} aria-hidden>📸</span>}
              <span className="name-plate-dot" style={{ backgroundColor: p.card.colour }} />
              <span className="font-semibold">{p.card.name}</span>
              <span className="opacity-65">· {p.card.dept}</span>
            </span>
          </Html>
        </group>
      ))}
      {(mine || reaction || told) && !framing && (
        <group ref={own}>
          <Html zIndexRange={[9, 0]} pointerEvents="none">
            {reaction ? <Bubble key={reaction.turn} text={emoteWord(t, reaction.code, santa)} /> : mine ? <Bubble text={actLine(t, mine.act, ownKind())} /> : <Bubble key={told} text={told} />}
          </Html>
        </group>
      )}
      {/* a lone point's answer, over PT Sir or over whichever student it is at */}
      {reply && !framing && (
        <group position={[reply.x, reply.y + (reply.who === 'dog' ? 1 : 1.95), reply.z]}>
          <Html zIndexRange={[9, 0]} pointerEvents="none">
            <span className="say-bubble">{pointAnswer(t, reply, santa)}</span>
          </Html>
        </group>
      )}
      {/* the shout over a standoff: one for everybody in it */}
      {!framing &&
        standing.map((g) => (
          <group key={g.key} position={[g.plan.x, g.y + (g.mine ? 2.02 : 2.3), g.plan.z]}>
            <Html center zIndexRange={[10, 9]} pointerEvents="none" calculatePosition={onScreen}>
              <StandoffCallout text={santa ? t.santa.shout : t.standoff.shout} />
            </Html>
          </group>
        ))}
    </>
  );
};
