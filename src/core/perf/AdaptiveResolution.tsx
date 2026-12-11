import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/** Frames slower than this for a while lower the resolution one step */
const SLOW_MS = 24;
const FAST_MS = 17.5;
const STEP = 0.1;
const MIN_DPR = 0.7;
const WINDOW_S = 1.5;

interface AdaptiveResolutionProps {
  maxDpr: number;
}

/**
 * Trades resolution for a steady frame rate on weak GPUs. Steps down quickly, and back up at most twice so that a machine on
 * the edge settles instead of oscillating.
 */
export const AdaptiveResolution: React.FC<AdaptiveResolutionProps> = ({ maxDpr }) => {
  const setDpr = useThree((s) => s.setDpr);
  const state = useRef({ time: 0, frames: 0, dpr: 0, ups: 0, warmup: 2 });

  useFrame((_, delta) => {
    const s = state.current;
    if (delta > 0.25) return; // tab switch or shader compile
    if (s.warmup > 0) {
      s.warmup -= delta;
      return;
    }
    s.time += delta;
    s.frames++;
    if (s.time < WINDOW_S) return;
    const ms = (s.time / s.frames) * 1000;
    s.time = 0;
    s.frames = 0;
    const top = Math.min(window.devicePixelRatio || 1, maxDpr);
    const current = s.dpr || top;
    let next = current;
    if (ms > SLOW_MS) next = Math.max(MIN_DPR, current - STEP);
    else if (ms < FAST_MS && current < top && s.ups < 2) {
      next = Math.min(top, current + STEP);
      s.ups++;
    }
    if (next !== current) {
      s.dpr = next;
      setDpr(next);
    }
  });

  return null;
};
