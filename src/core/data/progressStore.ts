import { emptyProgress, parseProgress } from './progressRules';
import type { PlayerProgress } from './types';

/** Where a player's record is kept. The rules in progressRules.ts never touch storage, and this never applies rules */
export interface ProgressRepository {
  load(): Promise<PlayerProgress>;
  save(progress: PlayerProgress): Promise<void>;
}

const KEY = 'mvit_world_progress_v1';

export class LocalProgressRepository implements ProgressRepository {
  constructor(private readonly storage: () => Pick<Storage, 'getItem' | 'setItem'> = () => window.localStorage) {}

  async load(): Promise<PlayerProgress> {
    try {
      return parseProgress(JSON.parse(this.storage().getItem(KEY) ?? 'null'));
    } catch {
      return emptyProgress(); // damaged JSON, or storage blocked by the browser
    }
  }

  async save(progress: PlayerProgress): Promise<void> {
    this.storage().setItem(KEY, JSON.stringify(progress));
  }
}
