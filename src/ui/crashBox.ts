import { COPY } from '../core/copy/dictionary';
import { initialVibe } from '../core/copy/VibeContext';
import { campusLane } from '../core/presence/lane';

/**
 * The Preview-only crash box: a page error on a phone shows as a small red box with the message and the first two lines of the stack (and
 * Reload), never a silent blank screen. Plain DOM, outside React, so it still shows when React itself has unmounted the game.
 *
 * - Only on a Preview deploy (`<branch>.` / `<hash>.mvit-world.pages.dev`) or a copy on this laptop / the LAN: the same hosts as the Preview
 *   campus lane (`campusLane` 'pv'). Never on the live site, `mvit-world.pages.dev`.
 * - Fed by `window` 'error' and 'unhandledrejection' (`installCrashBox`, main.tsx) and the top-level `CrashBoundary`.
 * - Text only (`textContent`): an error message can never inject markup. At the bottom, clear of the top status strip; a flat red panel (no blur).
 */
export const crashBoxOn = (hostname: string): boolean => hostname.toLowerCase() !== 'mvit-world.pages.dev' && campusLane(hostname, '') === 'pv';

/** Noise browsers raise that breaks nothing: never a box */
const HARMLESS = [/^ResizeObserver loop/i, /^Script error\.?$/i];

/** What the box shows: the message (at most 300 characters) and the first two lines of the stack that are not the message again */
export function crashLines(error: unknown): { message: string; stack: string[] } | null {
  const e = error as { message?: unknown; stack?: unknown } | null;
  const message = (typeof e?.message === 'string' && e.message ? e.message : typeof error === 'string' ? error : String(error ?? 'Unknown error')).slice(0, 300);
  if (HARMLESS.some((r) => r.test(message))) return null;
  const stack = (typeof e?.stack === 'string' ? e.stack : '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.includes(message.slice(0, 40)))
    .slice(0, 2)
    .map((l) => l.slice(0, 160));
  return { message, stack };
}

let shown = 0;

/** Shows the box (once; later errors are added under it, up to 3) */
export function showCrash(error: unknown): void {
  if (typeof document === 'undefined' || !crashBoxOn(location.hostname)) return;
  const lines = crashLines(error);
  if (!lines || shown >= 3) return;
  shown++;
  const t = COPY[initialVibe()].hud;
  let box = document.getElementById('crash-box');
  if (!box) {
    box = document.createElement('div');
    box.id = 'crash-box';
    box.setAttribute('role', 'alert');
    box.style.cssText =
      'position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom,0px));z-index:2147483647;max-height:45vh;overflow:auto;' +
      'background:#b3121f;color:#fff;font:13px/1.35 system-ui,sans-serif;padding:10px 12px;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.45);' +
      'white-space:pre-wrap;word-break:break-word;pointer-events:auto';
    const title = document.createElement('div');
    title.style.cssText = 'font-weight:700;margin-bottom:6px';
    title.textContent = t.crashTitle;
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:8px;margin-top:8px';
    const button = (label: string, act: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'font:600 14px system-ui,sans-serif;padding:8px 14px;border-radius:8px;border:0;background:#fff;color:#b3121f;min-height:40px';
      b.addEventListener('click', act);
      return b;
    };
    bar.append(button(t.crashReload, () => location.reload()), button(t.crashClose, () => box?.remove()));
    box.append(title, bar);
    document.body.append(box);
  }
  const entry = document.createElement('div');
  entry.style.cssText = 'margin-top:4px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px';
  entry.textContent = [lines.message, ...lines.stack].join('\n');
  box.insertBefore(entry, box.lastChild);
}

/** Window-level errors and unhandled promise rejections into the box (Preview hosts only; nothing is added on the live site) */
export function installCrashBox(): void {
  if (typeof window === 'undefined' || !crashBoxOn(location.hostname)) return;
  window.addEventListener('error', (e) => showCrash((e as ErrorEvent).error ?? (e as ErrorEvent).message));
  window.addEventListener('unhandledrejection', (e) => showCrash((e as PromiseRejectionEvent).reason));
}
