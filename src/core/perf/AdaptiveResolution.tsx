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
  /**
   * Smooth: steps down below 50 fps (20 ms) instead of 41, by 0.075, to 0.85 at the least. Its cap is already dpr 1, so the default
   * trigger (24 ms) never fired on a phone holding 38-46 fps; a gentle floor keeps the picture from going soft
   */
  smooth?: boolean;
  /** Selfie Mode: the resolution holds still (the shutter raises it for one frame and sets it back, which must not count as a slow frame) */
  hold?: boolean;
}
const SMOOTH = { slowMs: 20, step: 0.075, minDpr: 0.85 };

/**
 * Trades resolution for a steady frame rate on weak GPUs. Steps down quickly, and back up at most twice so that a machine on
 * the edge settles instead of oscillating.
 */
export const AdaptiveResolution: React.FC<AdaptiveResolutionProps> = ({ maxDpr, smooth = false, hold = false }) => {
  const slowMs = smooth ? SMOOTH.slowMs : SLOW_MS;
  const step = smooth ? SMOOTH.step : STEP;
  const minDpr = smooth ? SMOOTH.minDpr : MIN_DPR;
  const setDpr = useThree((s) => s.setDpr);
  const state = useRef({ time: 0, frames: 0, dpr: 0, ups: 0, warmup: 2 });

  useFrame((_, delta) => {
    const s = state.current;
    if (delta > 0.25) return; // tab switch or shader compile
    if (hold) {
      // start a fresh window afterwards, with a moment to settle
      s.time = 0;
      s.frames = 0;
      s.warmup = 1;
      return;
    }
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
    if (ms > slowMs) next = Math.max(minDpr, current - step);
    else if (ms < FAST_MS && current < top && s.ups < 2) {
      next = Math.min(top, current + step);
      s.ups++;
    }
    next = Math.round(next * 1000) / 1000; // 1 - 2 x 0.075 lands on 0.85, not a hair above it
    if (next !== current) {
      s.dpr = next;
      setDpr(next);
    }
  });

  return null;
};
