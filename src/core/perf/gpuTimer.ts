import type * as THREE from 'three';

/**
 * GPU time of the frame's render call, with the shadow pass apart, by `EXT_disjoint_timer_query_webgl2` where the browser exposes it
 * (desktop Chrome and Edge mostly; many phones do not, then `available` is false). TIME_ELAPSED queries cannot nest, so a render call is
 * cut into back-to-back queries: the scene before the shadow pass, the shadow pass, the scene after it. Results arrive a few frames late.
 * For the frame meter (`?fps=1`) only.
 */
export interface GpuTimer {
  available: boolean;
  /** around the renderer's render call */
  beginFrame(): void;
  endFrame(): void;
  /** collect finished queries; call once a frame */
  poll(): void;
  /** mean GPU ms per frame of the scene (outside the shadow pass) over the last 2 s, 0 before any result */
  sceneMs(): number;
  /** GPU ms of the last shadow pass that drew the map, and when (performance.now), 0 before any */
  lastShadow: { ms: number; at: number };
  dispose(): void;
}

type Kind = 'scene' | 'shadow';
interface Query {
  q: WebGLQuery;
  kind: Kind;
  frame: number;
  at: number;
}

export function createGpuTimer(renderer: THREE.WebGLRenderer): GpuTimer {
  const ctx = renderer.getContext() as WebGL2RenderingContext;
  const webgl2 = typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext;
  const ext = webgl2 ? ctx.getExtension('EXT_disjoint_timer_query_webgl2') : null;
  const off: GpuTimer = {
    available: false,
    beginFrame: () => {},
    endFrame: () => {},
    poll: () => {},
    sceneMs: () => 0,
    lastShadow: { ms: 0, at: 0 },
    dispose: () => {},
  };
  if (!ext) return off;

  let frame = 0;
  let open: Query | null = null;
  const pending: Query[] = [];
  /** frame -> scene ms, for frames whose queries came back */
  const scene: Array<{ frame: number; at: number; ms: number }> = [];
  const begin = (kind: Kind) => {
    const q = ctx.createQuery();
    if (!q) return;
    ctx.beginQuery(ext.TIME_ELAPSED_EXT, q);
    open = { q, kind, frame, at: performance.now() };
  };
  const end = () => {
    if (!open) return;
    ctx.endQuery(ext.TIME_ELAPSED_EXT);
    pending.push(open);
    open = null;
  };

  // the shadow pass runs inside the render call: close the scene's query round it
  const shadowMap = renderer.shadowMap as unknown as { render: (...args: unknown[]) => void };
  const ownShadow = Object.prototype.hasOwnProperty.call(shadowMap, 'render');
  const shadowRender = shadowMap.render;
  shadowMap.render = function (...args: unknown[]) {
    const inFrame = open !== null;
    end();
    begin('shadow');
    shadowRender.apply(shadowMap, args);
    end();
    if (inFrame) begin('scene');
  };

  const timer: GpuTimer = {
    available: true,
    beginFrame() {
      frame++;
      begin('scene');
    },
    endFrame: end,
    poll() {
      const disjoint = ctx.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
      for (let i = 0; i < pending.length; ) {
        const p = pending[i];
        if (!ctx.getQueryParameter(p.q, ctx.QUERY_RESULT_AVAILABLE)) {
          i++;
          continue;
        }
        if (!disjoint) {
          const ms = (ctx.getQueryParameter(p.q, ctx.QUERY_RESULT) as number) / 1e6;
          if (p.kind === 'shadow') {
            if (ms > 0.05) timer.lastShadow = { ms, at: p.at }; // a pass that drew nothing (the map is cached) costs nothing
          } else {
            const last = scene[scene.length - 1];
            if (last && last.frame === p.frame) last.ms += ms;
            else scene.push({ frame: p.frame, at: p.at, ms });
          }
        }
        ctx.deleteQuery(p.q);
        pending.splice(i, 1);
      }
      const now = performance.now();
      while (scene.length && now - scene[0].at > 2000) scene.shift();
    },
    sceneMs() {
      if (!scene.length) return 0;
      let sum = 0;
      for (const s of scene) sum += s.ms;
      return sum / scene.length;
    },
    lastShadow: { ms: 0, at: 0 },
    dispose() {
      end();
      if (ownShadow) shadowMap.render = shadowRender;
      else delete (shadowMap as { render?: unknown }).render;
      for (const p of pending) ctx.deleteQuery(p.q);
      pending.length = 0;
    },
  };
  return timer;
}
