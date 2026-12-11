import type { CameraMode } from '../controller/viewModes';
import type { LossReason } from '../activities/types';
import type { MilestoneId, StoryCategory, TwoVoices } from '../data/types';
import type { DistrictZone } from '../world/layout';
import type { SpotAction } from '../world/spots';

/**
 * Every word the app says, in both of its voices. Components read it through useCopy() and never branch on the mode.
 * - general: for visitors, parents, faculty and recruiters
 * - local: Tanglish, the way students here talk
 * To add a text, add it to `Copy`; TypeScript then asks for both versions.
 * Texts that belong to a piece of data (a headline, a snack, an errand) travel with it as `TwoVoices` and are read with voice().
 */
export type Vibe = 'general' | 'local';

type PlaceId = DistrictZone['id'];

export interface Copy {
  vibe: { group: string; general: string; local: string };
  /** `label` replaces the official name from layout.ts */
  places: Record<PlaceId, { label?: string; tagline: string }>;
  views: Record<CameraMode, { label: string; hint: string }>;
  hud: {
    fastOn: string;
    fastOff: string;
    fastShort: string;
    fullShort: string;
    fastHint: string;
    fullHint: string;
    profileHint: string;
    talkTo(name: string): string;
    /** what the button says where something can be opened */
    spots: Record<SpotAction, string>;
    controls: { walk: string; run: string; jump: string; look: string; view: string };
    jump: string;
    nextView(now: string, next: string): string;
    viewKey(hint: string): string;
  };
  map: { title: string; intro: string; open: string; close: string };
  arrival: {
    title: string;
    intro: string;
    name: string;
    dept: string;
    enter: string;
    back: string;
    fallbackName: string;
  };
  person: { wave: string; waved(name: string): string; close: string };
  npcs: Record<string, { quote: string; bio: string }>;
  daily: {
    dateline(date: string, number: number): string;
    /** shown when there is no new edition today */
    earlier(date: string): string;
    takeLabel: string;
    source(name: string): string;
    share: string;
    sharing: string;
    shared: string;
    saved: string;
    shareFailed: string;
    shareText(headline: string): string;
    previous: string;
    next: string;
    close: string;
    goTo(n: number): string;
    backPage: string;
    backPageIntro: string;
    poll: string;
    voted: string;
    open: string;
    toGo(n: number): string;
    done: string;
    loading: string;
    categories: Record<StoryCategory, string>;
    cardFooter: string;
  };
  /** On any card that continues below the edge */
  more: string;
  canteen: {
    title: string;
    close: string;
    price(coins: number): string;
    short(coins: number): string;
    effect: { speed(percent: number): string; jump(percent: number): string; time(seconds: number): string };
    active: string;
    earnTitle: string;
    earnPaper(coins: number): string;
    earnBoard: string;
  };
  board: {
    title: string;
    intro: string;
    close: string;
    start: string;
    restart: string;
    soon: string;
    limit(seconds: number): string;
    pays(coins: number, left: number): string;
    paidOut: string;
    best(seconds: number): string;
    teams(sizes: number[]): string;
  };
  activity: { metres(n: number): string; quit: string };
  progress: {
    title: string;
    coins: string;
    /** the daily run: plain days for visitors, attendance for students */
    streak(days: number, attendance: number): { value: string; label: string };
    week: string;
    weekValue(n: number, goal: number): string;
    today: string;
    todayValue(n: number, goal: number): string;
    summary(coins: number, days: number, attendance: number): string;
    milestones: Record<MilestoneId, string>;
  };
  toasts: {
    briefing: { title: string; body(coins: number, days: number, attendance: number): string };
    milestone(id: MilestoneId): { title: string; body: string };
    voted: { title: string; body: string };
    snack(name: string): string;
    won(title: string, seconds: number, coins: number, best: boolean): { title: string; body: string };
    lost: Record<LossReason, { title: string; body: string }>;
  };
  festive: { star: string };
}

