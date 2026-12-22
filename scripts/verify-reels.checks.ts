/**
 * The two Beta promo reels (src/reel/: `?reel=santa`, `?reel=xmas`; scripts/reels/ records and finishes them), played by `npm run verify`:
 * never on the live site and never in the game's own bundle, Santa's way clear of every wall and level enough to ride, lenses out of the
 * walls and steady, the films' lengths, and the Colab notebook valid and built from the scripts beside it.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { BETA_SHOTS, HANDLE, RIDE_SECONDS, reelSeconds, rideAt } from '../src/reel/beta';
import { STAGING, betaReel, reelQuery, type BetaReel } from '../src/reel/flag';

type Check = (name: string, ok: boolean, detail?: string) => void;
const REELS: BetaReel[] = ['santa', 'xmas'];

export function reelChecks(check: Check, collider: THREE.BufferGeometry, thin: THREE.BufferGeometry): void {
  {
    const faults: string[] = [];
    if (betaReel('?reel=santa', 'mvit-world.pages.dev') || betaReel('?reel=xmas', 'MVIT-World.pages.dev')) faults.push('answers on the live site');
    if (betaReel('?reel=santa', 'preview.mvit-world.pages.dev') !== 'santa' || betaReel('?reel=xmas', 'localhost') !== 'xmas') faults.push('silent on Preview');
    if (betaReel('', 'localhost') || betaReel('?reel=other', 'localhost')) faults.push('on without its flag');
    for (const reel of REELS) {
      if (STAGING[reel].map((s) => s.id).join() !== BETA_SHOTS[reel].map((s) => s.id).join()) faults.push(`${reel}: the staging and the shots differ`);
      const q = new URLSearchParams(reelQuery(`?reel=${reel}&shot=1&time=20:30`, reel));
      if (q.get('cine') !== '1' || q.get('solo') !== '1' || q.get('at') !== STAGING[reel][1].at || q.get('time') !== '20:30') faults.push(`${reel}: staging`);
    }
    const app = readFileSync('src/App.tsx', 'utf8');
    const main = readFileSync('src/main.tsx', 'utf8');
    if (!/REEL \? lazy\(\(\) => import\('\.\/reel\/BetaReelLayer'\)\) : null/.test(app)) faults.push('the layer is not a lazy chunk behind the flag');
    if (main.search(/import '\.\/reel\/boot'/) > main.search(/import App from/)) faults.push('boot is not imported first');
    check('the promo reels answer on Preview and local copies only, load as their own chunk, and stage every shot', faults.length === 0, faults.join('; '));
  }

  // trees of their own (clones: a BVH sorts the index it is given)
  const world = new MeshBVH(collider.clone());
  const posts = new MeshBVH(thin.clone());
  const ray = new THREE.Ray();
  /** how far along `ray` the first face is, or Infinity past `far` */
  const hit = (tree: MeshBVH, far: number): number => tree.raycastFirst(ray, THREE.DoubleSide, 0, far)?.distance ?? Infinity;
  const near = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const from = new THREE.Vector3();
  const dir = new THREE.Vector3();
  {
    // his way: the ground under the wheels, and nothing solid within a handlebar's width, from the pegs to his face
    const faults: string[] = [];
    let low = Infinity;
    let high = -Infinity;
    let last = NaN;
    const first = Math.min(...BETA_SHOTS.santa.map((s) => s.ride!));
    const end = Math.max(...BETA_SHOTS.santa.filter((s) => s.id !== 'card').map((s) => s.ride! + s.len + HANDLE));
    for (let u = first; u <= Math.min(RIDE_SECONDS, end); u += 0.06) {
      const p = rideAt(u);
      ray.set(from.set(p.x, 1.6, p.z), dir.set(0, -1, 0));
      const y = 1.6 - hit(world, 4);
      low = Math.min(low, y);
      high = Math.max(high, y);
      if (!(Math.abs(y - (Number.isNaN(last) ? y : last)) < 0.12)) faults.push(`a step of ${(y - last).toFixed(2)} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
      last = y;
      // a circle, not rays: a lamp post slips between two rays
      for (const h of [0.6, 1.1, 1.7])
        for (const tree of [world, posts]) {
          const touch = tree.closestPointToPoint(from.set(p.x, h, p.z), near, 0, 1);
          if (touch && touch.distance < 0.5) faults.push(`something in the way at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
        }
    }
    check("Santa's way from the gate road to the tree is clear and level", faults.length === 0 && high - low < 0.25,
      faults.length ? [...new Set(faults)].slice(0, 6).join('; ') : `${RIDE_SECONDS.toFixed(1)} s, ground ${low.toFixed(2)} to ${high.toFixed(2)}`);
  }
  {
    // the lenses: finite, never within 0.3 of a wall or under the ground, and no jump from one frame to the next
    const faults: string[] = [];
    const around = Array.from({ length: 14 }, (_, i) => new THREE.Vector3().setFromSphericalCoords(1, Math.acos(1 - (2 * (i + 0.5)) / 14), i * 2.39996));
    for (const reel of REELS)
      for (const shot of BETA_SHOTS[reel]) {
        let was = shot.lens(0);
        for (let t = 0; t <= shot.len + HANDLE; t += 0.1) {
          const l = shot.lens(t);
          if (![...l.pos, ...l.look, l.fov].every(Number.isFinite)) faults.push(`${reel} ${shot.id}: not a number`);
          if (Math.hypot(...l.pos.map((v, i) => v - was.pos[i])) > 1.5) faults.push(`${reel} ${shot.id}: jumps at ${t.toFixed(1)}`);
          was = l;
          from.set(...(l.pos as [number, number, number]));
          for (const d of around) {
            ray.set(from, d);
            if (hit(world, 0.3) < 0.3) faults.push(`${reel} ${shot.id}: in a wall at ${t.toFixed(1)} s`);
          }
        }
      }
    const lengths = REELS.map((r) => reelSeconds(r));
    if (lengths[0] < 15 || lengths[0] > 18 || lengths[1] < 12 || lengths[1] > 15) faults.push('lengths out of the brief (15-18 s, 12-15 s)');
    check('the reels keep their lenses out of the walls, their moves smooth and their lengths', faults.length === 0, faults.length ? [...new Set(faults)].slice(0, 6).join('; ') : lengths.map((n) => `${n.toFixed(1)} s`).join(', '));
  }
  {
    // the notebook: valid, no saved outputs, its cells the scripts as they are now, and nothing rendered in the repo
    const faults: string[] = [];
    const lf = (s: string) => s.replace(/\r\n/g, '\n').trimEnd();
    const book = JSON.parse(readFileSync('scripts/reels/mvit_beta_christmas_reels.ipynb', 'utf8')) as { nbformat: number; metadata: { accelerator?: string }; cells: Array<{ cell_type: string; source: string | string[]; outputs?: unknown[] }> };
    const cells = book.cells.map((c) => lf([c.source].flat().join('')));
    if (book.nbformat !== 4 || book.metadata.accelerator !== 'GPU') faults.push('not a GPU notebook');
    if (book.cells.some((c) => c.outputs?.length)) faults.push('it holds outputs');
    for (const name of ['config.py', 'common.py', 'clock.js', 'capture.py', 'vfx.py', 'sound.py', 'titles.py', 'encode.py', 'cycles_snow.py']) {
      const file = name === 'clock.js' ? 'scripts/trailer/clock.js' : `scripts/reels/${name}`;
      if (!cells.includes(`%%writefile /content/reels/${name}\n${lf(readFileSync(file, 'utf8'))}`)) faults.push(`${name} differs: run python scripts/reels/build_notebook.py`);
    }
    check('the Colab notebook is valid, clean and built from scripts/reels as they are', faults.length === 0, faults.join('; '));
  }
}
