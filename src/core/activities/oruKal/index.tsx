import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { livePlayer } from '../../controller/livePlayer';
import type { TwoVoices } from '../../data/types';
import type { ActivityPlugin, ActivitySceneProps } from '../types';
import { stoneGame } from './live';
import { HOME, ORU_KAL_ID, PAR, bestKicks, keepBest } from './rules';

/**
 * Oru Kal (General: One Stone Home). Started in person: the first kick off the chalk cross at the avenue's west end starts it
 * (StoneLayer.tsx). No clock and no beacon: the stone is the marker. Ends when the stone rests in the ring at the hostel end, or when it
 * is left lying (COLD_SECONDS) or behind (LEAVE_DISTANCE). Local copy says "kal", never "kallu", which reads as toddy.
 */
export const ORU_KAL_LINES = {
  /** The run card's line: short enough for a phone (the card already shows the kick count against par, "4/8") */
  objective: { general: 'Kick it into the ring', local: 'Ring kulla udhai' } as TwoVoices,
  behind: { general: 'Back to your stone', local: 'Kal kitta po' } as TwoVoices,
  drop: {
    title: { general: 'Off the road', local: 'Road vittu poachu' } as TwoVoices,
    body: { general: 'Back on the concrete, one kick added.', local: 'Thirumba road la vechaachu, oru udhai extra.' } as TwoVoices,
  },
  bump: {
    title: { general: 'Sorry!', local: 'Sorry na!' } as TwoVoices,
    body: { general: 'Right into a pair of feet. Say sorry and carry on.', local: 'Yaaro kaala la poi ninnuduchu. Sorry sollitu continue pannu.' } as TwoVoices,
  },
  won: (kicks: number, dribbles: number, best: boolean, before: number | null): { title: TwoVoices; body: TwoVoices } => {
    const under = kicks < PAR;
    const on = kicks === PAR;
    const runG = dribbles ? ` ${dribbles} kicked on the run.` : '';
    const runL = dribbles ? ` ${dribbles} odite udhaichadhu.` : '';
    const bestG = best ? (before === null ? ' Your first time home.' : ' Your best yet.') : ` Best: ${before}.`;
    const bestL = best ? (before === null ? ' Mudhal thadava veedu serndhaachu.' : ' Idhu dhaan un best.') : ` Best: ${before}.`;
    return {
      title: { general: under ? 'Under par!' : on ? 'Home on par' : 'Home at last', local: under ? 'Par ku keezha!' : on ? 'Correct ah par' : 'Oru vazhiya veedu' },
      body: { general: `${kicks} kicks, par ${PAR}.${runG}${bestG}`, local: `${kicks} udhai, par ${PAR}.${runL}${bestL}` },
    };
  },
  cold: {
    title: { general: 'The stone went cold', local: 'Kal thoongiduchu' } as TwoVoices,
    body: { general: 'You left it lying too long. It is back on the chalk cross for another go.', local: 'Romba neram vittuta. Thirumba chalk cross la irukku, innoru try podu.' } as TwoVoices,
  },
  left: {
    title: { general: 'You left your stone behind', local: 'Kal ah vittutu poita' } as TwoVoices,
    body: { general: 'It is waiting on the chalk cross at the west end of the avenue.', local: 'Avenue west end chalk cross la wait pannudhu.' } as TwoVoices,
  },
};

const PUBLISH_SECONDS = 0.1;
/** Like an errand: a little freshness for every stretch on your feet */
const TIRE = { every: 10, by: 1.5 };
/** A session with no run after this long (a run cleared under it) closes */
const NO_RUN_GRACE = 1.5;

const OruKalScene: React.FC<ActivitySceneProps> = ({ session, paused, say, tire, onFinish }) => {
  const since = useRef(PUBLISH_SECONDS);
  const age = useRef(0);
  const done = useRef(false);
  const tired = useRef(Math.floor((stoneGame.run?.elapsed ?? 0) / TIRE.every)); // a remount (tab resume) does not charge again

  useFrame((_, delta) => {
    if (done.current) return;
    const dt = Math.min(delta, 0.05);
    age.current += dt;
    const run = stoneGame.run;
    if (!run) {
      if (age.current > NO_RUN_GRACE) {
        done.current = true;
        onFinish({ outcome: 'left' });
      }
      return;
    }
    const stretch = Math.floor(run.elapsed / TIRE.every);
    if (stretch > tired.current) {
      tired.current = stretch;
      if (!paused) tire(TIRE.by);
    }
    if (run.phase === 'won') {
      done.current = true;
      const before = bestKicks();
      const best = keepBest(run.kicks);
      const line = ORU_KAL_LINES.won(run.kicks, run.dribbles, best, before);
      say(line.title, line.body);
      onFinish({ outcome: 'won', seconds: Math.round(run.elapsed * 10) / 10 });
      return;
    }
    if (run.phase === 'cold' || run.phase === 'left') {
      done.current = true;
      const line = ORU_KAL_LINES[run.phase];
      say(line.title, line.body);
      onFinish({ outcome: 'left' });
      return;
    }
    since.current += dt;
    if (since.current < PUBLISH_SECONDS) return;
    since.current = 0;
    const { stone } = stoneGame;
    const far = Math.hypot(livePlayer.x - stone.x, livePlayer.z - stone.z) > 8;
    session.status.set({
      objective: far ? ORU_KAL_LINES.behind : ORU_KAL_LINES.objective,
      done: Math.min(run.kicks, PAR),
      total: PAR,
      secondsLeft: null,
      // the map's arrow: the stone when you are away from it, the ring when you are with it
      target: far ? { x: stone.x, z: stone.z } : { x: HOME.x, z: HOME.z },
    });
  });
  return null;
};

export const oruKal: ActivityPlugin = {
  id: ORU_KAL_ID,
  kind: 'errand',
  status: 'open',
  title: { general: 'One Stone Home', local: 'Oru Kal' },
  pitch: {
    general: `The walk back from class with one stone at your feet the whole way. Kick it down the avenue from the chalk cross to the ring at the hostel without losing it. Run up for a long kick, stand still for a tap. Par is ${PAR} kicks.`,
    local: `Class mudinju pogum bodhu kaala la oru kal. Chalk cross la irundhu hostel ring varaikkum avenue la udhaichu kondu po, kal ah vidaama. Odi vandhu udhaicha dhooram pogum, nindhu udhaicha konjam dhaan. Par ${PAR} udhai.`,
  },
  startsAt: {
    general: 'Starts at the west end of the avenue: kick the stone off the chalk cross.',
    local: 'Avenue west end la chalk cross mela kal irukku. Udhaicha start.',
  },
  reward: { coins: 25, paidPerDay: 2 },
  Scene: OruKalScene,
};
