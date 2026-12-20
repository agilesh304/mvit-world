/**
 * R3F's clock, on THREE.Timer.
 *
 * @react-three/fiber 9.x builds its store with `clock: new THREE.Clock()`, and three r183+ logs "Clock: This module has been deprecated"
 * for every Canvas. The app has no Clock of its own: this swaps that one line in fiber's dist for an object with Clock's exact fields and
 * methods (`autoStart`, `startTime`, `oldTime`, `elapsedTime`, `running`, `start`, `stop`, `getElapsedTime`, `getDelta`), so every
 * `state.clock` read and fiber's own `frameloop="never"` writes behave as before, but its time comes from `timer.update()` once per
 * `getDelta()` (fiber calls that once a frame). The Timer is not connected to the document, so a hidden tab's delta is what Clock's was.
 *
 * Used by vite.config.ts (the build, and the dev server's pre-bundle) and checked by `npm run verify` against fiber's installed dist.
 */

/** The class, as plain JS evaluated where fiber's module has `THREE` in scope. */
export const TIMER_CLOCK = `(class TimerClock {
  constructor(autoStart = true) {
    this.autoStart = autoStart; this.startTime = 0; this.oldTime = 0; this.elapsedTime = 0; this.running = false;
    this.timer = new THREE.Timer();
  }
  start() {
    this.timer.reset();
    this.startTime = performance.now(); this.oldTime = this.startTime; this.elapsedTime = 0; this.running = true;
  }
  stop() { this.getElapsedTime(); this.running = false; this.autoStart = false; }
  getElapsedTime() { this.getDelta(); return this.elapsedTime; }
  getDelta() {
    if (this.autoStart && !this.running) { this.start(); return 0; }
    if (!this.running) return 0;
    const diff = this.timer.update().getDelta();
    this.oldTime += diff * 1000; this.elapsedTime += diff;
    return diff;
  }
})`;

const CLOCK = /\bnew THREE\.Clock\(\)/g;

/** Which files of fiber's dist to look at (the ESM build Vite bundles; the CJS ones are never loaded by the app). */
export const isFiberDist = (id) => /[\\/]@react-three[\\/]fiber[\\/]dist[\\/][^\\/]+\.esm\.js$/.test(id.split('?')[0]);

/** fiber's code with its Clock swapped, or null when there is none in this file. */
export function swapFiberClock(code) {
  if (!code.includes('THREE.Clock')) return null;
  const out = code.replace(CLOCK, `new ${TIMER_CLOCK}()`);
  if (out.includes('THREE.Clock')) throw new Error('timerClock: @react-three/fiber builds THREE.Clock in a way this swap does not know; update scripts/timerClock.mjs');
  return out;
}

/** The Vite plugin: the build's transform, plus an esbuild plugin for the dev server's dependency pre-bundle. */
export function timerClock() {
  return {
    name: 'r3f-timer-clock',
    enforce: 'pre',
    transform(code, id) {
      if (!isFiberDist(id)) return null;
      const out = swapFiberClock(code);
      return out === null ? null : { code: out, map: null };
    },
    config() {
      return {
        optimizeDeps: {
          esbuildOptions: {
            plugins: [{
              name: 'r3f-timer-clock',
              setup(build) {
                build.onLoad({ filter: /[\\/]@react-three[\\/]fiber[\\/]dist[\\/][^\\/]+\.esm\.js$/ }, async (args) => {
                  const { readFile } = await import('node:fs/promises');
                  const code = await readFile(args.path, 'utf8');
                  const out = swapFiberClock(code);
                  return out === null ? undefined : { contents: out, loader: 'js' };
                });
              },
            }],
          },
        },
      };
    },
  };
}
