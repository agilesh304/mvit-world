/**
 * The campus chat's word filter (docs/SUPABASE_PLAN.md, section 3), for messages and for the names on them. SERVER ONLY: imported by
 * `src/server/chatPost.ts` and verify, never under src/core or src/ui, so the list never ships to a browser (verify checks dist/ for it).
 * A refusal never echoes the word.
 *
 * To add a word: WHOLE (a token on its own), STEMS (anywhere inside a token: only long, unambiguous stems, or names like Kshitij and Sunil
 * would be caught), SOUNDS (one word however it is spelled) or PHRASES (harmless words that hurt together). Lowercase plain letters; case,
 * number and symbol swaps, separators and held letters are folded here. An ordinary word that is caught goes into FINE. verify runs a long
 * list of tricks and a longer one of ordinary words, names and campus Tanglish through it, and fails on a miss or a false alarm.
 *
 * How a message is read: NFKC, lowercase, swapped signs back to letters (twice: 1 is an i or an l), other digits inside a word dropped,
 * then units of letters, a run of single letters being one unit ("f u c k", "f.u.c.k", "f🔥u🔥c🔥k"). Every stretch of neighbouring units
 * is also tried joined ("pu n da", "ma dar chod"), but never across a word in FINE ("chutti ya?" asks about a holiday).
 */

/** Whole tokens only: English, Tanglish and Hindi abuse, sexual words, caste slurs, body shaming, self-harm taunts */
const WHOLE = [
  // English
  'fuck', 'fck', 'fuk', 'fuq', 'fcuk', 'fukc', 'fuc', 'fk', 'fking', 'fcking', 'fuckin', 'fucker', 'fuckers', 'stfu', 'gtfo', 'shit', 'shitty', 'shite', 'bullshit',
  'bitch', 'bitches', 'biatch', 'btch', 'shyt', 'sht', 'kunt', 'pusy', 'jizz', 'cum', 'cumming', 'wank', 'blowjob', 'handjob', 'bj', 'dildo', 'boner', 'milf', 'incel', 'bastard', 'ass', 'arse', 'asshole', 'arsehole', 'dick', 'dickhead', 'cock', 'pussy', 'cunt', 'twat',
  'slut', 'whore', 'hoe', 'skank', 'wanker', 'jerkoff', 'dumbass', 'jackass', 'motherfucker', 'mf', 'mofo', 'retard', 'retarded',
  'nigga', 'nigger', 'fag', 'faggot', 'tranny', 'boobs', 'boob', 'tits', 'titty', 'nude', 'nudes', 'naked', 'sexy', 'sex', 'horny',
  'porn', 'porno', 'xxx', 'xnxx', 'xvideos', 'rape', 'rapee', 'rapist', 'molest', 'kys', 'killyourself', 'pervert', 'perv',
  // body shaming
  'fatso', 'fatty', 'fatass', 'ugly', 'uglyface', 'gundu', 'gundumama', 'karuppi', 'karuppan', 'kundi', 'kundy', 'oolai', 'sappai',
  'sodabuddi', 'kaattan', 'pottai', 'onbadhu', 'ombodhu', 'ombothu', 'chakka', 'hijra', 'kinnar',
  // Tanglish
  'punda', 'pundai', 'pundamavan', 'sunni', 'sunniya', 'oombu', 'oombi', 'umbu', 'ommala', 'ommaala', 'omala', 'otha', 'oththa', 'ottha',
  'thevdiya', 'thevidiya', 'thevudiya', 'thevadiya', 'thevdi', 'koodhi', 'koothi', 'kudhi', 'kuthi', 'mayir', 'mayiru', 'mayire', 'myre',
  'naaye', 'naai', 'porukki', 'porambokku', 'badava', 'kazhudha', 'kazhudhai', 'kazhuthai', 'sootha', 'soothu', 'suthu', 'kunji', 'poolu',
  'okkala', 'okkaala', 'baadu', 'pnda', 'bunda', 'thayoli', 'kandaroli', 'kandaaroli', 'ngotha', 'mcbc', 'savugraki', 'saavugraaki', 'mooditu', 'sarakku', 'loosu', 'lusu', 'pottapulla', 'gommala', 'kudiyan',
  // Hindi, heard on any campus
  'chutiya', 'chutia', 'chootiya', 'madarchod', 'mc', 'bc', 'behenchod', 'bhenchod', 'bsdk', 'bhosdi', 'bhosdike', 'gandu', 'gaandu',
  'gand', 'gaand', 'lund', 'loda', 'lauda', 'lavda', 'lavde', 'randi', 'raand', 'harami', 'kutta', 'kamina', 'saala', 'saali', 'chut', 'chod', 'chodu', 'jhat', 'jhaat', 'jhaatu', 'jhatu', 'chinaal', 'suar', 'mdrchod', 'lavada',
  // caste slurs (a caste's own name is not here: insults built on it are)
  'paraiyan', 'parayan', 'paraiya', 'paraya', 'pariah', 'pallan', 'chakkiliyan', 'chakkili', 'sakkili', 'sakkiliyan', 'chandala',
  'chandalan', 'chamar', 'bhangi', 'harijan',
] as const;

