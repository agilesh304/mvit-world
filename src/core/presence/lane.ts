/**
 * Which campus lane a page joins (pure, no PeerJS: also read by Pages Functions). '' is the live campus (Production's hub ids), anything else
 * a set of channels of its own. A Preview deploy (`<branch>.mvit-world.pages.dev`, `<hash>.mvit-world.pages.dev`) and a test copy on this
 * laptop or the LAN use 'pv', so two Preview phones meet each other and never a Production hub on an older build (which drops what it does
 * not know: duel flags and invites). `?chan=live` joins the live campus from anywhere; `?chan=<1-12 letters or digits>` a private test lane
 */
export function campusLane(hostname: string, search: string): string {
  let chan: string | null = null;
  try {
    chan = new URLSearchParams(search).get('chan');
  } catch {
    chan = null;
  }
  if (chan !== null) {
    const c = chan.toLowerCase();
    if (c === 'live') return '';
    if (/^[a-z0-9]{1,12}$/.test(c)) return c;
  }
  const h = hostname.toLowerCase();
  const local = h === 'localhost' || h === '[::1]' || h.endsWith('.local') || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
  return local || /^[a-z0-9-]+\.mvit-world\.pages\.dev$/.test(h) ? 'pv' : '';
}

/** A channel hub's PeerJS id in a lane */
export const hubId = (channel: number, lane = '') => (lane ? `mvit-campus-v2-${lane}-hub-${channel}` : `mvit-campus-v2-hub-${channel}`);

/** The lane and channel a hub id names, or null (the inverse of `hubId`) */
export function readHubId(raw: unknown): { lane: string; channel: number } | null {
  if (typeof raw !== 'string') return null;
  const m = /^mvit-campus-v2-(?:([a-z0-9]{1,12})-)?hub-(\d)$/.exec(raw);
  return m ? { lane: m[1] ?? '', channel: Number(m[2]) } : null;
}
