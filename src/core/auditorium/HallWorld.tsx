import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { ActivitySceneProps } from '../activities/types';
import { useStore } from '../activities/store';
import { cameraShot } from '../controller/cameraShot';
import { sfx } from '../audio/sfx';
import { createHallScene } from './hallScene';
import { HALL_ORIGIN, hallShot, inHall, toHallWorld, type V3 } from './hallLayout';
import { ACTS, hits, letter, newRun, passed, press, stepRun, type ActId, type HypeRun } from './hypeRules';
import { HALL_IDLE, hallActs, hallClock, hallHud, hallPulse, hallReady, hallView, type HallHud, type HallOptions } from './hallState';

/** Behind everything while the hall is up: its own dusk, never the page's pale sky */
const INDOOR_CLEAR = new THREE.Color('#1a1420');
/** Frames drawn from inside the walls before the curtain may open */
const READY_FRAMES = 3;
/** `?hype=bot`: a perfect performer plays (shots and demos) */
const HYPE_BOT = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('hype') === 'bot';

const _local = new THREE.Vector3();
const _origin = new THREE.Vector3(...HALL_ORIGIN);
const _m = new THREE.Matrix4();
const _tint = new THREE.Color();

/** What the session keeps across a Canvas remount (Android tab resume): the run, and whether an act passed this visit */
interface HallMemory {
  options?: Partial<HallOptions>;
  run?: HypeRun | null;
  passed?: boolean;
  runs?: number;
}

const hudOf = (run: HypeRun, phase: HallHud['phase'], mem: HallMemory): HallHud => ({
  phase,
  act: run.act,
  score: run.score,
  combo: run.combo,
  hype: run.hype,
  hits: hits(run),
  cues: run.cues.length,
  letter: phase === 'card' ? letter(run) : null,
  won: phase === 'card' && passed(run),
  passed: mem.passed === true,
  run: mem.runs ?? 0,
});

/**
 * The MVIT Auditorium, mounted inside the Canvas while its session runs (React.lazy in hall.tsx): the classroom's pattern. The campus
 * sleeps with nothing kept (`hibernate: 'indoor'`) and the player waits at the veranda's doors (`immersive`): this borrows the camera, from
 * the back of the hall, a seat or the stage. It also runs the Hype Stage: the clock, the judging, the crowd and the lights; the overlay
 * draws the lane and takes the presses (`hallActs.press`)
 */
