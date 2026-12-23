/**
 * A book of votes: for every card, the ids of the devices that voted. Pure and without a browser, so the app, verify and the server
 * (functions/api/votes.ts) merge votes the same way.
 */
export type HypeBook = Record<string, string[]>;

const MAX_VOTERS = 3000;
export const MAX_CARDS = 80;
export const VOTER = /^[a-z0-9]{10}$/;
const CARD = /^[a-z0-9-]{3,40}$/;
/** Ids per message: a WebRTC JSON message has to stay under 16 KB */
const CHUNK = 800;

/**
 * Every student's story is one feature on the board: "NPC Stories & Quests". Each student's card still has its own Support Story button
 * (`HypeState.stories` remembers whose), but every support lands in this one card, and a device counts once in it.
 */
export const STORY_CARD = 'npc-stories';
/** The old per-student cards (`npc-divya`, `npc-rohit`...) of devices, saved copies and server keys from before: read as STORY_CARD */
export const legacyStory = (card: string): boolean => card !== STORY_CARD && /^npc-[a-z]+$/.test(card);
/** The card a vote really belongs to */
export const cardOf = (card: string): string => (legacyStory(card) ? STORY_CARD : card);

export const hypeCount = (book: HypeBook, card: string): number => book[card]?.length ?? 0;
/** Every vote for these cards together, and the cards that have any, most hyped first (ties keep the order given) */
export function rankHype(book: HypeBook, cards: readonly string[]): { total: number; top: Array<{ card: string; votes: number }> } {
  const top = cards.map((card) => ({ card, votes: hypeCount(book, card) })).filter((x) => x.votes > 0).sort((a, b) => b.votes - a.votes);
  return { total: top.reduce((n, x) => n + x.votes, 0), top };
}

/**
 * Adds what is new in `raw` (a stranger's message, the server's book, or the saved copy) and says what that was. An old per-student card is
 * folded into STORY_CARD on the way in, so a vote from before, or from a device that has not updated yet, still counts there, once
 */
export function mergeHype(book: HypeBook, raw: unknown): { book: HypeBook; added: HypeBook | null } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { book, added: null };
  const next = { ...book };
  const added: HypeBook = {};
  for (const [named, ids] of Object.entries(raw as Record<string, unknown>)) {
    if (!CARD.test(named) || named === 'constructor' || !Array.isArray(ids)) continue;
    const card = cardOf(named);
    if (!next[card] && Object.keys(next).length >= MAX_CARDS) continue;
    const known = new Set(next[card] ?? []);
    const fresh: string[] = [];
    for (const id of ids) {
      if (known.size >= MAX_VOTERS) break;
      if (typeof id !== 'string' || !VOTER.test(id) || known.has(id)) continue;
      known.add(id);
      fresh.push(id);
    }
    if (!fresh.length) continue;
    next[card] = [...(next[card] ?? []), ...fresh];
    added[card] = [...(added[card] ?? []), ...fresh]; // several old cards can land in one
  }
  return Object.keys(added).length ? { book: next, added } : { book, added: null };
}

/** The whole book in messages small enough to send */
export function hypeChunks(book: HypeBook): HypeBook[] {
  const out: HypeBook[] = [];
  let room = 0;
  for (const [card, ids] of Object.entries(book))
    for (let i = 0; i < ids.length; ) {
      if (room <= 0) {
        out.push({});
        room = CHUNK;
      }
      const part = ids.slice(i, i + room);
      out[out.length - 1][card] = part;
      room -= part.length + 4;
      i += part.length;
    }
  return out;
}

/** Votes for the game itself (the ⚙ drawer) travel and count like the others, but stay out of the Campus Board's totals */
export const UPVOTE = 'game-upvote';
export const REACTIONS = [
  { id: 'campus', card: 'game-like-campus', icon: '🏫' },
  { id: 'league', card: 'game-like-league', icon: '🏟️' },
  { id: 'controls', card: 'game-like-controls', icon: '🎮' },
] as const;