const GENERAL: Copy = {
  vibe: { group: 'Language style', general: 'General', local: 'Local' },
  places: {
    courtyard: { tagline: 'A seated Buddha at the heart of campus' },
    main_block: { tagline: 'Open-air steps, deck and lawn' },
    entrance: { tagline: 'The way in from the gate road' },
    gazebo: { tagline: 'A domed pavilion among croton beds' },
    auditorium: { tagline: 'Blue arches and a shaded veranda' },
    open_ground: { tagline: 'Football, athletics and the bus yard' },
    pond: { tagline: 'Egrets and kingfishers by quiet water' },
    central_park: { tagline: 'Shaded paths around a statue plaza' },
    parking: { tagline: 'Parking behind the left wing' },
    canteen: { tagline: 'Tea, snacks and the campus board' },
  },
  views: {
    third: { label: 'Follow', hint: 'Camera behind you' },
    first: { label: 'Eyes', hint: 'See through your own eyes' },
    front: { label: 'Front', hint: 'Camera in front, facing you' },
    drone: { label: 'Drone', hint: 'High above the campus' },
  },
  hud: {
    fastOn: 'Fast graphics',
    fastOff: 'Full detail',
    fastShort: 'Fast',
    fullShort: 'Full',
    fastHint: 'Fast graphics are on. Switch to full detail',
    fullHint: 'Switch to fast graphics for slower devices',
    profileHint: 'Your profile and progress',
    talkTo: (name) => `Talk to ${name}`,
    spots: { paper: 'Read The MVIT Daily', canteen: 'Order at the canteen', board: 'See the campus board' },
    controls: { walk: 'walk', run: 'run', jump: 'jump', look: 'look around', view: 'change view' },
    jump: 'Jump',
    nextView: (now, next) => `Camera view: ${now}. Switch to ${next}`,
    viewKey: (hint) => `${hint}. Press V for the next view`,
  },
  map: { title: 'Campus map', intro: 'Pick a place to go straight there.', open: 'Open campus map', close: 'Close map' },
  arrival: {
    title: 'Walk around MVIT',
    intro: 'You arrive at the main gate, with the courtyard straight ahead.',
    name: 'Your name',
    dept: 'Department (sets your shirt colour)',
    enter: 'Enter campus',
    back: 'Back to campus',
    fallbackName: 'Explorer',
  },
  person: { wave: 'Wave', waved: (name) => `You waved to ${name}`, close: 'Close student profile' },
  npcs: {
    'npc-aarav': {
      quote: 'Meet by the courtyard steps after 4 PM if you want to test the new build!',
      bio: 'Building open-source campus tools and hosting weekend Linux & WebGL workshops.',
    },
    'npc-divya': {
      quote: 'Stand right here outside the gate: the Buddha and the crimson rotunda line up dead centre!',
      bio: 'Sketches campus architecture, runs symposium branding, and curates sunset photo walks.',
    },
    'npc-karthik': {
      quote: 'Look up: those solar arrays on the main wings power half our lab benches.',
      bio: 'Tinkering with ESP32 telemetry nodes and rooftop solar performance loggers.',
    },
    'npc-meera': {
      quote: 'The central Buddha plaza is where every batch takes its first campus photo.',
      bio: 'Organizes inter-department quizzes and keeps a notebook of campus stories.',
    },
    'npc-rohit': {
      quote: 'Take the back service road behind the Main Block to see the vaulted Auditorium.',
      bio: 'Helps rig sound trusses and event lighting inside the slate-blue vaulted Auditorium.',
    },
    'npc-nivedha': {
      quote: 'The striped lawn beside APJ Space is my favorite spot between labs.',
      bio: 'Tracks campus microgrid efficiency and coordinates Eco Club tree planting drives.',
    },
    'npc-sanjay': {
      quote: 'Save some energy: Pongal games on the Sports Ground are going to be epic.',
      bio: 'Midfielder on the college football squad and organiser for the Sports Ground leagues.',
    },
    'npc-priya': {
      quote: 'Watch this ground transform when festival season arrives!',
      bio: 'Choreographs annual day flash mobs and paints festival kolams near the courtyard.',
    },
    'npc-vignesh': {
      quote: 'Keep your architecture modular: future plugins should drop right in.',
      bio: 'Mentors juniors on systems design, TypeScript, and building real-world demos.',
    },
    'npc-ananya': {
      quote: 'The gazebo dome and the terracotta portals catch the evening breeze.',
      bio: 'Plays acoustic guitar at the SW domed gazebo between evening classes.',
    },
    'npc-harish': {
      quote: 'Welcome to MVIT! Step right through the gate towards the Buddha courtyard.',
      bio: 'Helps welcome freshmen at the main gate and coordinates blood donation camps.',
    },
    'npc-kavya': {
      quote: 'Stand between the black frames here and the whole Main Block lines up inside them.',
      bio: 'Always hunting for symmetrical frames along the crescent steps and APJ Space.',
    },
    'npc-keerthana': {
      quote: 'The flower beds in the park are at their best just after the rains.',
      bio: 'Swaps paperbacks with anyone who stops by the park benches after class.',
    },
    'npc-imran': {
      quote: 'Walk slowly by the pond and you might spot a kingfisher on the far bank.',
      bio: 'Keeps a running list of the egrets and kingfishers that visit the campus pond.',
    },
    'npc-anna': {
      quote: 'What will you have? The tea is fresh.',
      bio: 'Runs the Small Canteen at the end of the auditorium veranda.',
    },
    'npc-tamizh': {
      quote: 'Have a samosa before the Tea Run. You will need the speed.',
      bio: 'Knows the menu by heart and the timetable less so. Ask about the notices on the campus board.',
    },
  },
  daily: {
    dateline: (date, number) => `${date}, edition ${number}`,
    earlier: (date) => `Latest edition, from ${date}`,
    takeLabel: 'In short',
    source: (name) => `Read at ${name}`,
    share: 'Share',
    sharing: 'Preparing image',
    shared: 'Shared',
    saved: 'Image saved',
    shareFailed: 'Could not make the image. Try again',
    shareText: (headline) => `${headline}. From The MVIT Daily`,
    previous: 'Previous',
    next: 'Next',
    close: 'Close the newspaper',
    goTo: (n) => `Go to card ${n}`,
    backPage: 'Campus Back Page',
    backPageIntro: 'Hackathons and notices for MVIT students.',
    poll: 'Poll of the day',
    voted: 'Your vote is saved on this device. Campus totals will appear when the shared poll opens.',
    open: 'Details',
    toGo: (n) => `${n} more ${n === 1 ? 'headline' : 'headlines'} to finish today's briefing`,
    done: "Today's briefing is done",
    loading: 'Fetching the paper',
    categories: { security: 'Security', ai: 'AI', dev: 'Developer tools', chips: 'Chips', campus: 'Campus' },
    cardFooter: 'Find the paper stands at mvit-world.pages.dev',
  },
  more: 'More below',
  canteen: {
    title: 'Small Canteen',
    close: 'Close the menu',
    price: (coins) => `${coins} coins`,
    short: (coins) => `${coins} more needed`,
    effect: { speed: (p) => `Speed +${p}%`, jump: (p) => `Jump +${p}%`, time: (s) => `${s} seconds` },
    active: 'Active',
    earnTitle: 'Earn Canteen Coins',
    earnPaper: (coins) => `Read the paper, +${coins}`,
    earnBoard: 'See the campus board',
  },
  board: {
    title: 'Campus board',
    intro: 'Errands and matches around MVIT.',
    close: 'Close the board',
    start: 'Start',
    restart: 'Start again',
    soon: 'Coming soon',
    limit: (s) => `${s} seconds`,
    pays: (coins, left) => `${coins} coins, ${left} paid ${left === 1 ? 'run' : 'runs'} left today`,
    paidOut: 'No more coins today. Run for your best time',
    best: (s) => `Your best: ${s.toFixed(1)} s`,
    teams: (sizes) => sizes.map((n) => `${n}v${n}`).join(' and '),
  },
  activity: { metres: (n) => `${n} m`, quit: 'Give up' },
  progress: {
    title: 'Your progress',
    coins: 'Canteen Coins',
    streak: (days) => ({ value: `${days} ${days === 1 ? 'day' : 'days'}`, label: 'Daily streak' }),
    week: '7-day reader',
    weekValue: (n, goal) => `${n} of ${goal}`,
    today: "Today's headlines",
    todayValue: (n, goal) => `${n} of ${goal}`,
    summary: (coins, days) => `${coins} Canteen Coins, ${days} day streak`,
    milestones: { 'press-badge': 'Press badge', 'reader-glasses': 'Reader glasses', 'gold-lanyard': 'Gold lanyard' },
  },
  toasts: {
    briefing: { title: 'Morning Briefing Done', body: (coins, days) => `+${coins} Canteen Coins. Daily streak: ${days} ${days === 1 ? 'day' : 'days'}.` },
    milestone: (id) => ({ title: `Milestone: ${GENERAL.progress.milestones[id]}`, body: 'Saved to your profile. You can wear it in a later update.' }),
    voted: { title: 'Vote saved', body: 'Thank you for taking part.' },
    snack: (name) => `${name}, served`,
    won: (title, s, coins, best) => ({
      title: best ? `${title}: new best time` : `${title} completed`,
      body: `${s.toFixed(1)} seconds. ${coins ? `+${coins} Canteen Coins.` : 'Today’s coins for this one are all paid out.'}`,
    }),
    lost: {
      time: { title: 'Out of time', body: 'The tea went cold. Anna will gladly make a fresh round.' },
      travel: { title: 'Errand ended', body: 'Travelling by map ends an errand. This one has to be done on foot.' },
      quit: { title: 'Errand given up', body: 'You can start it again at the campus board.' },
    },
  },
  festive: { star: 'Star in progress' },
};

