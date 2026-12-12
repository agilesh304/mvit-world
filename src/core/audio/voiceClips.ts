import type { Vibe } from '../copy/dictionary';
import type { Landmark } from '../world/seats';
import { ambience } from './ambience';
import { muted } from './sfx';

/**
 * Room for recorded student voices. There are none yet, and nothing here ever reads a text aloud by machine.
 * To add one: put the file in public/voices/ and list it under the subtitle it belongs to, for example
 *   'pond/night/0/local': '/voices/pond-night-0.mp3'
 * The subtitle then speaks while it is shown, and the ambience steps back for it.
 */
export const VOICE_CLIPS: Readonly<Record<string, string>> = {};

export const voiceClipId = (landmark: Landmark, group: string, index: number, vibe: Vibe): string => `${landmark}/${group}/${index}/${vibe}`;

/** Plays the clip of a subtitle if one was recorded. Returns how to stop it */
export function playVoiceClip(id: string): () => void {
  const url = VOICE_CLIPS[id];
  if (!url || muted.get() || typeof Audio === 'undefined') return () => undefined;
  const clip = new Audio(url);
  const done = () => ambience.duck(false);
  ambience.duck(true);
  clip.addEventListener('ended', done);
  clip.addEventListener('error', done);
  clip.play().catch(done);
  return () => {
    clip.pause();
    done();
  };
}

/**
 * Recorded reactions, such as a Tamil "aiyo!" when the horn goes. None are recorded yet. The list lives in public/voices/manifest.json,
 * fetched on the first reaction and never bundled, so a recording can be dropped in without a build:
 *   { "react/horn/local": "/voices/horn-local.mp3", "quest/win": "/voices/quest-win.mp3" }
 * A key with the voice ("/general" or "/local") wins over the bare one. Nothing plays while sound is off
 */
export type ReactionId = 'react/horn' | 'quest/win' | 'pens/hit';
let reactions: Promise<Record<string, string>> | null = null;

function loadReactions(): Promise<Record<string, string>> {
  reactions ??= fetch('/voices/manifest.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? (r.json() as Promise<unknown>) : {}))
    .then((m) => (m && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, string>) : {}))
    .catch(() => ({}));
  return reactions;
}

export function playReaction(id: ReactionId, vibe: Vibe): void {
  if (muted.get() || typeof Audio === 'undefined' || typeof fetch === 'undefined') return;
  void loadReactions().then((m) => {
    const url = m[`${id}/${vibe}`] ?? m[id];
    if (typeof url !== 'string' || !url || muted.get()) return;
    const clip = new Audio(url);
    const done = () => ambience.duck(false);
    ambience.duck(true);
    clip.addEventListener('ended', done);
    clip.addEventListener('error', done);
    clip.play().catch(done);
  });
}
