import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useCopy } from '../../core/copy/VibeContext';

type BootApi = { stage(p: number): void; done(): void };
const boot = (): BootApi | undefined => (typeof window === 'undefined' ? undefined : (window as unknown as { __boot?: BootApi }).__boot);
/** The boot screen's line, in the app's voice (index.html paints the screen itself before any script) */
function say(id: string, text: string): void {
  const el = typeof document === 'undefined' ? null : document.getElementById(id);
  if (el) el.textContent = text;
}

/**
 * Inside the Canvas: moves index.html's boot bar through the stages and lifts the screen once the campus has drawn a few real frames
 * (the first ones compile every shader). Tips change every few seconds while it waits
 */
export function BootProbe() {
  const copy = useCopy();
  const frames = useRef(0);
  const finished = useRef(false);
  useEffect(() => {
    boot()?.stage(62);
    say('boot-pct', copy.boot.stages.world);
    const tips = copy.boot.tips;
    let i = Math.floor(Math.random() * tips.length);
    say('boot-tip', tips[i]);
    const id = window.setInterval(() => {
      i = (i + 1) % tips.length;
      say('boot-tip', tips[i]);
    }, 3200);
    return () => window.clearInterval(id);
  }, [copy]);
  useFrame(() => {
    if (finished.current) return;
    frames.current++;
    if (frames.current === 1) {
      boot()?.stage(88);
      say('boot-pct', copy.boot.stages.picture);
    }
    if (frames.current >= 4) {
      finished.current = true;
      boot()?.done();
    }
  });
  return null;
}