const say = (id: string, quote: string) => ({ ...GENERAL.npcs[id], quote });

const LOCAL: Copy = {
  vibe: { group: 'Pechu style', general: 'General', local: 'Local' },
  places: {
    courtyard: { label: 'Buddha Statue', tagline: 'Ella batch oda first group photo spot' },
    main_block: { tagline: "'Group study' nu solli 3 hours, oru page" },
    entrance: { label: 'Main Gate', tagline: 'ID card ah ippove veliya edu' },
    gazebo: { label: 'Gazebo', tagline: 'Free hour na kaal thaanaa inga varum' },
    auditorium: { label: 'Audi', tagline: 'Inauguration speech na last row safe' },
    open_ground: { label: 'Ground', tagline: 'Bus varra varaikkum oru over podalaam' },
    pond: { label: 'Pond', tagline: 'Internal marks vandha apram amaidhi inga' },
    central_park: { label: 'Park', tagline: 'Phone la 2 percent, kaila tea, podhum' },
    parking: { label: 'Parking', tagline: 'Vandi enga vechen nu photo edu' },
    canteen: { label: 'Canteen', tagline: 'Class ku late, tea ku correct time' },
  },
  views: {
    third: { label: 'Follow', hint: 'Un pinnaadiye varum, friend maadhiri' },
    first: { label: 'Eyes', hint: 'Un kannu vazhiya paaru' },
    front: { label: 'Selfie', hint: 'Un moonji camera va paakkum' },
    drone: { label: 'Drone', hint: 'Mela irundhu full campus' },
  },
  hud: {
    fastOn: 'Speed mode',
    fastOff: 'Full gethu',
    fastShort: 'Speed',
    fullShort: 'Gethu',
    fastHint: 'Speed mode la irukku. Full detail venumna thattu',
    fullHint: 'Phone soodaagudha? Speed mode ku maathu',
    profileHint: 'Un profile, un attendance',
    talkTo: (name) => `${name} kitta pesu`,
    spots: { paper: 'Paper padi, 60 seconds thaan', canteen: 'Anna, oru tea!', board: 'Board la enna irukku?' },
    controls: { walk: 'nada', run: 'odu, bell adichaachu', jump: 'kudhi', look: 'suthi paaru', view: 'view maathu' },
    jump: 'Kudhi',
    nextView: (now, next) => `Camera ippo ${now}. ${next} ku maathu`,
    viewKey: (hint) => `${hint}. Adutha view ku V`,
  },
  map: { title: 'Enga poganum?', intro: 'Edam thattu, nadakka vendaam.', open: 'Map thira', close: 'Map moodu' },
  arrival: {
    title: 'Vaanga, MVIT ku',
    intro: 'Gate la irundhu start. ID card potta maadhiri nadandhu po, yaarum ketka maattaanga.',
    name: 'Un peru',
    dept: 'Department (shirt colour idhu thaan decide pannum)',
    enter: 'Ulla po',
    back: 'Campus ku thirumbu',
    fallbackName: 'Explorer',
  },
  person: { wave: 'Kai kaattu', waved: (name) => `${name} ku hi sollitta`, close: 'Profile moodu' },
  npcs: {
    'npc-aarav': say('npc-aarav', 'Oru bug fix panna vandhen, ippo maintainer aagitten. 4 manikku courtyard steps ku vaa, pudhu build kaatren.'),
    'npc-divya': say('npc-divya', 'Inga nillu. Gate, Buddha, rotunda moonum ore line la varum. Phone ah straight ah pudi, avlo thaan.'),
    'npc-karthik': say('npc-karthik', 'Mela paaru, solar panel. Lab bench ku paadhi current anga irundhu thaan. Pona ESP32 mattum en kaasu.'),
    'npc-meera': say('npc-meera', 'Quiz team ku oru aal venum. GK theriyalana paravaala, buzzer ah first adikka theriyanum.'),
    'npc-rohit': say('npc-rohit', "Auditorium la 'hello hello, mic testing' nu ketta, adhu naan thaan. Moonu varushama adhe dialogue."),
    'npc-nivedha': say('npc-nivedha', 'Rendu lab ku naduvula 10 minutes kedacha, striped lawn. AC vendaam, indha kaathu podhum.'),
    'npc-sanjay': say('npc-sanjay', 'Energy ah save pannu, Pongal games varudhu. Pona varusham runner-up. Indha varusham vida maattom.'),
    'npc-priya': say('npc-priya', 'Festival varattum, indha ground eh maarum. Kolam ku volunteer venum. Kai valikkum, ippove solliten.'),
    'npc-vignesh': say('npc-vignesh', "Resume la 'team player' nu ellaarum poduvaanga. Nee oru demo link podu, HR click pannuvaanga."),
    'npc-ananya': say('npc-ananya', 'Evening gazebo la guitar. Song request ok, aana ellaarum ore paatta kekkaadheenga.'),
    'npc-harish': say('npc-harish', 'Vaanga vaanga! ID card bag kulla irukka? Kazhuthula podunga, munnaadi paakuraanga.'),
    'npc-kavya': say('npc-kavya', 'Black frame ku naduvula nillu, Main Block correct ah ulla okkarum. 47 retake aachu, worth.'),
    'npc-keerthana': say('npc-keerthana', 'Book venumna eduthutu po, thirumba kuduthaa podhum. Library maadhiri fine ellaam illa.'),
    'npc-imran': say('npc-imran', 'Mella nada. Kingfisher um namma maadhiri thaan, attendance kuduthutu udane parandhudum.'),
    'npc-anna': say('npc-anna', 'Enna venum, sollunga! Account la ellaam kudukka maatten, coins eduthu vai.'),
    'npc-tamizh': say('npc-tamizh', 'Enakku 75 percent attendance, canteen la mattum 100. Tea Delivery ku munnaadi oru samosa podu, speed theriyum.'),
  },
  daily: {
    dateline: (date, number) => `${date}, edition ${number}`,
    earlier: (date) => `Pudhu paper innum varala. Idhu ${date} paper`,
    takeLabel: 'Surukkama sonna',
    source: (name) => `Full story, ${name}`,
    share: 'Group la podu',
    sharing: 'Image ready aagudhu',
    shared: 'Pottaachu',
    saved: 'Image save aachu',
    shareFailed: 'Image varala. Innoru thadava try pannu',
    shareText: (headline) => `${headline}. The MVIT Daily la irundhu`,
    previous: 'Munnaadi',
    next: 'Adutha',
    close: 'Paper ah madi',
    goTo: (n) => `Card ${n} ku po`,
    backPage: 'Campus Back Page',
    backPageIntro: 'OD letter ku reason inga kedaikkum.',
    poll: 'Innaiku vote',
    voted: 'Un vote indha phone la save aachu. Campus total, shared poll open aana apram theriyum.',
    open: 'Paaru',
    toGo: (n) => `Innum ${n} headline. Mudicha attendance yerum`,
    done: 'Innaiku paper mudichaachu',
    loading: 'Paper varudhu, oru nimisham',
    categories: { security: 'Security', ai: 'AI', dev: 'Dev tools', chips: 'Chips', campus: 'Campus' },
    cardFooter: 'Paper stand enga? mvit-world.pages.dev',
  },
  more: 'Keezha innum irukku',
  canteen: {
    title: 'Namma Canteen',
    close: 'Menu moodu',
    price: (coins) => `${coins} coins`,
    short: (coins) => `Innum ${coins} venum`,
    effect: { speed: (p) => `Vegam +${p}%`, jump: (p) => `Kudhi +${p}%`, time: (s) => `${s} seconds` },
    active: 'Odudhu',
    earnTitle: 'Coins illaya? Kavalai vendaam',
    earnPaper: (coins) => `Paper padi, +${coins}`,
    earnBoard: 'Board la velai paaru',
  },
  board: {
    title: 'Campus board',
    intro: 'Velai irukku, coins um irukku.',
    close: 'Board moodu',
    start: 'Naan ready',
    restart: 'Marubadiyum start',
    soon: 'Seekiram varudhu',
    limit: (s) => `${s} seconds`,
    pays: (coins, left) => `${coins} coins, innaiku innum ${left} thadava`,
    paidOut: 'Innaiku coins over. Best time ku odu',
    best: (s) => `Un best: ${s.toFixed(1)} s`,
    teams: (sizes) => sizes.map((n) => `${n}v${n}`).join(', '),
  },
  activity: { metres: (n) => `${n} m`, quit: 'Vitudalaam' },
  progress: {
    title: 'Un kanakku',
    coins: 'Canteen Coins',
    streak: (_days, attendance) => ({ value: `${attendance}%`, label: attendance > 75 ? 'Attendance, safe zone' : 'Attendance, just pass' }),
    week: '7 naal reader',
    weekValue: (n, goal) => `${n}/${goal} naal`,
    today: 'Innaiku padichadhu',
    todayValue: (n, goal) => `${n}/${goal} headline`,
    summary: (coins, _days, attendance) => `${coins} Canteen Coins, attendance ${attendance}%`,
    milestones: { 'press-badge': 'Press badge', 'reader-glasses': 'Padippu glasses', 'gold-lanyard': 'Gold lanyard' },
  },
  toasts: {
    briefing: { title: 'Morning briefing mudinjudhu', body: (coins, _days, attendance) => `+${coins} Canteen Coins. Attendance ippo ${attendance}%, condonation form vendaam.` },
    milestone: (id) => ({ title: `${LOCAL.progress.milestones[id]} un peru la`, body: 'Profile la save aachu. Potukka adutha update varaikkum wait pannu.' }),
    voted: { title: 'Vote potaachu', body: 'Viral la mai mattum illa.' },
    snack: (name) => `${name} vandhaachu`,
    won: (title, s, coins, best) => ({
      title: best ? `${title}: pudhu record!` : `${title} mudinjudhu`,
      body: `${s.toFixed(1)} seconds. ${coins ? `+${coins} coins, Anna happy.` : 'Innaiku coins over, gethu mattum thaan.'}`,
    }),
    lost: {
      time: { title: 'Tea aaripochu', body: 'Aarina tea yaar kudippa? Anna pudhusa poduvaaru, innoru thadava vaa.' },
      travel: { title: 'Map la parandha tea sindhidum', body: 'Idhu nadandhu pona thaan kanakku. Board la irundhu start pannu.' },
      quit: { title: 'Paadhila vittutiya?', body: 'Paravaala, board anga thaan irukkum.' },
    },
  },
  festive: { star: 'Star ready aagudhu, thodaadha' },
};

export const COPY: Record<Vibe, Copy> = { general: GENERAL, local: LOCAL };

/** The right half of a text that travels with data, such as a headline in the news feed */
export const voice = (text: TwoVoices, vibe: Vibe): string => text[vibe];