export default function HallWorld({ session, paused }: ActivitySceneProps) {
  const mem = session.memory as HallMemory;
  const { highDetail = true, day = '2026-01-01' } = mem.options ?? {};
  const scene = useMemo(() => createHallScene({ highDetail }), [highDetail]);
  const size = useThree((s) => s.size);
  const three = useThree((s) => s.scene);
  const view = useStore(hallView);
  const frames = useRef(0);
  /** the lights' and the crowd's excitement: jumps on a hit, decays every frame */
  const pulse = useRef(0);
  const cheer = useRef(0);
  const calm = useRef(true);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    const was = three.background;
    three.background = INDOOR_CLEAR;
    return () => void (three.background = was);
  }, [three]);

  useEffect(
    () => () => {
      hallReady.set(false);
      frames.current = 0;
      cameraShot.cutOut = true;
      cameraShot.current = null;
      hallHud.set(HALL_IDLE);
      hallClock.running = false;
      scene.dispose();
    },
    [scene]
  );

  // the run's actions, for the overlay
  useEffect(() => {
    const begin = (act: ActId) => {
      const run = newRun(act, day);
      mem.run = run;
      mem.runs = (mem.runs ?? 0) + 1;
      hallClock.t = 0;
      hallClock.stamp = performance.now();
      hallClock.running = true;
      sfx.unlock();
      sfx.drum();
      hallView.set('stage');
      hallHud.set(hudOf(run, 'play', mem));
      _tint.set(ACTS[act].tint);
      scene.beams.color.copy(_tint);
    };
    hallActs.pick = begin;
    hallActs.encore = () => {
      const act = mem.run?.act;
      if (act) begin(act);
    };
    hallActs.press = () => {
      const run = mem.run;
      if (!run || run.done || hallHud.get().phase !== 'play') return;
      // timed between frames: the clock as the last frame left it, plus the time since
      const at = Math.min(run.t + 0.1, hallClock.t + (performance.now() - hallClock.stamp) / 1000);
      const r = press(run, at);
      const n = hallPulse.get().n + 1;
      if (r) {
        hallPulse.set({ n, grade: r.grade, big: r.big });
        pulse.current = Math.min(1, pulse.current + (r.grade === 'perfect' ? 0.7 : 0.45) + (r.big ? 0.3 : 0));
        if (r.big || run.combo % 8 === 0) {
          cheer.current = 1;
          sfx.highFive();
        } else sfx.tick();
      } else {
        hallPulse.set({ n, grade: 'stray', big: false });
        sfx.whiff();
      }
      hallHud.set(hudOf(run, 'play', mem));
    };
    hallActs.view = (v) => {
      sfx.unlock();
      sfx.tagged();
      if (hallHud.get().phase !== 'play') hallView.set(v);
    };
    // a run left in memory by a remount (Android tab resume) is put back as it stood
    const run = mem.run;
    if (run) hallHud.set(hudOf(run, run.done ? 'card' : 'play', mem));
    return () => {
      hallActs.pick = () => {};
      hallActs.encore = () => {};
      hallActs.press = () => {};
      hallActs.view = () => {};
    };
  }, [day, mem, scene]);

  // the camera for this view and screen. Until the curtain may open every shot is a cut
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const shot = hallShot(view, aspect);
    const behind = !hallReady.get();
    const position = new THREE.Vector3(...toHallWorld(shot.position.toArray() as V3));
    cameraShot.current = { position, quaternion: shot.quaternion.clone(), fov: shot.fov, showsPlayer: false, cut: behind, snap: behind };
  }, [view, size.width, size.height]);

  useFrame(({ camera, clock }, delta) => {
    const local = _local.copy(camera.position).sub(_origin);
    if (!hallReady.get()) {
      frames.current = inHall([local.x, local.y, local.z], 0.05) ? frames.current + 1 : 0;
      if (frames.current >= READY_FRAMES) hallReady.set(true);
    }
    const dt = Math.min(0.1, delta);

    // the Hype Stage's clock: only while a window does not cover the hall
    const run = mem.run;
    if (run && !run.done && hallHud.get().phase === 'play' && !pausedRef.current) {
      if (HYPE_BOT) {
        const next = run.cues.findIndex((c, i) => run.judged[i] === null && c.t <= run.t + dt);
        if (next >= 0) {
          hallClock.t = run.cues[next].t;
          hallClock.stamp = performance.now();
          hallActs.press();
        }
      }
      const missed = stepRun(run, dt);
      hallClock.t = run.t;
      hallClock.stamp = performance.now();
      if (missed.length) {
        hallPulse.set({ n: hallPulse.get().n + 1, grade: 'miss', big: false });
        hallHud.set(hudOf(run, 'play', mem));
      }
      if (run.done) {
        const won = passed(run);
        if (won) mem.passed = true;
        hallClock.running = false;
        sfx.result(won);
        if (won) cheer.current = 1.4;
        hallHud.set(hudOf(run, 'card', mem));
      }
    } else hallClock.stamp = performance.now();

    // the lights: a slow breath at rest, a flash on every hit
    pulse.current = Math.max(0, pulse.current - dt * 2.2);
    const playing = hallHud.get().phase === 'play';
    const breath = 0.5 + 0.5 * Math.sin(clock.elapsedTime * (playing ? 4.2 : 1.1));
    scene.beams.opacity = (playing ? 0.07 : 0.045) + breath * 0.025 + pulse.current * 0.22;

    // the crowd: still, until they cheer; a hop each in their own time, then back in their seats
    cheer.current = Math.max(0, cheer.current - dt * 0.9);
    if (cheer.current > 0 || !calm.current) {
      const k = Math.min(1, cheer.current);
      const t = clock.elapsedTime;
      scene.seats.forEach((s, i) => {
        const hop = Math.max(0, Math.sin(t * 11 + s.phase)) * 0.16 * k;
        scene.crowd.setMatrixAt(i, _m.makeTranslation(s.x, hop, s.z));
      });
      scene.crowd.instanceMatrix.needsUpdate = true;
      calm.current = k === 0;
    }
  });

  return <primitive object={scene.group} />;
}
