import { PLAYER_REST_HEIGHT } from '../characters/AvatarKit';
import { livePlayer } from '../controller/livePlayer';
import { SETS, toCard, topOf, type FigureStyle } from '../data/figure';
import { cornerOf } from './emoteHere';
import { POINT, type EmoteState } from './emotes';
import { crowd } from './campusNet';
import { NY_CHEERS, NY_CHEER_ACT, packPose, readCard, type PoseRow } from './crowd';
import { emoteAgo, emoteNow, liveBody, playerAct, playerEmote } from './flair';
import { GREET } from './greet';

/**
 * `?emote=spiderman` (Preview and local only): two made-up friends to try the standoff with on one phone. They are players in the crowd like any
 * other, placed by the same messages the campus channel brings (a pose row ten times a second), so all of it is the real thing: who points,
 * the groups, the triangle, the callout, the postcard. Only the network is left out (App keeps this page off the channel).
 *
 * They point by themselves a moment after they arrive, and again whenever the player does. With `cheers` (`?emote=cheers`, New Year's Chai
 * Cheers) they raise a glass a moment after the player does, by the same acts. `&mates=figures`: they are a girl and a neutral character in looks
 * of their own, sent as any player's look is
 */
const FRIENDS = [
  { id: 'demo-1', side: -1.7, ahead: 1.5, answers: 0.35, card: readCard({ name: 'Karthik', dept: 'ECE', colour: '#c0392b', style: 'boy', skin: 0, wear: 0 }) },
  { id: 'demo-2', side: 1.6, ahead: 1.9, answers: 0.7, card: readCard({ name: 'Praveen', dept: 'MECH', colour: '#1f5fa8', style: 'boy', skin: 0, wear: 2 }) },
];
const dressed = (style: FigureStyle, set: string, name: string, dept: string, colour: string) => {
  const look = SETS[style][set];
  return readCard({ name, dept, colour: topOf(look, colour), style, skin: 0, wear: 0, look: toCard(style, look) });
};
const FIGURES = [dressed('girl', 'fest', 'Divya', 'ECE', '#c0392b'), dressed('neutral', 'gethu', 'Sam', 'MECH', '#1f5fa8')];

export function standInFriends(count: number, cheers = false): () => void {
  /** ahead of the player, one to each side */
  const beside = (f: (typeof FRIENDS)[number]) => {
    const [fx, fz] = [Math.sin(liveBody.yaw), Math.cos(liveBody.yaw)];
    return { x: livePlayer.x + fx * f.ahead + fz * f.side, z: livePlayer.z + fz * f.ahead - fx * f.side };
  };
  const figures = new URLSearchParams(window.location.search).get('mates') === 'figures';
  const friends = FRIENDS.slice(0, count).map((f, i) => ({ ...f, ...(figures ? { card: FIGURES[i] } : {}), ...beside(f), home: beside(f), yaw: 0, turn: 0, until: 0, answered: -1 }));
  let last = performance.now();
  let cheered = 0;
  const tick = () => {
    const now = performance.now();
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    // a change of profile clears the crowd: they come straight back
    if (friends.some((f) => !crowd.people.has(f.id))) crowd.roster(friends.map(({ id, card }) => ({ id, card })));
    const pointing = emoteNow() === POINT;
    if (cheers && playerAct.at !== cheered && playerAct.act >= NY_CHEER_ACT && playerAct.act < NY_CHEER_ACT + NY_CHEERS) {
      cheered = playerAct.at;
      friends.forEach((f, i) => window.setTimeout(() => crowd.act(f.id, NY_CHEER_ACT + (i % 2)), 700 + i * 600));
    }
    for (const f of friends) {
      // the player walked on: they come along, and a trip by the map takes them with it
      const away = Math.hypot(f.home.x - livePlayer.x, f.home.z - livePlayer.z);
      if (f.until <= now && away > 4) {
        f.home = beside(f);
        if (away > 12) Object.assign(f, f.home);
      }
      // the player points: they do too, each a moment later
      if (pointing && f.answered !== playerEmote.at && emoteAgo() > f.answers) {
        f.answered = playerEmote.at;
        f.turn = (f.turn + 1) % 4;
        f.until = now + 13500;
      }
      if (f.until > now && !pointing) f.until = Math.min(f.until, now + 500);
      const corner = f.until > now ? cornerOf(f.id) : null;
      const goal = corner ?? (f.until > now ? null : f.home);
      const d = goal ? Math.hypot(goal.x - f.x, goal.z - f.z) : 0;
      if (goal && d > 0.01) {
        const step = Math.min(d, GREET.step * (corner || d > 3 ? 1 : 0.4) * dt) / d;
        f.x += (goal.x - f.x) * step;
        f.z += (goal.z - f.z) * step;
      }
      f.yaw = corner ? corner.yaw : Math.atan2(livePlayer.x - f.x, livePlayer.z - f.z);
      const emote: EmoteState | null = f.until > now ? { code: POINT, turn: f.turn } : null;
      const row: PoseRow = packPose(f.x, livePlayer.y - PLAYER_REST_HEIGHT, f.z, f.yaw, false, false, null, null, false, false, -1, false, emote);
      crowd.place(f.id, row);
    }
  };
  tick();
  const timer = window.setInterval(tick, 100);
  return () => window.clearInterval(timer);
}
