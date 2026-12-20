import type { SongEdit } from './film';
import { bell, env, kick, makeBus, wav, type Bus } from './filmScore';

/**
 * A film's music cut from a song (the `sa` cut): the song decoded in the page, then laid on the film piece by piece, every edit on a
 * downbeat with a few milliseconds' crossfade so nothing clicks. Over it, rendered offline like `filmScore.ts`: a noise riser into the
 * beat, the cycle's bell where the picture rings it, a tape stop on the knockout (the playing piece slows to nothing), and in the
 * silence after it the score's slow motion: a low boom, a heartbeat and a dark pad in the song's key (G minor), then a swell into the
 * song's last bars. The song is fetched from `url` (the recorder serves it from `tmp_launch/`; it is never part of the site).
 */
const RATE = 48000;
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
const XF = 0.012;

/** filtered noise rising into `to`, from `from`, up to `peak` */
function riser(b: Bus, from: number, to: number, peak: number) {
  const { ctx } = b;
  const n = ctx.createBufferSource();
  n.buffer = b.noise;
  n.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.9;
  bp.frequency.setValueAtTime(260, from);
  bp.frequency.exponentialRampToValueAtTime(7200, to);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, from);
  g.gain.exponentialRampToValueAtTime(peak, to - 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, to + 0.12);
  n.connect(bp).connect(g);
  g.connect(b.verb);
  g.connect(b.dry);
  n.start(from);
  n.stop(to + 0.2);
}

/** the knockout, in the song's silence: the hit, a dark pad and a heartbeat, a swell into `back` (where the song comes back) */
function slowMotion(b: Bus, ko: number, back: number) {
  const { ctx } = b;
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(70, ko);
  o.frequency.exponentialRampToValueAtTime(28, ko + 1.2);
  const g = ctx.createGain();
  env(g, ko, 0.9, 0.004, 1.6);
  o.connect(g).connect(b.dry);
  o.start(ko);
  o.stop(ko + 1.8);
  // G minor, low and filtered: G, D, G, B flat
  for (const n of [43, 50, 55, 58]) {
    const p = ctx.createOscillator();
    p.type = 'sawtooth';
    p.frequency.value = midi(n);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0001, ko + 0.3);
    pg.gain.exponentialRampToValueAtTime(0.022, ko + 1.4);
    pg.gain.setValueAtTime(0.022, back - 0.5);
    pg.gain.exponentialRampToValueAtTime(0.0001, back + 0.15);
    p.connect(lp).connect(pg);
    pg.connect(b.dry);
    pg.connect(b.verb);
    p.start(ko + 0.3);
    p.stop(back + 0.25);
  }
  for (let t = ko + 0.9; t < back - 0.4; t += 1.2) {
    kick(b, t, 0.45);
    kick(b, t + 0.28, 0.3);
  }
  riser(b, back - 1.6, back, 0.4);
}

/** The film's music as a 16-bit stereo WAV, base64. `ko`: the knockout's film time; `bellAt`: where the picture rings the bell */
export async function renderFilmSongWav(edit: SongEdit, url: string, length: number, ko: number, bellAt: number): Promise<string> {
  const frames = Math.ceil(RATE * length);
  const ctx = new OfflineAudioContext(2, frames, RATE);
  const song = await ctx.decodeAudioData(await (await fetch(url, { cache: 'no-store' })).arrayBuffer());
  const out = ctx.createGain();
  out.connect(ctx.destination);
  edit.pieces.forEach((p, i) => {
    const next = edit.pieces[i + 1]?.at ?? length + 1;
    const start = Math.max(0, p.at - XF);
    const src = ctx.createBufferSource();
    src.buffer = song;
    const g = ctx.createGain();
    g.gain.setValueAtTime(p.at > 0 ? 0 : 1, start);
    if (p.at > 0) g.gain.linearRampToValueAtTime(1, p.at);
    let end = next + XF;
    if (i === edit.tapeStop && ko > p.at && ko < next) {
      // the tape stops: the playback slows to nothing and the level goes with it
      src.playbackRate.setValueAtTime(1, ko);
      src.playbackRate.linearRampToValueAtTime(0.06, ko + 0.78);
      g.gain.setValueAtTime(1, ko + 0.45);
      g.gain.linearRampToValueAtTime(0, ko + 0.82);
      end = ko + 0.85;
    } else if (next <= length) {
      g.gain.setValueAtTime(1, next - XF);
      g.gain.linearRampToValueAtTime(0, end);
    }
    src.connect(g).connect(out);
    src.start(start, Math.max(0, p.from - (p.at - start)));
    src.stop(end);
  });
  const b = makeBus(ctx, ctx.destination);
  // the intro is quiet: the whoosh carries the first flight into the beat
  riser(b, edit.riser[0], edit.riser[1], 0.8);
  if (bellAt > 0) bell(b, bellAt);
  const back = edit.pieces[edit.tapeStop + 1]?.at;
  if (back && ko > 0 && ko < back) slowMotion(b, ko, back);
  return wav(await ctx.startRendering());
}
