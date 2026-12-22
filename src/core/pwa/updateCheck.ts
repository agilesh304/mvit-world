/**
 * Keeps an installed home-screen app (and any long-open tab) on the newest build, with no service worker.
 *
 * Every file is served `max-age=0, must-revalidate`, so a fresh launch is always current; an installed app goes stale because the phone
 * resumes the old page from memory. So, when the page comes back into view (`visibilitychange`, `pageshow`) and every `UPDATE.everyMs`
 * while it is in view, it asks for `/` with `cache: 'no-store'` and compares that page's entry bundle (`/assets/index-<hash>.js`) with the
 * one it is running. At most once every `UPDATE.gapMs`, however fast the player switches apps; a failed or odd answer is ignored silently.
 *
 * What happens on a newer build is the app's choice (`updateAction`): on the title screen, before Enter Campus and not while typing, one
 * clean reload; anywhere else, never a reload, only the pill (ui/UpdatePill.tsx). The reload is guarded in sessionStorage
 * (`UPDATE.guardKey` holds the build it reloaded for): a reload that still serves the old page (an edge or proxy copy) never loops, the pill
 * takes over. Pure but for the defaults (verify plays it with a fake clock, fetch and storage).
 */
import { createStore, type Store } from '../activities/store';

export const UPDATE = {
  /** at most one look this often (2 min): rapid app switching asks once */
  gapMs: 2 * 60 * 1000,
  /** the look while the page stays in view (10 min) */
  everyMs: 10 * 60 * 1000,
  /** a look that takes longer is dropped */
  timeoutMs: 8000,
  guardKey: 'mvit-update-reload',
} as const;

const ENTRY = /\/assets\/index-[A-Za-z0-9_-]+\.js/;

/** `?update=1` (the pill shown for pictures) answers on Preview and local hosts only: never on the live site, where it would show a pill for a
 * build that does not exist and a tap would reload for nothing */
export const updateDemoAllowed = (host: string): boolean => host !== 'mvit-world.pages.dev';

/** The entry bundle a page's HTML loads (the module script Vite writes), or null */
export function entryOf(html: string): string | null {
  for (const tag of html.match(/<script\b[^>]*>/gi) ?? []) {
    if (!/type=["']?module/i.test(tag)) continue;
    const m = tag.match(ENTRY);
    if (m) return m[0];
  }
  return null;
}

/** The entry bundle this page runs (null in `vite dev`, which has none: the check stays off there) */
export function runningEntry(doc: Pick<Document, 'querySelectorAll'> = document): string | null {
  for (const el of Array.from(doc.querySelectorAll('script[type="module"][src]'))) {
    const m = (el.getAttribute('src') ?? '').match(ENTRY);
    if (m) return m[0];
  }
  return null;
}

export type UpdateAction = 'reload' | 'pill';

/**
 * What to do about a newer build: a reload only on the title screen (nothing started, nothing typed) and only once for that build;
 * everywhere else (campus, a game, a duel, a window, the chat) the pill
 */
export function updateAction(found: string, at: { onTitle: boolean; typing: boolean }, guard: string | null): UpdateAction {
  return at.onTitle && !at.typing && guard !== found ? 'reload' : 'pill';
}

export interface UpdateDeps {
  running: string | null;
  now: () => number;
  /** the fresh `/`, or throws */
  fetchPage: () => Promise<string>;
}

export interface UpdateCheck {
  /** the newer build found, or null */
  found: Store<string | null>;
  /** a look, if the last one is `UPDATE.gapMs` old; resolves to whether one was made */
  poke(): Promise<boolean>;
}

export function createUpdateCheck(deps: UpdateDeps, found: Store<string | null> = createStore<string | null>(null)): UpdateCheck {
  let last = -Infinity;
  let busy = false;
  return {
    found,
    async poke() {
      if (!deps.running || busy || found.get()) return false;
      const t = deps.now();
      if (t - last < UPDATE.gapMs) return false;
      last = t;
      busy = true;
      try {
        const entry = entryOf(await deps.fetchPage());
        if (entry && entry !== deps.running) found.set(entry);
      } catch {
        // offline or a bad signal: say nothing, look again later
      } finally {
        busy = false;
      }
      return true;
    },
  };
}

/** The fresh home page, never from a cache; gives up after `UPDATE.timeoutMs` */
export async function fetchHome(): Promise<string> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), UPDATE.timeoutMs);
  try {
    const res = await fetch('/', { cache: 'no-store', credentials: 'same-origin', signal: ctl.signal });
    if (!res.ok) throw new Error(String(res.status));
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

const readGuard = (): string | null => {
  try {
    return sessionStorage.getItem(UPDATE.guardKey);
  } catch {
    return null;
  }
};

/**
 * Starts the looks in this page: on coming back into view, on `pageshow` (a page restored from the back-forward cache) and every
 * `UPDATE.everyMs` while in view. `decide` is asked when a newer build is found (and again whenever the app calls the returned `again`, e.g.
 * on leaving a scene); a 'reload' writes the guard first. Returns the check, `again` and a stop.
 */
export function startUpdateCheck(
  at: () => { onTitle: boolean; typing: boolean },
  found?: Store<string | null>
): { check: UpdateCheck; again: () => void; stop: () => void } {
  const check = createUpdateCheck({ running: runningEntry(), now: () => Date.now(), fetchPage: fetchHome }, found);
  const act = () => {
    const entry = check.found.get();
    if (!entry || updateAction(entry, at(), readGuard()) !== 'reload') return;
    try {
      sessionStorage.setItem(UPDATE.guardKey, entry);
    } catch {
      return; // no storage, no guard: never risk a loop, the pill shows
    }
    location.reload();
  };
  const look = () => {
    if (document.visibilityState === 'visible') void check.poke();
  };
  const off = check.found.subscribe(act);
  const timer = window.setInterval(look, UPDATE.everyMs);
  document.addEventListener('visibilitychange', look);
  window.addEventListener('pageshow', look);
  return {
    check,
    again: act,
    stop: () => {
      off();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('pageshow', look);
    },
  };
}

/** Is the player typing (a name on the title screen, the chat): never reload under them */
export const typingNow = (): boolean => {
  const el = document.activeElement;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable);
};
