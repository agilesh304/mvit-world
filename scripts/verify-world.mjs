/**
 * Headless geometry & layout checks: `npm run verify`. No browser, no WebGL.
 * Bundles scripts/verify-world.checks.tsx with stubs for React hooks, R3F, drei and bvhecctrl, so the REAL
 * CampusWorld tree (geometry, instance matrices, colliders, shader patches) is built and measured in Node.
 *
 * The checks run in up to three processes at once (`npm run verify -- 1` for one). Every process builds the campus, then
 * takes its share of the top-level `{ ... }` blocks of the checks file; what stands outside a block runs in the first one.
 * The shares are fixed (a `{ // ~19s` mark on a dear block balances them), every block must have been run exactly once
 * by the end, and the output is put back in the order of the file. `-- --times` lists what takes long.
 */
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism, tmpdir } from 'node:os';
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
  bvhecctrl: `export const StaticCollider = 'collider';`,
};

const checksFile = path.join(here, 'verify-world.checks.tsx');
const parts = Math.max(1, Math.min(4, Number(process.argv.find((a) => /^\d$/.test(a))) || Math.min(3, availableParallelism() - 1)));
/** What every part needs is left alone: the flood fill all the walking checks read */
const SHARED = /^\{ \/\/ every part$/;
const BLOCK = /^\{(?: \/\/ ~(\d+)s)?$/;
let blocks = 0;
const times = process.argv.includes('--times');

/** Marks each top-level block with the part that runs it, dearest first to the part with the least to do */
function share(source) {
  const lines = source.replaceAll('\r\n', '\n').split('\n');
  const starts = lines.flatMap((line, i) => {
    const m = SHARED.test(line) ? null : BLOCK.exec(line);
    if (!m) return [];
    const end = lines.indexOf('}', i);
    return [{ i, cost: m[1] ? Number(m[1]) : 0.2 + (end - i) / 900 }];
  });
  const load = Array.from({ length: parts }, (_, k) => (k === 0 ? 17 : 0)); // the first part also runs what stands outside the blocks
  for (const b of [...starts].sort((p, q) => q.cost - p.cost || p.i - q.i)) {
    b.part = load.indexOf(Math.min(...load));
    load[b.part] += b.cost;
  }
  for (const b of starts) lines[b.i] = `if (__mine(${b.part}, ${b.i + 1})) ${lines[b.i]}`;
  blocks = starts.length;
  return lines.map((l) => (/^(check|pending\.push|\w+Checks)\(/.test(l) ? `if (__first) ${l}` : /^for \(.*\/\/ first\b/.test(l) ? `if (__first) ${l}` : l)).join('\n');
}

const result = await build({
  entryPoints: [checksFile],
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
        b.onLoad({ filter: /verify-world\.checks\.tsx$/ }, () => ({ contents: share(readFileSync(checksFile, 'utf8')), loader: 'tsx' }));
      },
    },
  ],
});

const RAN = 'BLOCKS-RUN ';
const dir = mkdtempSync(path.join(tmpdir(), 'mvit-verify-'));
const bundle = path.join(dir, 'checks.cjs');
writeFileSync(bundle, `const __part = Number(process.argv[2]), __first = __part === 0; let __ran = 0;
let __last = [0, performance.now()];
const __mine = (k, line) => {
  if (${times} && performance.now() - __last[1] > 700) console.log('TIME  line ' + __last[0] + ' to ' + line + ': ' + ((performance.now() - __last[1]) / 1000).toFixed(1) + ' s in part ' + __part);
  __last = [line, performance.now()];
  return k === __part && ++__ran > 0;
};
process.on('exit', () => console.log('${RAN}' + __ran));
require = require('node:module').createRequire(${JSON.stringify(fileURLToPath(import.meta.url))});
${result.outputFiles[0].text}`);

const runs = await Promise.all(Array.from({ length: parts }, (_, k) => new Promise((done) => {
  const child = spawn(process.execPath, [bundle, String(k)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.setEncoding('utf8').on('data', (d) => { out += d; });
  child.stderr.setEncoding('utf8').on('data', (d) => { err += d; });
  child.on('close', (code) => done({ code, out, err }));
})));
rmSync(dir, { recursive: true, force: true });

// Back in the order of the file: section by section, the parts one after the other
const sections = new Map();
let ran = 0;
let failed = 0;
let crashed = false;
for (const [k, { code, out, err }] of runs.entries()) {
  if (err.trim()) console.error(err.trim());
  let finished = false;
  let section = '';
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith('== ')) section = line;
    else if (line.startsWith(RAN)) ran += Number(line.slice(RAN.length));
    else if (line === 'ALL CHECKS PASSED' || / CHECK\(S\) FAILED$/.test(line)) finished = true;
    else if (line) sections.set(section, [...(sections.get(section) ?? []), line]);
    if (line.startsWith('FAIL  ')) failed++;
    if (line === section && !sections.has(section)) sections.set(section, []);
  }
  if (!finished || (code !== 0 && !out.includes('FAIL  '))) {
    crashed = true;
    console.error(`part ${k + 1} of ${parts} stopped before its end (exit code ${code})`);
  }
}
let passed = 0;
for (const [title, lines] of sections) {
  if (title && lines.length) console.log(`\n${title}`);
  for (const line of lines) {
    if (line.startsWith('PASS  ')) passed++;
    console.log(line);
  }
}
if (ran !== blocks) console.log(`\nFAIL  every block of the checks ran exactly once  (${ran} of ${blocks})`);
const bad = failed + (ran !== blocks ? 1 : 0) + (crashed ? 1 : 0);
console.log(`\n${bad ? `${bad} CHECK(S) FAILED` : 'ALL CHECKS PASSED'}  (${passed} checks, ${blocks} blocks in ${parts} part${parts > 1 ? 's' : ''})`);
if (bad) process.exitCode = 1;
