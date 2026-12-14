import { createStore } from './activities/store';

/**
 * Full screen on a phone: the browser's bars go away and the game has the whole glass. Browsers allow it only inside a tap or a key press,
 * so call these from a handler (Play, entering Ground League, the rotate prompt, the ⛶ button). Safari on iPhone has no full screen for
 * pages: there nothing happens and nothing breaks. Turning to landscape is a wish (`screen.orientation.lock`), granted only in full screen
 * and only by some browsers.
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

/** On a touch screen only: a laptop keeps its window unless the ⛶ button asks */
export function fullscreenOnTouch(touch: boolean): void {
  if (touch) enterFullscreen();
}
