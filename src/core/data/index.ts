import { LocalConcepts, type ConceptRepository } from './concepts';
import { LocalNewsFeed, type NewsFeedRepository } from './newsFeed';
import { LocalProgressRepository, type ProgressRepository } from './progressStore';

/** The three lines to change when Supabase takes over */
export const newsFeed: NewsFeedRepository = new LocalNewsFeed();
export const progressRepository: ProgressRepository = new LocalProgressRepository();
export const conceptBoard: ConceptRepository = new LocalConcepts();

export * from './types';
