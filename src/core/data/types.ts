/**
 * Shapes shared by the app and by whatever stores them. They are plain JSON on purpose: a Supabase row (or a 7:00 AM updater job)
 * can fill the same objects without any change in the interface.
 */

/** Calendar day of an edition in India, 'YYYY-MM-DD'. It turns over at 7:00 AM IST, not at midnight (see pressDay.ts) */
export type PressDay = string;

/** One text in both voices of the app (see core/copy) */
export interface TwoVoices {
  general: string;
  local: string;
}

export type StoryCategory = 'security' | 'ai' | 'dev' | 'chips' | 'campus';

export interface NewsStory {
  id: string;
  category: StoryCategory;
  headline: TwoVoices;
  /** 50 to 60 words, shown in both voices */
  summary: string;
  /** The short Tanglish take, shown only in Local mode */
  localTake: string;
  source: { name: string; url: string; published: PressDay };
}

export interface CampusNotice {
  id: string;
  title: TwoVoices;
  body: TwoVoices;
  url?: string;
  /** Last day on which the notice is still useful */
  until?: PressDay;
  /** `teaser` notices get the festive treatment on the Back Page */
  kind: 'event' | 'club' | 'teaser';
}

export interface DailyPoll {
  id: string;
  question: TwoVoices;
  options: Array<{ id: string; label: string }>;
}

export interface NewsEdition {
  date: PressDay;
  number: number;
  stories: NewsStory[];
  notices: CampusNotice[];
  poll: DailyPoll;
}

/** What a reader gets on a given day */
export interface DailyPaper {
  day: PressDay;
  edition: NewsEdition;
  /** false when the newest edition is older than `day`, so the masthead can say so */
  isToday: boolean;
  poll: DailyPoll;
}

/** Tracked only. The wearables they will unlock are not built yet */
export type MilestoneId = 'press-badge' | 'reader-glasses' | 'gold-lanyard';

/** Record of one activity: errands today, matches later */
export interface ActivityRecord {
  /** finished, ever */
  wins: number;
  bestSeconds: number | null;
  /** last day with a paid finish, and how many were paid that day */
  day: PressDay | null;
  paid: number;
}

export interface PlayerProgress {
  version: 1;
  /** Canteen Coins */
  coins: number;
  /** Percent, 75 to 100 */
  attendance: number;
  streak: { count: number; best: number; lastDay: PressDay | null };
  today: { day: PressDay | null; storyIds: string[]; briefingDone: boolean };
  briefingsDone: number;
  /** poll id -> option id */
  pollVotes: Record<string, string>;
  /** milestone -> day it was reached */
  milestones: Partial<Record<MilestoneId, PressDay>>;
  /** snack id -> how many were bought */
  snacks: Record<string, number>;
  /** activity id -> record */
  activities: Record<string, ActivityRecord>;
}
