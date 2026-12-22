/**
 * The installed app's update check (core/pwa/updateCheck.ts, ui/UpdatePill.tsx), played by `npm run verify`: a newer build seen from a
 * fresh `/`, the 2-minute throttle, silence offline, the once-only reload on the title screen (the sessionStorage guard), never a reload in
 * campus, a game, a duel or a window, and the pill's place. No service worker anywhere.
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { UPDATE, createUpdateCheck, entryOf, runningEntry, updateAction, updateDemoAllowed } from '../src/core/pwa/updateCheck';
import { PILL_SPOTS, pickSpot, type PillSpot } from '../src/ui/UpdatePill';
import { COPY } from '../src/core/copy/dictionary';

type Check = (name: string, ok: boolean, detail?: string) => void;

const page = (entry: string) =>
  `<!doctype html><html><head><script type="application/ld+json">{"url":"/assets/index-NOTME.js"}</script>` +
  `<script type="module" crossorigin src="${entry}"></script><script>window.x=1</script></head><body></body></html>`;

export async function updateChecks(check: Check): Promise<void> {
  // ---- 1. A newer build: the entry bundle of a fresh `/` against the running one; offline and odd answers say nothing
  {
    const faults: string[] = [];
    const running = '/assets/index-OLD111.js';
    if (entryOf(page('/assets/index-NEW222.js')) !== '/assets/index-NEW222.js') faults.push('entryOf');
    if (entryOf('<html>no scripts</html>') !== null || entryOf('{"error":1}') !== null) faults.push('entryOf on an odd answer');
    const doc = { querySelectorAll: () => [{ getAttribute: () => '/assets/index-OLD111.js' }] } as unknown as Document;
    const dev = { querySelectorAll: () => [{ getAttribute: () => '/src/main.tsx' }] } as unknown as Document;
    if (runningEntry(doc) !== running || runningEntry(dev) !== null) faults.push('runningEntry');
    // the real build's page
    const built = path.resolve('dist/index.html');
    if (existsSync(built)) {
      const html = readFileSync(built, 'utf8');
      const asset = entryOf(html);
      if (!asset || !existsSync(path.resolve('dist' + asset))) faults.push(`the built page's entry ${asset}`);
    }
    let t = 0;
    let answer: () => Promise<string> = async () => page(running);
    const c = createUpdateCheck({ running, now: () => t, fetchPage: () => answer() });
    await c.poke();
    if (c.found.get() !== null) faults.push('the same build was taken for a new one');
    for (const bad of [() => Promise.reject(new Error('offline')), async () => 'garbage', async () => page('/assets/index-.js')]) {
      t += UPDATE.gapMs;
      answer = bad;
      await c.poke();
      if (c.found.get() !== null) faults.push('an offline or odd answer showed something');
    }
    t += UPDATE.gapMs;
    answer = async () => page('/assets/index-NEW222.js');
    await c.poke();
    if (c.found.get() !== '/assets/index-NEW222.js') faults.push('a newer build missed');
    // with no entry of its own (vite dev) it never asks
    let asked = 0;
    const off = createUpdateCheck({ running: null, now: () => 1e9, fetchPage: async () => (asked++, page('/assets/index-X.js')) });
    await off.poke();
    if (asked) faults.push('vite dev asked');
    check('Update check: a fresh `/` (no-store) whose entry bundle differs from the running one is a newer build; the same build, offline, an error or an odd page say nothing; the built page\'s entry exists; off in vite dev',
      faults.length === 0, faults.join('; ') || 'old → new seen, 3 bad answers silent');
  }
  // ---- 2. The throttle: at most one look every 2 minutes however fast the app is switched; the 10-minute look while in view
  {
    const faults: string[] = [];
    let t = 0;
    let asked = 0;
    let release: () => void = () => {};
    const c = createUpdateCheck({ running: '/assets/index-A.js', now: () => t, fetchPage: () => (asked++, new Promise<string>((r) => (release = () => r(page('/assets/index-A.js'))))) });
    // twenty switches in a minute, the first still in flight: one ask
    const first = c.poke();
    for (let i = 0; i < 20; i++) {
      t += 3000;
      void c.poke();
    }
    release();
    await first;
    if (asked !== 1) faults.push(`${asked} asks in a minute`);
    t = UPDATE.gapMs + 1;
    const again = c.poke();
    release();
    await again;
    if (asked !== 2) faults.push('no ask after 2 minutes');
    if (UPDATE.gapMs !== 120000 || UPDATE.everyMs !== 600000) faults.push('the gaps');
    const src = readFileSync('src/core/pwa/updateCheck.ts', 'utf8');
    for (const want of ["addEventListener('visibilitychange', look)", "addEventListener('pageshow', look)", 'setInterval(look, UPDATE.everyMs)', "document.visibilityState === 'visible'", "cache: 'no-store'"])
      if (!src.includes(want)) faults.push(`missing ${want}`);
    check('Update check throttle: twenty app switches in a minute ask once, the next ask 2 minutes on; looks on visibilitychange, pageshow and every 10 minutes, only while in view, never from a cache',
      faults.length === 0, faults.join('; ') || '1 ask for 21 switches');
  }
  // ---- 3. The reload: only on the title screen, not while typing, once per build (the guard); never in campus, a game, a duel or a window
  {
    const faults: string[] = [];
    const e = '/assets/index-NEW.js';
    const cases: Array<[boolean, boolean, string | null, string]> = [
      [true, false, null, 'reload'],
      [true, false, e, 'pill'], // the reload already went: an edge copy still serves the old page, no loop
      [true, false, '/assets/index-OLDER.js', 'reload'], // a newer build again: one more reload
      [true, true, null, 'pill'], // typing a name
      [false, false, null, 'pill'], // campus, a game, a duel, a window
    ];
    for (const [onTitle, typing, guard, want] of cases) if (updateAction(e, { onTitle, typing }, guard) !== want) faults.push(`${onTitle}/${typing}/${guard} not ${want}`);
    const src = readFileSync('src/core/pwa/updateCheck.ts', 'utf8');
    const act = src.slice(src.indexOf('const act = () => {'), src.indexOf('const look = () => {'));
    if (!(act.indexOf('sessionStorage.setItem(UPDATE.guardKey, entry)') >= 0 && act.indexOf('sessionStorage.setItem') < act.indexOf('location.reload()')) || !/catch \{\s*return;/.test(act)) faults.push('the guard is not written before the reload, or a reload without storage');
    if ((src.match(/location\.reload\(\)/g) ?? []).length !== 1) faults.push('another reload in the check');
    const app = readFileSync('src/App.tsx', 'utf8');
    if (!app.includes('const titleOn = spawnModalOpen && !hasArrived;') || !app.includes('updateOnTitle.current = titleOn && !session;')) faults.push('the title screen is not "before Enter Campus, no scene"');
    if (!app.includes('startUpdateCheck(() => ({ onTitle: updateOnTitle.current, typing: typingNow() }), updateFound)')) faults.push('App does not ask at the moment of the find');
    if (/location\.reload\(\)/.test(app.slice(app.indexOf('const updateOnTitle'), app.indexOf('const titlePalette')))) faults.push('App reloads by itself');
    const pill = readFileSync('src/ui/UpdatePill.tsx', 'utf8');
    if ((pill.match(/location\.reload\(\)/g) ?? []).length !== 1 || !pill.includes('onClick={() => location.reload()}')) faults.push('the pill reloads other than by a tap');
    // no service worker anywhere
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]));
    const files = walk('src').filter((f) => /\.(ts|tsx)$/.test(f));
    if (files.some((f) => /serviceWorker|registerSW/.test(readFileSync(f, 'utf8')))) faults.push('a service worker');
    if (['public/sw.js', 'public/service-worker.js'].some((f) => existsSync(f))) faults.push('a service worker file');
    check('Update reload: once, on the title screen only (before Enter Campus, no scene, not while typing), the build written to sessionStorage first so an old copy can never loop (then the pill); never a reload in campus, a game, a duel or a window, the pill reloads only on a tap; no service worker',
      faults.length === 0, faults.join('; ') || `${cases.length} cases`);
  }
  // ---- 4. The pill's place: under the strip's line where it covers nothing tapped; strings in both voices; no backdrop-filter
  {
    const faults: string[] = [];
    // a phone on its side, 844 x 390: the pill 253 x 32 at each spot
    const W = 844;
    const H = 390;
    const at = (spot: PillSpot) => {
      const w = 253;
      const h = 32;
      const x = spot === 'tl' ? 12 : spot === 'tr' ? W - 12 - w : (W - w) / 2;
      const y = spot === 'mc' ? H * 0.4 : spot === 'bc' ? H - 12 - h : 60;
      return { left: x, top: y, right: x + w, bottom: y + h };
    };
    const duelTop = { left: 332, top: 60, right: 511, bottom: 109 };
    const campusChip = { left: 8, top: 64, right: 112, bottom: 92 };
    const minimap = { left: 716, top: 47, right: 835, bottom: 128 };
    const kit = { left: 212, top: 298, right: 632, bottom: 378 };
    if (pickSpot(at, []) !== 'tc') faults.push('not top centre when free');
    if (pickSpot(at, [duelTop, kit]) !== 'tl') faults.push('over the duel bar');
    if (pickSpot(at, [duelTop, campusChip, minimap]) !== 'mc') faults.push('campus with a toast');
    const all = PILL_SPOTS.map((s) => at(s));
    const least = pickSpot(at, [...all.slice(0, 4), { ...all[4], right: all[4].left + 10 }]);
    if (least !== 'bc') faults.push(`least covered ${least}`);
    const css = readFileSync('src/index.css', 'utf8');
    const block = css.slice(css.indexOf('.update-pill {'), css.indexOf('@keyframes update-pill-in'));
    if (!/top: var\(--strip-clear\)/.test(block) || !/position: fixed/.test(block)) faults.push('not under the strip');
    for (const s of ['tl', 'tr', 'mc', 'bc']) if (!block.includes(`.update-pill[data-spot='${s}']`)) faults.push(`spot ${s}`);
    if (/backdrop-filter/.test(block)) faults.push('backdrop-filter');
    const pill = readFileSync('src/ui/UpdatePill.tsx', 'utf8');
    for (const k of ['.hud-strip', '.dduel-top', '.dduel-kit', '.dodge-pad', '.toast-in', 'button', 'new MutationObserver(soon)', 'setInterval(place, 1500)']) if (!pill.includes(k)) faults.push(`does not keep clear of ${k}`);
    for (const v of ['general', 'local'] as const) {
      const u = COPY[v].update;
      if (!u?.found || !u.tap || !u.later) faults.push(`${v} strings`);
    }
    if (COPY.general.update.found === COPY.local.update.found) faults.push('one voice');
    check('Update pill: "Update available · Tap to reload" with ×, under the strip\'s line (--strip-clear) at the first spot that covers nothing tapped or the HUD (top centre, left, right, the middle, the foot), re-placed the frame something mounts and every 1.5 s; strings in both voices; no backdrop-filter (headless Edge: 0 overlaps in campus, the duel both ways, the bench, the lobby; 844x390, 800x360, 932x430, 390x844)',
      faults.length === 0, faults.join('; ') || 'tc free, tl in a duel, mc in campus with a toast');
  }
  {
    // `?update=1` is for pictures: Preview and local only, never the live site
    const app = readFileSync('src/App.tsx', 'utf8');
    const gated = /searchParams\.get\('update'\) === '1' && updateDemoAllowed\(window\.location\.hostname\)/.test(app);
    const hosts = !updateDemoAllowed('mvit-world.pages.dev') && updateDemoAllowed('preview.mvit-world.pages.dev') && updateDemoAllowed('fix-pwa.mvit-world.pages.dev') && updateDemoAllowed('localhost') && updateDemoAllowed('127.0.0.1');
    check('Update pill demo: `?update=1` shows the pill on Preview and local hosts only, never on the live site', gated && hosts, gated ? (hosts ? 'off on mvit-world.pages.dev' : 'the host rule is wrong') : 'App does not gate ?update=1');
  }
}
