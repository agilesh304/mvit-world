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

/** `reader-glasses` gives the glasses of the wardrobe (wardrobe.ts). `car-key`: Prof. Bora's spare key, for the campus road drive in V2 */
export type MilestoneId = 'press-badge' | 'reader-glasses' | 'gold-lanyard' | 'car-key';

/** Record of one activity: errands today, matches later */
export interface ActivityRecord {
  /** finished, ever */
  wins: number;
  bestSeconds: number | null;
  /** last day with a paid finish, and how many were paid that day */
  day: PressDay | null;
  paid: number;
}

/** How fresh the player is. Shared by every game (see freshness.ts) */
export interface Energy {
  /** 0 to 100, at the moment `at` (ms). It has recovered since */
  level: number;
  at: number;
  day: PressDay | null;
}

/** Pen Fight career */
export interface BenchRecord {
  xp: number;
  matches: number;
  wins: number;
  /** solo wins in a row */
  streak: number;
  bestStreak: number;
  /** bought pens; the starter and pens given by rank are not listed */
  pens: string[];
  /** the pen in hand */
  pen: string;
}

/** What a finished match tells the reward rules */
export interface MatchReport {
  mode: 'solo' | 'duo';
  /** strength of the rival in a solo match */
  tier: string;
  /** did the owner of this device (left player) win */
  won: boolean;
  score: [number, number];
  edgeSaves: number;
}

/** Campus Conduct (see conduct.ts): the meter, today's counts per reason, the day the ID was clipped on, the day the Model Student bonus was paid */
export interface ConductRecord {
  /** 0 to 100, starts at 75 */
  score: number;
  /** the day `counts` belongs to */
  day: PressDay | null;
  /** reason -> times it counted on `day` */
  counts: Record<string, number>;
  /** the ID is worn while this is today */
  idDay: PressDay | null;
  bonusDay: PressDay | null;
}

/** Today on Campus (dailyTasks.ts): the day's tasks, picked once a day, and those done */
export interface DailyRecord {
  day: PressDay | null;
  tasks: string[];
  done: string[];
}

/** The hero's wardrobe (wardrobe.ts): bought, and worn. Milestone pieces are owned through the milestone, not listed here */
export interface WardrobeRecord {
  owned: string[];
  worn: string[];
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
  energy: Energy;
  bench: BenchRecord;
  conduct: ConductRecord;
  daily: DailyRecord;
  wardrobe: WardrobeRecord;
}
