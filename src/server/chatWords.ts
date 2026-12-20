/**
 * The demo chat's word filter (docs/SUPABASE_PLAN.md, section 3). SERVER ONLY: imported by `functions/api/chat/send.ts` and verify, never
 * under src/core or src/ui, so the list never ships to a browser (verify checks dist/ for it). A refusal never echoes the word.
 *
 * >>> The user reviews this list before setting `app_config.chat.enabled` to true. Add a word to WHOLE (a token on its own) or to STEMS
 * (anywhere inside a token: only long, unambiguous stems, or names like Kshitij and Sunil would be caught). Write words in lowercase plain
 * letters; the matcher folds case, leetspeak, separators and repeated letters itself. verify runs a list of ordinary words and names
 * through it and fails on any false positive.
 *
 * How a note is read: NFKC, lowercase, leetspeak (0 1 3 4 5 7 @ $ !) to letters, then split into tokens of letters. Runs of one-letter
 * tokens are joined ("f u c k", "f.u.c.k"), and each pair of neighbouring tokens is also tried joined ("fu ck"). A WHOLE word matches a
 * token (or a joined pair) exactly, or with its letters held longer ("fuuuck", "asss"; never shorter: "as" is not "ass"); a STEM matches
 * anywhere inside one, as typed or with repeats collapsed.
 */

/** Whole tokens only: English, Tanglish and Hindi abuse, sexual words, caste slurs, body shaming, self-harm taunts */
const WHOLE = [
  // English
  'fuck', 'fck', 'fuk', 'fuq', 'fking', 'fcking', 'fuckin', 'fucker', 'fuckers', 'stfu', 'gtfo', 'shit', 'shitty', 'shite', 'bullshit',
  'bitch', 'bitches', 'biatch', 'bastard', 'ass', 'arse', 'asshole', 'arsehole', 'dick', 'dickhead', 'cock', 'pussy', 'cunt', 'twat',
  'slut', 'whore', 'hoe', 'skank', 'wanker', 'jerkoff', 'dumbass', 'jackass', 'motherfucker', 'mf', 'mofo', 'retard', 'retarded',
  'nigga', 'nigger', 'fag', 'faggot', 'tranny', 'boobs', 'boob', 'tits', 'titty', 'nude', 'nudes', 'naked', 'sexy', 'sex', 'horny',
  'porn', 'porno', 'xxx', 'rape', 'rapist', 'molest', 'kys', 'killyourself', 'pervert', 'perv',
  // body shaming
  'fatso', 'fatty', 'fatass', 'ugly', 'uglyface', 'gundu', 'gundumama', 'karuppi', 'karuppan', 'kundi', 'kundy', 'oolai', 'sappai',
  'sodabuddi', 'kaattan', 'pottai', 'onbadhu', 'ombodhu', 'ombothu', 'chakka', 'hijra', 'kinnar',
  // Tanglish
  'punda', 'pundai', 'pundamavan', 'sunni', 'sunniya', 'oombu', 'oombi', 'umbu', 'ommala', 'ommaala', 'omala', 'otha', 'oththa', 'ottha',
  'thevdiya', 'thevidiya', 'thevudiya', 'thevadiya', 'thevdi', 'koodhi', 'koothi', 'kudhi', 'kuthi', 'mayir', 'mayiru', 'mayire', 'myre',
  'naaye', 'naai', 'porukki', 'porambokku', 'badava', 'kazhudha', 'kazhudhai', 'kazhuthai', 'sootha', 'soothu', 'suthu', 'kunji', 'poolu',
  'okkala', 'okkaala', 'baadu', 'sarakku', 'loosu', 'lusu', 'pottapulla', 'gommala', 'kudiyan',
  // Hindi, heard on any campus
  'chutiya', 'chutia', 'chootiya', 'madarchod', 'mc', 'bc', 'behenchod', 'bhenchod', 'bsdk', 'bhosdi', 'bhosdike', 'gandu', 'gaandu',
  'gand', 'gaand', 'lund', 'loda', 'lauda', 'lavda', 'lavde', 'randi', 'raand', 'harami', 'kutta', 'kamina', 'saala',
  // caste slurs (a caste's own name is not here: insults built on it are)
  'paraiyan', 'parayan', 'paraiya', 'paraya', 'pariah', 'pallan', 'chakkiliyan', 'chakkili', 'sakkili', 'sakkiliyan', 'chandala',
  'chandalan', 'chamar', 'bhangi', 'harijan',
] as const;

/** Anywhere inside a token: long stems that hide inside bigger words ("fuckingg", "motherfuckerr"). Not "paraiy" (the parai drum's
 *  paraiyattam), not "ommal" (Komal), not "okkal" */
const STEMS = ['fuck', 'motherf', 'pundai', 'pundamav', 'thevdiy', 'thevidiy', 'thevudiy', 'madarch', 'behench', 'bhench', 'bhosd', 'chutiy', 'nigg', 'faggo', 'porukk', 'kazhudh', 'kazhuth', 'oombu', 'chakkili', 'sakkili', 'killyours'] as const;

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't' };

/** Repeats collapsed: "fuuuck" and "fuck" are one word */
const squash = (w: string): string => w.replace(/(.)\1+/g, '$1');

const WHOLE_SET = new Set<string>(WHOLE);
/** Each word's collapsed form, with the word's own length: a token matches it only when it is at least as long ("asss" is "ass", but
 *  "as" is not, nor "bob" "boob") */
const WHOLE_SQUASHED = new Map<string, number>();
for (const w of WHOLE) {
  const k = squash(w);
  WHOLE_SQUASHED.set(k, Math.min(WHOLE_SQUASHED.get(k) ?? Infinity, w.length));
}

/** The tokens a note is read as (see the header): what a word in the list is matched against */
export function chatTokens(raw: string): string[] {
  const text = String(raw ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[0-9@$!|+]/g, (c) => LEET[c] ?? c)
    .replace(/[^a-z]+/g, ' ')
    .trim();
  if (!text) return [];
  const words = text.split(' ');
  // runs of single letters, joined: "f u c k"
  const joined: string[] = [];
  let run = '';
  for (const w of words) {
    if (w.length === 1) run += w;
    else {
      if (run) joined.push(run);
      run = '';
      joined.push(w);
    }
  }
  if (run) joined.push(run);
  // neighbours joined: "fu ck", "pun da"
  for (let i = 0, n = joined.length; i + 1 < n; i++) joined.push(joined[i] + joined[i + 1]);
  return joined;
}

/** Does this note carry a word from the list? (true: refuse it, never saying which word) */
export function chatBlocked(raw: string): boolean {
  for (const t of chatTokens(raw)) {
    if (WHOLE_SET.has(t)) return true;
    const k = squash(t);
    const shortest = WHOLE_SQUASHED.get(k);
    if (shortest !== undefined && t.length >= shortest) return true;
    for (const s of STEMS) if (t.includes(s) || k.includes(s)) return true;
  }
  return false;
}

/** For verify: how many words and stems the list holds */
export const CHAT_WORD_COUNT = WHOLE.length + STEMS.length;
