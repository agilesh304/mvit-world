/** What a bench feels like at this hour: it picks the subtitles and the sounds */
export type DayPart = 'morning' | 'day' | 'golden' | 'night';

/** The borders follow the light in world/palette.ts: long shadows from a quarter past four, street lamps from half past six */
export function dayPartOf(hour: number): DayPart {
  if (hour >= 5 && hour < 9.5) return 'morning';
  if (hour >= 9.5 && hour < 16.25) return 'day';
  if (hour >= 16.25 && hour < 18.5) return 'golden';
  return 'night';
}
