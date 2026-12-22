import { dayNumber } from './pressDay';
import type { CampusNotice, DailyPaper, DailyPoll, PressDay } from './types';

/** The only thing the interface knows about where the back page's poll and events come from. The rest of the paper is the day's (daily.ts) */
export interface NewsFeedRepository {
  getPaper(day: PressDay): Promise<DailyPaper>;
}

export interface BackPageFile {
  /** one a day, in turn */
  polls: DailyPoll[];
  /** each with its last day, so none outlives its date */
  events: CampusNotice[];
}

/** The day's poll and the events still to come */
export function selectPaper(file: BackPageFile, day: PressDay): DailyPaper {
  const n = file.polls.length;
  if (!n) throw new Error('The back page holds no polls');
  const poll = file.polls[((dayNumber(day) % n) + n) % n];
  return { day, poll: { ...poll, id: `${day}-${poll.id}` }, events: file.events.filter((e) => e.until >= day) };
}

/** Reads the JSON file that ships with the app. It loads on first use, so it does not slow the first frame */
export class LocalNewsFeed implements NewsFeedRepository {
  async getPaper(day: PressDay): Promise<DailyPaper> {
    const file = (await import('./backPage.json')).default as unknown as BackPageFile;
    return selectPaper(file, day);
  }
}