/** Full Campus Chat (docs/SUPABASE_PLAN.md): the vote the demo chat's lock card takes, and Sheru Bhai's Petition Box. Additive: every
 *  vote on it is an upvote for the game too (castHype), no entry is rewritten */
export const FULL_CHAT_CARD = 'full-chat';

/** The Rock Beach trip (overnight realism pass): the tourist bus parked across the west road from the Black Steps, "Coming soon".
 *  Additive: a new card, no entry rewritten */
export const ROCK_BEACH_CARD = 'rock-beach';

/** The Main Block's interiors: the card at its glass doors and at the closed corridors in its lobby takes this vote (ui/classroom/MainBlockTease.tsx). The
 *  lobby is open now and the votes go on for its wings: never rename this, or everybody's votes for it are lost */
export const MAIN_BLOCK_CARD = 'main-block-interiors';
/** Closed doors with an "Opening soon" tease (world/teases.ts places them): each takes a vote as `open-<id>` */
export const DOOR_IDS = ['auditorium', 'dining', 'labs', 'library', 'hostel'] as const;
export type DoorId = (typeof DOOR_IDS)[number];
/**
 * Every trip a bus in the Bus Yard could tease, most wanted first: the SMV / Mailam group's own campuses, then the well-known colleges round
 * Puducherry. The yard has fewer buses than this: the first ones get a bus (world/teases.ts BUS_TRIPS), the server knows them all
 */
export const TRIP_ORDER = ['smvec', 'mec', 'takshashila', 'smvmch', 'ptu', 'pu', 'nitpy', 'svcet', 'rgcet', 'acet', 'ccet', 'smvas'] as const;
export type TripId = (typeof TRIP_ORDER)[number];
export const doorCard = (id: DoorId): string => `open-${id}`;
/** The parked two-wheelers and cars in West Parking, "Coming soon" (world/teases.ts): each kind takes a vote as `ride-<id>` */
export const RIDE_IDS = ['bikes', 'cars'] as const;
export type RideId = (typeof RIDE_IDS)[number];
export const rideCard = (id: RideId): string => `ride-${id}`;
export const tripCard = (id: TripId): string => `bus-${id}`;

/**
 * MVIT World's upvotes, the one global number (the ⚙ drawer's and the Campus Board's): everyone who voted for anything at all, each once
 * however many cards they hyped (three buses are one upvote, and an upvote with a hype is still one). Worked out from the book as it stands,
 * so nobody's vote is rewritten anywhere: a hype cast before every hype was an upvote counts the same way. Known cards only, as the server
 */
export function upvoters(book: HypeBook): Set<string> {
  const all = new Set<string>();
  for (const card of VOTE_CARDS) for (const id of book[card] ?? []) all.add(id);
  return all;
}
export const upvoteCount = (book: HypeBook): number => upvoters(book).size;
/** This voter is among them */
export const upvotedBy = (book: HypeBook, me: string): boolean => VOTE_CARDS.some((card) => book[card]?.includes(me) ?? false);
/**
 * A device's own upvote added where it has hyped something but never pressed Upvote (it already counts: this only puts that in its UPVOTE
 * entry too, so the server's count catches up as each device comes back). Its own id only, only ever added
 */
export function withUpvote(book: HypeBook, me: string): HypeBook {
  if (book[UPVOTE]?.includes(me) || !upvotedBy(book, me)) return book;
  return mergeHype(book, { [UPVOTE]: [me] }).book;
}

/** Everything on campus that takes a vote: the server keeps no others (verify holds this against the board, the students and the teases) */
export const VOTE_CARDS: readonly string[] = [
  UPVOTE,
  ...REACTIONS.map((r) => r.card),
  ...['campus-tasks', 'gate-sprint', 'surprise-viva', 'bora-drive', 'dept-turf', 'canteen-rush'],
  STORY_CARD,
  MAIN_BLOCK_CARD,
  FULL_CHAT_CARD,
  ...DOOR_IDS.map(doorCard),
  ...TRIP_ORDER.map(tripCard),
  ...RIDE_IDS.map(rideCard),
  ROCK_BEACH_CARD,
];
