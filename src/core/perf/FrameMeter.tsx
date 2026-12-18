import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createGpuTimer, type GpuTimer } from './gpuTimer';
import { shadowStats } from '../scene/shadowCasters';

/** `?fps=1`: the frame meter, for measuring on a phone before and after a change. Off otherwise, costs nothing */
const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
export const FRAME_METER = params.get('fps') === '1';
/** `&adapt=0`: AdaptiveResolution off, so a measurement keeps one resolution */
export const ADAPT_OFF = FRAME_METER && params.get('adapt') === '0';

/**
 * `&cut=foliage,shade,...`: leave a kind of thing out of the camera's view (not out of the shadow pass), to see what it costs on this
 * device. The meter's first line then says what is cut
 */
const CUTS: Record<string, (name: string) => boolean> = {
  foliage: (n) => /^(trees-|palms-|shrubs)/.test(n),
  buildings: (n) => n.startsWith('chunk-') && n !== 'chunk-ground',
  ground: (n) => n === 'chunk-ground',
  shade: (n) => n === 'contact-shade',
  pools: (n) => n === 'lamp-pools',
  sky: (n) => n === 'sky',
  water: (n) => n === 'pond',
  rails: (n) => n === 'railings',
};
const CUT = FRAME_METER ? (params.get('cut') ?? '').split(',').filter((c) => c in CUTS) : [];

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
  /** the shadow map was redrawn in this frame */
  redraw: boolean;
}
/** A frame this much slower than the 2 s median, and over SPIKE_MS, is a spike (a stutter, not a freeze) */
const SPIKE_OVER = 1.6;
const SPIKE_MS = 25;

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
      spike: '',
      redraws: shadowStats.redraws,
      shown: 0,
      frame: 0,
      gpu: null as GpuTimer | null,
    }),
    []
  );
  const el = useMemo(() => {
    const d = document.createElement('div');
    d.id = 'frame-meter'; // the shots harness prints its text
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
    const gpu = createGpuTimer(gl);
    st.gpu = gpu;
    gl.render = function (scene, camera) {
      const a = performance.now();
      st.renderAt = a;
      gpu.beginFrame();
      original.call(gl, scene, camera);
      gpu.endFrame();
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
      gpu.dispose();
      st.gpu = null;
      if (own) gl.render = original;
      else delete (gl as { render?: unknown }).render;
      observer?.disconnect();
      el.remove();
    };
  }, [gl, el, st]);

  // first of every callback: the previous frame closes here, this one opens
  useFrame(({ scene }) => {
    const now = performance.now();
    st.gpu?.poll();
    if (CUT.length && st.frame++ % 30 === 0) {
      scene.traverse((o) => {
        if (CUT.some((c) => CUTS[c](o.name))) o.layers.disable(0);
      });
    }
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
      const redraw = shadowStats.redraws !== st.redraws;
      st.redraws = shadowStats.redraws;
      st.frames.push({ at: now, gap, js, render: st.renderMs, compiled, redraw });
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

    const gaps = st.frames.map((f) => f.gap).sort((a, b) => a - b);
    const median = gaps[gaps.length >> 1];
    let spikes = 0;
    let onRedraw = 0;
    for (const f of st.frames) {
      if (f.gap < SPIKE_MS || f.gap < median * SPIKE_OVER) continue;
      spikes++;
      if (f.redraw) onRedraw++;
      const other = Math.max(0, f.gap - f.js - f.render);
      st.spike = `spike ${f.gap.toFixed(0)}ms: js ${f.js.toFixed(1)} render ${f.render.toFixed(1)} other ${other.toFixed(0)}${f.redraw ? ' (shadow redraw)' : ''}`;
    }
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
    const g = st.gpu;
    const gpuLine = !g?.available
      ? 'gpu n/a on this browser'
      : `gpu ${g.sceneMs().toFixed(1)} ms/frame  shadow redraw ${g.lastShadow.ms ? `${g.lastShadow.ms.toFixed(1)}ms ${((now - g.lastShadow.at) / 1000).toFixed(0)}s ago` : '-'}`;
    el.textContent =
      `${oneSecond} fps  worst ${worst.toFixed(0)}ms (2s)${CUT.length ? `  cut ${CUT.join(',')}` : ''}${ADAPT_OFF ? '  adapt off' : ''}\n` +
      `js ${(js / n).toFixed(1)}  render ${(render / n).toFixed(1)} ms/frame\n` +
      `${gpuLine}\n` +
      `dpr ${gl.getPixelRatio().toFixed(2)} ${size}  calls ${gl.info.render.calls}\n` +
      `programs ${st.programs}  long tasks ${st.longTasks.length}${long ? ` (max ${long.toFixed(0)}ms)` : ''}` +
      `\nspikes ${spikes} in 2s${spikes ? ` (${onRedraw} on shadow redraws)` : ''}` +
      (st.spike ? `\n${st.spike}` : '') +
      (st.hitch ? `\n${st.hitch}` : '');
  }, -1e6);

  return null;
};