/** Anywhere inside a token: long stems that hide inside bigger words ("fuckingg", "motherfuckerr"). Not "paraiy" (the parai drum's
 *  paraiyattam), not "ommal" (Komal), not "okkal" */
const STEMS = ['fuck', 'motherf', 'pundai', 'pundamav', 'thevdiy', 'thevidiy', 'thevudiy', 'madarch', 'behench', 'bhench', 'bhosd', 'chutiy', 'nigg', 'faggo', 'porukk', 'kazhudh', 'kazhuth', 'oombu', 'chakkili', 'sakkili', 'killyours'] as const;

/** One word, however it is spelled: tried on a whole unit, and on neighbours joined */
const SOUNDS: readonly RegExp[] = [
  /^(ph|f)[uv]+(c|k|q|x)+(u|k|s|in|ing|ings|er|ers|ed|you|off|al+)*$/,
  /^(kena|kenna|otha|oththa|sun+i)?p(u+|o{2,})n+d+(a+[iy]*|e+)(da|di|ne|nga|le|la|mavan|mavane|mavale|paya|payale|koodhi)?$/,
  /^t+h?e+v+[aeiuy]*[dt]+h?[iy]+a+[a-z]{0,8}$/,
  /^dev[aiu]?di+ya+$/,
  /^k(u|oo)+(dh|th)+i+(ya|yan|ku|da)?$/,
  /^k(oo)+di+$/,
  /^(ng|k|g)?o+t+h+t*h*a+$/,
  /^(ng|g)o+m+a+l+a+$/,
  /^m(a+[iy]+|y+)i*r+[ue]?$/,
  /^t+h?a+[iy]+o+l+i+$/,
  /^(o+|u+)m+b+(u|i)(da|di|nga|ra|du)?$/,
  /^s(oo|u)+t+h+(u|la|le)+$/,
  /^ch(u|oo)+t[iy]+y*a+(pa|panti|giri)?$/,
  /^chutya+$/,
  /^b+h?o+s+a*d+i+(ke|wale)?$/,
  /^kan+da+r+a*o+l+i+$/,
];
/** Words that hurt together, over the message's own spacing */
const PHRASES: readonly RegExp[] = [
  /\b(go|poi|po) (and )?(die|hang|saavu|savu|sethu)\b/, /\bkill (ur|your|yur|you) ?self\b/, /\bter[iy] (maa*|behen|bahan|ammi) (ki|ka|ko)\b/, /\bmaa* ki aa*nkh\b/,
  /\bsuck (my|his|it|this|ma)\b/, /\bun+(oda|a)? (amma|aatha|akka)(va|la|vai)? (ok|oo?th|oo?mb)/, /\bsend (me )?(pics|nude?z?s?)\b/, /\bnude?z\b/,
];
/** Long enough to be looked for straight through the spaces, wherever they are */
const ALONG = ['killyourself', 'motherfuck', 'madarchod', 'behenchod', 'thevidiyapa', 'thevdiyapa'] as const;
/** Ordinary words that a stretch of joined neighbours never runs across, and that are not caught themselves */
const FINE = new Set(['chutti', 'chuttiya', 'suthi', 'sutha', 'suttha', 'kudi', 'podi', 'snigger', 'niggle', 'niggles', 'fun', 'super', 'the', 'and', 'video', 'dev', 'diya']);
/** Ordinary phrases with a listed word in them */
const FINE_PHRASES = /\b(chakka (pazham|pala|chips|curry)|otha (kadai|roopa|rooba|vazhi|aalu|sotta|kaal|nimisham)|cum laude|naa+i kutt[iy]\w*|job (fair|offer|interview)|chod do|b ?c (road|street))\b/g;

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't' };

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

