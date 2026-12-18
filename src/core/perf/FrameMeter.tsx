import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/** `?fps=1`: the frame meter, for measuring on a phone before and after a change. Off otherwise, costs nothing */
export const FRAME_METER = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('fps') === '1';

/** Frames slower than this are logged as a hitch, with what took the time */
const HITCH_MS = 100;
const WINDOW_MS = 2000;

interface Frame {
  at: number;
  /** from this frame's start to the next one's */
  gap: number;
  /** our useFrame callbacks (game logic) before the render */
  js: number;
  /** gl.render on the CPU: the shadow pass and the scene, plus any shader compile or upload done inside it */
  render: number;
  /** programs compiled in this frame */
  compiled: number;
}

/**
 * A small overlay, top left: FPS, the worst frame in the last 2 s, how a frame splits between our JS and the render call, the pixel ratio,
 * draw calls, shader programs, long tasks; and the last hitch (over 100 ms) with its split. Whatever a frame spends outside our JS and the
 * render call (React work from events and timers, garbage collection, the GPU holding the next frame) shows as `other`.
 * Text is written into one DOM node four times a second: no React state, no re-render.
 */
export const FrameMeter: React.FC = () => {
  const gl = useThree((s) => s.gl);
  const st = useMemo(
    () => ({
      frames: [] as Frame[],
      start: 0,
      renderMs: 0,
      renderAt: 0,
      programs: 0,
      lastProgram: '',
      longTasks: [] as Array<{ at: number; ms: number }>,
      hitch: '',
      shown: 0,
    }),
    []
  );
  const el = useMemo(() => {
    const d = document.createElement('div');
    d.style.cssText =
      'position:fixed;left:calc(env(safe-area-inset-left) + 6px);top:calc(env(safe-area-inset-top) + 6px);z-index:9999;pointer-events:none;' +
      'font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;color:#e8f2ff;background:rgba(8,12,24,0.72);padding:4px 7px;border-radius:5px;' +
      'white-space:pre;max-width:70vw;';
    return d;
  }, []);

  useEffect(() => {
    document.body.appendChild(el);
    // time the render call on this renderer only (R3F calls state.gl.render each frame)
    const own = Object.prototype.hasOwnProperty.call(gl, 'render');
    const original = gl.render;
    gl.render = function (scene, camera) {
      const a = performance.now();
      st.renderAt = a;
      original.call(gl, scene, camera);
      st.renderMs += performance.now() - a;
    };
    let observer: PerformanceObserver | null = null;
    try {
      observer = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) st.longTasks.push({ at: e.startTime + e.duration, ms: e.duration });
      });
      observer.observe({ type: 'longtask', buffered: false });
    } catch {
      observer = null; // Safari has no long-task timing
    }
    return () => {
      if (own) gl.render = original;
      else delete (gl as { render?: unknown }).render;
      observer?.disconnect();
      el.remove();
    };
  }, [gl, el, st]);

  // first of every callback: the previous frame closes here, this one opens
  useFrame(() => {
    const now = performance.now();
    if (st.start > 0) {
      const programs = gl.info.programs ?? [];
      const compiled = Math.max(0, programs.length - st.programs);
      if (compiled > 0) {
        const p = programs[programs.length - 1] as { name?: string; cacheKey?: string };
        st.lastProgram = p.name || (p.cacheKey ?? '').slice(0, 24);
      }
      st.programs = programs.length;
      // the frame just measured runs from its start to now: its callbacks up to the render call, the render, and whatever came between
      const gap = now - st.start;
      const js = st.renderAt >= st.start ? st.renderAt - st.start : gap;
      st.frames.push({ at: now, gap, js, render: st.renderMs, compiled });
      if (gap > HITCH_MS) {
        const other = Math.max(0, gap - js - st.renderMs);
        const clock = new Date().toTimeString().slice(0, 8);
        st.hitch = `hitch ${gap.toFixed(0)}ms @${clock}: js ${js.toFixed(0)} render ${st.renderMs.toFixed(0)} other ${other.toFixed(0)}${compiled ? ` +${compiled} prog (${st.lastProgram})` : ''}`;
      }
    }
    st.start = now;
    st.renderMs = 0;

    while (st.frames.length && now - st.frames[0].at > WINDOW_MS) st.frames.shift();
    while (st.longTasks.length && now - st.longTasks[0].at > WINDOW_MS) st.longTasks.shift();
    if (now - st.shown < 250 || st.frames.length < 2) return;
    st.shown = now;

    let worst = 0;
    let js = 0;
    let render = 0;
    let oneSecond = 0;
    for (const f of st.frames) {
      worst = Math.max(worst, f.gap);
      js += f.js;
      render += f.render;
      if (now - f.at <= 1000) oneSecond++;
    }
    const n = st.frames.length;
    const long = st.longTasks.reduce((m, t) => Math.max(m, t.ms), 0);
    const size = `${gl.domElement.width}x${gl.domElement.height}`;
    el.textContent =
      `${oneSecond} fps  worst ${worst.toFixed(0)}ms (2s)\n` +
      `js ${(js / n).toFixed(1)}  render ${(render / n).toFixed(1)} ms/frame\n` +
      `dpr ${gl.getPixelRatio().toFixed(2)} ${size}  calls ${gl.info.render.calls}\n` +
      `programs ${st.programs}  long tasks ${st.longTasks.length}${long ? ` (max ${long.toFixed(0)}ms)` : ''}` +
      (st.hitch ? `\n${st.hitch}` : '');
  }, -1e6);

  return null;
};
