import { createStore } from './activities/store';

/**
 * Full screen on a phone: the browser's bars go away and the game has the whole glass. Browsers allow it only inside a tap or a key press,
 * so call these from a handler (Play, entering Ground League, the rotate prompt, the ⛶ button). Safari on iPhone has no full screen for
 * pages: there nothing happens and nothing breaks. Turning to landscape is a wish (`screen.orientation.lock`), granted only in full screen
 * and only by some browsers.
 *
 * Instagram's and Facebook's own browsers (a link in a bio opens there) never turn and keep their full screen upright: there the ⛶ button
 * asks nothing of the browser (its full screen would hide Instagram's own ⋮ menu, the way out) and shows a one-line helper instead
 * (`screenHelp`, ui/ScreenHelp.tsx): open the page in the phone's own browser, with the link a tap away.
 */
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: (options?: unknown) => Promise<void> | void };
type Lockable = ScreenOrientation & { lock?: (o: string) => Promise<void> };

const doc = () => (typeof document !== 'undefined' ? (document as FsDoc) : null);

export const isFullscreen = (): boolean => {
  const d = doc();
  return !!d && !!(d.fullscreenElement ?? d.webkitFullscreenElement);
};

/** Whether this browser can do it at all (iPhone Safari cannot) */
export const canFullscreen = (): boolean => {
  const el = doc()?.documentElement as FsEl | undefined;
  return !!el && (typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function');
};

/** Inside Instagram's or Facebook's own browser (by its user agent: `Instagram`, `FBAN`, `FBAV`) */
export const isInAppBrowser = (ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): boolean => /Instagram|FBAN|FBAV/i.test(ua);

/** The ⛶ helper line: `inapp` (Instagram's browser: open it outside), `turn` (full screen asked, still upright), or none */
export const screenHelp = createStore<'inapp' | 'turn' | null>(null);

const uprightPhone = (): boolean =>
  typeof window !== 'undefined' && window.innerHeight > window.innerWidth && window.matchMedia?.('(pointer: coarse)').matches === true;

/** True while full screen; follows Esc and the system back gesture too */
export const fullscreenOn = createStore(false);
if (typeof document !== 'undefined') {
  const sync = () => fullscreenOn.set(isFullscreen());
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
}

function lockLandscape(): void {
  try {
    const o = (typeof screen !== 'undefined' ? screen.orientation : undefined) as Lockable | undefined;
    void o?.lock?.('landscape')?.catch(() => undefined);
  } catch {
    /* not offered: the phone stays as it is held */
  }
}

/** Into full screen (and landscape where allowed). Never throws; does nothing where it is not offered */
export function enterFullscreen(landscape = true): void {
  const d = doc();
  if (!d) return;
  if (isFullscreen()) {
    if (landscape) lockLandscape();
    return;
  }
  const el = d.documentElement as FsEl;
  try {
    const asked = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions) : el.webkitRequestFullscreen?.();
    const then = () => landscape && lockLandscape();
    if (asked && typeof (asked as Promise<void>).then === 'function') (asked as Promise<void>).then(then, () => undefined);
    else then();
  } catch {
    /* refused: carry on in the page */
  }
}

export function exitFullscreen(): void {
  const d = doc();
  if (!d || !isFullscreen()) return;
  try {
    const out = d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.();
    if (out && typeof (out as Promise<void>).catch === 'function') (out as Promise<void>).catch(() => undefined);
  } catch {
    /* already out */
  }
}

export const toggleFullscreen = (): void => (isFullscreen() ? exitFullscreen() : enterFullscreen());

/** On a touch screen only: a laptop keeps its window unless the ⛶ button asks. Never inside Instagram's browser (it would hide its ⋮ menu) */
export function fullscreenOnTouch(touch: boolean): void {
  if (touch && !isInAppBrowser()) enterFullscreen();
}

/** How long after asking a phone has to turn before the helper says how */
const TURN_GRACE_MS = 1200;

/**
 * The ⛶ button and the match's rotate prompt (a tap): out of full screen if in it; inside Instagram's or Facebook's browser the helper
 * instead (nothing it can do turns the page); elsewhere full screen and landscape, and on a phone still upright a moment later (no
 * orientation lock here, or it was refused) the helper says to turn it. Chrome and Safari on a phone that turns never see it
 */
export function askFullscreen(toggle = true): void {
  if (toggle && isFullscreen()) {
    screenHelp.set(null);
    return exitFullscreen();
  }
  if (isInAppBrowser()) {
    screenHelp.set('inapp');
    return;
  }
  enterFullscreen();
  if (!uprightPhone()) return;
  window.setTimeout(() => {
    if (uprightPhone()) screenHelp.set('turn');
  }, TURN_GRACE_MS);
}

/** The ⛶ button belongs on this screen: the browser can go full screen, or it is an in-app browser that needs the helper */
export const showsScreenButton = (): boolean => canFullscreen() || isInAppBrowser();

// turned to landscape: the helper has done its job
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('resize', () => {
  if (screenHelp.get() === 'turn' && window.innerWidth > window.innerHeight) screenHelp.set(null);
});
