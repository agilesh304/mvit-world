/**
 * The music dips under a voice or a sound that matters (musicManifest's MUSIC_DUCKS): a pulse for a moment (a bell, the shutter, one of
 * Sheru Bhai's lines), or held by a key while something lasts (a student's card open). soundtrack.ts listens; this module has no audio of
 * its own, so sfx.ts and the layers can call it freely.
 */
const holds = new Map<string, number>();
const pulses: Array<{ depth: number; until: number }> = [];
let listener: (() => void) | null = null;
let timer = 0;

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** The music's level now, 1 (no dip) down to the deepest dip in force */
export function musicDuckLevel(at = now()): number {
  let depth = 0;
  for (const d of holds.values()) depth = Math.max(depth, d);
  for (let i = pulses.length - 1; i >= 0; i--) {
    if (pulses[i].until <= at) pulses.splice(i, 1);
    else depth = Math.max(depth, pulses[i].depth);
  }
  return 1 - Math.min(0.9, depth);
}

function changed(): void {
  listener?.();
  if (typeof window === 'undefined') return;
  window.clearTimeout(timer);
  const next = Math.min(...pulses.map((p) => p.until));
  if (Number.isFinite(next)) timer = window.setTimeout(changed, Math.max(16, next - now() + 5));
}

/** Dip the music by `depth` (share of its level) for `seconds` */
export function duckMusic(depth: number, seconds: number): void {
  pulses.push({ depth, until: now() + seconds * 1000 });
  changed();
}

/** Hold a dip under `key` while something lasts; null lets it go */
export function holdMusicDuck(key: string, depth: number | null): void {
  if (depth === null ? !holds.delete(key) : holds.get(key) === depth) return;
  if (depth !== null) holds.set(key, depth);
  changed();
}

/** soundtrack.ts: told whenever the level may have changed */
export function onMusicDuck(fn: () => void): void {
  listener = fn;
}
