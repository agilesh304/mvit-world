/**
 * The server's idea of the time, so a phone whose clock is a minute off still sees midnight, and the same fireworks, when everybody else
 * does (seasons/newYear). One HEAD request for our own manifest, on our own origin (never a third party), read for its `Date` header; the
 * offset is kept only when it is clearly more than the header's one second of resolution and the round trip took under two seconds.
 */
let offset = 0;
let asked = false;

/** Epoch ms by the server's clock, as well as this page knows it (the device's until the answer is in) */
export const serverNow = (): number => Date.now() + offset;
export const serverOffset = (): number => offset;

/** The offset a `Date` header implies, given when the request left and when the answer came (null when it cannot be trusted) */
export function offsetFrom(dateHeader: string | null, sentMs: number, backMs: number): number | null {
  if (!dateHeader) return null;
  const at = Date.parse(dateHeader);
  if (!Number.isFinite(at) || !(backMs >= sentMs) || backMs - sentMs > 2000) return null;
  // the header is truncated to the second: its true moment is half a second on, on average
  const d = at + 500 - (sentMs + backMs) / 2;
  return Math.abs(d) > 1500 && Math.abs(d) < 7 * 24 * 3600e3 ? Math.round(d) : 0;
}

/** Ask once a visit; failure (offline, the dev server without a Date) leaves the device clock */
export function syncServerClock(): void {
  if (asked || typeof window === 'undefined' || typeof fetch === 'undefined') return;
  asked = true;
  const sent = Date.now();
  fetch('/manifest.webmanifest', { method: 'HEAD', cache: 'no-store' })
    .then((r) => {
      const d = offsetFrom(r.headers.get('date'), sent, Date.now());
      if (d !== null) offset = d;
    })
    .catch(() => undefined);
}
