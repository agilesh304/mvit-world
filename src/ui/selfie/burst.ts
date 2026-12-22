/**
 * A comic's burst: the spiky star behind a shout, in its own box (0..w, 0..h). One shape for the callout over a standoff
 * (ui/StandoffCallout.tsx) and for its print on the postcard (postcardCard.ts). The spikes are uneven the way a pen makes them, and always
 * the same
 */
export function burstPoints(w: number, h: number, spikes = 15): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    // a repeatable wobble, not a random one
    const wobble = Math.sin(i * 12.9898 + 4.1) * 0.5 + 0.5;
    const r = i % 2 ? 0.7 + 0.05 * wobble : 0.88 + 0.12 * wobble;
    out.push([w / 2 + (Math.cos(a) * r * w) / 2, h / 2 + (Math.sin(a) * r * h) / 2]);
  }
  return out;
}
