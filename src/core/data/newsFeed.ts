import { dayNumber } from './pressDay';
import type { DailyPaper, DailyPoll, NewsEdition, PressDay } from './types';

/** The only thing the interface knows about where news comes from */
export interface NewsFeedRepository {
  getPaper(day: PressDay): Promise<DailyPaper>;
}

export interface EditionFile {
  editions: NewsEdition[];
  /** Keeps the poll daily on days without a new edition */
  spareTopics: DailyPoll[];
}

/** Newest edition printed on or before `day`; the oldest one if the reader is earlier than all of them */
export function selectPaper(file: EditionFile, day: PressDay): DailyPaper {
  const sorted = [...file.editions].sort((a, b) => (a.date < b.date ? 1 : -1));
  const edition = sorted.find((e) => e.date <= day) ?? sorted[sorted.length - 1];
  if (!edition) throw new Error('The news feed holds no editions');
  const isToday = edition.date === day;
  const spare = file.spareTopics.length ? file.spareTopics[dayNumber(day) % file.spareTopics.length] : null;
  const poll = isToday || !spare ? edition.poll : { ...spare, id: `${day}-${spare.id}` };
  const notices = edition.notices.filter((n) => !n.until || n.until >= day);
  return { day, edition: { ...edition, notices }, isToday, poll };
}

/** Reads the JSON file that ships with the app. It loads on first use, so it does not slow the first frame */
export class LocalNewsFeed implements NewsFeedRepository {
  async getPaper(day: PressDay): Promise<DailyPaper> {
    const file = (await import('./editions.json')).default as unknown as EditionFile;
    return selectPaper(file, day);
  }
}