/** Letters only, with single spaces: signs back to letters, `one` being what a 1 stands for */
const plain = (raw: string, one: 'i' | 'l'): string =>
  String(raw ?? '')
    .normalize('NFKC')
    .toLowerCase()
    // a sign at a word's end is only a sign ("come!"), unless the word is no word without it
    .replace(/(?<=[a-z]{2})[!|+]+(?=\s|$)/g, ' ')
    .replace(/[0-9@$!|+]/g, (c) => (c === '1' || c === '|' || c === '!' ? one : LEET[c] ?? c))
    .replace(/(?<=[a-z])[0-9]+(?=[a-z])/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z]+/g, ' ')
    .trim()
    .replace(FINE_PHRASES, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Units of letters: words, and runs of single letters as one ("f u c k") */
function units(text: string): string[] {
  const out: string[] = [];
  let run = '';
  for (const w of text ? text.split(' ') : []) {
    if (w.length === 1) run += w;
    else {
      if (run) out.push(run);
      run = '';
      out.push(w);
    }
  }
  if (run) out.push(run);
  return out;
}

/** The tokens a message is read as (see the header): what a word in the list is matched against */
export function chatTokens(raw: string, one: 'i' | 'l' = 'i'): string[] {
  const own = units(plain(raw, one));
  const out = own.filter((w) => !FINE.has(w));
  for (let i = 0; i < own.length; i++) {
    let joined = own[i];
    if (FINE.has(joined)) continue;
    for (let k = i + 1; k < own.length && k < i + 6; k++) {
      if (FINE.has(own[k])) break;
      joined += own[k];
      // two words of any length, or more of them when they are only scraps
      const scraps = own.slice(i, k + 1).every((w) => w.length <= 4);
      if (joined.length > 16 || (k > i + 1 && !scraps)) break;
      out.push(joined);
    }
  }
  return out;
}

const caught = (t: string): boolean => {
  if (WHOLE_SET.has(t) || SOUNDS.some((s) => s.test(t))) return true;
  const k = squash(t);
  const shortest = WHOLE_SQUASHED.get(k);
  if (shortest !== undefined && t.length >= shortest) return true;
  return STEMS.some((s) => t.includes(s) || k.includes(s));
};

/**
 * Does this message carry a word from the list? (true: refuse it, never saying which word). `before`: what the same sender said just now, when it
 * was only a scrap, so a word cannot be sent a piece at a time
 */
export function chatBlocked(raw: string, before = ''): boolean {
  const all = before ? `${before} ${raw}` : raw;
  for (const one of ['i', 'l'] as const) {
    if (chatTokens(all, one).some(caught)) return true;
    const text = plain(all, one);
    const run = text.replace(/ /g, '');
    if (ALONG.some((w) => run.includes(w))) return true;
    if (PHRASES.some((p) => p.test(text))) return true;
  }
  return false;
}
/** A message of a letter or a few: the only kind that is read together with the next one */
export const isScrap = (text: string): boolean => text.replace(/[^\p{L}\p{N}]/gu, '').length <= 4;

/** For verify: how many words and stems the list holds */
export const CHAT_WORD_COUNT = WHOLE.length + STEMS.length + SOUNDS.length + PHRASES.length;
