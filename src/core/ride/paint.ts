import type { MountId } from './drive';

/** What stands by the gates for anyone to take: the red scooter, the green auto, the blue motorbikes */
export const OWN_PAINT: Record<Exclude<MountId, 'cycle'>, string> = { scooter: '#d8362f', auto: '#1f7d42', moto: '#1e479c' };
