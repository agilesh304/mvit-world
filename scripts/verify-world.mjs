/**
 * Headless geometry & layout checks: `npm run verify`. No browser, no WebGL.
 * Bundles scripts/verify-world.checks.tsx with stubs for React hooks, R3F, drei and bvhecctrl, so the REAL
 * CampusWorld tree (geometry, instance matrices, colliders, shader patches) is built and measured in Node.
 */
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

const stubs = {
  react: `
    export const effects = [];
    // every hook call counted, so a check can see a component call the same hooks off campus and on (React error #310 otherwise)
    export const hookCount = { n: 0 };
    export const useMemo = (f) => (hookCount.n++, f());
    export const useCallback = (f) => (hookCount.n++, f);
    export const useRef = (v) => (hookCount.n++, { current: v });
    export const useState = (v) => (hookCount.n++, [typeof v === 'function' ? v() : v, () => {}]);
    // effects are never run by the stub; the last ones are kept so a check can play a component's open and close (the chat sheet)
    export const effectLog = [];
    export const useEffect = (f) => { hookCount.n++; effectLog.push(f); if (effectLog.length > 400) effectLog.splice(0, 200); };
    export const useSyncExternalStore = (_subscribe, get) => (hookCount.n++, get());
    export const useLayoutEffect = (f) => { hookCount.n++; effects.push(f); };
    export const memo = (c) => c;
    export const Fragment = 'fragment';
    export const Suspense = 'suspense';
    export const createContext = (value) => ({ value });
    export const useContext = (c) => (hookCount.n++, c.value);
    export const lazy = (load) => Object.assign(() => null, { load });
    export class Component {
      constructor(props) { this.props = props; this.state = {}; }
      setState(s) { this.state = { ...this.state, ...(typeof s === 'function' ? s(this.state, this.props) : s) }; }
    }
    export const Children = { toArray: (c) => [c].flat(Infinity).filter((x) => x != null && typeof x !== 'boolean') };
    export default { useMemo, useCallback, useRef, useState, useEffect, useLayoutEffect, memo, Fragment, Suspense, createContext, useContext, useSyncExternalStore, lazy, Component, Children };`,
  'react/jsx-runtime': `
    export const Fragment = 'fragment';
    export const jsx = (type, props, key) => ({ type, props, key });
    export const jsxs = jsx;`,
  '@react-three/fiber': `export const useFrame = () => {}; export const useThree = () => ({});`,
  '@react-three/drei': `
    export const Html = () => null, useTexture = () => ({});`,
  '@react-three/postprocessing': `
    export const EffectComposer = () => null, N8AO = () => null, Bloom = () => null, Vignette = () => null, ToneMapping = () => null;`,
  postprocessing: `export const ToneMappingMode = {};`,
  bvhecctrl: `export const StaticCollider = 'collider'; export const useEcctrlStore = { getState: () => ({ colliderMeshesArray: [] }) };`,
};

const result = await build({
  entryPoints: [path.join(here, 'verify-world.checks.tsx')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  write: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'stubs',
      setup(b) {
        b.onResolve({ filter: /.*/ }, (a) => (a.path in stubs ? { path: a.path, namespace: 'stub' } : undefined));
        b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
      },
    },
  ],
});

new Function('require', 'module', 'exports', result.outputFiles[0].text)(
  createRequire(import.meta.url),
  { exports: {} },
  {}
);
