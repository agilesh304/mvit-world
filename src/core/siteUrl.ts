/** The live site: link previews (`og:image` in index.html) are made for this address */
export const SITE_URL = 'https://mvit-world.pages.dev';

/**
 * Where a shared link (room invite, wish link) points, without a trailing slash. Always the main site, so WhatsApp and the others find the
 * preview picture, also from a preview deploy (`abc123.mvit-world.pages.dev`). The one exception is a test copy on this laptop or on the
 * same Wi-Fi (`npm run dev -- --host`): there the link keeps the page's own address, so a friend's phone joins the build being tested.
 */
export function shareBase(): string {
  if (typeof window === 'undefined') return SITE_URL;
  const { hostname, origin } = window.location;
  const local =
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname) ||
    hostname === '[::1]';
  return local ? origin : SITE_URL;
}
