import { LocalNewsFeed, type NewsFeedRepository } from './newsFeed';
import { LocalProgressRepository, type ProgressRepository } from './progressStore';

/** The two lines to change when Supabase takes over */
export const newsFeed: NewsFeedRepository = new LocalNewsFeed();
export const progressRepository: ProgressRepository = new LocalProgressRepository();

export * from './types';
