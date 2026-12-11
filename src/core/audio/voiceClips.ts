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
