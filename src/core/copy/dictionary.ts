import type { CameraMode } from '../controller/viewModes';
import type { LossReason } from '../activities/types';
import type { CalloutKind } from '../activities/penFight/match';
import type { STYLE_XP } from '../data/progressRules';
import type { MilestoneId, TwoVoices } from '../data/types';
import type { DistrictZone } from '../world/layout';
import type { DayPart } from '../scenic/dayPart';
import type { Landmark } from '../world/seats';
import type { SpotAction } from '../world/spots';
import type { ParcelId } from '../../seasons/christmas/fun';
import type { ResolutionId } from '../../seasons/newYear/reception';
import type { WorldPlaceId } from '../../seasons/newYear/world';
import type { SlipId } from '../activities/arrears';
import type { AvatarStyle } from '../characters/avatarMesh';
import type { ConductReason, ConductTier } from '../data/conduct';
import type { GuardId } from '../world/guards';
import type { DoorId, RideId, TripId } from '../data/hypeBook';
import type { SoonId } from '../world/south/soonSpots';
import type { TaskId } from '../data/dailyTasks';
import type { WearId } from '../data/wardrobe';
import type { BEARDS, HAIR_STYLES, MOUTHS, OUTFITS, SHOES } from '../avatar/spec';
import type { EYES, FRAMES, FigureSet } from '../data/figure';
import type { Cut, PresetId, Weave } from '../data/look';
import type { SelfiePose, SelfieReach } from '../selfie/selfie';
import type { CardFormat } from '../selfie/postcard';
import type { FloorId, Wing } from '../data/mainBlockRooms';
import type { PtCallout } from '../world/ptSight';
import type { PlayableId } from '../world/playables';
import type { SelfieFrame, SelfieLook } from '../../ui/selfie/selfieCard';
import type { CaptionKey } from '../../seasons/christmas/sleighRide';
import type { ChatRefusal } from '../chat/chatShape';
import type { DuelBlock, DuelNote } from '../duel/duel';
import type { DuelGame } from '../duel/wire';
import type { CueKind, StationId } from '../ride/roads';
import type { PlaceId as WayId } from '../highway/route';
import type { FallWhy, MountId } from '../ride/drive';
import type { RideRank, RideVehicleId, TrafficKind } from '../ride/rideRules';
import type { PongalDay } from '../../seasons/pongal/days';
import type { EmoteKind } from '../presence/emotes';
import type { Lane, ThrowKind } from '../classroom/rules';
import type { ThrowWhy } from '../classroom/duelDodge';

/**
 * Every word the app says, in both of its voices. Components read it through useCopy() and never branch on the mode.
 * - general: for visitors, parents, faculty and recruiters
 * - local: Tanglish, the way students here talk
 * To add a text, add it to `Copy`; TypeScript then asks for both versions.
 * Texts that belong to a piece of data (a headline, a snack, an errand) travel with it as `TwoVoices` and are read with voice().
 */
export type Vibe = 'general' | 'local';
export type BragKind = 'sweep' | 'decider' | 'streak';

type PlaceId = DistrictZone['id'];

/** The colours of data/look.ts by name, for a screen reader and the hover: the same words in both voices */
const LOOK_COLOURS = {
  cream: 'Cream',
  dept: 'Department colour',
  shirts: ['Original', 'White', 'Black', 'Maroon', 'Navy', 'Bottle green', 'Mustard', 'Coral', 'Violet', 'Teal', 'Pink', 'Olive', 'Orange', 'Grey', 'Blue', 'Coffee'],
  trousers: ['Original', 'Blue denim', 'Khaki', 'White', 'Olive', 'Maroon', 'Grey', 'Navy'],
  hairs: ['Original', 'Brown', 'Copper', 'Golden', 'Silver', 'Crimson', 'Blue', 'Green'],
  bags: ['Original', 'Red', 'Blue', 'Yellow', 'Green', 'Violet', 'Cream', 'Orange'],
};
/** ... and avatar/spec.ts's */
const FIGURE_COLOURS = {
  hairs: ['Black', 'Dark brown', 'Brown', 'Light brown', 'Burgundy', 'Silver', 'Blue', 'Golden'],
  bottoms: ['Navy', 'Blue denim', 'Black', 'Khaki', 'Grey', 'Cream', 'Maroon', 'Bottle green'],
};

export interface Copy {
  /** the weather beside the clock (core/weather), and what a screen reader says for its sign */
  weather: { hint: string; kinds: Record<'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'storm', string> };
  /** `localFull`: where there is room to say what Local is (the title, the settings) */
  vibe: { group: string; general: string; local: string; localFull: string };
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
    /** the third choice, on computers only (core/scene/Cinema.tsx) */
    cinemaShort: string;
    cinemaHint: string;
    profileHint: string;
    /** the top strip's live count: the word after the number, and what it means */
    online: string;
    onlineHint(n: number): string;
    /** the pill's hint when other channels are on campus too: on this channel, and in all */
    onlineSplit(here: number, total: number): string;
    /** the `?net=1` read-out: on the campus room (DO) with its latency, or on the PeerJS channels (P2P) and which; `netWhy` why the room gave up */
    netRoom(ms: number | null): string;
    netPeer(channel: number): string;
    netWhy(why: string): string;
    /** the Preview-only crash box (ui/crashBox.ts): what it says over the error, and its two buttons */
    crashTitle: string;
    crashReload: string;
    crashClose: string;
    /** on a Preview or `?chan=` test lane (presence/campusNet.ts `campusLane`): only players on the same lane are here */
    testLane(lane: string): string;
    talkTo(name: string): string;
    /** the chip next to another player or a student (F) */
    waveAt(name: string): string;
    /** the chip that opens another player's card (T) */
    chatWith(name: string): string;
    /** the ⚙ drawer, top right */
    settings: {
      title: string;
      voice: string;
      graphics: string;
      close: string;
      /** 👍 votes for the game itself (core/data/hype.ts), once per device */
      upvote: { title: string; button: string; done: string; count(n: number): string; liked: string; reactions: Record<'campus' | 'league' | 'controls', string> };
    };
    /** what the button says where something can be opened */
    spots: Record<SpotAction, string>;
    controls: { walk: string; run: string; toggle: string; jump: string; look: string; view: string };
    /** the desktop Walk / Run switch (R): its label in each state, and its tooltip */
    pace: { walk: string; run: string; hint: string };
    jump: string;
    /** Oru Kal: the touch button, and the keyboard hint by the stone (K) */
    kick: string;
    kickHint: string;
    nextView(now: string, next: string): string;
    viewKey(hint: string): string;
  };
  map: { title: string; intro: string; open: string; close: string };
  /** What can be played now (core/world/playables.ts): the map's list, and the first visit's nudge */
  play: { now: string; places: string; names: Record<PlayableId, string>; meet(name: string): string; close: string };
  arrival: {
    title: string;
    intro: string;
    name: string;
    dept: string;
    enter: string;
    back: string;
    fallbackName: string;
    style: string;
    styles: Record<AvatarStyle, string>;
  };
  /** The boot screen's lines (index.html paints the screen; these fill it once the scripts are in) and the live title screen at the gate */
  boot: { stages: { scripts: string; world: string; picture: string }; tips: string[] };
  title: {
    menu: { enter: string; league: string; customize: string; settings: string; credits: string; teaser: string };
    leagueTag: string;
    /** inside Instagram's or Facebook's own browser: the way to a smooth game, and the label of its ✕ */
    inApp: string;
    inAppHide: string;
    name: string;
    dept: string;
    avatar: string;
    version: string;
    /** the visit counter's pill (ui/VisitPill.tsx), the total already formatted */
    visits(count: string): string;
    back: string;
    settings: { voice: string; graphics: string; sound: string; screen: string };
    credits: { title: string; lines: string[] };
    customize: { title: string; intro: string };
  };
  /** `waved`: the toast after your wave; `wavedAt`: after someone else's. `story` is the card of a conversation that is not built yet */
  person: { wave: string; waved(name: string): string; wavedAt(name: string): { title: string; body: string }; close: string; soon: string; story(name: string): { title: string; body: string };
    /** another live player's card: the fist bump, and the quick-chat lines (QUICK_LINES of them, in the order they are sent as numbers) */
    live: string; bump: string; bumpSent(name: string): string; bumped(name: string): { title: string; body: string }; says: string; lines: string[];
    /** the reaction bar's six campus phrases for everyone near (crowd.ts PHRASES, sent as numbers in this order), its chip and its hint */
    phrases: string[]; sayBar: string; sayHint: string;
    /**
     * The quick reactions (presence/emotes.ts, ui/SayBar.tsx): each one's icon and label on the bar, and the words over the head of whoever
     * plays it; the bar's hint and its ✕. `pointed`: what a lone point gets back from PT Sir or from a student of the campus. `standoff`:
     * two or three pointing at each other, the comic shout over them and the button that makes it a postcard
     */
    emotes: Record<EmoteKind, { icon: string; label: string; say: string }>; reactHint: string; reactClose: string;
    pointed: { sir: string; students: string[] }; standoff: { shout: string; snap: string };
    /**
     * Three Santas (seasons/christmas/fun.ts): the same standoff in Christmas week, everyone in a Santa hat. `shout` is two lines (a comic's
     * burst); `ask` over somebody who points alone; the answers of PT Sir, a student, Biscuit
     */
    santa: { shout: string; ask: string; sir: string; students: string[]; dog: string };
    /**
     * The moves made together (presence/greet.ts): the card's button, the bubble over an offer and over the yes, the note that pops up for
     * the one offered (`invite`), its accept button, and what the one who offered is told. `tooFar`: walk up first
     */
    greet: Record<'shake' | 'bump' | 'selfie', { button: string; offer: string; yes: string; invite(name: string): string; accept: string; sent(name: string): string }>;
    together: string; tooFar(name: string): string; later: string;
    /** a selfie together: the host is told the guest is in the picture, the guest that they are in it */
    selfieJoined(name: string): { title: string; body: string }; selfieGuest(name: string): { title: string; body: string };
    /** a cycle's bell, or the scooter's and the auto's horn, over the rider's head; a hop onto someone's back seat, over the passenger's */
    bell: string; honk: Record<Exclude<MountId, 'cycle'>, string>; hop: string;
    /** a gift dropped from Santa's sleigh, over the rider's head */
    gift: string;
    /** New Year (seasons/newYear), over the sender's head: a wish lantern's wish (crowd.ts NY_WISHES of them, sent as numbers in this
     *  order), the crackers, and the two cheers (NY_CHEERS) */
    ny: { wishes: string[]; chakkar: string; pot: string; rocket: string; cheers: Array<(year: number) => string> } };
  /** Votes for what ships next (data/hype.ts): each card's count, and the board's total with its leaders */
  hype: { vote: string; voted: string; support: string; supported: string; early: string; counted: string; count(n: number): string; total: string; top: string; none: string;
    /** MVIT World's upvotes under the total: the ⚙ drawer's number (everyone who voted for anything, once each) */
    upvotes(n: number): string; /** every student's Support Story together, as one feature on the leaderboard */ stories: string };
  /**
   * The Main Block tease's pattern at more places (world/teases.ts): closed doors ("Opening soon") and a trip to another campus at every bus in
   * the Bus Yard. `race`: where this campus stands among the trips (1 = most hyped); `raceNone`: nobody voted for any trip yet
   */
  teases: {
    doorTag: string;
    doors: Record<DoorId, { title: string; body: string }>;
    busTag: string;
    busTitle(name: string): string;
    buses: Record<TripId, { name: string; line: string }>;
    race(place: number, of: number): string;
    raceNone: string;
    /** a bus card's Share: the button, the message that goes with the link, and the fallback where there is no share sheet */
    share: { button(name: string): string; text(name: string): string; copied: string; copyPrompt: string };
    /** West Parking's parked two-wheelers and cars (world/teases.ts RIDE_SPOTS) */
    rideTag: string;
    rides: Record<RideId, { title: string; body: string }>;
    /** the Rock Beach tourist bus across the west road from the Black Steps (world/teases.ts BEACH_SPOT): its card and the hype lines it turns through */
    beach: { tag: string; title: string; body: string; board: string; lines: string[] };
  };
  /**
   * "Building in progress" where the surroundings stop for now (world/south/soonSpots.ts, ui/SoonNotice.tsx): shut doors, booms, the barricades.
   * `hype`: the gold line under it, one after the other, the same count in both voices
   */
  soon: { tag: string; places: Record<SoonId, { title: string; body: string }>; hype: string[] };
  /** The West Parking cycles (world/bicycle.ts): the first ride's hint, by keys and by touch, the bell's chip, parked for a scene, back on the stand */
  cycle: { on: { title: string; body: string }; touchOn: { title: string; body: string }; bell: string; parked: string; back: string;
    /** riding doubles (presence/pillion.ts): on the back seat, someone hopped on yours, and stepped off because the rider stopped or left */
    backOn: { title: string; body: string }; touchBackOn: { title: string; body: string }; hopped(name: string): { title: string; body: string }; riderOff(name: string): string; riderGone: string };
  /** Buy Me a Chai: the student maker's tip jar, in the ⚙ drawer and at the foot of the Campus Board. Never pushy */
  chai: { title: string; body: string; cta: string };
  /** the pill when a newer build is out (ui/UpdatePill.tsx): `found` the words, `tap` the reload, `later` the dismiss's label */
  update: { found: string; tap: string; later: string };
  npcs: Record<string, { quote: string; bio: string }>;
  daily: {
    dateline(date: string, number: number): string;
    /** a picture being shared (the brag card, the Christmas chit) */
    sharing: string;
    shared: string;
    saved: string;
    shareFailed: string;
    previous: string;
    next: string;
    close: string;
    goTo(n: number): string;
    /** in the footer: which page of the paper this is, over what is left of the briefing */
    page(n: number, of: number): string;
    backPage: string;
    /** the back page's notice board when nothing is on it, its row of numbers, and the campus tip of the day (one of `boot.tips`) */
    noNotices: string;
    stats: { title: string; visits: string; tasks: string; streak: string; attendance: string; days(n: number): string };
    campusTip: string;
    poll: string;
    voted: string;
    open: string;
    toGo(n: number): string;
    done: string;
    loading: string;
    /**
     * Today's edition (core/data/daily.ts): its cards in the paper. `fresh` is the word on the NEW dots (stand, classroom board, buttons),
     * `slip` the heading of the notice of the day on the campus board
     */
    today: {
      fresh: string;
      slip: string;
      note: string;
      notices: string;
      bytes: string;
      bytesIntro: string;
      read(source: string): string;
      concept: string;
      tip: string;
      code: string;
      wall: string;
    };
  };
  /** On any card that continues below the edge */
  more: string;
  canteen: {
    title: string;
    close: string;
    price(coins: number): string;
    short(coins: number): string;
    effect: { speed(percent: number): string; jump(percent: number): string; fresh(points: number): string; time(seconds: number): string };
    snacks: string;
    juices: string;
    juicesTab: string;
    earnTab: string;
    active: string;
    earnTitle: string;
    earnPaper(coins: number): string;
    earnBoard: string;
    /** the hand-off after an order: Anna's line (one in turn) and the caption */
    handoff: { lines: string[]; caption(name: string): string };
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
    /** for matches, where the pay depends on the rival */
    paysUpTo(coins: number, left: number): string;
    best(seconds: number): string;
    teams(sizes: number[]): string;
  };
  /** MVIT Ground League (core/league): the lobby, the curtain between campus and arena, and the arena's own HUD. No violent words: verify checks */
  league: {
    name: string;
    /** The Squad Lobby on the pitch: modes, the squad, the room code and the invite */
    squad: {
      title: string;
      modes: Record<'clash' | 'duo' | 'showdown' | 'practice', { name: string; sub: string }>;
      squad: string;
      rivals: string;
      bot: string;
      host: string;
      you: string;
      createRoom: string;
      joinCode: string;
      codePlaceholder: string;
      join: string;
      roomCode: string;
      copyInvite: string;
      copied: string;
      shareText(code: string): string;
      leaveRoom: string;
      connecting: string;
      online(n: number, seats: number): string;
      waitHost: string;
      start: string;
      /** An open seat's hover text and label for a screen reader: tap to sit there */
      take(team: string): string;
      open: string;
      bots: string;
      on: string;
      off: string;
      autofill: string;
      /** bots off, the teams as they stand: "2v1, players only" */
      playersOnly(blue: number, orange: number): string;
      needBoth: string;
      /** more friends than seats */
      bench(n: number): string;
      how: string;
      errors: Record<'offline' | 'notFound' | 'full' | 'hostLeft' | 'started', string>;
      lobby: string;
    };
    curtain: { sub: string; back: string };
    hud: { mode: string; team: { blue: string; orange: string }; leave: string; leaveHint: string; map: string; grid(n: number, name: string): string; grids: string[] };
    /** The in-match menu (⚙) and the Custom HUD editor for the phone kit */
    menu: { open: string; title: string; resume: string; customHud: string; customHint: string };
    hudEdit: {
      title: string;
      hint: string;
      controls: Record<'stick' | 'splash' | 'jump' | 'duck' | 'desk' | 'zoom' | 'dash' | 'gear' | 'map', string>;
      size: string;
      opacity: string;
      presets: { thumbs: string; claw: string };
      reset: string;
      done: string;
      orientation: { landscape: string; portrait: string };
      pick: string;
    };
    /** Phase 2A: the 4v4 splash-off against bots. Cleanliness, never health; soaked, never anything worse */
    match: {
      firstTo(n: number): string;
      go: string;
      clean: string;
      gear: Record<'paper' | 'bottle' | 'balloon', string>;
      /** one or two words, for a button */
      gearShort: Record<'paper' | 'bottle' | 'balloon', string>;
      desk: string;
      deskShort: string;
      crouch: string;
      stand: string;
      splash: string;
      /** desktop only: the keys, one line */
      keys: string;
      /** the two views a match allows, by camera mode */
      views: { third: string; first: string };
      zoom: string;
      /** the button says Jump in both voices */
      jump: string;
      /** the short burst (combatFeel.ts): one word on its button */
      dash: string;
      /** streaks, called out big (combatFeel.ts) */
      calls: Record<'double' | 'triple' | 'monsoon' | 'roll' | 'spotless', string>;
      /** laptop: before the mouse is captured, and when the browser will not capture it */
      aimPrompt: string;
      aimDrag: string;
      /** a phone held upright */
      rotate: string;
      rotateHide: string;
      /** for a screen reader: a splash came from this side */
      incoming: string;
      soaked: string;
      /** the slim kneeling pill: one line */
      soakedShort: string;
      waitLift: string;
      back(seconds: number): string;
      beingLifted(name: string): string;
      lift(name: string, touch: boolean): string;
      liftButton: string;
      crateReady: string;
      boost: string;
      you: string;
      feed: { soak(by: string, who: string): string; highFive(by: string, who: string): string; drum(by: string): string; crate(who: string): string };
      end: {
        blue: string;
        orange: string;
        draw: string;
        mvp: string;
        line(tags: number, hits: number, highFives: number): string;
        yours: string;
        again: string;
        back: string;
        /** a guest in a room waits for the host to start the next match */
        waitHost: string;
        lobby: string;
      };
    };
  };
  activity: {
    metres(n: number): string;
    quit: string;
    /** how to sprint, on a run against the clock: `touch` for the thumb stick */
    sprint(touch: boolean): string;
  };
  /** The player's condition, shared by all games */
  freshness: { label: string; value(n: number): string; steady: string; tired: string };
  /** `music`: the soundtrack's volume row in the settings (audio/soundtrack.ts); `muted`: what it says while the sound switch is off */
  sound: { on: string; off: string; music: string; musicVolume: string; muted: string };
  /** The full-screen switch, and the phone's sideways prompt */
  screen: { full: string; exit: string; rotate: string;
    /** the ⛶ button where landscape cannot happen: inside Instagram's or Facebook's own browser, or a phone that stays upright */
    inApp: string; turn: string; copy: string; copied: string; copyFail: string; close: string };
  /** Selfie Mode (core/selfie, ui/selfie): the HUD chip, the selfie controls, and the preview with its frames, looks and the way out */
  selfie: {
    button: string;
    /** the hint over the picture while framing */
    hint(touch: boolean): string;
    exit: string;
    shutter: string;
    poses: Record<SelfiePose, string>;
    reach: Record<SelfieReach, string>;
    frames: Record<SelfieFrame, string>;
    looks: Record<SelfieLook, string>;
    frameLabel: string;
    lookLabel: string;
    share: string;
    save: string;
    retake: string;
    done: string;
    /** after a share or a download, and the in-app browsers' way to keep it */
    shared: string;
    saved: string;
    longPress: string;
    /** the story's line above the address */
    invite: string;
    shareText(place: string): string;
  };
  /** The main block's lobby (ui/mainBlock): what the place is called, the Directory and the lift. Room names are not copy: core/data/mainBlockRooms.ts */
  lobby: {
    place: string;
    tagline: string;
    floors: Record<FloorId, string>;
    wing(id: Wing): string;
    directory: {
      title: string;
      intro: string;
      close: string;
      floors: string;
      /** heads the rooms a sign names without a number */
      also: string;
      note: string;
    };
    lift: {
      title: string;
      intro: string;
      close: string;
      floors: string;
      here: string;
      soon: string;
      hereNote: string;
      soonNote: string;
      open: string;
      classroom: string;
      classroomNote: string;
      concept: string;
      dodge: string;
    };
  };
  /** The Lift Carol, in the lift's window through Christmas week (seasons/christmas/carol.ts, ui/festive/CarolCard.tsx). `words`: a syllable a note, a phrase a row */
  carol: {
    title: string;
    note: string;
    play: string;
    stop: string;
    hint: string;
    muted: string;
    words: ReadonlyArray<readonly string[]>;
    progress(at: number, of: number): string;
    /** the share of clean notes, and how long the carol took */
    score(n: number, seconds: number): string;
    /** by stars: 1, 2, 3 */
    verdict: [string, string, string];
    again: string;
    share: string;
    saved: string;
    shareText: string;
    card: { place: string; dare: string };
  };
  /** The Secret Santa Parcel at the lobby's reception (seasons/christmas/fun.ts, ui/festive/ParcelWindow.tsx) */
  parcel: {
    title: string;
    /** the tag over the desk */
    desk: string;
    /** a toast, once a day */
    news: { title: string; body: string };
    close: string;
    /** what the sealed one says: your own, a friend's, a friend's opened after Christmas */
    sealed: Record<'mine' | 'friend' | 'late', string>;
    /** the button, by how often it was shaken */
    shake: [string, string, string];
    rattle: [string, string, string];
    from(who: string): string;
    tomorrow: string;
    late: string;
    share: string;
    saved: string;
    shareText: string;
    send: string;
    pick: string;
    back: string;
    copied: string;
    copyPrompt: string;
    /** what goes with the link: never says what is inside */
    sendText: string;
    mine: string;
    /** a link whose label is not one of ours */
    lost: { title: string; body: string };
    card: { head: string; dare: string };
    gifts: Record<ParcelId, { from: string; gift: string; note: string }>;
  };
  /** The campus postcard (core/selfie/postcard.ts, ui/selfie): the camera button's other mode, its frame, and the card before it is shared */
  postcard: {
    /** the HUD's camera button and its tooltip; the mode's own name; the way out of either mode */
    camera: string;
    cameraHint: string;
    button: string;
    exit: string;
    hint(touch: boolean): string;
    shapes: Record<CardFormat, string>;
    shapeLabel: string;
    nameLabel: string;
    nameOn: string;
    nameOff: string;
    share: string;
    save: string;
    shared: string;
    saved: string;
    /** under the buttons on a phone whose share sheet takes the picture */
    shareHint: string;
    /** on the picture itself, where the browser can neither share nor save a file (Instagram's own) */
    longPress: string;
    alt(place: string): string;
    /** the two places with a name of their own on the card; every other one is the campus's own (places) */
    places: Record<'tower' | 'tree', string>;
    /** the stamp on every card through Christmas week */
    xmas: { top: string; bottom(year: number): string };
  };
  /**
   * Sheru Bhai's VIP corner at the gazebo garden's steps (world/vipCorner.ts, SheruLayer.tsx): his name, the lines he says by turns while you
   * are near, the ones for Make It Rain and for a selfie with him, the locked Petition Box. Make It Rain is for show: never coins, attendance
   * or conduct, and the lines say so
   */
  sheru: {
    name: string;
    lines: string[];
    rain: string[];
    selfie: string[];
    petition: { title: string; body: string };
    /** a second Make It Rain inside the cooldown */
    rainWait: string;
    /** the button for it on his sofa and in a selfie beside him */
    rainButton: string;
  };
  /** Sitting on a bench (world/seats.ts). `any` fits every hour. The place of a line is also the name of its voice clip (audio/voiceClips.ts) */
  scenic: {
    standUp: string;
    /** every place on the bench is taken (world/seats.ts: three to a bench) */
    full: string;
    hideHud: string;
    hidden: { tap: string; key: string };
    nextLine: string;
    lines: Record<Landmark, Record<DayPart | 'any', string[]>>;
  };
  penFight: {
    title: string;
    intro: string;
    close: string;
    /** what the friend at the bench calls out */
    invite: string;
    rival: string;
    duo: { name: string; pitch: string };
    pays(coins: number): string;
    pens: string;
    stats: { weight: string; spin: string; grip: string };
    inHand: string;
    take: string;
    buy(coins: number): string;
    short(coins: number): string;
    orRank(title: string): string;
    start: string;
    you: string;
    player(n: number): string;
    round(n: number, last: boolean): string;
    yourTurn: string;
    rivalTurn(name: string): string;
    handoff(n: number): string;
    hint: string;
    aim: { ram: string; spin: string; cancel: string };
    leave: string;
    /** the scene picks a line by number, so both voices may have different counts */
    callouts: Record<CalloutKind, string[]>;
    won: string;
    lost: string;
    duoWon(n: number): string;
    cheer: { won: string[]; lost: string[]; duo: string[] };
    xp(n: number): string;
    coins(n: number): string;
    noCoins: string;
    bonus: Record<keyof typeof STYLE_XP, string>;
    newRank(title: string): string;
    toNext(xp: number, title: string): string;
    streak(n: number): string;
    rematch: string;
    change: string;
    share: string;
    rank: string;
    record(wins: number, matches: number): string;
    card: { title: string; headline(name: string): string; /** under the headline, by how the match went */ brag: Record<BragKind, string[]>; against(rival: string): string; withPen(pen: string): string; dare: string; footer: string; text(rival: string): string };
  };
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
    /** Today on Campus (data/dailyTasks.ts): the day's three, and what finishing them pays */
    daily: { title: string; tasks: Record<TaskId, string>; bonus(coins: number): string; allDone: string; none: string };
    /** The hero's wardrobe (data/wardrobe.ts) on the profile card */
    wardrobe: {
      title: string;
      items: Record<WearId, { name: string; blurb: string }>;
      buy: string;
      wear: string;
      takeOff: string;
      /** a milestone piece not reached yet */
      locked: string;
      /** the drawn characters are switched off (`?hero=0`) */
      heroOnly: string;
    };
  };
  toasts: {
    briefing: { title: string; body(coins: number): string };
    task(name: string, coins: number, left: number): { title: string; body: string };
    daily(coins: number, days: number, attendance: number): { title: string; body: string };
    wear(name: string): { title: string; body: string };
    milestone(id: MilestoneId): { title: string; body: string };
    voted: { title: string; body: string };
    snack(name: string): string;
    pen(name: string): { title: string; body: string };
    won(title: string, seconds: number, coins: number, best: boolean): { title: string; body: string };
    lost: Record<LossReason, { title: string; body: string }>;
  };
  festive: {
    star: string;
    /** the Christmas tree at APJ Space (seasons/christmas), its hint, and what it says when tapped (same count in both voices) */
    tree: string;
    treeHint: string;
    wishes: string[];
    /** the card after lighting a wish star, the wish link, and the picture */
    cardTitle: string;
    /** the fortune chits: pull one, another, share it; `chits` is CHIT_COUNT fortunes, the same ones in both voices */
    pull: string;
    again: string;
    chitTitle: string;
    chitFor(name: string, dept: string): string;
    share: string;
    shared: string;
    shareText(fortune: string, link: string): string;
    /** the postcard picture that goes with it (ui/festive/chitCard.ts) */
    card: { place: string; season: string; dare: string };
    /** the latest fortune, hanging on the tree */
    pinned(name: string): string;
    chits: Array<(name: string, dept: string) => string>;
    ring: string;
    snap: string;
    close: string;
    /** toasts: the day's first star (it pays), and the instant catch */
    lit(coins: number): { title: string; body: string };
    drop: Record<'star' | 'cake', { title: string; body: string }>;
    caught: Record<'star' | 'cake', (coins: number) => { title: string; body: string }>;
    /** a friend's wish link was opened; `friendLate`: after Christmas has gone home */
    friend(name: string, dept: string): string;
    friendLate(name: string, dept: string): string;
    waveBack: string;
    wavedBack(name: string): string;
  };
  /**
   * Santa's Sleigh Ride (seasons/christmas/sleighRide.ts): the sign by the pad (counting down before Dec 24, boarding, away on a lap, parked
   * after), the toasts, the pilot's captions (riders only, one per place on the lap) and the photo's place for a selfie on board
   */
  sleigh: {
    soon(days: number): string;
    parked: string;
    boarding(seconds: number, free: number): string;
    flying: string;
    boarded(seat: number, seconds: number): { title: string; body: string };
    full(seconds: number): { title: string; body: string };
    landed: { title: string; body: string };
    gone: { title: string; body: string };
    gift(coins: number): { title: string; body: string };
    pilot: string;
    captions: Record<CaptionKey, string>;
    skySelfie: string;
  };
  /**
   * New Year's Eve on campus (seasons/newYear, docs/NEW_YEAR_PLAN.md): the Celebrate bar (ui/festive/CelebrateBar.tsx) and its wish picker,
   * the toasts, the countdown chip and the HAPPY NEW YEAR card (ui/festive/NewYearCountdown.tsx), the selfie stamp and the lanterns pill
   */
  newYear: {
    bar: string;
    pickWish: string;
    back: string;
    lantern: string;
    chakkar: string;
    pot: string;
    rocket: string;
    sparkler: string;
    sparklerOff: string;
    cheer: string;
    lanternPaid(coins: number): { title: string; body: string };
    lanternUp: { title: string; body: string };
    wait(seconds: number): string;
    noRoom: string;
    showNow: { title: string; body: string };
    chip(left: string, year: number): string;
    /** under the big ten of our own midnight, where the world's countdowns name their city */
    home: string;
    nextShow(minutes: number): string;
    /** once a day while New Year is on, before the last evening's countdown chip takes over */
    on(year: number): { title: string; body: string };
    onAfter(year: number): { title: string; body: string };
    card: { title(year: number): string; body: string; close: string };
    /** the selfie's place line while New Year is on */
    stamp(year: number, place: string): string;
    lanterns(n: number): string;
  };
  /**
   * The World Countdown (seasons/newYear/world.ts, ui/festive/NewYearCountdown.tsx): every half hour somewhere on Earth reaches the new year. The
   * places, a line for some of them, the chip, the city's own card; a rehearsal asked of PT Sir; the midnight stamp; the lobby's 23:55 nudge
   */
  world: {
    places: Record<WorldPlaceId, string>;
    lines: Partial<Record<WorldPlaceId, string>>;
    /** `echo`: nobody's clock turns at this half hour, the last place gets an encore */
    chip(place: string, minutes: number, year: number, echo: boolean): string;
    soon(place: string, seconds: number, year: number, echo: boolean): string;
    /** under the big ten */
    ten(place: string, echo: boolean): string;
    title(place: string, echo: boolean): string;
    home(left: string): string;
    here: string;
    ask: string;
    rehearsal: { soon(seconds: number): string; ten: string; title: string; body: string };
    sir: { yes: { title: string; body: string }; busy: { title: string; body: string }; chasing: { title: string; body: string } };
    stampChip(left: string): string;
    stamp: { top: string; mid: string; bottom(year: number): string };
    lobby: { title(left: string): string; body: string; now: string; go: string; stay: string };
    /** over a classroom or a match, where nothing may be in the way */
    mini(left: string, year: number): string;
  };
  /** Chai Cheers (seasons/newYear/cheers.ts): three glasses, one great rocket, and the group postcard */
  chaiCheers: {
    shout: string;
    waiting: { title: string; body: string };
    three: { title: string; body: string };
    /** the campus fills the empty places: a student by name, Biscuit, or both */
    withStudent(name: string): { title: string; body: string };
    withDog: { title: string; body: string };
    withBoth(name: string): { title: string; body: string };
    snap: string;
  };
  /** Tomorrow's MVIT Daily at the lobby's reception (seasons/newYear/reception.ts, ui/festive/TomorrowWindow.tsx): a 2027 resolution, printed */
  tomorrow: {
    title: string;
    desk: string;
    news: { title: string; body: string };
    pick: string;
    close: string;
    again: string;
    share: string;
    saved: string;
    shareText: string;
    someone: string;
    picks: Record<ResolutionId, { pick: string; head(name: string): string; body: string; caption: string }>;
    page: { masthead: string; price: string; edition: string; exclusive: string; briefs: Array<{ head: string; body: string }>; dare: string };
    arrears: { title: string; body: string; go: string };
  };
  /** Arrear Clearance (core/activities/arrears.ts, arrearRun.tsx) and its "No Dues 2026" certificate (ui/festive/NoDuesWindow.tsx) */
  arrears: {
    title: string;
    pitch: string;
    hunt: string;
    shredIt: string;
    found(n: number, of: number): string;
    all: string;
    slips: Record<SlipId, { name: string; line: string }>;
    start: { title: string; body: string };
    sir: { title: string; body: string };
    caught(slip: string): { title: string; body: string };
    advice(seconds: number): { title: string; body: string };
    slow: { title: string; body: string };
    certificate: {
      office: string;
      title(year: number): string;
      certify: string;
      student: string;
      body: string;
      time(clock: string): string;
      best(clock: string): string;
      cleared: string;
      caught(times: number): string;
      small: string;
      dare: string;
    };
    share: string;
    saved: string;
    shareText: string;
    again: string;
    close: string;
  };
  /**
   * Pongal on campus (seasons/pongal), Jan 14 to 17: the name over the clay pot, the cheer over it as it boils over, what is on (told once a
   * day, by which of the four days it is), the pot's fortunes (PALAN_COUNT of them, the same ones in both voices) and the selfie's place line
   */
  pongal: {
    pot: string;
    cheer: string;
    greet: Record<PongalDay, { title: string; body: string }>;
    palanTitle: string;
    paid(coins: number): string;
    palan: string[];
    stamp(year: number, place: string): string;
  };
  /** The 5-message demo chat (docs/SUPABASE_PLAN.md, ui/chat/ChatSheet.tsx): only the addressee sees a note; after five, the vote card */
  chat: {
    message: string;
    title(name: string): string;
    only(name: string): string;
    empty: string;
    placeholder: string;
    send: string;
    why: Record<ChatRefusal, string>;
    /** the room's open chat (ui/chat/RoomChat.tsx): its button, its sheet, and muting one voice in it */
    room: { button: string; hint: string; title: string; only(others: number): string; quiet: string; empty: string; placeholder: string; mute(name: string): string; unmute(n: number): string };
    report: string;
    reported: { title: string; body: string };
    mute: string;
    unmute: string;
    muted(name: string): { title: string; body: string };
    from(name: string): string;
    petition: { title: string; body: string };
  };
  /** Direct 1v1 duels from a live player's card (core/duel, ui/DuelBar.tsx): the buttons, the invite, its answer and the way back */
  duel: {
    /** the buttons on a card */
    ask: Record<DuelGame, string>;
    game: Record<DuelGame, string>;
    /** the one who invited, waiting */
    waiting(name: string): string;
    cancel: string;
    /** the one invited */
    asks(name: string, game: string): string;
    accept: string;
    decline: string;
    secs(n: number): string;
    /** how an invite ended, on the bar for a moment */
    notes: Record<DuelNote, (name: string) => string>;
    /** why the buttons on a card are off */
    blocked: Record<DuelBlock, string>;
    /** the same, in a word or two, on the card under the buttons */
    why: Record<DuelBlock, string>;
    again(s: number): string;
    /** Pen Fight's "Choose a match": the live players on campus, each to challenge */
    challenge: string;
    challengeOne: string;
    nobody: string;
    /** in the match */
    connecting(name: string): string;
    theirTurn(name: string): string;
    won(name: string): string;
    lost(name: string): string;
    left(name: string): string;
    backIn(n: number): string;
    /** a 1v1 League duel, before the match */
    ground(name: string): string;
    noShow(name: string): string;
  };
  /** Campus Conduct and the ID lanyard (data/conduct.ts) */
  conduct: {
    /** the meter's name; Local names it after the player's style */
    meter(style: AvatarStyle): string;
    tiers: Record<ConductTier, string>;
    tierHint: Record<ConductTier, string>;
    idOn: string;
    idOff: string;
    wearId: string;
    removeId: string;
    idHint: string;
    /** the big stamp when the meter moves; one line is picked in turn */
    banner: Record<ConductReason, string[]>;
    bonus(coins: number): { title: string; body: string };
  };
  /** The campus guards (world/guards.ts). They speak through toasts; `style` picks how Local mode addresses the player */
  guards: {
    names: Record<GuardId, string>;
    check(style: AvatarStyle): { title: string; body: string };
    remind(style: AvatarStyle): { title: string; body: string };
    skip: { title: string; body: string };
    dig: { title: string; body: string };
    found: { title: string; body: string };
    snap: { title: string; body: string };
    salute: { title: string; body: string };
    squint: { title: string; body: string };
    spotted: Record<'parking' | 'ground', { title: string; body: string }>;
    caught: Record<'parking' | 'ground', { title: string; body: string }>;
    escaped: { title: string; body: string };
    smoothed: { title: string; body: string };
    alert: { title: string; body: string };
    unhook: { title: string; body: string };
    unhookSeen: { title: string; body: string };
    /** tapped while nothing is going on */
    chat: Record<GuardId, (style: AvatarStyle) => string>;
    /** what a student says when your meter is low, in place of their usual line */
    tease: string[];
  };
  /** A snack in the hand (canteen/carry.ts): the chip, its button, and what is said when it is finished */
  carry: {
    eat: string;
    drink: string;
    /** the chip's tooltip and screen-reader label */
    hint(name: string): string;
    ate(name: string): string;
    /** ordering again with a snack still in hand: that one is finished first */
    swap(name: string): string;
  };
  /** Biscuit, the canteen dog (world/dog.ts). Lists are said one after another */
  dog: {
    name: string;
    noticed: { title: string; body: string };
    fed: Array<{ title: string; body: string }>;
    pat: Array<{ title: string; body: string }>;
    winded: { title: string; body: string };
    lost: { title: string; body: string };
    back: { title: string; body: string };
    home: { title: string; body: string };
    horn: { title: string; body: string };
    whistle: { title: string; body: string };
  };
  /** The look editor (ui/LookSheet.tsx) and its button on the profile card */
  look: {
    open: string;
    /** under the button: the original is always kept; and why it waits on a seat or a ride */
    note: string;
    standFirst: string;
    title: string;
    dragTouch: string;
    dragMouse: string;
    tabs: Record<'sets' | 'shirt' | 'trousers' | 'hair' | 'extras', string>;
    groups: Record<'colour' | 'pattern' | 'second' | 'cut' | 'cap' | 'bag', string>;
    presets: Record<PresetId, string>;
    weaves: Record<Weave, string>;
    cuts: Record<Cut, string>;
    colours: typeof LOOK_COLOURS;
    heroOnly: (look: string) => string;
    original: string;
    surprise: string;
    done: string;
  };
  /** The same editor for the girl and the neutral character (ui/FigureSheet.tsx): what they have that the OG has not */
  figure: {
    /** under the button on the profile card */
    note: string;
    tabs: Record<'sets' | 'face' | 'hair' | 'clothes' | 'extras', string>;
    groups: Record<'skin' | 'eyes' | 'mouth' | 'beard' | 'cut' | 'colour' | 'outfit' | 'top' | 'bottom' | 'shoes' | 'frames', string>;
    sets: Record<FigureSet, string>;
    /** the skin tones, from the lightest (1) to the deepest */
    tone: (n: number) => string;
    eyes: Record<(typeof EYES)[number], string>;
    mouth: Record<(typeof MOUTHS)[number], string>;
    beard: Record<(typeof BEARDS)[number], string>;
    hair: Record<(typeof HAIR_STYLES)[number], string>;
    outfit: Record<(typeof OUTFITS)[number], string>;
    shoes: Record<(typeof SHOES)[number], string>;
    frames: Record<(typeof FRAMES)[number], string>;
    colours: typeof FIGURE_COLOURS;
    reset: string;
  };
  /** The Campus Ride (core/ride): the curtain, the choice of vehicle, the HUD, the stops with three errands each and what is said there, the card */
  ride: {
    name: string;
    curtain: { sub: string; back: string };
    pick: { title: string; sub: string; mode: string; choose: string; vehicles: Record<RideVehicleId, { name: string; line: string; /** its line for the free ride */ free: string }>; view: { first: string; chase: string }; best(score: number): string; start: string };
    /**
     * Riding about the campus with nobody waiting: the second choice on the sheet, and the HUD on whatever is ridden there (the scooter and the auto parked by
     * the Main Gate, the West Parking cycles)
     */
    free: { title: string; sub: string; start: string; bell: string; off: string; auto: string; autoLong: string; air(seconds: number): string; on: Record<Exclude<MountId, 'cycle'>, { title: string; body: string }>; touchOn: Record<Exclude<MountId, 'cycle'>, { title: string; body: string }>; parked: string; back: string };
    /** Out of the arch and down NH332 to Thiruvandarkoil (core/highway): the way card, what is said on the way, the finish, and a walker at the open gap */
    highway: {
      /** the corner plate, while you are out there */
      plate: { title: string; line: string };
      places: Record<WayId, string>;
      /** on reaching each */
      reached: Record<WayId, string>;
      walk: { title: string; body: string };
      km(metres: number): string;
      best(time: string): string;
      chain(n: number): string;
      slip: string;
      home: string;
      sure: string;
      card: { line(time: string): string; newBest: string; near(n: number): string; top(kmh: number): string; on: string };
    };
    leave: string;
    hud: { bell: string; metres(n: number): string; gas: string; boost: string; brake: string; /** the brake's label standing still */ reverse: string; horn: string; view: string; /** back onto the road, when wedged */ reset: string };
    /** on the sign, under how far off it is; `now` in place of the distance once you are at the turn */
    cues: Record<CueKind | 'now', string>;
    keys: string;
    touchHint: string;
    stations: Record<StationId, string>;
    errands: Record<StationId, string[]>;
    /** on reaching the stop, one for each errand */
    done: Record<StationId, string[]>;
    calls: { go: string; near: string[]; oncoming: string; seconds(n: number): string; bump: Record<TrafficKind, string>; /** what a bump costs in the Rush, after its line */ lost: string; wall: string; air: string; /** gone over, by what did it, and back on again: one of them each time */ fall: Record<FallWhy, string[]>; up: string[]; low: string; over: string };
    ranks: Record<RideRank, { stamp: string; line: string }>;
    card: { title: string; best(score: number): string; newBest: string; stops: string; near: string; chain: string; again: string };
  };
  /**
   * The Main Block classroom (core/classroom): the tease at the Main Block's doors, the curtain, the door view's two choices and Leave, the
   * Digital Board and the back bench (Last Bench Dodge)
   */
  classroom: {
    name: string;
    /** the Main Block's card, with its vote: at the glass doors (`body`), and at a corridor's closed doors in the lobby (`wing`) */
    tease: { tag: string; title: string; body: string; wing(id: Wing): string; go: string };
    /** once per device, a one-line toast soon after arriving on campus: the classroom is open */
    news: string;
    curtain: { sub: string; back: string };
    door: { title: string; hint(touch: boolean): string; board: string; bench: string; leave: string; challenge: string };
    back: string;
    /** the Digital Board: Concept of the Day (core/data/concepts.ts holds the concepts themselves, in both voices) */
    /** `today`: the first pill, the concept everyone gets that day */
    board: { title: string; today: string; depts: string; example: string; loading: string; keys: string };
    /** Last Bench Dodge (core/classroom/rules.ts): the HUD, the touch kit, the moments, the scorecard */
    dodge: {
      score: string;
      best: string;
      /** the banner as a wave starts: 1 the second lecturer, 2 the third */
      wave(n: number): string;
      /** the score panel's short wave tag, from the wave's index */
      waveTag(n: number): string;
      keys: string;
      touchHint: string;
      left: string;
      right: string;
      duck: string;
      cover: string;
      /** the notebook before it unlocks, at score `n` */
      locked(n: number): string;
      unlocked: string;
      close: string;
      blocked: string;
      out: string;
      card: {
        title: string;
        score: string;
        best: string;
        newBest: string;
        close: string;
        blocks: string;
        wave: string;
        retry: string;
        back: string;
        /** a line for the score: the first whose `upTo` is at least the score */
        lines: ReadonlyArray<{ upTo: number; text: string }>;
      };
      /** the global scorecard on the card (functions/api/board): Personal Best, Global #1 and the Top 10, Today or All-Time */
      board: {
        title: string;
        today: string;
        all: string;
        top: string;
        newTop: string;
        empty: string;
        /** a name that is missing or filtered */
        explorer: string;
        preview: string;
      };
    };
    /** Last Bench Dodge 1v1, Throw vs Dodge (core/classroom/duelDodge.ts): the bar, the thrower's kit, the result card */
    duel: {
      vs: string;
      half(n: number): string;
      throws(name: string): string;
      youThrow: string;
      youDodge: string;
      swap: string;
      lives: string;
      kinds: Record<ThrowKind, string>;
      lanes: Record<Lane, string>;
      power: string;
      throwKeys: string;
      dodgeKeys: string;
      refused: Record<ThrowWhy, string>;
      hit: string;
      /** the thrower's callout on a hit: the points it scores */
      hitRival(points: number): string;
      /** the third hit: on the dodger's screen, and on the thrower's */
      out: string;
      outRival(name: string): string;
      dodged: string;
      result: {
        title: string;
        won: string;
        lost(name: string): string;
        draw: string;
        by: Record<'score' | 'hits' | 'close' | 'draw', string>;
        dodges: string;
        hits: string;
        survived: string;
        total: string;
        coins: string;
      };
      leave: string;
      challengeSub: string;
    };
  };
  /**
   * The MVIT Auditorium (core/auditorium): the curtain, the door view's choices, MVIT Culturals' Open Mic & Hype Stage (the acts, the play HUD,
   * the scorecard) and the LED screen over the stage
   */
  hall: {
    name: string;
    curtain: { sub: string; back: string };
    door: { title: string; hint(touch: boolean): string; perform: string; watch: string; leave: string };
    back: string;
    pick: { title: string; sub: string; acts: Record<'dance' | 'mimicry' | 'pitch' | 'standup', { name: string; line: string }> };
    play: { hype: string; score: string; combo(n: number): string; ready: string; tap: string; keys: string; grade: { perfect: string; good: string; miss: string; stray: string } };
    card: { pass: string; fail: string; score(n: number): string; hits(h: number, n: number): string; paid: string; encore: string; acts: string; leave: string };
    watch: { title: string; body: string; perform: string };
    screen: { banner: string; sub: string; votes: string };
  };
  /** Gully Cricket: Super Over (core/activities/superOver): the scoreboard, the two shots, the calls, the commentary, the card */
  superOver: {
    target(n: number): string;
    need(runs: number, balls: number): string;
    wickets(n: number, of: number): string;
    ready: string;
    ground: string;
    loft: string;
    groundHint: string;
    loftHint: string;
    keys: string;
    calls: Record<'six' | 'four' | 'two' | 'one' | 'dot' | 'bowled' | 'caught', string>;
    lines: { big: string[]; out: string[]; quiet: string[] };
    card: { won: string; lost: string; score(runs: number, target: number, wickets: number): string; paid: string; again: string; leave: string };
  };
  /** PT Sir (world/ptSir.ts): the chase, the cut-scene and the redemption lap (activities/ptLap.ts) */
  pt: {
    name: string;
    /** the name card in the cut-scene */
    role: string;
    /** `touch`: the hint is the thumb stick's, not Shift */
    spotted(touch: boolean): { title: string; body: string };
    /** after his hours, a meter below 50: the Night Duty patrol is sent for you */
    nightDuty(touch: boolean): { title: string; body: string };
    /** the HUD warning while the meter is below 50 (on patrol by day, Night Duty after hours) and while he chases */
    /** `hidden`: he chases, but a corner hides you from him */
    warning: { patrol: string; night: string; rounds: string; chase(touch: boolean): string; hidden: string; label: string };
    /** one short line over the picture as you slip out of his sight, or out of his hands */
    cue: Record<PtCallout, { title: string; body: string }>;
    escaped: Record<'gap' | 'time', { title: string; body: string }>;
    /** the subtitles of the three beats */
    cut: [string, string, string];
    skip: string;
    lapTitle: string;
    lapPitch: string;
    /** the objective on the activity card; the last gate is the start line */
    gate(n: number, total: number): string;
    /** sideline shouts at gates 2, 4 and 6 */
    shouts: [{ title: string; body: string }, { title: string; body: string }, { title: string; body: string }];
    done(seconds: number): { title: string; body: string };
    withDog: { title: string; body: string };
    slow(touch: boolean): { title: string; body: string };
    bail: { title: string; body: string };
  };
}

/** The end of the Jingle Bells chorus (1857), a syllable a note: the same in both voices (carol.ts CAROL_PHRASES) */
const CAROL_WORDS: ReadonlyArray<readonly string[]> = [
  ['Jin', 'gle', 'bells'],
  ['jin', 'gle', 'bells'],
  ['jin', 'gle', 'all', 'the', 'way'],
  ['Oh', 'what', 'fun', 'it', 'is'],
  ['to', 'ride', 'in', 'a'],
  ['one', 'horse', 'o', 'pen', 'sleigh'],
];

const GENERAL: Copy = {
  vibe: { group: 'Language style', general: 'General', local: 'Local', localFull: 'Local (Tanglish)' },
  places: {
    courtyard: { tagline: 'A seated Buddha, heart of campus' },
    main_block: { tagline: 'Open-air steps, deck and lawn' },
    entrance: { tagline: 'Walk in, the campus is open' },
    avenue: { tagline: 'Shade down to the main road' },
    gazebo: { tagline: 'A domed pavilion among croton beds' },
    auditorium: { tagline: 'Blue arches and a shaded veranda' },
    open_ground: { tagline: 'Red earth, football and cricket beside the blue sheds' },
    bus_yard: { tagline: 'Where the yellow college buses wait' },
    pond: { tagline: 'Egrets and kingfishers by quiet water' },
    central_park: { tagline: 'Sweeping paths round a wire globe' },
    parking: { tagline: 'Parking behind the left wing' },
    canteen: { tagline: 'Tea, snacks and the campus board' },
  },
  weather: {
    hint: 'The weather forecast around the campus, this hour',
    kinds: { clear: 'Clear', partly: 'Some cloud', cloudy: 'Cloudy', fog: 'Fog', drizzle: 'Drizzle', rain: 'Rain', storm: 'Thunderstorm' },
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
    fastShort: 'Smooth',
    fullShort: 'High',
    fastHint: 'Lighter graphics, steadier frames. Best on phones',
    fullHint: 'Full detail. Pick Smooth if the campus stutters',
    cinemaShort: 'Cinema',
    cinemaHint: 'Soft shade in the corners, glow, mist and film colours on top of High. For a computer with a good graphics card',
    profileHint: 'Your profile and progress',
    online: 'online',
    onlineHint: (n) => (n === 1 ? 'Only you on campus right now' : `${n} students on campus right now, you included`),
    onlineSplit: (here, total) => `${here} in this view · ${total} total`,
    netRoom: (ms) => (ms === null ? 'DO Room' : `DO Room · ${ms} ms`),
    netPeer: (channel) => `PeerJS · ch${channel + 1}`,
    netWhy: (why) => `Room unavailable (${why}): on PeerJS`,
    crashTitle: 'Something broke (Preview only). Screenshot this:',
    crashReload: 'Reload',
    crashClose: 'Close',
    testLane: (lane) => `Test channel "${lane}": only players on this test link are here`,
    talkTo: (name) => `Talk to ${name}`,
    waveAt: (name) => `👋 Wave at ${name}`,
    chatWith: (name) => `💬 Chat with ${name}`,
    settings: {
      title: 'Settings',
      voice: 'Language style',
      graphics: 'Graphics',
      close: 'Close settings',
      upvote: {
        title: 'Upvote MVIT World',
        button: 'Upvote the Game',
        done: 'Upvoted',
        count: (n) => (n === 1 ? '1 upvote' : `${n} upvotes`),
        liked: 'What do you like most?',
        reactions: { campus: 'Campus Looks Real', league: 'Ground League Mass', controls: 'Smooth Controls' },
      },
    },
    spots: { parcel: 'Open Secret Santa parcel', tomorrow: 'Tomorrow’s paper', paper: 'Read The MVIT Daily', canteen: 'Order at the canteen', board: 'See the campus board', pens: 'Pen fight', sit: 'Sit', horn: 'Press the horn', pattani: 'Prof. Bora', 'wear-id': 'Wear ID card', feed: 'Feed Biscuit', pat: 'Pat Biscuit', league: 'Ground League desk', wish: 'Light a Wish Star', bell: 'Ring Christmas Bell', rain: 'Make It Rain', petition: 'Petition Box', classroom: 'Go to Class', directory: 'Read the directory', lift: 'Use the lift', cricket: 'Bat a Super Over', ride: 'Ride Cycle', 'ride-scooter': 'Ride Scooter', 'ride-auto': 'Drive Auto', 'ride-moto': 'Ride Motorbike', 'ride-home': 'Back to MVIT', rush: 'Campus Ride', 'get-off': 'Get off', 'hop-on': 'Hop on Back', 'hop-off': 'Dismount', 'sleigh-board': "Board Santa's Sleigh", 'sleigh-again': 'Fly Again ✨', 'sleigh-off': 'Step off', 'sleigh-gift': 'Drop Gift 🎁', celebrate: '🎆 Celebrate', postcard: 'Take a Postcard', pongal: 'Shout Pongalo Pongal! 🌾' },
    controls: { walk: 'walk', run: 'hold to run', toggle: 'keep running', jump: 'jump', look: 'look around', view: 'change view' },
    pace: { walk: 'Walk', run: 'Run', hint: 'Walk or run. R switches; Shift runs while held' },
    jump: 'Jump',
    kick: 'Kick',
    kickHint: 'Kick the stone',
    nextView: (now, next) => `Camera view: ${now}. Switch to ${next}`,
    viewKey: (hint) => `${hint}. Press V for the next view`,
  },
  map: { title: 'Campus map', intro: 'Tap a place to go straight there.', open: 'Open campus map', close: 'Close map' },
  play: {
    now: 'Play now',
    places: 'Places',
    names: { pens: 'Pen Fight', league: '1v1 League', dodge: 'Bench Dodge', tree: 'Christmas Tree', postcard: 'Postcard Spot', rush: 'Campus Ride' },
    meet: (name) => `Say hi to ${name}`,
    close: 'Hide this hint',
  },
  arrival: {
    title: 'Walk around MVIT',
    intro: 'You arrive at the main gate, with the courtyard straight ahead. Security will ask for your ID.',
    name: 'Your name',
    dept: 'Department (sets your shirt colour)',
    enter: 'Enter campus',
    back: 'Back to campus',
    fallbackName: 'Explorer',
    style: 'Avatar style',
    styles: { boy: 'Boy', girl: 'Girl', neutral: 'Neutral' },
  },
  boot: {
    stages: { scripts: 'Opening the gate', world: 'Building the campus', picture: 'Lighting up the blocks' },
    tips: [
      'Tea at the canteen makes you faster for a minute. Bajji is faster still, but not for long.',
      'Wear your ID at the Main Gate: security keeps a register, and a memory.',
      'Read The MVIT Daily: a finished briefing pays canteen coins.',
      'Biscuit the canteen dog follows anyone who shares a samosa.',
      'Ground League: duck behind cover, and High-Five a kneeling teammate back up.',
      'Sit on any bench and let the campus go by. Every spot has its own sounds.',
      'PT Sir walks the Sports Ground. One full lap clears a bad record.',
    ],
  },
  title: {
    menu: { enter: 'Enter campus', league: 'Ground League', customize: 'Customize', settings: 'Settings', credits: 'Credits', teaser: '▶ Teaser' },
    leagueTag: '4v4',
    inApp: 'Tap ⋯ → Open in Chrome/Safari for smooth play',
    inAppHide: 'Hide this tip',
    name: 'Name',
    dept: 'Dept',
    avatar: 'Look',
    version: 'Beta 1.3 · made by students',
    visits: (n) => `${n} visits`,
    back: 'Back',
    settings: { voice: 'Language style', graphics: 'Graphics', sound: 'Sound', screen: 'Full screen' },
    credits: {
      title: 'Credits',
      lines: [
        'A fan-made walk around MVIT, Puducherry, made by students for students. Not an official app of the college.',
        'Every character is original: no real person is portrayed.',
        'Built with three.js, React and Web Audio. No ads, no logins.',
        'Tech bytes in The MVIT Daily are headlines from Hacker News and DEV, each with its link.',
        'Roads around the campus: © OpenStreetMap contributors, under the Open Database Licence.',
        'Weather over the campus: forecast by Open-Meteo.com, CC BY 4.0.',
      ],
    },
    customize: { title: 'Customize', intro: 'Your name, your department colour and your look. The avatar at the gate changes as you pick.' },
  },
  person: {
    wave: 'Wave',
    waved: (name) => `You waved at ${name}`,
    wavedAt: (name) => ({ title: `${name} waved at you`, body: 'Walk up and wave back.' }),
    close: 'Close student profile',
    soon: 'Coming soon',
    story: (name) => ({ title: `Talk with ${name}`, body: `${name} has a story and a quest on the way. Back it, and the most supported one ships next.` }),
    live: 'On campus now',
    bump: '🤜🤛 Send Hype / Fist Bump',
    bumpSent: (name) => `Fist bump sent to ${name}`,
    bumped: (name) => ({ title: `${name} sent you a fist bump!`, body: 'Walk up and send the hype back.' }),
    says: 'Say something. It pops up over your head',
    lines: ['Up for a match?', 'Canteen break?', 'You are on fire!', 'Go mark attendance!'],
    phrases: ['👋 Yo!', '📸 Selfie?', '🏫 Come to class!', '🏏 Ground League?', '🚌 Vote my bus!', '🏃 PT Sir is coming!'],
    sayBar: 'React',
    sayHint: 'Quick phrases: a bubble over your head that everyone near sees',
    emotes: {
      point: { icon: '👉', label: 'Point', say: '👉 You! Yes, you!' },
      wave: { icon: '👋', label: 'Wave', say: '👋 Hey there!' },
      laugh: { icon: '😂', label: 'Laugh', say: '😂 Stop, I give up!' },
      hype: { icon: '🔥', label: 'Hype', say: '🔥 Let us gooo!' },
      pt: { icon: '🏃', label: 'PT Sir!', say: '🏃 PT Sir! Run!' },
      duel: { icon: '⚔️', label: '1v1?', say: '⚔️ 1v1? Right now!' },
      pongal: { icon: '🍚', label: 'Pongalo Pongal!', say: '🍚 Pongalo Pongal!' },
    },
    reactHint: 'Quick reactions: your student acts it out, and everyone near sees it',
    reactClose: 'Close the reactions',
    pointed: { sir: 'Me? Ground. Ten rounds.', students: ['Me? No way!', 'It was not me!', 'I was in the library!', 'Ask the other one!'] },
    standoff: { shout: 'IT WAS HIM!', snap: 'Snap Postcard' },
    santa: {
      shout: "WHO'S THE\nREAL SANTA?",
      ask: "🎅 Who's the real Santa?",
      sir: 'Santa? Santa also runs. Ten rounds.',
      students: ['Me? I am on a gift budget of zero.', 'Not me! Check his beard.', 'Santa has attendance. I do not.', 'Real Santa is at the canteen!'],
      dog: 'Woof! (He is wearing the hat. Case closed.)',
    },
    greet: {
      shake: { button: '🤝 Handshake', offer: '🤝 Handshake?', yes: '🤝', invite: (name) => `${name} is holding out a hand`, accept: 'Shake hands 🤝', sent: (name) => `Hand held out to ${name}` },
      bump: { button: '🤜 Fist bump', offer: '🤜 Fist bump?', yes: '🤜💥🤛', invite: (name) => `${name} wants a fist bump`, accept: 'Bump it 🤛', sent: (name) => `Fist out for ${name}` },
      selfie: { button: '📸 Selfie together', offer: '📸 Selfie together?', yes: '📸✌️', invite: (name) => `${name} wants a selfie with you`, accept: 'Jump in 📸', sent: (name) => `Selfie invite sent to ${name}` },
    },
    together: 'Together',
    tooFar: (name) => `Walk up to ${name} first`,
    later: 'Not now',
    selfieJoined: (name) => ({ title: `${name} jumped into your selfie!`, body: 'They are beside you. Hit the shutter 📸' }),
    selfieGuest: (name) => ({ title: `You are in ${name}'s selfie`, body: 'Smile and wave! Walk off when you are done.' }),
    bell: '🔔 Tring tring!',
    honk: { scooter: '🛵 Peep peep!', auto: '🛺 Paam paam!', moto: '🏍️ Paaaam!' },
    hop: '🚲 Doubles!',
    gift: '🎁 Gift drop!',
    ny: {
      wishes: ['🏮 Top grades!', '🏮 Dream placement!', '🏮 Health for family', '🏮 Friends forever', '🏮 No more backlogs!', '🏮 A trip together'],
      chakkar: '🎇 Chakkar!',
      pot: '🎇 Flower pot!',
      rocket: '🚀 Rocket up!',
      cheers: [(year) => `🎉 Happy New Year ${year}!`, () => '🥂 Cheers, everyone!'],
    },
  },
  hype: {
    vote: '🔥 Hype',
    voted: '🔥 Hyped',
    support: 'Support Story 🔥',
    supported: 'Supported 🔥',
    early: 'Vote to unlock early',
    counted: 'Your vote is in',
    count: (n) => `${n} 🔥`,
    total: 'Total Campus Hype',
    upvotes: (n) => `👍 ${n === 1 ? '1 upvote' : `${n} upvotes`} for MVIT World`,
    top: 'Top hyped features',
    none: 'No hype yet. Cast the first vote below.',
    stories: 'NPC Stories & Quests',
  },
  teases: {
    doorTag: 'Opening soon',
    doors: {
      auditorium: { title: 'MVIT Auditorium', body: 'Culturals, symposiums and the farewell stage are being set up inside. Hype it to open these doors first.' },
      dining: { title: 'Hostel Dining Hall', body: 'Long tables, hot meals and the dinner rush are still cooking. Vote if you want a seat.' },
      labs: { title: 'Department Labs', body: 'Workstations, circuit benches and workshops behind this door. Your hype decides what opens next.' },
      library: { title: 'Central Library', body: 'A quiet reading hall, reference shelves and old question papers. Coming soon.' },
      hostel: { title: 'Hostel Block', body: 'Rooms, the terrace and late-night stories. The warden says not yet.' },
    },
    busTag: 'Coming soon? Hype it!',
    busTitle: (name) => `Bus to ${name}`,
    buses: {
      smvec: { name: 'SMVEC', line: 'Our sister campus at Madagadipet, one bus ride away.' },
      mec: { name: 'Mailam Engineering College', line: 'Out to Mailam near Villupuram, a sister campus of the group.' },
      takshashila: { name: 'Takshashila', line: 'Road trip to Takshashila University at Ongur, near Tindivanam.' },
      smvmch: { name: 'SMVMCH', line: 'The medical college and hospital, right next door.' },
      ptu: { name: 'PTU (PEC)', line: 'Puducherry Technological University at Kalapet, the old PEC.' },
      pu: { name: 'Pondicherry University', line: 'The big green campus at Kalapet.' },
      nitpy: { name: 'NIT Puducherry', line: 'All the way down to Karaikal.' },
      svcet: { name: 'SVCET', line: 'Sri Venkateshwaraa College of Engineering & Technology.' },
      rgcet: { name: 'RGCET', line: 'Rajiv Gandhi College of Engineering & Technology.' },
      acet: { name: 'Achariya (ACET)', line: 'Achariya College of Engineering Technology.' },
      ccet: { name: 'Christ College (CCET)', line: 'Christ College of Engineering and Technology.' },
      smvas: { name: 'SMV Arts, Pharmacy & Poly', line: "The group's arts, pharmacy and polytechnic campuses." },
    },
    race: (place, of) => `#${place} of ${of} in the race for the next campus`,
    raceNone: 'No votes yet. Start the race for the next campus!',
    share: {
      button: (name) => `Get your friends to vote for ${name}`,
      text: (name) => `Help ${name} win the race for the next campus in MVIT World! Walk up to its bus and hype it:`,
      copied: 'Link copied!',
      copyPrompt: 'Copy this link',
    },
    rideTag: 'Coming soon. Hype it!',
    rides: {
      bikes: { title: 'Bikes & Scooters Coming Soon', body: 'A kick-start, a lap of the campus road and a parking slot of your own. Hype it and the keys come sooner.' },
      cars: { title: 'Cars Coming Soon', body: 'Driving lessons round the campus, Prof. Bora approved. Hype it to get behind the wheel first.' },
    },
    beach: {
      tag: 'Trip bus · Coming soon',
      title: 'Rock Beach Trip',
      body: "Pondy's Rock Beach at sunset: the promenade, the Gandhi statue, sea breeze and an ice cream. The bus is parked and ready. Hype it and the trip leaves sooner.",
      board: 'ROCK BEACH · COMING SOON',
      lines: ['Window seat by the sea, anyone?', 'Sunset on the promenade, the whole gang on one bus.', 'The driver says: enough votes and we leave.'],
    },
  },
  soon: {
    tag: 'Building in progress · Coming soon',
    places: {
      eastRoad: { title: 'Road Behind the College', body: 'The boom stays down while we build the road round the medical college.' },
      westRoad: { title: 'Super Speciality Road', body: 'This road goes to the SMV Super Speciality Hospital. We are still building the way there.' },
      hospital: { title: 'SMVMCH Hospital Block', body: 'The front is ready. The inside is still being built, and these doors open soon.' },
      college: { title: 'SMVMCH Medical College', body: 'The plaza and the portico are yours to explore. The inside is still being built.' },
      temple: { title: 'Vinayagar Temple', body: 'The hall is open to walk through. The shrine opens in a coming update.' },
      garden: { title: 'Sunken Garden', body: 'Brick paths, white walls and a small pond, just over this wall. Soon you can walk in.' },
      canteen: { title: 'Nandhini Canteen', body: 'The counter is up and the menu is on its way. Soon you can grab a bite right here.' },
      court: { title: 'College Court', body: 'Walk in under the big frame today. The corridors and classrooms behind it come next.' },
      wing: { title: 'College Wing', body: 'Walls, balconies and blue pillars are up. The rooms inside are still being built.' },
      backGate: { title: 'Main Block Back Gate', body: 'The red tower and its balconies are up. The doors stay shut until the inside is ready.' },
    },
    hype: ['The campus keeps growing. Come back soon!', 'Bring your gang. More opens soon!', 'Be the first one in when it opens!', 'This is only the trailer. Stay tuned!'],
  },
  cycle: {
    on: { title: 'Cycle out!', body: 'W to pedal, A D to steer, S to brake, Space to sprint, H for the bell, V for the view, E to get off.' },
    touchOn: { title: 'Cycle out!', body: 'Left thumb steers, right thumb pedals. 🔔 rings the bell, Get off when you are done.' },
    bell: 'Bell',
    parked: 'Your cycle is parked right here.',
    back: 'Your cycle went back to the West Parking stand.',
    backOn: { title: 'Riding doubles!', body: 'Drag to look around, P for a selfie, B to react, E to step off.' },
    touchBackOn: { title: 'Riding doubles!', body: 'Drag to look around, 📸 for a back-seat selfie, Dismount to step off.' },
    hopped: (name) => ({ title: `${name} hopped on your back seat!`, body: 'Riding doubles. Get off and they step down too.' }),
    riderOff: (name) => `${name} got off the cycle, so you stepped down.`,
    riderGone: 'Your rider left, so you stepped down safely.',
  },
  update: { found: 'Update available', tap: 'Tap to reload', later: 'Later' },
  chai: {
    title: 'Made by a student',
    body: 'MVIT World is free and built after classes. If it made you smile, a chai keeps the next update brewing.',
    cta: '☕ Buy me a chai',
  },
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
      bio: 'Choreographs annual day flash mobs and draws the giant festival kolam on the Sports Ground.',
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
    'npc-bala': {
      quote: 'I have a pen, you have a pen. You know what happens next.',
      bio: 'First year, and already the keeper of the chalk lines on the Pen Fight bench at APJ Space.',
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
    sharing: 'Preparing image',
    shared: 'Shared',
    saved: 'Image saved',
    shareFailed: 'Could not make the image. Try again',
    previous: 'Previous',
    next: 'Next',
    close: 'Close the newspaper',
    goTo: (n) => `Go to page ${n}`,
    page: (n, of) => `Page ${n} of ${of}`,
    backPage: 'Campus Back Page',
    noNotices: 'Nothing pinned today. Enjoy the quiet.',
    stats: { title: 'Campus in numbers', visits: 'campus visits', tasks: "today's tasks", streak: 'your streak', attendance: 'attendance', days: (n) => `${n} ${n === 1 ? 'day' : 'days'}` },
    campusTip: 'Campus tip',
    poll: 'Poll of the day',
    voted: 'Your vote is saved on this device. Campus totals will appear when the shared poll opens.',
    open: 'Details',
    toGo: (n) => `${n} more ${n === 1 ? 'page' : 'pages'} for today's briefing`,
    done: "Today's briefing is done",
    loading: 'Fetching the paper',
    today: {
      fresh: 'NEW',
      slip: 'NOTICE',
      note: 'On campus today',
      notices: 'Notice board',
      bytes: 'Tech bytes',
      bytesIntro: 'Three lines and you are up to date.',
      read: (source) => `Read at ${source}`,
      concept: 'Concept of the Day',
      tip: 'Exam tip',
      code: 'Remember',
      wall: 'Also on the Digital Board, in the Main Block classroom.',
    },
  },
  more: 'More below',
  canteen: {
    title: 'Small Canteen',
    close: 'Close the menu',
    price: (coins) => `${coins} coins`,
    short: (coins) => `${coins} more needed`,
    effect: { speed: (p) => `Speed +${p}%`, jump: (p) => `Jump +${p}%`, fresh: (n) => `Freshness +${n}, steady hand`, time: (s) => `${s} seconds` },
    snacks: 'Snacks',
    juices: 'Juices, for a steady hand in every game',
    juicesTab: 'Juices',
    earnTab: 'Earn coins',
    active: 'Active',
    earnTitle: 'Earn Canteen Coins',
    earnPaper: (coins) => `Read the paper, +${coins}`,
    earnBoard: 'See the campus board',
    handoff: {
      lines: ['Here you go. Careful, it is hot!', 'Fresh off the stove. Enjoy!', 'One for you. Next, please!'],
      caption: (name) => `${name}, in your hand`,
    },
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
    paidOut: 'No more coins today. Play for the record',
    paysUpTo: (coins, left) => `Up to ${coins} coins, ${left} paid ${left === 1 ? 'win' : 'wins'} left today`,
    best: (s) => `Your best: ${s.toFixed(1)} s`,
    teams: (sizes) => sizes.map((n) => `${n}v${n}`).join(' and '),
  },
  league: {
    name: 'MVIT Ground League',
    squad: {
      title: 'Squad Lobby',
      modes: {
        clash: { name: '4v4 Clash Tag', sub: 'First to 15' },
        duo: { name: '2v2 Duo', sub: 'First to 10' },
        showdown: { name: '1v1 Showdown', sub: 'First to 7' },
        practice: { name: 'Practice', sub: 'You and bots' },
      },
      squad: 'Team Blue',
      rivals: 'Team Orange',
      bot: 'Bot',
      host: 'Host',
      you: 'You',
      createRoom: 'Create room',
      joinCode: 'Join code',
      codePlaceholder: '4-digit code',
      join: 'Join',
      roomCode: 'Room code',
      copyInvite: 'Copy / Share invite',
      copied: 'Invite copied',
      shareText: (code) => `Join my MVIT Ground League squad! Room ${code}:`,
      leaveRoom: 'Leave room',
      connecting: 'Connecting…',
      online: (n, seats) => `${n} of ${seats} in the room`,
      waitHost: 'Waiting for the host to start…',
      start: 'Start match',
      take: (team) => `Sit here: ${team}`,
      open: 'Open',
      bots: 'Fill Empty Slots with Bots',
      on: 'ON',
      off: 'OFF',
      autofill: 'Tap an open slot to switch teams. Bots take the empty ones.',
      playersOnly: (blue, orange) => `${blue}v${orange}, players only. Tap an open slot to switch teams.`,
      needBoth: 'Each team needs at least one player, or turn bots on.',
      bench: (n) => `${n} waiting for a free slot`,
      how: 'Splash the other team until their Cleanliness hits zero. Duck behind cover, High-Five a kneeling teammate back up.',
      errors: {
        offline: 'Could not reach the room service. Playing on this device.',
        notFound: 'No room with that code. Check the four digits.',
        full: 'That room is full.',
        hostLeft: 'The host left. Carrying on with bots.',
        started: 'That match has started: you are in for the next one.',
      },
      lobby: 'Lobby',
    },
    menu: { open: 'Match menu', title: 'Match menu', resume: 'Back to the match', customHud: '⚙ Custom HUD', customHint: 'Move and resize the phone controls' },
    hudEdit: {
      title: 'Custom HUD',
      hint: 'Drag any control. Tap one to change its size and opacity.',
      controls: { stick: 'Joystick', splash: 'Splash', jump: 'Jump', duck: 'Duck', desk: 'Desk', zoom: 'Zoom', dash: 'Dash', gear: 'Gear bar', map: 'Mini-map' },
      size: 'Size',
      opacity: 'Opacity',
      presets: { thumbs: '2-Thumb Default', claw: '3-Finger Claw' },
      reset: 'Reset',
      done: 'Save & close',
      orientation: { landscape: 'Landscape layout', portrait: 'Portrait layout' },
      pick: 'Tap a control to tune it',
    },
    curtain: { sub: 'Sports Day · Floodlit fixture', back: 'Back to campus' },
    hud: {
      mode: 'Team splash-off',
      team: { blue: 'Team Blue', orange: 'Team Orange' },
      leave: 'Leave',
      leaveHint: 'Leave the ground and go back to campus',
      map: 'Ground map',
      grid: (n, name) => `Grid ${n} · ${name}`,
      grids: ['Bleachers & ramp', 'Bus 1', 'Blue tent', 'DJ stage & nets', 'Bus 2 & water cans', 'Banners & van', 'Referee tower', 'Food stall'],
    },
    match: {
      firstTo: (n) => `First to ${n}`,
      go: 'Splash!',
      clean: 'Cleanliness',
      gear: { paper: 'Paper-Bullet Flick', bottle: 'Squeeze Bottle', balloon: 'Double Water-Balloon' },
      gearShort: { paper: 'Paper', bottle: 'Bottle', balloon: 'Balloon' },
      desk: 'Pop-Up Exam Desk',
      deskShort: 'Desk',
      crouch: 'Duck',
      stand: 'Stand',
      splash: 'Splash',
      keys: 'Click: splash · Right-click: zoom · 1 2 3 or wheel: gear · X: dash · E or Q: desk · C: duck · Space: jump · hold F: High-Five · V: view',
      dash: 'Dash',
      calls: { double: 'Double splash!', triple: 'Triple splash!', monsoon: 'Monsoon!', roll: 'On a roll!', spotless: 'Spotless streak!' },
      views: { third: 'Shoulder', first: 'Eyes' },
      zoom: 'Zoom',
      jump: 'Jump',
      aimPrompt: 'Click to aim · Esc for cursor',
      aimDrag: 'Drag to aim · click to splash',
      rotate: 'Rotate & Fullscreen',
      rotateHide: 'Hide',
      incoming: 'Splashed from this side',
      soaked: 'Soaked in ink! Wiping it off…',
      soakedShort: 'Soaked',
      waitLift: 'A teammate can High-Five you back up',
      back: (s) => `Back at the tent in ${s}`,
      beingLifted: (name) => `${name} is giving you a High-Five…`,
      lift: (name, touch) => (touch ? `Hold High-Five: help ${name} up` : `Hold F: High-Five ${name}`),
      liftButton: 'High-Five',
      crateReady: 'The crate is glowing: grab it!',
      boost: 'Crate boost',
      you: 'You',
      feed: {
        soak: (by, who) => `${by} soaked ${who}`,
        highFive: (by, who) => `${by} High-Fived ${who} back up`,
        drum: (by) => `${by} burst a colour drum`,
        crate: (who) => `${who} grabbed the crate`,
      },
      end: {
        blue: 'Team Blue wins the splash-off!',
        orange: 'Team Orange wins the splash-off!',
        draw: 'Level at the whistle: both teams equally soaked',
        mvp: 'Player of the match',
        line: (tags, hits, highFives) => `${tags} soaked · ${hits} ${hits === 1 ? 'splash' : 'splashes'} landed · ${highFives} ${highFives === 1 ? 'High-Five' : 'High-Fives'}`,
        yours: 'Your match',
        again: 'Play again',
        back: 'Return to campus',
        waitHost: 'The host starts the next one',
        lobby: 'Lobby',
      },
    },
  },
  activity: {
    metres: (n) => `${n} m`,
    quit: 'Give up',
    sprint: (touch) => (touch ? 'Push the stick to the edge to sprint' : 'Hold Shift (or tap R) to sprint'),
  },
  freshness: { label: 'Freshness', value: (n) => `${n}%`, steady: 'Steady hand', tired: 'Tired hand. A juice from the canteen helps' },
  sound: { on: 'Turn sound on', off: 'Turn sound off', music: 'Music', musicVolume: 'Music volume', muted: 'Sound is off' },
  screen: {
    full: 'Full screen',
    exit: 'Leave full screen',
    rotate: 'Rotate & Fullscreen',
    inApp: 'Instagram locks portrait mode — tap ⋮ (top right) → Open in external browser for full landscape',
    turn: 'Turn your phone sideways for the full landscape view',
    copy: 'Copy Link',
    copied: 'Copied!',
    copyFail: 'Copy this link',
    close: 'Close',
  },
  selfie: {
    button: 'Selfie',
    hint: (touch) => (touch ? 'Drag to frame · pick a pose · tap the shutter' : 'Drag to frame · 1-3 poses · Space to snap · Esc to leave'),
    exit: 'Leave Selfie Mode',
    shutter: 'Take the photo',
    poses: { chill: 'Chill', wave: 'Wave', flex: 'Flex' },
    reach: { arm: 'Arm', stick: 'Stick' },
    frames: { wide: 'Wide', square: 'Square', story: 'Story' },
    looks: { clean: 'Clean', stamp: 'Stamp', polaroid: 'Polaroid' },
    frameLabel: 'Frame',
    lookLabel: 'Look',
    share: 'Share',
    save: 'Save',
    retake: 'Retake',
    done: 'Done',
    shared: 'Shared!',
    saved: 'Photo saved',
    longPress: 'Or press and hold the photo to save it',
    invite: 'Walk the campus with me',
    shareText: (place) => `A selfie at ${place}, MVIT World. Come walk the campus:`,
  },
  lobby: {
    place: 'Main Block Lobby',
    tagline: 'Three storeys of glass',
    floors: { G: 'Ground floor', 1: 'First floor', 2: 'Second floor', 3: 'Third floor', 4: 'Fourth floor' },
    wing: (id) => `${id} Wing`,
    directory: {
      title: 'Directory',
      intro: 'Every floor and room of the Main Block, as its own signs say.',
      close: 'Close the directory',
      floors: 'Floors',
      also: 'Also here',
      note: 'A number on its own is a room whose sign has not been read yet.',
    },
    lift: {
      title: 'Main Block Lift',
      intro: 'Pick a floor, or go straight to a class.',
      close: 'Close the lift',
      floors: 'Floor buttons',
      here: 'You are here',
      soon: 'Phase 2',
      hereNote: 'The lobby is open to walk around. A, B and C wings open in Phase 2.',
      soonNote: 'Not open yet. Its rooms, as the college signs name them:',
      open: 'Open now',
      classroom: 'Classroom',
      classroomNote: "Read today's concept on the Digital Board, or dodge the chalk from the last bench.",
      concept: 'Concept of the Day',
      dodge: 'Bench Dodge',
    },
  },
  carol: {
    title: 'Lift Carol',
    note: 'Five floor buttons, five bells. Follow the lights and play Jingle Bells.',
    play: 'Play Carol',
    stop: 'Stop',
    hint: 'Press the floor that glows',
    muted: 'Sound is off. The lights still lead.',
    words: CAROL_WORDS,
    progress: (at, of) => `${at} / ${of}`,
    score: (n, seconds) => `${n}% in ${seconds} s`,
    verdict: ['The lift asked for headphones.', 'Good ear. The lift hummed along.', 'Superb! The lift wants an encore.'],
    again: 'Play again',
    share: 'Share score',
    saved: 'Card saved!',
    shareText: 'I played Jingle Bells on the Main Block lift at MVIT World. Beat my score:',
    card: { place: 'Main Block Lift', dare: 'Beat my score on the lift' },
  },
  parcel: {
    title: 'Secret Santa Parcel',
    desk: '🎁 Secret Santa',
    news: { title: 'Secret Santa is at reception 🎁', body: 'One parcel a day at the Main Block lobby desk, till Dec 29.' },
    close: 'Close the parcel',
    sealed: {
      mine: 'Reception has a parcel with your name on it. The sender has "no comment".',
      friend: 'A friend left this at reception for you. They ran before we could ask.',
      late: 'Secret Santa has gone home, but your friend’s parcel still found you.',
    },
    shake: ['Shake it', 'Shake harder', 'One more!'],
    rattle: ['No peeking.', 'Something moved in there...', 'It is trying to get out!'],
    from: (who) => `From ${who}`,
    tomorrow: 'Your next parcel comes tomorrow.',
    late: 'Delivered late. Blame the hostel gate.',
    share: 'Look what I got',
    saved: 'Card saved, link copied!',
    shareText: 'Look what Secret Santa gave me at MVIT World! Yours is waiting:',
    send: 'Send one to a friend',
    pick: 'Pick what goes in their parcel',
    back: 'Back',
    copied: 'Link copied!',
    copyPrompt: 'Copy this link for your friend',
    sendText: '🎁 A Secret Santa parcel is waiting for you at the Main Block reception. No returns!',
    mine: 'Open my own parcel',
    lost: { title: 'That parcel’s label got smudged', body: 'Reception could not read it. Ask your friend to send it again.' },
    card: { head: 'Look what I got!', dare: 'Your parcel is at reception' },
    gifts: {
      laps: { from: 'PT Sir', gift: '5 extra laps', note: 'No exchange, no refund. Your time starts now.' },
      samosa: { from: 'the canteen', gift: 'Half a samosa', note: 'The other half went for quality testing.' },
      bunk: { from: 'the last bench', gift: 'One bunk coupon', note: 'Valid on Sundays and public holidays only.' },
      chai: { from: 'your best friend', gift: 'A hot chai', note: 'Already added to your account at the canteen.' },
      record: { from: 'the lab', gift: 'A blank record note', note: '100 pages. Submission was yesterday.' },
      chalk: { from: 'the front of the class', gift: 'One chalk piece', note: 'Lightly used. You know how it reached you.' },
      slipper: { from: 'Biscuit', gift: 'One chewed slipper', note: 'The left one. Yes, it is yours.' },
      attendance: { from: 'the register', gift: '0.9% attendance', note: 'Congratulations! You are now at 74.9%.' },
      charger: { from: 'your roommate', gift: 'Your own charger', note: 'Borrowed for five minutes. In August.' },
      wifi: { from: 'the hostel', gift: 'The Wi-Fi password', note: 'It was changed this morning.' },
      photo: { from: 'Sheru Bhai', gift: 'A signed photo', note: 'Signed by Sheru Bhai. To Sheru Bhai.' },
      honk: { from: 'Prof. Bora', gift: 'One free honk', note: 'Please press gently. The car is sensitive.' },
      seat: { from: 'the college bus', gift: 'A window seat', note: 'The window has not opened since 2014.' },
      notes: { from: 'a legendary senior', gift: 'The final-year notes', note: 'Photocopied so often, only the margins are left.' },
      cake: { from: 'the bakery', gift: 'Plum cake, no plum', note: 'The plum is on leave for Christmas.' },
      lift: { from: 'the lift', gift: 'A free ride', note: 'Ground floor to ground floor.' },
    },
  },
  postcard: {
    camera: 'Camera',
    cameraHint: 'Camera: take a campus postcard or a selfie (P)',
    button: 'Postcard',
    exit: 'Close the camera',
    hint: (touch) => (touch ? 'Drag to line up the view, then tap the shutter' : 'Drag to line up the view · Space to snap · X for the shape · Esc to leave'),
    shapes: { story: 'Story 9:16', wide: 'Wide 16:9' },
    shapeLabel: 'Shape',
    nameLabel: 'Name',
    nameOn: 'Show',
    nameOff: 'Hide',
    share: 'Share',
    save: 'Save PNG',
    shared: 'Shared!',
    saved: 'Postcard saved',
    shareHint: 'Ready for Instagram Stories and WhatsApp Status',
    longPress: 'Long-press to save for Story',
    alt: (place) => `Campus postcard: ${place}`,
    places: { tower: 'Red Tower', tree: 'Christmas Tree' },
    xmas: { top: 'Merry Christmas', bottom: (year) => `MVIT ${year}` },
  },
  sheru: {
    name: 'Sheru Bhai',
    lines: [
      'Sheru Bhai does not take attendance. Attendance takes Sheru Bhai.',
      'Aviators on. The sun is now the sun\'s problem.',
      'Petitions are welcome. Reading them is a next-semester activity.',
      'One selfie with me and your aura levels up. Free of cost.',
      'The car is parked. The vibe never parks.',
      'Cream suit, gold chains, zero backlogs. Mostly.',
      'My bodyguards do not smile. I smile for all three of us.',
      'Red carpet is for everyone. Walking on it slowly is for legends.',
    ],
    rain: ['Make it rain! Golden passes for everyone!', 'Coupons for the whole campus. Valid nowhere, looks amazing.', 'Gold for my people! (Purely decorative.)'],
    selfie: ['Left side, my best side.', 'Flash on. Mass on.', 'Tag me in your heart.', 'Another one. The lion is warmed up.'],
    petition: { title: 'Petition Box: locked', body: 'A brass padlock the size of a samosa. Sheru Bhai reads petitions next semester.' },
    rainWait: 'Sheru Bhai is reloading the gold. One moment.',
    rainButton: 'Make It Rain',
  },
  scenic: {
    standUp: 'Stand up',
    full: 'This bench is full. Try the next one!',
    hideHud: 'Hide the buttons',
    hidden: { tap: 'Tap anywhere to bring the buttons back', key: 'Press H or click to bring the buttons back' },
    nextLine: 'Next line',
    lines: {
      apj: {
        morning: [
          'First light on the steps, and nobody in a hurry yet.',
          'The frames throw long shadows at this hour. Count them once.',
        ],
        day: [
          'Eleven black frames and one wide sky.',
          'A free hour looks better from here than from the library queue.',
        ],
        golden: [
          'Golden hour hits different from these steps.',
          'Ten minutes of this light, every evening, free of charge.',
        ],
        night: [
          'Quiet breeze, glowing blocks. Not a bad spot to take five.',
          'Somewhere behind those windows, a project is nearly working.',
        ],
        any: [
          'Half of every good idea on campus started on a bench like this.',
          'The lawn has stripes. The thoughts can wander.',
        ],
      },
      pond: {
        morning: [
          'The egrets are always here before the first bell.',
          'Mist first, then birds, then the buses.',
        ],
        day: [
          'Sit still for a minute, and the kingfisher forgets you are here.',
          'The deadline is still there. So is the water.',
        ],
        golden: [
          'The whole sky, twice: once above and once below.',
          'Last light on the water. Give it one more minute.',
        ],
        night: [
          'Crickets on the bank, and lights far away on the avenue.',
          'The pond keeps no timetable.',
        ],
        any: [
          'Some answers come when you stop looking for them.',
          'Small ripples, long thoughts.',
        ],
      },
      courtyard: {
        morning: [
          'A new day, and the same calm face in the middle of it.',
          'Everyone crosses this circle. Few sit down in it.',
        ],
        day: [
          'Every batch has a first photo from right here.',
          'The campus runs in circles around him, and he does not mind.',
        ],
        golden: [
          'Even the bricks look warm at this hour.',
          'The day slows down here first.',
        ],
        night: [
          'Courtyard lights, soft steps, and a little less noise in the head.',
          'The busiest place on campus, fast asleep.',
        ],
        any: [
          'Breathe in. The next class can wait for one breath.',
          'Four years pass through this circle, one walk at a time.',
        ],
      },
      canteen: {
        morning: [
          'The first tea of the day is never just tea.',
          'Steam, steel glasses, and the paper still warm from the press.',
        ],
        day: [
          'Lunch break: the one subject with full attendance.',
          'One samosa, four friends, and very careful mathematics.',
        ],
        golden: [
          'Classes are over. Nobody is leaving, though.',
          'The best seminar hall on campus has wooden benches.',
        ],
        night: [
          'Bulbs on a wire, tea in a glass. That is enough light.',
          'The last round of tea, and the longest stories.',
        ],
        any: [
          'You will forget the menu. You will remember who paid.',
          'Every group has a table. This could be yours.',
        ],
      },
      park: {
        morning: [
          'Cool grass, long shadows, a paper under the arm.',
          'The trees were up before everyone.',
        ],
        day: [
          'Shade is a subject too. Take the double period.',
          'The flower beds do not know about internals.',
        ],
        golden: [
          'The light comes in sideways now, and everything slows down.',
          'If today had a closing scene, it would look like this.',
        ],
        night: [
          'Leaves, lamps, and no notifications.',
          'The park at night sounds like a long breath out.',
        ],
        any: [
          'Read one page. Or watch the path for a while.',
          'Nothing to submit here.',
        ],
      },
      ground: {
        morning: [
          'Dew on the grass at the edges, and the earth still cool.',
          'Someone is already running laps. It is not going to be you. Yet.',
        ],
        day: [
          'Red earth, white lines, and a sky with nothing in it.',
          'A long ball, a shout, and dust drifting over the touch line.',
        ],
        golden: [
          'The sun goes down behind the red roofs, and the dust turns gold.',
          'Last over before the bus leaves. Make it count.',
        ],
        night: [
          'Empty ground, two goals, and every star out.',
          'The shade trees go dark first, then the earth, then the sky.',
        ],
        any: [
          'Every match on this ground started with someone saying, one game?',
          'Wide open. Nothing in the way but the next idea.',
        ],
      },
      steps: {
        morning: [
          'Cold granite, warm tea, and the junction waking up across the road.',
          'Early riders ease round the corner. Everyone is still half asleep.',
        ],
        day: [
          'Shade this deep is worth the detour. Somebody always had the same idea.',
          'Black stone stays cool all afternoon. The road barely notices you.',
        ],
        golden: [
          'The road turns gold, and the steps keep the last warm light.',
          'Every bag, bike and friend on campus passes this view once a day.',
        ],
        night: [
          'Lamps along the junction, and the road gone quiet.',
          'Granite cools fast after dark. Stay for one more story anyway.',
        ],
        any: [
          'Sit on the top step. Watch the road do nothing important.',
          'Some of the best talks happen with a road in front of you.',
        ],
      },
      vip: {
        morning: [
          'Velvet before breakfast. Sheru Bhai calls this an early start.',
          'Morning light through the columns, and the chai is still hot.',
        ],
        day: [
          'Best seat in the garden. The lion saved it for you.',
          'The red carpet runs all the way to this sofa. Of course it does.',
        ],
        golden: [
          'Gold light on gold trim. Sheru Bhai planned this, apparently.',
          'The dome keeps the last warm light. So does the samosa.',
        ],
        night: [
          'One warm lamp under the dome, and the garden gone dark around it.',
          'Night selfies on a velvet sofa. The campus will hear about this.',
        ],
        any: [
          'Sit back. Sheru Bhai does the talking for both of you.',
          'Two seats, one lion, zero reasons to get up.',
        ],
      },
    },
  },
  penFight: {
    title: 'Pen Fight',
    intro: 'Flick the other pen off the bench. First to two.',
    close: 'Close',
    invite: 'Hey! Up for a quick Pen Fight?',
    rival: 'Choose a match',
    duo: { name: 'Two players, one phone', pitch: 'Put the phone between you, like a carrom board. Both use your pen, so it is fair.' },
    pays: (coins) => `${coins} coins`,
    pens: 'Choose your pen',
    stats: { weight: 'Weight', spin: 'Spin', grip: 'Grip' },
    inHand: 'In hand',
    take: 'Use',
    buy: (coins) => `${coins} coins`,
    short: (coins) => `${coins} more`,
    orRank: (title) => `or reach ${title}`,
    start: 'Start the match',
    you: 'You',
    player: (n) => `Player ${n}`,
    round: (n, last) => (last ? 'Deciding round' : `Round ${n}`),
    yourTurn: 'Your flick',
    rivalTurn: (name) => `${name} is thinking`,
    handoff: (n) => `Player ${n}, your flick`,
    hint: 'Hold your pen, pull back, let go. The middle rams, the ends spin.',
    aim: { ram: 'Straight ram', spin: 'Spin whip', cancel: 'Let go here to take it back' },
    leave: 'Leave the bench',
    callouts: {
      direct: ['Direct hit!', 'Clean contact!', 'Right in the middle!'],
      whip: ['Spin whip!', 'What a sweep!', 'Round and round!'],
      edge: ['Clutch save!', 'Hanging on the edge!', 'By a pen’s width!'],
      ko: ['Ring out!', 'Off the bench!', 'Down it goes!'],
      self: ['Too much power!', 'Overboard by itself!'],
      double: ['Both down! Play it again'],
      miss: ['Missed!', 'Nothing but stone'],
    },
    won: 'You win!',
    lost: 'So close!',
    duoWon: (n) => `Player ${n} wins!`,
    cheer: {
      won: ['The bench is yours. Who is next?', 'They will be talking about that flick in the canteen.', 'Calm hand, sharp aim. Well played.'],
      lost: ['One good flick changes everything. Again?', 'You have seen how they play now. Use it.', 'Every champion of this bench lost here first.'],
      duo: ['The other player asks for a rematch. Obviously.', 'Best of three more?'],
    },
    xp: (n) => `+${n} XP`,
    coins: (n) => `+${n} coins`,
    noCoins: 'Coins for today are all won',
    bonus: { sweep: 'Clean sweep', comeback: 'Won the decider', edge: 'Edge save' },
    newRank: (title) => `New Bench Rank: ${title}`,
    toNext: (xp, title) => `${xp} XP to ${title}`,
    streak: (n) => `${n} wins in a row`,
    rematch: 'Rematch',
    change: 'Change rival or pen',
    share: 'Share the win',
    rank: 'Bench Rank',
    record: (wins, matches) => `${wins} won of ${matches}`,
    card: {
      title: 'Pen Fight',
      headline: (name) => `${name} rules the bench`,
      brag: {
        sweep: ['Two rounds, two pens on the floor. No decider needed.', 'A clean sweep. The bench barely noticed.'],
        decider: ['One round each, then one perfect flick.', 'Went to the decider. Never looked worried.'],
        streak: ['The bench has seen this name before.', 'They keep lining up. The result stays the same.'],
      },
      against: (rival) => `against ${rival}`,
      withPen: (pen) => `with the ${pen}`,
      dare: 'Think your pen can do better?',
      footer: 'Pen Fight at APJ Space, mvit-world.pages.dev',
      text: (rival) => `I beat ${rival} at Pen Fight in MVIT World. Your turn: https://mvit-world.pages.dev`,
    },
  },
  progress: {
    title: 'Your progress',
    coins: 'Canteen Coins',
    streak: (days) => ({ value: `${days} ${days === 1 ? 'day' : 'days'}`, label: 'Daily streak' }),
    week: '7-day streak',
    weekValue: (n, goal) => `${n} of ${goal}`,
    today: 'Today on Campus',
    todayValue: (n, goal) => `${n} of ${goal}`,
    summary: (coins, days) => `${coins} Canteen Coins, ${days} day streak`,
    milestones: { 'press-badge': 'Press badge', 'reader-glasses': 'Reader glasses', 'gold-lanyard': 'Gold lanyard', 'car-key': 'Car Key Unlocked' },
    daily: {
      title: 'Today on Campus',
      tasks: {
        paper: 'Read three headlines in The MVIT Daily',
        'gate-id': 'Walk past the gate guard with your ID on',
        dog: 'Share a canteen snack with Biscuit',
        snack: 'Buy something at the canteen',
        sit: 'Sit on a bench and take in the view',
        'tea-run': 'Deliver a Tea Run',
        kutty: 'Find Kutty for Prof. Bora',
        'pen-win': 'Win a Pen Fight at APJ Space',
        league: 'Play a Ground League match to the end',
        stone: 'Kick a stone home along the avenue',
      },
      bonus: (coins) => `All three: +${coins} coins and a day on your streak`,
      allDone: 'All done for today. New tasks at 7:00 AM.',
      none: 'Your tasks for today appear once you are on campus.',
    },
    wardrobe: {
      title: 'Wardrobe',
      items: {
        cap: { name: 'Campus Cap', blurb: 'In your department colour.' },
        backpack: { name: 'Backpack', blurb: 'For the books you will carry one day.' },
        glasses: { name: 'Reader Glasses', blurb: 'Keep a 7-day streak to earn them.' },
        'press-badge': { name: 'Press Badge', blurb: 'Read three headlines in a Morning Briefing.' },
        'gold-lanyard': { name: 'Gold Lanyard', blurb: 'Reach 100% attendance. Shows with your ID card on.' },
      },
      buy: 'Buy',
      wear: 'Wear',
      takeOff: 'Take off',
      locked: 'Locked',
      heroOnly: 'The drawn characters are switched off on this device, so these wait in the wardrobe for now.',
    },
  },
  toasts: {
    briefing: { title: 'Morning Briefing Done', body: (coins) => `+${coins} Canteen Coins.` },
    task: (name, coins, left) => ({ title: `Done: ${name}`, body: `+${coins} Canteen Coins. ${left ? `${left} more on Today on Campus.` : 'That was the last one.'}` }),
    daily: (coins, days) => ({ title: 'Today on Campus: all done', body: `+${coins} Canteen Coins. Daily streak: ${days} ${days === 1 ? 'day' : 'days'}.` }),
    wear: (name) => ({ title: `${name} is yours`, body: 'You are wearing it. Change it on your profile card.' }),
    milestone: (id) =>
      id === 'car-key'
        ? { title: 'Car Key Unlocked', body: 'Prof. Bora trusts you with the spare key. It starts the car the day the Campus Road Drive opens in V2.' }
        : id === 'reader-glasses'
          ? { title: 'Milestone: Reader glasses', body: 'Seven days in a row. The glasses are in your wardrobe on the profile card.' }
          : id === 'press-badge'
            ? { title: 'Milestone: Press badge', body: 'Three headlines read. The badge is in your wardrobe on the profile card.' }
            : { title: `Milestone: ${GENERAL.progress.milestones[id]}`, body: 'Full attendance. The gold lanyard is in your wardrobe on the profile card.' },
    voted: { title: 'Vote saved', body: 'Thank you for taking part.' },
    snack: (name) => `${name}, served`,
    pen: (name) => ({ title: `${name} is yours`, body: 'Already in your hand. Take it to the bench at APJ Space.' }),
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
  festive: {
    star: 'Star in progress',
    tree: 'Starlight Tree',
    treeHint: 'Tap the tree',
    wishes: [
      'Merry Christmas from APJ Space!',
      'The whole crescent lights up. Make a wish.',
      'Plum cake at the Small Canteen, this month only.',
      'Starlight on, exams off. For tonight, anyway.',
    ],
    cardTitle: 'Your wish star is lit',
    pull: 'Pull a Christmas Chit',
    again: 'Pull Another',
    chitTitle: 'Your Christmas Chit',
    chitFor: (name, dept) => `For ${name} · ${dept}`,
    share: 'Share Fortune on WhatsApp',
    shared: 'Picture saved, link copied!',
    card: { place: 'MVIT APJ Space', season: 'Christmas 2026', dare: 'Pull your own Christmas chit' },
    shareText: (fortune, link) => `🎄 My Christmas chit from the APJ Space tree, MVIT: "${fortune}" Pull yours: ${link}`,
    pinned: (name) => `${name}'s chit`,
    chits: [
      (name) => `${name}, your attendance will land on exactly 75%. Not 74.9. Exactly 75.`,
      (name) => `A surprise viva is coming, ${name}. They will ask the one question you read.`,
      (name) => `The canteen will still have samosas when you get there, ${name}. That is your miracle for the year.`,
      (name, dept) => `${dept} will lift a cup soon. ${name} will be in the photo: back row, eyes closed.`,
      (name) => `Sunrise at Beach Road is calling you, ${name}. So is the 8:55 bell. Choose wisely.`,
      (name) => `Your record note will be signed in one visit, ${name}. Nobody will say "come tomorrow".`,
      (name, dept) => `${name}, a group project is coming where all four people work. Nobody in ${dept} will believe you.`,
      (name) => `Rain holiday energy is with you, ${name}. Finish the assignment anyway.`,
      (name) => `Your code will run the first time, ${name}. Do not touch it. Do not even scroll.`,
      (name, dept) => `A ${dept} senior will hand you the legendary notes, ${name}. The ones with diagrams.`,
      (name) => `The last seat on the college bus is yours, ${name}. Window side.`,
      (name) => `Your slice of plum cake will have the cherry, ${name}. Guard it from Biscuit.`,
      (name) => `Placement season is smiling at you, ${name}. Iron the shirt now, not at 7:40 AM.`,
      (name, dept) => `Next semester ${name} will sit in the first row. For one day. ${dept} will talk about it for years.`,
    ],
    ring: 'Ring Bell',
    snap: 'Holiday Snap',
    close: 'Close',
    lit: (coins) => ({ title: `Wish star lit. +${coins} Canteen Coins`, body: 'Now pull a Christmas chit and see what the tree says.' }),
    drop: {
      star: { title: 'A Golden Pondy Star!', body: 'It is drifting round the tree. Jump to catch it.' },
      cake: { title: 'Flying plum cake!', body: 'It is drifting round the tree. Jump to catch it.' },
    },
    caught: {
      star: (coins) => ({ title: coins ? `Star caught! +${coins} coins` : 'Star caught!', body: 'A Santa hat for you, for the next few minutes.' }),
      cake: (coins) => ({ title: coins ? `Plum cake caught! +${coins} coins` : 'Plum cake caught!', body: 'Not a crumb dropped. The Santa hat is yours for a while.' }),
    },
    friend: (name, dept) => `${name} (${dept}) lit a star for you!`,
    friendLate: (name, dept) => `${name} (${dept}) sent you Christmas wishes. Late, but full of love!`,
    waveBack: 'Wave Back',
    wavedBack: (name) => `You waved back at ${name}. Light a star at the tree and send one home!`,
  },
  sleigh: {
    soon: (days) => `🎅 Santa's Sleigh · takes off Dec 24 · ${days === 1 ? 'tomorrow!' : `${days} days to go`}`,
    parked: "🎅 Santa's Sleigh · See you next Christmas!",
    boarding: (seconds, free) => `🛷 Boarding · lift-off in ${seconds} s · ${free} ${free === 1 ? 'seat' : 'seats'} free`,
    flying: "🛷 Santa's Sleigh is out on a lap · back soon",
    boarded: (seat, seconds) => ({ title: `Seat ${seat} on Santa's Sleigh 🛷`, body: `Lift-off in ${seconds} s. Selfie Mode works up there!` }),
    full: (seconds) => ({ title: 'The sleigh is full', body: `The next one boards in ${seconds} s.` }),
    landed: { title: 'Landed at APJ Space 🎅', body: 'Fly Again for another lap whenever it boards.' },
    gone: { title: 'Back by the sleigh', body: "You stepped off Santa's Sleigh." },
    gift: (coins) =>
      coins ? { title: `Gift dropped! +${coins} Canteen Coins 🎁`, body: 'One gift a lap. Merry Christmas!' } : { title: 'Gift dropped! 🎁', body: "Today's gift coins are all in. Drop them for fun." },
    pilot: 'Santa',
    captions: {
      go: 'Ho ho ho! Hold on tight, here we go!',
      courtyard: 'That is the Buddha Courtyard below us.',
      tower: 'Round the Red Tower we go!',
      avenue: 'The Avenue, and the Auditorium below.',
      busYard: 'Low over the Bus Yard. Wave at the buses!',
      eastRoad: 'Up the East Road. Nearly home!',
      home: 'Back to APJ Space. Merry Christmas!',
    },
    skySelfie: "Sky Selfie · Santa's Sleigh",
  },
  newYear: {
    bar: 'Celebrate',
    pickWish: 'Pick a wish for your lantern',
    back: 'Back',
    lantern: '🏮 Wish Lantern',
    chakkar: '🎇 Chakkar',
    pot: '🎇 Flower Pot',
    rocket: '🚀 Rocket',
    sparkler: '✨ Sparkler',
    sparklerOff: '✨ Put it out',
    cheer: '☕ Chai Cheers',
    lanternPaid: (coins) => ({ title: `Your lantern is up! +${coins} Canteen Coins 🏮`, body: 'The day’s first lantern pays. Everyone near sees it rise.' }),
    lanternUp: { title: 'Your lantern is up 🏮', body: 'Everyone near sees it rise with your wish.' },
    wait: (seconds) => `Ready again in ${seconds} s`,
    noRoom: 'Too crowded here. Step to open ground.',
    showNow: { title: 'Fireworks now 🎆', body: 'Look up! Over the Red Tower and the Main Block.' },
    chip: (left, year) => `🎆 Pondicherry hits ${year} in ${left}`,
    home: 'Pondicherry · MVIT',
    nextShow: (minutes) => (minutes <= 1 ? '🎆 Fireworks in a minute' : `🎆 Fireworks in ${minutes} min`),
    on: (year) => ({ title: `New Year ${year} is on 🎆`, body: 'Lanterns and crackers at the Celebrate spots, fireworks from 6 PM, and the countdown on Dec 31 at the Red Tower.' }),
    onAfter: (year) => ({ title: `Happy New Year ${year} 🎆`, body: 'Lanterns and crackers till Jan 2, fireworks from 6 PM.' }),
    card: { title: (year) => `HAPPY NEW YEAR ${year}`, body: 'Pondicherry’s turn at last! From everyone at MVIT World: light a lantern for the year ahead.', close: 'Close' },
    stamp: (year, place) => `New Year ${year} · ${place}`,
    lanterns: (n) => `🏮 ${n} ${n === 1 ? 'lantern' : 'lanterns'} tonight`,
  },
  world: {
    places: {
      kiritimati: 'Kiritimati', auckland: 'Auckland', suva: 'Fiji', sydney: 'Sydney', adelaide: 'Adelaide', brisbane: 'Brisbane', darwin: 'Darwin', tokyo: 'Tokyo & Seoul', singapore: 'Singapore', bangkok: 'Bangkok',
      yangon: 'Yangon', dhaka: 'Dhaka', male: 'Malé', kabul: 'Kabul', dubai: 'Dubai', tehran: 'Tehran', doha: 'Doha', cairo: 'Cairo', paris: 'Paris', london: 'London', praia: 'Cape Verde', nuuk: 'Greenland',
      rio: 'Rio de Janeiro', stjohns: 'St. John’s', halifax: 'Halifax', newyork: 'New York', chicago: 'Chicago', denver: 'Denver', losangeles: 'Los Angeles', anchorage: 'Alaska', marquesas: 'Marquesas', honolulu: 'Honolulu',
      pagopago: 'Pago Pago', baker: 'Baker Island',
    },
    lines: {
      kiritimati: 'First on Earth. They submit before the deadline is announced.',
      auckland: 'Kiwis are already in tomorrow. Ask them if there is a surprise test.',
      sydney: 'Harbour fireworks there, Red Tower fireworks here. We win on parking.',
      tokyo: 'Trains there leave on time. So does the year.',
      singapore: 'Somebody’s cousin just posted a story from there.',
      bangkok: 'Same night, better street food. Do not tell the canteen.',
      dhaka: 'Next door is ready. India is next!',
      male: 'The other half of the seniors’ Goa plan.',
      dubai: 'Everybody’s uncle is on the balcony filming it.',
      doha: 'Two more chai breaks and Europe starts.',
      cairo: 'The pyramids have seen this about 4,500 times.',
      paris: 'Lit up like the lab on inspection day.',
      london: 'Big Ben rings. Unlike our bell, it is on time.',
      praia: 'An hour of ocean on every side, and still in on time.',
      nuuk: 'Colder there than the seminar hall AC.',
      rio: 'Everyone on the beach in white. Not lab coats.',
      stjohns: 'Half an hour off everyone else. Every class has one.',
      newyork: 'The ball drops. Nobody asks whose mistake it was.',
      chicago: 'Windy there. Hold on to your record note.',
      losangeles: 'Hollywood ending. No arrears in the credits.',
      honolulu: 'Late, relaxed, still counted present.',
      pagopago: 'The last people on Earth to change the calendar.',
      baker: 'Nobody lives there. The last clock on Earth still finishes on time.',
    },
    chip: (place, minutes, year, echo) => (echo ? `🌍 Encore for ${place} in ${minutes} min` : `🌍 ${place} hits ${year} in ${minutes} min`),
    soon: (place, seconds, year, echo) => (echo ? `🌍 Encore for ${place}’s latecomers in ${seconds} s` : `🌍 ${place} hits ${year} in ${seconds} s`),
    ten: (place, echo) => (echo ? `${place}, once more!` : place),
    title: (place, echo) => (echo ? `Once more for ${place}!` : `Happy New Year, ${place}!`),
    home: (left) => `India’s turn in ${left}`,
    here: 'India is already there. Welcome to the club.',
    ask: '📣 Ask PT Sir',
    rehearsal: {
      soon: (seconds) => `📣 Rehearsal in ${seconds} s`,
      ten: 'Rehearsal. Louder!',
      title: 'Good. Now again, with feeling!',
      body: 'PT Sir: “The real one is on Dec 31 at midnight. Nobody comes late.”',
    },
    sir: {
      yes: { title: 'PT Sir: “Rehearsal! Line up!”', body: 'Ten to one, all together. Look at the sky.' },
      busy: { title: 'PT Sir: “Wait, a real one is coming.”', body: 'There is a show on, or about to start. Ask him after it.' },
      chasing: { title: 'He is not in a rehearsal mood', body: 'Lose him first, then ask.' },
    },
    stampChip: (left) => `📮 Midnight stamp on postcards: ${left} left`,
    stamp: { top: 'I was here', mid: 'at midnight', bottom: (year) => `MVIT ${year}` },
    lobby: {
      title: (left) => `🎆 Midnight in ${left}, under a roof`,
      body: 'The fireworks go up over the Red Tower. Step out to the courtyard.',
      now: '🎆 It is midnight! The fireworks are outside',
      go: 'Take me out',
      stay: 'Stay in',
    },
    mini: (left, year) => `🎆 ${year} in ${left}`,
  },
  chaiCheers: {
    shout: 'CHAI\nCHEERS!',
    waiting: { title: 'Glass up! ☕', body: 'Two more cheers near you and a mega-rocket goes up.' },
    three: { title: 'Three glasses, one rocket! 🚀', body: 'Look up, then take the group postcard.' },
    withStudent: (name) => ({ title: `${name} clinks with you ☕`, body: 'Nobody cheers alone here. Look up!' }),
    withDog: { title: 'Biscuit joins the clink ☕🐶', body: 'His is a saucer of milk. Look up!' },
    withBoth: (name) => ({ title: `${name} and Biscuit join in ☕🐶`, body: 'Three glasses, one mega-rocket. Look up!' }),
    snap: 'Cheers postcard',
  },
  tomorrow: {
    title: 'Tomorrow’s MVIT Daily',
    desk: '🗞 Tomorrow’s paper, today',
    news: { title: 'Tomorrow’s MVIT Daily is at reception 🗞', body: 'Pick a 2027 resolution in the Main Block lobby and make the front page.' },
    pick: 'Pick your 2027 resolution. The press will do the rest.',
    close: 'Close',
    again: 'Another resolution',
    share: 'Share my front page',
    saved: 'Front page saved',
    shareText: 'I made the front page of tomorrow’s MVIT Daily. Pick your resolution:',
    someone: 'One MVIT student',
    picks: {
      class855: { pick: 'Reach the 8:55 class at 8:55', head: (n) => `${n} seen in class at 8:55. On purpose.`, body: 'Faculty checked the clock twice. The bench was dusted for the occasion. “I just walked in,” the student told reporters, visibly awake.', caption: 'The door, before the bell. File photo unavailable.' },
      arrears: { pick: 'Zero arrears', head: (n) => `${n} clears every arrear. Exam cell sends flowers.`, body: 'The result page loaded on the first try and was all green. Friends asked for a treat in under four seconds, a campus record.', caption: 'All pass. The page was refreshed nine times to be sure.' },
      gym: { pick: 'Go to the gym after January 3', head: (n) => `${n} still going to the gym. It is February.`, body: 'Experts had given it three days. The treadmill has learned the student’s name. The canteen reports a mild drop in samosa sales.', caption: 'Lifted: one dumbbell, and expectations.' },
      record: { pick: 'Finish record notes on time', head: (n) => `${n} submits record note before the deadline`, body: 'Lab staff asked for ID proof. The diagrams were drawn by hand, the student’s own. A signature was given on the first visit.', caption: 'Signed. Dated. Not photocopied.' },
      attendance: { pick: 'Keep attendance over 75%', head: (n) => `${n} crosses 75%. No letter needed.`, body: 'No OD, no medical certificate, no cousin’s wedding. Simply present. The attendance register has asked for a day off.', caption: '75.2% and holding.' },
      canteen: { pick: 'Pay my canteen dues myself', head: (n) => `${n} pays own canteen bill, friends shaken`, body: '“Put it on my tab,” said nobody. Anna counted the coins twice and offered a free tea out of shock.', caption: 'One samosa, paid in full.' },
      sleep: { pick: 'Sleep before midnight', head: (n) => `${n} asleep by 11. Group chat fears the worst.`, body: 'Forty-one messages went unread until morning. The student woke before the alarm and was seen having breakfast.', caption: 'Last seen: yesterday, 10:58 PM.' },
      code: { pick: 'Write code every day', head: (n) => `${n}’s code runs on the first try`, body: 'No errors, no warnings. The student stared at the screen for ten minutes, sure that something was wrong.', caption: '0 errors. Laptop is being examined.' },
      bench: { pick: 'Sit on the first bench', head: (n) => `Last bench mourns as ${n} moves to the first`, body: 'A farewell was held between two periods. The student asked a doubt on day one, and a second one just to be sure.', caption: 'A raised hand, seen up close.' },
      reels: { pick: 'No reels during class', head: (n) => `${n} watches entire lecture without a skip`, body: 'Fifty minutes, no ads, one speaker. “It has a plot,” the student said. The phone battery was still at 90% by lunch.', caption: 'Screen time: the blackboard.' },
      placement: { pick: 'Be ready for placements', head: (n) => `${n} answers “Tell me about yourself” in one breath`, body: 'The formal shirt was ironed on both sides. The interviewer nodded three times, a sign studied widely in our placement cell.', caption: 'Shoes polished. Resume one page.' },
      bus: { pick: 'Never miss the first bus', head: (n) => `${n} waits for the bus. The bus is surprised.`, body: 'For years it was the other way round. The driver saluted. A window seat has been named after the student.', caption: 'Stop reached at 7:40. Sun not yet up.' },
    },
    page: {
      masthead: 'The MVIT Daily',
      price: 'Price: one chai',
      edition: 'Tomorrow’s edition, printed today',
      exclusive: 'EXCLUSIVE',
      briefs: [
        { head: 'Weather', body: 'Sunny, with a chance of a surprise test.' },
        { head: 'Canteen', body: 'Chai steady. Samosa up by one bite.' },
        { head: 'Lost', body: 'One 2026. Nobody wants it back.' },
      ],
      dare: 'What is your headline?',
    },
    arrears: { title: 'Any arrears from 2026?', body: 'Five slips are lying around campus. Find them and shred them right here.', go: 'Clear them' },
  },
  arrears: {
    title: 'Arrear Clearance 2026',
    pitch: 'Find five arrear slips around campus and shred them at the Main Block reception before the year turns. PT Sir is on his rounds. Any order, best time counts.',
    hunt: 'Find the arrear slips',
    shredIt: 'All five! Shred them at the Main Block reception',
    found: (n, of) => `Slip ${n} of ${of}`,
    all: 'That is all of them. Run to the Main Block reception!',
    slips: {
      record: { name: 'Unsent record note', line: 'The record note you “will submit tomorrow”. Since August.' },
      lab: { name: 'Skipped lab', line: 'A lab you skipped. The experiment went better without you.' },
      sign: { name: 'Missing signature', line: 'One missing signature. You were there, Sir was not.' },
      library: { name: 'Library fine', line: 'A library fine. The book is holding up your table.' },
      assignment: { name: 'Late assignment', line: 'Assignment 3. Copied so late that even the mistakes had changed.' },
      od: { name: 'OD letter', line: 'An OD letter for an event nobody remembers.' },
      xerox: { name: 'Xerox bill', line: 'A xerox bill for notes you never opened.' },
      viva: { name: 'Viva retake', line: 'A viva retake. The answer was on the board behind you.' },
    },
    start: { title: 'Five slips, five minutes 🧾', body: 'Follow the arrow to the nearest pink ring. PT Sir is prowling, so do not stroll.' },
    sir: { title: 'PT Sir: “Whose slips are those?”', body: 'Run! If he catches you, one slip goes back.' },
    caught: (slip) => ({ title: 'Caught! One slip goes back', body: `PT Sir: “${slip}? Put it back where you found it.”` }),
    advice: (seconds) => ({ title: `Caught! ${seconds} seconds of advice`, body: 'PT Sir: “In my time we had no arrears.”' }),
    slow: { title: 'Five minutes are up', body: 'The slips are carried over to next semester. As usual. Try again from the Campus Board or the reception.' },
    certificate: {
      office: 'MVIT World · Office of Unfinished Business',
      title: (year) => `No Dues ${year}`,
      certify: 'This is to certify that',
      student: 'One very fast student',
      body: 'has found, collected and shredded all five arrear slips of the year, and enters the new year owing nobody anything but a chai.',
      time: (clock) => `Cleared in ${clock}`,
      best: (clock) => `Best: ${clock}`,
      cleared: 'CLEARED',
      caught: (n) => (n === 0 ? 'Never caught by PT Sir' : n === 1 ? 'Caught by PT Sir once' : `Caught by PT Sir ${n} times`),
      small: 'A certificate from a game. The real exam cell will not be impressed.',
      dare: 'Beat my time:',
    },
    share: 'Share certificate',
    saved: 'Certificate saved',
    shareText: 'No dues! I cleared all my 2026 arrears on the MVIT campus. Beat my time:',
    again: 'Run it again',
    close: 'Close',
  },
  pongal: {
    pot: 'Pongal pot · about to boil over',
    cheer: 'Pongalo Pongal!',
    greet: {
      bhogi: { title: 'Happy Bhogi! 🔥', body: 'Out with the old, in with the new. The kolam, the sugarcane and the pot are ready at the Buddha Courtyard.' },
      thai: { title: 'Happy Pongal! 🌾', body: 'Walk up to the pot in the Buddha Courtyard and shout "Pongalo Pongal!" with everyone.' },
      mattu: { title: 'Happy Mattu Pongal! 🐂', body: 'The painted bull by the kolam is having his day. The pot is still boiling over.' },
      kaanum: { title: 'Happy Kaanum Pongal! 👋', body: 'The day for meeting everyone. Bring your gang to the kolam and take a postcard.' },
      pongal: { title: 'Pongal is on! 🌾', body: 'Kolam, sugarcane and a boiling pot at the Buddha Courtyard. Walk up and cheer it over.' },
    },
    palanTitle: 'Your Pongal fortune',
    paid: (coins) => `Pongalo Pongal! +${coins} Canteen Coins`,
    palan: [
      'It boiled over on your side. Your attendance will do the same: 75% and rising.',
      'A day as sweet as sugarcane. The surprise test will have only what you read.',
      'When Thai is born, a way is born. Yours goes straight through placement week.',
      'Somebody will share their notes and their vada with you. Say yes to both.',
      'Your record note will be signed on the first visit. Now that is a harvest.',
      'The holidays look as long as a sugarcane. Do not finish them in one bite.',
      'Steady hands today: your kolam, your lab drawing and your parking, all straight.',
      'The bull nodded at you. Nobody will argue with you till Monday.',
      'Milk over the rim, luck over the rim. The canteen has your favourite at 4:10.',
      'Your code will rise like the milk. Keep an eye on it, and turn the stove off in time.',
    ],
    stamp: (year, place) => `Pongal ${year} · ${place}`,
  },
  chat: {
    message: '💬 Message',
    title: (name) => `💬 ${name}`,
    only: (name) => `Private · only ${name} sees these notes`,
    empty: 'Say hi! Letters, numbers and a few emoji.',
    placeholder: 'Type a note',
    send: 'Send',
    why: {
      empty: 'Type something first.',
      long: 'Keep it to 80 letters.',
      chars: 'Letters, numbers, . , ! ? and the campus emoji only.',
      link: 'No links in the chat, please.',
      handle: 'No handles or app IDs: keep it on campus.',
      phone: 'No phone numbers, please.',
      words: "That can't be sent. Keep it friendly!",
      fast: 'Easy! One message every few seconds.',
      same: 'You just sent that one.',
      blocked: 'Your notes are paused after reports.',
      off: 'Chat is resting right now. Try later!',
      busy: "Couldn't send. Try again in a moment.",
    },
    room: {
      button: 'Chat',
      hint: 'Chat with everyone here (C)',
      title: '💬 Campus chat',
      only: (n) => (n > 0 ? `Everyone on campus reads this · ${n} more online` : 'Everyone on campus reads this · just you right now'),
      quiet: 'Connecting to the chat…',
      empty: 'Nobody has said anything yet. Say hi!',
      placeholder: 'Say something to everyone',
      mute: (name) => `Mute ${name}`,
      unmute: (n) => `Unmute ${n}`,
    },
    report: 'Report this note',
    reported: { title: 'Reported. Thank you', body: 'The note is hidden. Two reports pause a sender.' },
    mute: '🔇 Mute',
    unmute: '🔈 Unmute',
    muted: (name) => ({ title: `${name} is muted`, body: 'Their notes, bubbles and invites stay hidden on this device.' }),
    from: (name) => `💬 ${name}`,
    petition: { title: 'Petition signed! 🗳️', body: 'Your vote for Full Campus Chat is in. Sheru Bhai approves.' },
  },
  duel: {
    ask: { pen: '✏️ Pen Fight', league: '⚡ 1v1 League', dodge: '🎯 Bench Dodge' },
    game: { pen: 'Pen Fight', league: '1v1 League', dodge: 'Bench Dodge' },
    waiting: (name) => `Waiting for ${name}…`,
    cancel: 'Cancel',
    asks: (name, game) => `${name} wants a ${game}!`,
    accept: 'Accept',
    decline: 'Decline',
    secs: (n) => `${n}s`,
    notes: {
      declined: (name) => `${name} said not now.`,
      busy: (name) => `${name} is busy right now.`,
      timeout: (name) => `No answer from ${name}.`,
      cancelled: (name) => `${name} called it off.`,
      gone: (name) => `${name} left the campus.`,
      missed: (name) => `You missed ${name}'s invite.`,
    },
    blocked: {
      old: 'Their app is older: no duels yet',
      away: 'Not on campus right now',
      match: 'In a match right now',
      muted: 'You muted them',
      busy: 'Finish what you are doing first',
      pending: 'One invite at a time',
      cooldown: 'Give them a moment',
      hub: 'The channel hub runs an older app: duels cannot get through yet',
    },
    why: {
      hub: 'Hub on older app',
      old: 'Needs updated app',
      away: 'Away',
      match: 'In a match',
      muted: 'Muted',
      busy: 'Busy',
      pending: 'Invite out',
      cooldown: 'Wait',
    },
    again: (s) => `Ask again in ${s}s`,
    challenge: 'Challenge a live player',
    challengeOne: 'Challenge',
    nobody: 'No live players on campus right now',
    connecting: (name) => `Waiting for ${name}…`,
    theirTurn: (name) => `${name}'s turn`,
    won: (name) => `You beat ${name}!`,
    lost: (name) => `${name} won this one`,
    left: (name) => `${name} left the duel`,
    backIn: (n) => `Back to campus (${n})`,
    ground: (name) => `Waiting for ${name} on the ground…`,
    noShow: (name) => `${name} couldn't make it. Back to campus.`,
  },
  conduct: {
    meter: () => 'Campus Conduct',
    tiers: { high: 'Model Student', mid: 'Regular', low: 'On Watch' },
    tierHint: {
      high: 'Guards salute you, and the gate pays 10 Canteen Coins once a day.',
      mid: 'Wear your ID, read the paper, help people out: it all counts.',
      low: 'Guards look harder and further. Wearing the ID is the quickest way back.',
    },
    idOn: 'ID on',
    idOff: 'ID off',
    wearId: 'Wear ID',
    removeId: 'Remove ID',
    idHint: 'Your college ID on a lanyard. Guards check for it.',
    banner: {
      'gate-id': ['CAMPUS READY'],
      paper: ['WELL READ'],
      kutty: ['KUTTY IS HOME'],
      'fair-play': ['FAIR PLAY'],
      'gate-skip': ['WALKED PAST SECURITY'],
      unhook: ['ID OFF'],
      'unhook-seen': ['SEEN BY SECURITY'],
      'horn-spam': ['HORN SPAM'],
      caught: ['CAUGHT'],
      'dog-fed': ['KIND TO CAMPUS DOGS'],
      lap: ['LAP OF HONOUR'],
    },
    bonus: (coins) => ({ title: 'Model Student', body: `A salute at the gate, and +${coins} Canteen Coins for today.` }),
  },
  guards: {
    names: { gate: 'Gate security', parking: 'Parking security', ground: 'Ground patrol' },
    check: () => ({ title: 'Security: ID card, please', body: 'Clip on your college ID before you walk in.' }),
    remind: () => ({ title: 'He is still waiting', body: 'He taps the ID on his own chest. Yours, please.' }),
    skip: { title: 'Walked past security', body: 'He shakes his head behind you.' },
    dig: { title: 'Searching the bag...', body: 'Notebooks, a charger, a calculator, half a samosa...' },
    found: { title: 'Found it under the lab record!', body: 'He waits with a patient smile, then nods.' },
    snap: { title: 'ID on', body: 'Lanyard on, collar straight. He gives a thumbs-up.' },
    salute: { title: 'A salute at the gate', body: 'Model Student. He waves you straight through.' },
    squint: { title: 'He looks you up and down', body: 'Your ID checks out. He still writes something in his register.' },
    spotted: {
      parking: { title: 'The parking guard is looking your way', body: 'No ID on. Duck behind a car, or clip it on.' },
      ground: { title: 'Bunking patrol!', body: 'Class hours and no ID. Keep out of his sight, or clip it on.' },
    },
    caught: {
      parking: { title: 'Caught in the car park', body: 'A sharp whistle and a warning.' },
      ground: { title: 'Caught bunking', body: 'He points at the classroom block: back to class.' },
    },
    escaped: { title: 'Out of sight', body: 'He shrugs and goes back to his round.' },
    smoothed: { title: 'ID shown', body: 'He nods. All good.' },
    alert: { title: 'The horn woke up security', body: 'The parking guard is watching the car now. Better have your ID on.' },
    unhook: { title: 'ID off', body: 'Plenty of students do it after the gate. Guards notice, though.' },
    unhookSeen: { title: 'Right in front of security', body: 'He saw that.' },
    chat: {
      gate: () => 'Good morning! Keep your ID on inside, please.',
      parking: () => 'No honking near the cars, please.',
      ground: () => 'The ground is for practice, not for bunking.',
    },
    tease: [
      'Security has been asking about you.',
      'Your name is on the first page of the gate register.',
      'Conduct in the red? Maybe wear the ID for a day.',
    ],
  },
  carry: {
    eat: 'Eat',
    drink: 'Drink',
    hint: (name) => `${name} in your hand. Have it yourself, or find Biscuit by the canteen`,
    ate: (name) => `${name}, finished`,
    swap: (name) => `You finish the ${name} first`,
  },
  dog: {
    name: 'Biscuit',
    noticed: { title: 'Biscuit has noticed your snack', body: 'Big eyes, sitting very politely. Share it, or keep walking.' },
    fed: [
      { title: 'Biscuit approves', body: 'One sniff, one gulp, and the tail has not stopped since. Biscuit is following you now.' },
      { title: 'Best friends now', body: 'Gone in a second. Biscuit trots after you, ears up.' },
      { title: 'Snack accepted', body: 'Biscuit eats like it is the last bell. You have company again.' },
    ],
    pat: [
      { title: 'Biscuit leans into your hand', body: 'A happy wiggle and a soft yip.' },
      { title: 'Good dog', body: 'Eyes half closed, tail thumping the ground.' },
    ],
    winded: { title: 'Biscuit is out of breath', body: 'Too much sprinting! Tongue out, Biscuit sits down. Walk back before it gives up.' },
    lost: { title: 'Biscuit lost you', body: 'You were too quick. Biscuit waits for a moment. Walk back before it gives up.' },
    back: { title: 'Biscuit is with you again', body: 'Tail going like a ceiling fan.' },
    home: { title: 'Biscuit went back to the canteen', body: 'Another snack might win it back.' },
    horn: { title: 'Biscuit answers the horn', body: 'Two proud barks back at Prof. Bora\'s car.' },
    whistle: { title: 'Biscuit hides behind you', body: 'A whistle! Ears flat, Biscuit tucks in behind your legs.' },
  },
  look: {
    open: 'Change your look',
    note: 'Shirts, patterns, hair and more. The original is always one tap away.',
    standFirst: 'Get up or get off first, then change your look.',
    title: 'Your Look',
    dragTouch: 'Drag the picture to turn around',
    dragMouse: 'Drag the picture to turn around',
    tabs: { sets: 'Sets', shirt: 'Shirt', trousers: 'Trousers', hair: 'Hair', extras: 'Extras' },
    groups: { colour: 'Colour', pattern: 'Pattern', second: 'Second colour', cut: 'Cut', cap: 'Cap colour', bag: 'Backpack colour' },
    presets: { og: 'Original', freshers: 'Freshers Day', match: 'Match Day', checks: 'Checked Shirt', night: 'Night Owl', kaapi: 'Filter Kaapi', beach: 'Rock Beach', topper: 'First Bench' },
    weaves: { plain: 'Plain', hoops: 'Stripes', pin: 'Pinstripe', checks: 'Checks', band: 'Chest band', split: 'Half and half', jersey: 'Jersey' },
    cuts: { og: 'Original', big: 'Big hair', quiff: 'Quiff', short: 'Short' },
    colours: LOOK_COLOURS,
    heroOnly: (look) => `Patterns, haircuts and extras fit the ${look} look. Pick it on your profile card.`,
    original: 'Original',
    surprise: 'Surprise me',
    done: 'Done',
  },
  figure: {
    note: 'Face, hair, clothes and more, all yours to choose.',
    tabs: { sets: 'Sets', face: 'Face', hair: 'Hair', clothes: 'Clothes', extras: 'Extras' },
    groups: { skin: 'Skin tone', eyes: 'Eyes', mouth: 'Smile', beard: 'Facial hair', cut: 'Hairstyle', colour: 'Colour', outfit: 'Outfit', top: 'Top colour', bottom: 'Bottom colour', shoes: 'Shoes', frames: 'Glasses' },
    sets: { own: 'Everyday', fest: 'Fest Day', lab: 'Lab Hour', placement: 'Placement Day', hostel: 'Hostel Sunday', ground: 'Ground Star', coder: 'Hackathon', gethu: 'Main Character' },
    tone: (n) => `Skin tone ${n}`,
    eyes: { round: 'Round', almond: 'Almond', sleepy: 'Sleepy', sharp: 'Sharp' },
    mouth: { smile: 'Smile', calm: 'Calm', grin: 'Grin', smirk: 'Smirk' },
    beard: { clean: 'Clean', stubble: 'Stubble', pencil: 'Thin moustache', thick: 'Thick moustache', goatee: 'Goatee', full: 'Full beard' },
    hair: { fade: 'Short fade', curls: 'Messy curls', sidepart: 'Side part', slick: 'Slick back', quiff: 'Quiff', buzz: 'Buzz cut', ponytail: 'Ponytail', braid: 'Braid', wavy: 'Open wavy', bun: 'Bun', bob: 'Bob', long: 'Long straight' },
    outfit: { formal: 'Formals', kurti: 'Kurti & churidar', labcoat: 'Lab coat', hoodie: 'Hoodie', tee: 'Loose tee' },
    shoes: { formal: 'Formal', sneakers: 'Sneakers', casual: 'Casual' },
    frames: { rect: 'Rectangle', round: 'Round', shades: 'Dark shades' },
    colours: FIGURE_COLOURS,
    reset: 'Reset',
  },
  ride: {
    name: 'Campus Ride',
    curtain: { sub: '8:25 AM. The bell is at 8:30.', back: 'Back to the campus' },
    pick: {
      title: '8:25 Rush',
      sub: 'You do the driving. Follow the arrow to each stop to win back seconds, and pass the traffic close for points. A bump costs time.',
      mode: 'Rush or free ride',
      choose: 'Choose your ride',
      vehicles: { scooter: { name: 'Scooter', line: 'Leans into every bend. Fits any gap.', free: 'Quick and light. Hops off speed breakers.' }, auto: { name: 'Auto', line: 'Heavy, tips on two wheels. Points ×1.5.', free: 'Slower and heavier. Three wheels, mostly.' } },
      view: { first: 'View: first person', chase: 'View: from behind' },
      best: (n) => `Best ${n.toLocaleString('en-IN')}`,
      start: 'Start',
    },
    free: {
      title: 'Free Ride',
      sub: 'No timer, no tasks. The whole campus is yours, and others online see you ride past. Get off wherever you like.',
      start: 'Ride out',
      bell: 'Bell',
      auto: 'Auto',
      autoLong: 'Keep going by itself',
      off: 'Get off',
      air: (s) => `${s.toFixed(1)} sec off the ground`,
      on: {
        scooter: { title: 'Scooter started!', body: 'W to go, A D to steer, S to brake, Space to boost, H for the horn, V for the view, E to get off.' },
        auto: { title: 'Auto started!', body: 'W to go, A D to steer, S to brake, Space to boost, H for the horn, V for the view, E to get off.' },
        moto: { title: 'Helmet on, engine on!', body: 'W to go, A D to steer, S to brake, Space to boost. Ride out past the arch, then turn right.' },
      },
      touchOn: {
        scooter: { title: 'Scooter started!', body: 'Left thumb steers, right thumb drives. Slow down for the bends!' },
        auto: { title: 'Auto started!', body: 'Left thumb steers, right thumb drives. Slow down for the bends!' },
        moto: { title: 'Helmet on, engine on!', body: 'It is quick: brake before the bends. Ride out past the arch, then turn right.' },
      },
      parked: 'Parked right here. It waits for you.',
      back: 'Your ride went back to its stand.',
    },
    highway: {
      plate: { title: 'Highway Ride', line: 'Arch to Thiruvandarkoil' },
      places: { highway: 'NH332', madagadipet: 'Madagadipet', thirubuvanai: 'Thirubuvanai', thiruvandarkoil: 'Thiruvandarkoil' },
      reached: { highway: 'NH332. Open road!', madagadipet: 'Madagadipet', thirubuvanai: 'Thirubuvanai', thiruvandarkoil: 'Thiruvandarkoil!' },
      walk: { title: 'This road is open for wheels', body: 'Take the motorbike just inside the arch and ride out.' },
      km: (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`),
      best: (t) => `Best ${t}`,
      chain: (n) => `${n} close passes in a row`,
      slip: 'Slipstream! Boost filling',
      home: 'Back to MVIT',
      sure: 'Once more to go back',
      card: { line: (t) => `From the arch in ${t}`, newBest: 'Your best yet!', near: (n) => (n === 1 ? '1 close pass' : `${n} close passes`), top: (n) => `Top speed ${n} km/h`, on: 'Ride on, or go back to MVIT whenever you like.' },
    },
    leave: 'Leave',
    hud: { bell: 'Seconds to the bell', metres: (n) => `${n} m`, gas: 'Go', boost: 'Boost', brake: 'Brake', reverse: 'Back up', horn: 'Horn', view: 'Change view', reset: 'Back to the road' },
    cues: { straight: 'Straight on', left: 'Turn left', right: 'Turn right', 'bear-left': 'Keep left', 'bear-right': 'Keep right', back: 'Turn around', road: 'Back to the road', here: 'Through the gate', now: 'Now' },
    keys: 'W go · A D steer · S brake, back up · Space boost · H horn · R reset · V view',
    touchHint: 'Left thumb steers, right thumb drives',
    stations: { arch: 'Arch Gate', plaza: 'Globe Yard', mainGate: 'Main Gate', apj: 'APJ Space', eastRoad: 'East Road', auditorium: 'Auditorium', canteen: 'Canteen', parking: 'West Parking', nandhini: 'Nandhini Canteen', porch: 'Main Block Steps' },
    errands: {
      arch: ['Pick up a friend off the bus', 'Collect the parcel at the arch', 'Bring in the chief guest’s bouquet'],
      plaza: ['Print-outs for the record', 'Drop the drone team’s battery', 'Return a borrowed umbrella'],
      mainGate: ['Mark your 8:30 attendance', 'Get the ID card checked', 'Drop a friend who is late'],
      apj: ['Hand in the project file', 'Deliver the poster roll', 'Return the lab manual'],
      eastRoad: ['Cricket kit for the team', 'Lab coats for the first years', 'A charger for the bus driver'],
      auditorium: ['Bring the mic for the show', 'Costumes for the dance team', 'Extension box for the stage'],
      canteen: ['Two teas for the last bench', 'Change for a ₹500 note', 'Hot puffs before they run out'],
      parking: ['Find the last parking slot', 'Return Prof. Bora’s spare key', 'Drop the spare helmet'],
      nandhini: ['Curd packets for the hostel', 'Idli parcel for the team', 'Ghee mysore pak for the HOD'],
      porch: ['Lab record, before the first hour', 'Fresh flowers for the Buddha', 'The Principal’s forgotten files'],
    },
    done: {
      arch: ['Friend on board!', 'Parcel collected!', 'Bouquet, still fresh!'],
      plaza: ['Print-outs delivered!', 'Battery dropped!', 'Umbrella returned!'],
      mainGate: ['Attendance marked!', 'ID checked!', 'Just in time!'],
      apj: ['Project submitted!', 'Posters delivered!', 'Manual returned!'],
      eastRoad: ['Kit delivered!', 'Lab coats dropped!', 'Fully charged!'],
      auditorium: ['Mic check, one two!', 'Costumes in!', 'Stage has power!'],
      canteen: ['Not a drop spilled!', 'Change sorted!', 'Puffs, still hot!'],
      parking: ['Slot found!', 'Key returned. He never knew!', 'Helmet dropped!'],
      nandhini: ['Curd delivered!', 'Idlis, still steaming!', 'HOD is smiling!'],
      porch: ['Record signed!', 'Flowers placed!', 'Files in safe hands!'],
    },
    calls: {
      go: 'Go!',
      near: ['Close!', 'Closer!', 'By a whisker!'],
      oncoming: 'Head-on dodge!',
      seconds: (n) => `+${n} sec`,
      bump: { scooter: 'Sorry, sorry!', auto: 'Auto Anna is not amused!', car: 'Mind the bumper!', bus: 'The bus always wins!', lorry: 'Never argue with a lorry!', bike: 'Easy, easy!', cycle: 'Slow down!' },
      lost: '−3 sec',
      wall: 'The wall did not move!',
      air: 'Airborne!',
      fall: {
        bend: ['Too fast for that bend!', 'The bend won that one!', 'Slow in, fast out!', 'Gravity marked you present!'],
        edge: ['That edge had other plans!', 'Grass does not grip!', 'Off the road, off the seat!'],
        wall: ['The wall did not move. You did!', 'Walls always have right of way!'],
        knock: ['Never argue with something bigger!', 'They were heavier. Physics, first hour!'],
      },
      up: ['Dusted off. Nobody saw. Go!', 'Only the ego is scratched!', 'Back on, slower this time?', 'All good! Take the bend gently!'],
      low: 'Bell in 10 seconds!',
      over: 'Bell!',
    },
    ranks: {
      absent: { stamp: 'Absent', line: 'The bell won this one. Reach the first stop to be marked in.' },
      late: { stamp: 'Late', line: 'In through the back door. The register noticed.' },
      proxy: { stamp: 'Proxy', line: 'A friend said “present” for you. Close enough.' },
      present: { stamp: 'Present', line: 'On time, helmet hair and all.' },
      full: { stamp: '100%', line: 'First name on the register, before the bell. Legend.' },
    },
    card: { title: '8:30, register closed', best: (n) => `Best ${n.toLocaleString('en-IN')}`, newBest: 'New best!', stops: 'Stops', near: 'Close passes', chain: 'Best chain', again: 'Ride again' },
  },
  classroom: {
    name: 'Main Block Classroom',
    tease: {
      tag: 'Lobby open',
      title: 'Main Block',
      body: 'Main Block lobby is open! Want A, B & C wings inside next? Keep hyping Main Block.',
      wing: (id) => `The lobby is open! Want to walk into ${id} Wing next? Keep hyping Main Block.`,
      go: 'Go to Class',
    },
    news: 'New: Last Bench Dodge at the Main Block doors 🏫',
    curtain: { sub: 'Main Block · Ground floor', back: 'Back to campus' },
    door: {
      title: 'Classroom',
      hint: (touch) => (touch ? 'Tap the Digital Board or the back bench' : 'Click the Digital Board or your back bench'),
      board: 'Digital Board',
      bench: 'Back Bench',
      leave: 'Leave',
      challenge: 'Challenge a live player',
    },
    back: 'Back',
    board: { title: 'Concept of the Day', today: 'Today', depts: 'Today and the departments', example: 'For example', loading: "Loading today's concept…", keys: '← → department' },
    dodge: {
      score: 'Score',
      best: 'Best',
      wave: (n) => (n >= 2 ? 'Wave 3: the whole department' : 'Wave 2: another lecturer walks in'),
      waveTag: (n) => `Wave ${n + 1}`,
      keys: 'A / D lean · S duck · Space notebook',
      touchHint: 'Hold a side to lean · hold the middle to duck',
      left: 'Lean',
      right: 'Lean',
      duck: 'Duck',
      cover: 'Notebook',
      locked: (n) => `Notebook at ${n}`,
      unlocked: 'Notebook Cover ready: two saves',
      close: 'Close one!',
      blocked: 'Blocked!',
      out: 'Got you!',
      card: {
        title: 'Caught at the last bench',
        score: 'Dodged',
        best: 'Personal best',
        newBest: 'New personal best!',
        close: 'Close calls',
        blocks: 'Notebook saves',
        wave: 'Reached',
        retry: 'Retry',
        back: 'Back to class',
        lines: [
          { upTo: 4, text: 'The first throw is always the loudest. Watch the arc, then move.' },
          { upTo: 14, text: 'Not bad at all. The notebook unlocks at 15.' },
          { upTo: 29, text: 'The back bench is proud of you.' },
          { upTo: 59, text: 'Three lecturers and still sitting. Almost untouchable.' },
          { upTo: Infinity, text: 'Legend of the last bench. The staff room is talking about you.' },
        ],
      },
      board: {
        title: 'Global Board',
        today: 'Today',
        all: 'All-Time',
        top: 'Global #1',
        newTop: 'New Global #1!',
        empty: 'No scores yet. Be the first!',
        explorer: 'Explorer',
        preview: 'Preview: scores are not saved',
      },
    },
    duel: {
      vs: 'vs',
      half: (n) => `Half ${n}`,
      throws: (name) => `${name} throws`,
      youThrow: 'You throw',
      youDodge: 'You dodge',
      swap: 'Roles swap!',
      lives: 'Lives',
      kinds: { lob: 'Lob', straight: 'Chalk', duster: 'Duster' },
      lanes: { left: 'Left', centre: 'Middle', right: 'Right' },
      power: 'Power',
      throwKeys: '1 2 3 pick · A W D throw left, middle, right',
      dodgeKeys: 'A / D lean · S duck',
      refused: { phase: 'Not yet', side: 'Not your turn to throw', busy: 'Arm still coming down', desk: 'Too close to the last one', late: 'The bell is about to ring' },
      hit: 'Hit!',
      hitRival: (points) => `Hit! +${points}`,
      out: 'Out!',
      outRival: (name) => `${name} is out!`,
      dodged: 'Dodged!',
      result: {
        title: 'Bench Dodge duel',
        won: 'You win!',
        lost: (name) => `${name} wins`,
        draw: "It's a draw",
        by: { score: 'on points', hits: 'on hits landed', close: 'on close dodges', draw: 'level on everything' },
        dodges: 'Dodges',
        hits: 'Hits landed',
        survived: 'Survived',
        total: 'Total',
        coins: 'Private duel: no coins',
      },
      leave: 'Leave duel',
      challengeSub: 'You throw first, then the roles swap.',
    },
  },
  hall: {
    name: 'MVIT Auditorium',
    curtain: { sub: 'MVIT Culturals · Open Mic night', back: 'Back to campus' },
    door: {
      title: 'Auditorium',
      hint: (touch) => (touch ? 'Take the stage, or find a seat' : 'Take the stage, or find a seat. Keys 1 and 2'),
      perform: 'Perform',
      watch: 'Find a seat',
      leave: 'Leave',
    },
    back: 'Back',
    pick: {
      title: 'Pick your act',
      sub: 'Hit the beats as they reach the ring. Keep the Hype meter up for 24 seconds.',
      acts: {
        dance: { name: 'Kollywood Dance', line: 'Fast beats, big steps. The front rows know every move.' },
        mimicry: { name: 'Mimicry Skit', line: 'Your best HOD voice. Timing is everything.' },
        pitch: { name: 'Symposium Pitch', line: 'Slow and steady: one idea, five slides, a standing ovation.' },
        standup: { name: 'Stand-Up', line: 'Hostel food, 8 AM labs, the bus that never waits.' },
      },
    },
    play: {
      hype: 'Hype',
      score: 'Score',
      combo: (n) => `${n} combo`,
      ready: 'Get ready…',
      tap: 'HYPE',
      keys: 'Space, Enter or J as each beat reaches the ring',
      grade: { perfect: 'Perfect!', good: 'Good', miss: 'Miss', stray: 'Off beat' },
    },
    card: {
      pass: 'The crowd loved it!',
      fail: 'Tough crowd tonight. One more go?',
      score: (n) => `Score ${n}`,
      hits: (h, n) => `${h} of ${n} beats`,
      paid: 'Leave the hall to collect your coins.',
      encore: 'Encore',
      acts: 'Another act',
      leave: 'Leave',
    },
    watch: { title: 'Front row seat', body: 'The screen shows what the campus is voting for. Your turn on stage whenever you like.', perform: 'Take the stage' },
    screen: { banner: 'MVIT CULTURALS', sub: 'Open Mic & Hype Stage', votes: 'The campus is voting for' },
  },
  superOver: {
    target: (n) => `Target ${n}`,
    need: (runs, balls) => `Need ${runs} off ${balls}`,
    wickets: (n, of) => `${n}/${of} wkts`,
    ready: 'Bowler running in…',
    ground: 'Ground shot',
    loft: 'Loft',
    groundHint: 'Safe: up to four',
    loftHint: 'Six, or caught',
    keys: 'J ground shot · K loft, as the ball reaches the crease',
    calls: { six: 'SIX!', four: 'FOUR!', two: 'Two runs', one: 'Single', dot: 'Dot ball', bowled: 'Bowled!', caught: 'Caught!' },
    lines: {
      big: ['Into the canteen roof!', 'That is out of the ground!', 'The whole hostel heard that one.'],
      out: ['The stumps are a mess.', 'Straight down long-on\'s throat.', 'Walk back, champ.'],
      quiet: ['Tight from the bowler.', 'Keep the strike, keep calm.', 'Watch the ball, not the crowd.'],
    },
    card: {
      won: 'Chased it down!',
      lost: 'Not today. One more over?',
      score: (runs, target, wickets) => `${runs} of ${target} · ${wickets} down`,
      paid: 'Leave the strip to collect your coins.',
      again: 'Bat again',
      leave: 'Leave',
    },
  },
  pt: {
    name: 'PT Sir',
    role: 'Physical Education',
    spotted: (touch) =>
      touch
        ? { title: 'PT Sir is behind you!', body: 'Push the stick to the edge to sprint and lose him, or he walks you to the ground.' }
        : { title: 'PT Sir is behind you! Hold Shift to sprint', body: 'Lose him, or he walks you to the ground. R keeps you running.' },
    nightDuty: (touch) =>
      touch
        ? { title: 'Night Duty! PT Sir is on emergency patrol', body: 'Your conduct sent for him, late as it is. Push the stick to the edge to sprint and lose him.' }
        : { title: 'Night Duty! PT Sir is on emergency patrol', body: 'Your conduct sent for him, late as it is. Hold Shift to sprint and lose him.' },
    warning: {
      patrol: 'PT Sir on patrol · conduct under 50',
      night: 'Night Duty · PT Sir patrol is out',
      rounds: 'PT Sir is about!',
      chase: (touch) => (touch ? 'PT Sir is chasing! Sprint' : 'PT Sir is chasing! Hold Shift'),
      hidden: 'He can\'t see you. Keep going',
      label: 'PT Sir warning',
    },
    cue: {
      'lost-sight': { title: 'Out of sight!', body: 'He is still on your trail. Keep sprinting.' },
      'close-call': { title: 'That was close!', body: 'Do not slow down now.' },
    },
    escaped: {
      gap: { title: 'You lost PT Sir', body: 'Hands on his knees, he shouts after you: "Next time, a lap!"' },
      time: { title: 'PT Sir gives up', body: 'He checks his stopwatch and walks back to the ground.' },
    },
    cut: ['Caught you! Strolling about like it is a holiday?', 'Conduct this low? On my ground, that means a lap.', 'One lap, eight gates. Ready... go!'],
    skip: 'Skip',
    lapTitle: "PT Sir's lap",
    lapPitch: "One lap of the Sports Ground through eight gates, against PT Sir's stopwatch.",
    gate: (n, total) => (n >= total ? 'Lap: back to the start line' : `Lap: gate ${n} of ${total}`),
    shouts: [
      { title: 'PT Sir: Faster!', body: 'Arms moving, knees up!' },
      { title: 'PT Sir: Halfway!', body: 'The stopwatch is not waiting for you.' },
      { title: 'PT Sir: Last stretch!', body: 'Finish it properly!' },
    ],
    done: (seconds) => ({ title: 'Lap done!', body: `PT Sir clicks the stopwatch: ${seconds} seconds. "Now that is discipline."` }),
    withDog: { title: 'Biscuit ran it too', body: 'A hop, a yip and a very proud tail.' },
    slow: (touch) => ({
      title: 'Out of time',
      body: `PT Sir shakes his head. "Faster next time." ${touch ? 'Push the stick to the edge to sprint.' : 'Hold Shift to sprint through the gates.'}`,
    }),
    bail: { title: 'You walked off the track', body: 'A long whistle follows you. Gate Rebel it is, for today.' },
  },
};

const addr = (style: AvatarStyle): string => (style === 'girl' ? 'ma' : style === 'neutral' ? 'pa' : 'thambi');

const say = (id: string, quote: string) => ({ ...GENERAL.npcs[id], quote });

const LOCAL: Copy = {
  vibe: { group: 'Pechu style', general: 'General', local: 'Local', localFull: 'Local (Tanglish)' },
  places: {
    courtyard: { label: 'Buddha Statue', tagline: 'Ella batch oda first group photo spot' },
    main_block: { tagline: "'Group study' nu solli 3 hours, oru page" },
    entrance: { label: 'Main Gate', tagline: 'ID card ah ippove veliya edu' },
    avenue: { label: 'Arch Gate Road', tagline: 'Mara nizhal la appadiye oru walk podu' },
    gazebo: { label: 'Gazebo', tagline: 'Free hour na kaal thaanaa inga varum' },
    auditorium: { label: 'Audi', tagline: 'Inauguration speech na last row safe' },
    open_ground: { label: 'Ground', tagline: 'Bus varra varaikkum oru over podalaam' },
    bus_yard: { label: 'Bus Yard', tagline: 'Un bus number ah marakkaadhe, machi' },
    pond: { label: 'Pond', tagline: 'Internal marks vandha apram amaidhi inga' },
    central_park: { label: 'Park', tagline: 'Phone la 2 percent, kaila tea, podhum' },
    parking: { label: 'Parking', tagline: 'Vandi enga vechen nu photo edu' },
    canteen: { label: 'Canteen', tagline: 'Class ku late, tea ku correct time' },
  },
  weather: {
    hint: 'Nam area oda weather forecast, indha neram',
    kinds: { clear: 'Veyil dhaan', partly: 'Konjam megam', cloudy: 'Moodi irukku', fog: 'Pani', drizzle: 'Thooral', rain: 'Mazhai', storm: 'Idi mazhai' },
  },
  views: {
    third: { label: 'Follow', hint: 'Un koodave varum, friend maadhiri' },
    first: { label: 'Eyes', hint: 'Un kannu vazhiya paaru' },
    front: { label: 'Selfie', hint: 'Camera unna paakkum, smile pannu' },
    drone: { label: 'Drone', hint: 'Mela irundhu full campus' },
  },
  hud: {
    fastOn: 'Speed mode',
    fastOff: 'Full gethu',
    fastShort: 'Smooth',
    fullShort: 'High',
    fastHint: 'Lag illaama odum. Phone ku idhu thaan best',
    fullHint: 'Full gethu detail. Phone heat aagudha? Smooth ku maathu',
    cinemaShort: 'Cinema',
    cinemaHint: 'High mela padam look: shade, glow, mist, film colour. Nalla graphics card irukkura PC ku mattum',
    profileHint: 'Un profile, un attendance',
    online: 'online',
    onlineHint: (n) => (n === 1 ? 'Ippo campus la nee mattum dhaan' : `Ippo campus la ${n} per irukaanga, nee um serthu`),
    onlineSplit: (here, total) => `Inga ${here} per · motham ${total}`,
    netRoom: (ms) => (ms === null ? 'DO Room' : `DO Room · ${ms} ms`),
    netPeer: (channel) => `PeerJS · ch${channel + 1}`,
    netWhy: (why) => `Room kedaikala (${why}): PeerJS la irukom`,
    crashTitle: 'Edho odanjiduchu (Preview mattum). Screenshot edunga:',
    crashReload: 'Reload pannu',
    crashClose: 'Moodu',
    testLane: (lane) => `Test channel "${lane}": indha test link la irukaravanga mattum dhaan`,
    talkTo: (name) => `${name} kitta pesu`,
    waveAt: (name) => `👋 ${name} ku kai aattu`,
    chatWith: (name) => `💬 ${name} kitta pesu`,
    settings: {
      title: 'Settings',
      voice: 'Pechu style',
      graphics: 'Graphics',
      close: 'Settings close pannu',
      upvote: {
        title: 'MVIT World ku upvote',
        button: 'Game ku upvote podu',
        done: 'Upvote pottaachu',
        count: (n) => `${n} upvote`,
        liked: 'Edhu semma?',
        reactions: { campus: 'Campus appadiye irukku', league: 'Ground League mass', controls: 'Controls semma smooth' },
      },
    },
    spots: { parcel: 'Rahasya Santa parcel', tomorrow: 'Naalaikku paper', paper: 'Paper padi, 60 seconds thaan', canteen: 'Anna, oru tea!', board: 'Board la enna irukku?', pens: 'Pen fight podalaama?', sit: 'Konjam ukkaaru', horn: 'Horn adi', pattani: 'Bora Sir kitta pesu', 'wear-id': 'ID podu & button up', feed: 'Biscuit ku kudu', pat: 'Biscuit ah thadavu', league: 'Ground League ku sign up', wish: 'Oru Wish Star eththu', bell: 'Christmas Bell adi', rain: 'Mazhai pannunga, Bhai!', petition: 'Petition podunga', classroom: 'Class ku po', directory: 'Room enga nu paaru', lift: 'Lift la po', cricket: 'Super Over adi', ride: 'Cycle eduthukko', 'ride-scooter': 'Scooty eduthukko', 'ride-auto': 'Auto ottu', 'ride-moto': 'Bike eduthukko', 'ride-home': 'MVIT ku thirumbu', rush: 'Campus Ride ku kelambu', 'get-off': 'Irangu', 'hop-on': 'Pinnaadi eru da!', 'hop-off': 'Keela irangu', 'sleigh-board': 'Santa Sleigh la eru!', 'sleigh-again': 'Innoru round! ✨', 'sleigh-off': 'Irangu', 'sleigh-gift': 'Gift poadu 🎁', celebrate: '🎆 Kondaadu!', postcard: 'Oru postcard edu', pongal: 'Pongalo Pongal sollu! 🌾' },
    controls: { walk: 'nada', run: 'pidichu odu, bell adichaachu', toggle: 'odite iru', jump: 'jump', look: 'suthi paaru', view: 'view maathu' },
    pace: { walk: 'Nada', run: 'Odu', hint: 'Nada illa odu. R maathum; Shift pidicha odum' },
    jump: 'Jump',
    kick: 'Kick',
    kickHint: 'Kal ah udhai',
    nextView: (now, next) => `Camera ippo ${now}. ${next} ku maathu`,
    viewKey: (hint) => `${hint}. Adutha view ku V`,
  },
  map: { title: 'Enga poganum?', intro: 'Edam tap pannu, nadakka vendaam.', open: 'Map open pannu', close: 'Map close pannu' },
  play: {
    now: 'Ippo aadalaam',
    places: 'Edangal',
    names: { pens: 'Pen Fight', league: '1v1 League', dodge: 'Bench Dodge', tree: 'Christmas Tree', postcard: 'Postcard Spot', rush: 'Campus Ride' },
    meet: (name) => `${name} ku hi sollu`,
    close: 'Hint podhum',
  },
  arrival: {
    title: 'Vaanga, MVIT ku',
    intro: 'Gate la irundhu start. Selvam Anna ID kekkuvaaru: podu, apram ulla po.',
    name: 'Un peru',
    dept: 'Department (shirt colour idhu thaan decide pannum)',
    enter: 'Campus ulla polaam',
    back: 'Campus ku thirumbu',
    fallbackName: 'Explorer',
    style: 'Un style',
    styles: { boy: 'Paiyan', girl: 'Ponnu', neutral: 'Neutral' },
  },
  boot: {
    stages: { scripts: 'Gate open aagudhu', world: 'Campus ready aagudhu', picture: 'Lights on pannrom' },
    tips: [
      'Canteen la oru tea, udane speed. Bajji innum speed, aana konja neram thaan.',
      'Gate la ID podu. Selvam Anna register la ezhudhuvaaru, marakka maattaaru.',
      'Daily padi mudi: briefing ku canteen coins.',
      'Samosa share pannaa Biscuit un pinnaadiye varum.',
      'Ground League la cover pinnaadi kuni, team mate ku Proxy kudu.',
      'Endha bench la venaalum ukkaaru, campus ah rasi. Ovvoru edathukkum oru sound.',
      'PT Sir ground la suthuvaaru. Oru full lap odinaa bad record clear.',
    ],
  },
  title: {
    menu: { enter: 'Campus ulla po', league: 'Ground League', customize: 'Customize', settings: 'Settings', credits: 'Credits', teaser: '▶ Teaser' },
    leagueTag: '4v4',
    inApp: '⋯ tap pannu → Chrome/Safari la open pannu, game smooth ah odum',
    inAppHide: 'Idha maraichudu',
    name: 'Peru',
    dept: 'Dept',
    avatar: 'Look',
    version: 'Beta 1.3 · students senjadhu',
    visits: (n) => `${n} visits, machi`,
    back: 'Back',
    settings: { voice: 'Pechu style', graphics: 'Graphics', sound: 'Sound', screen: 'Full screen' },
    credits: {
      title: 'Credits',
      lines: [
        'MVIT, Puducherry ah suthi paakka students senja fan game. College oda official app illa.',
        'Ella character um original: yaarayum copy pannala.',
        'three.js, React, Web Audio vechu senjadhu. Ads illa, login illa.',
        'MVIT Daily la vara tech bytes: Hacker News, DEV headlines, link oda.',
        'Campus ah suthi irukkura roads: © OpenStreetMap contributors, Open Database Licence.',
        'Campus la theriyura weather: Open-Meteo.com forecast, CC BY 4.0.',
      ],
    },
    customize: { title: 'Customize', intro: 'Peru, department colour, un look. Pick panna gate la nikkura avatar udane maarum.' },
  },
  person: {
    wave: 'Kai kaattu',
    waved: (name) => `${name} ku kai aatuna!`,
    wavedAt: (name) => ({ title: `${name} unakku kai aaturaanga!`, body: 'Pakkathula poi nee um kai aattu.' }),
    close: 'Profile close pannu',
    soon: 'Seekiram varudhu',
    story: (name) => ({ title: `${name} kitta pesu`, body: `${name} oda kadhai ready aagudhu. Support pannu, adhigam support vaangunadhu thaan first varum.` }),
    live: 'Ippo campus la',
    bump: '🤜🤛 Gethu kudu / Fist Bump',
    bumpSent: (name) => `${name} ku fist bump pochu`,
    bumped: (name) => ({ title: `${name} unakku fist bump kuduthaanga!`, body: 'Pakkathula poi nee um onnu kudu.' }),
    says: 'Oru line sollu, un thalai mela varum',
    lines: ['Match vaanga!', 'Canteen polama?', 'Mass bro!', 'Attendance podu!'],
    phrases: ['👋 Yo machi!', '📸 Selfie edukkalaama?', '🏫 Class ku vaa!', '🏏 Ground League vaa?', '🚌 En bus ku vote podu!', '🏃 PT Sir varaaru!'],
    sayBar: 'React',
    sayHint: 'Quick phrase: un thalai mela bubble, pakkathula irukkuravanga ellaarum paapaanga',
    emotes: {
      point: { icon: '👉', label: 'Point', say: '👉 Dei, unna dhaan!' },
      wave: { icon: '👋', label: 'Wave', say: '👋 Enna machi!' },
      laugh: { icon: '😂', label: 'Laugh', say: '😂 Mudiyala da saami!' },
      hype: { icon: '🔥', label: 'Hype', say: '🔥 Vera level!' },
      pt: { icon: '🏃', label: 'PT Sir!', say: '🏃 PT Sir da, odu!' },
      duel: { icon: '⚔️', label: '1v1?', say: '⚔️ 1v1 vaa paakalaam!' },
      pongal: { icon: '🍚', label: 'Pongalo Pongal!', say: '🍚 Pongalo Pongal!' },
    },
    reactHint: 'Quick reaction: un student adha panni kaattuvaanga, pakkathula ellaarum paapaanga',
    reactClose: 'Reactions close pannu',
    pointed: { sir: 'Naana? Ground ku po. Pathu round!', students: ['Naan illa da!', 'Avan dhaan, naan illa!', 'Library la irundhen da!', 'Aiyo, enna vittudu!'] },
    standoff: { shout: 'NEE DHAAN DA!', snap: 'Postcard edu da' },
    santa: {
      shout: 'YAARU DA\nORIGINAL SANTA?',
      ask: '🎅 Yaaru da original Santa?',
      sir: 'Santa va? Santa vum odanum. Pathu round!',
      students: ['Naana? En gift budget eh zero da!', 'Naan illa! Avan thaadi ah izhuthu paaru.', 'Santa ku attendance irukku. Enakku illa.', 'Original Santa canteen la irukkaaru!'],
      dog: 'Lol lol! (Topi pottirukkaan. Case close.)',
    },
    greet: {
      shake: { button: '🤝 Kai kudu', offer: '🤝 Kai kudu?', yes: '🤝', invite: (name) => `${name} kai neetraanga`, accept: 'Kai kudu 🤝', sent: (name) => `${name} ku kai neetitta` },
      bump: { button: '🤜 Fist bump', offer: '🤜 Fist bump?', yes: '🤜💥🤛', invite: (name) => `${name} fist bump kekuraanga`, accept: 'Bump pannu 🤛', sent: (name) => `${name} ku fist neetitta` },
      selfie: { button: '📸 Serndhu selfie', offer: '📸 Serndhu selfie?', yes: '📸✌️', invite: (name) => `${name} unkooda selfie edukka kooppidraanga`, accept: 'Ulla vaa 📸', sent: (name) => `${name} ku selfie invite pochu` },
    },
    together: 'Serndhu',
    tooFar: (name) => `Mudhalla ${name} pakkathula po`,
    later: 'Apram',
    selfieJoined: (name) => ({ title: `${name} un selfie la vandhutaanga!`, body: 'Pakkathula nikkuraanga. Shutter amukku 📸' }),
    selfieGuest: (name) => ({ title: `Nee ${name} oda selfie la irukka`, body: 'Sirichi kai aattu! Mudinjadhum nadandhu po.' }),
    bell: '🔔 Tring tring!',
    honk: { scooter: '🛵 Peep peep!', auto: '🛺 Paam paam!', moto: '🏍️ Paaaam!' },
    hop: '🚲 Doubles da!',
    gift: '🎁 Gift vizhudhu!',
    ny: {
      wishes: ['🏮 Full marks varanum!', '🏮 Dream placement!', '🏮 Family ellarum nalla irukkanum', '🏮 Friends eppovum!', '🏮 Arrear venaam!', '🏮 Gang trip pogalaam'],
      chakkar: '🎇 Chakkar suththudhu!',
      pot: '🎇 Poo-chatti!',
      rocket: '🚀 Rocket pogudhu!',
      cheers: [(year) => `🎉 Happy New Year ${year} machi!`, () => '🥂 Cheers da makkale!'],
    },
  },
  hype: {
    vote: '🔥 Gethu kudu',
    voted: '🔥 Gethu',
    support: 'Story ku Support 🔥',
    supported: 'Support pannitta 🔥',
    early: 'Vote podu, seekiram varum',
    counted: 'Un vote vandhaachu',
    count: (n) => `${n} 🔥`,
    total: 'Motha Campus Gethu',
    upvotes: (n) => `👍 MVIT World ku ${n} upvote`,
    top: 'Top la irukkura features',
    none: 'Innum vote illa. Mudhal vote nee podu!',
    stories: 'Campus Kadhaigal & Quests',
  },
  teases: {
    doorTag: 'Seekiram varudhu',
    doors: {
      auditorium: { title: 'MVIT Auditorium', body: 'Culturals, symposium, farewell stage ellaam ulla ready aagudhu. Gethu kudu, indha door dhaan first open aagum!' },
      dining: { title: 'Hostel Dining Hall', body: 'Saapadu, long table, night rush ellaam innum samaikudhu. Pasi irundha vote podu!' },
      labs: { title: 'Department Labs', body: 'System lab, circuit bench, workshop ellaam indha door pinnaadi. Un vote dhaan next enna open nu decide pannum.' },
      library: { title: 'Central Library', body: 'Silent hall, reference books, old question papers... seekiram varudhu. Shhh, vote podu.' },
      hostel: { title: 'Hostel Block', body: 'Room, terrace, night kadhaigal ellaam inga dhaan. Warden innum "wait pannu" nu solraaru!' },
    },
    busTag: 'Varuma? Gethu kudu!',
    busTitle: (name) => `${name} bus`,
    buses: {
      smvec: { name: 'SMVEC', line: 'Namma sister campus, Madagadipet. Oru bus ride dhaan!' },
      mec: { name: 'Mailam Engineering College', line: 'Mailam varaikkum long ride. Window seat ah ippove book pannu!' },
      takshashila: { name: 'Takshashila', line: 'Tindivanam pakkam Ongur ku road trip! Snacks eduthuko, dhooram konjam jaasthi.' },
      smvmch: { name: 'SMVMCH', line: 'Pakkathula dhaan medical college. White coat friends ah paaka polaama?' },
      ptu: { name: 'PTU (PEC)', line: 'Kalapet PEC, ippo PTU. ECR breeze oda oru ride!' },
      pu: { name: 'Pondicherry University', line: 'Kalapet la periya green campus. Cycle illaama suthi paaka mudiyaadhu!' },
      nitpy: { name: 'NIT Puducherry', line: 'Karaikal varaikkum! Idhu bus illa, full tour.' },
      svcet: { name: 'SVCET', line: 'SVCET ku oru visit. Anga friends irundha hi sollu!' },
      rgcet: { name: 'RGCET', line: 'RGCET pakkam oru round. Symposium season la semma crowd!' },
      acet: { name: 'Achariya (ACET)', line: 'Achariya campus ku oru ride. Vote pottu route ah confirm pannu!' },
      ccet: { name: 'Christ College (CCET)', line: 'CCET ku oru trip. Gethu kudu, bus kelambum!' },
      smvas: { name: 'SMV Arts, Pharmacy & Poly', line: 'Arts, pharmacy, poly, ellaarukkum oru bus!' },
    },
    race: (place, of) => `Next campus race la #${place} / ${of}`,
    raceNone: 'Innum yaarum vote podala. Race ah nee start pannu!',
    share: {
      button: (name) => `Gang ah ${name} ku vote panna sollu`,
      text: (name) => `MVIT World la next campus race! ${name} bus kitta vandhu gethu kudu:`,
      copied: 'Link copy aachu!',
      copyPrompt: 'Indha link ah copy pannu',
    },
    rideTag: 'Seekiram varudhu. Gethu kudu!',
    rides: {
      bikes: { title: 'Bike & Scooty seekiram varudhu', body: 'Oru kick, campus road la oru round, unakkunu oru parking slot. Gethu kudu, saavi seekiram varum.' },
      cars: { title: 'Car seekiram varudhu', body: 'Campus round la driving class, Bora Sir approval oda. Gethu kudu, steering unakku dhaan first.' },
    },
    beach: {
      tag: 'Trip bus · Seekiram varudhu',
      title: 'Rock Beach Trip',
      body: 'Saayangalam Rock Beach: promenade, Gandhi statue, kadal kaathu, oru ice cream. Bus ready ah nikkudhu. Gethu kudu, trip seekiram kelambum.',
      board: 'ROCK BEACH · SEEKIRAM',
      lines: ['Kadal pakkam window seat, yaaru ready?', 'Promenade la sunset, full gang oru bus la!', 'Driver anna sollitaaru: votes vandha udane kelambalaam.'],
    },
  },
  soon: {
    tag: 'Velai nadakkudhu · Seekiram varudhu',
    places: {
      eastRoad: { title: 'College Pinnaadi Road', body: 'Medical college ah suthi road podurom. Ready aagura varaikkum boom keezha dhaan!' },
      westRoad: { title: 'Super Speciality Road', body: 'SMV Super Speciality Hospital ku pora road idhu. Velai nadakkudhu, konjam wait pannu!' },
      hospital: { title: 'SMVMCH Hospital Block', body: 'Front ready! Ulla innum velai nadakkudhu. Indha door seekiram open aagum.' },
      college: { title: 'SMVMCH Medical College', body: 'Plaza la jolly ah suthalaam. Ulla innum velai nadakkudhu, seekiram polaam!' },
      temple: { title: 'Vinayagar Kovil', body: 'Mandapam la nadandhu polaam. Sannidhi seekiram thirakkum.' },
      garden: { title: 'Sunken Garden', body: 'Indha suvaru ku andha pakkam brick path, kutti pond ellaam irukku. Seekiram ulla polaam!' },
      canteen: { title: 'Nandhini Canteen', body: 'Counter ready, menu varudhu. Seekiram ingaye tea, snacks saapidalaam!' },
      court: { title: 'College Court', body: 'Periya frame keezha ippove nadakkalaam. Corridor, classroom ellaam adutha velai!' },
      wing: { title: 'College Wing', body: 'Suvaru, balcony, blue pillar ellaam ready. Ulla room velai innum nadakkudhu.' },
      backGate: { title: 'Main Block Back Gate', body: 'Red tower, balcony ellaam ready. Ulla velai mudiyura varaikkum door close dhaan!' },
    },
    hype: ['Campus valarndhukitte irukku. Thirumbi vaa!', 'Gang ah kootitu vaa, innum neraya varudhu!', 'Open aagum bodhu first entry unakku dhaan!', 'Idhu trailer dhaan, main picture varudhu!'],
  },
  cycle: {
    on: { title: 'Cycle ready, machi!', body: 'W pedal, A D thiruppu, S brake, Space la speed, H bell, V view, E la irangu.' },
    touchOn: { title: 'Cycle ready, machi!', body: 'Left viral thiruppum, right viral pedal pannum. 🔔 bell, mudinjadhum Irangu.' },
    bell: 'Bell',
    parked: 'Cycle inga park aagiduchu.',
    back: 'Un cycle West Parking stand ku thirumbi pochu.',
    backOn: { title: 'Doubles ride, machi!', body: 'Drag panni suthi paaru, P selfie, B reaction, E la irangu.' },
    touchBackOn: { title: 'Doubles ride, machi!', body: 'Drag panni suthi paaru, 📸 back seat selfie, Keela irangu tap pannu.' },
    hopped: (name) => ({ title: `${name} un pinnaadi eriyaachu!`, body: 'Doubles ride. Nee irangina avangalum iranguvaanga.' }),
    riderOff: (name) => `${name} cycle la irundhu irangitaanga, nee um keela irangita.`,
    riderGone: 'Rider poitaanga, nee safe ah keela irangita.',
  },
  update: { found: 'Pudhu update ready', tap: 'Tap pannu, reload', later: 'Apram' },
  chai: {
    title: 'Oru student pannadhu',
    body: 'MVIT World free dhaan, class mudinjadhum build pannadhu. Pidichirundha, oru chai vaangi kudu, next update ku fuel!',
    cta: '☕ Oru chai vaangi kudu',
  },
  npcs: {
    'npc-aarav': say('npc-aarav', 'Oru bug fix panna vandhen, ippo maintainer aagitten. 4 manikku courtyard steps ku vaa, pudhu build kaatren.'),
    'npc-divya': say('npc-divya', 'Inga nillu. Gate, Buddha, rotunda moonum ore line la varum. Phone ah straight ah vechuko, avlo thaan.'),
    'npc-karthik': say('npc-karthik', 'Mela paaru, solar panel. Lab bench ku paadhi current anga irundhu thaan. Pona ESP32 mattum en kaasu.'),
    'npc-meera': say('npc-meera', 'Quiz team ku oru aal venum. GK theriyalana paravaala, buzzer ah first adikka theriyanum.'),
    'npc-rohit': say('npc-rohit', "Auditorium la 'hello hello, mic testing' nu ketta, adhu naan thaan. Moonu varushama adhe dialogue."),
    'npc-nivedha': say('npc-nivedha', 'Rendu lab ku naduvula 10 minutes kedacha, striped lawn. AC vendaam, indha kaathu podhum.'),
    'npc-sanjay': say('npc-sanjay', 'Energy ah save pannu, Pongal games varudhu. Pona varusham runner-up. Indha varusham vida maattom.'),
    'npc-priya': say('npc-priya', 'Festival varattum, indha ground eh maarum. Kolam ku volunteer venum. Periya kolam, neraya pulli, ippove solliten.'),
    'npc-vignesh': say('npc-vignesh', "Resume la 'team player' nu ellaarum poduvaanga. Nee oru demo link podu, HR click pannuvaanga."),
    'npc-ananya': say('npc-ananya', 'Evening gazebo la guitar. Song request ok, aana ellaarum ore paatta kekkaadheenga.'),
    'npc-harish': say('npc-harish', 'Vaanga vaanga! ID card bag kulla irukka? Eduthu maatikonga, gate la check irukku.'),
    'npc-kavya': say('npc-kavya', 'Black frame ku naduvula nillu, Main Block correct ah frame la fit aagum. 47 retake aachu, worth.'),
    'npc-keerthana': say('npc-keerthana', 'Book venumna eduthutu po, thirumba kuduthaa podhum. Library maadhiri fine ellaam illa.'),
    'npc-imran': say('npc-imran', 'Mella nada. Kingfisher um namma maadhiri thaan, attendance kuduthutu udane parandhudum.'),
    'npc-bala': say('npc-bala', 'En kitta pen irukku, un kitta pen irukku. Apram enna, bench ready!'),
    'npc-anna': say('npc-anna', 'Enna venum, sollunga! Account la ellaam kudukka maatten, coins kudunga.'),
    'npc-tamizh': say('npc-tamizh', 'Enakku 75 percent attendance, canteen la mattum 100. Tea Delivery ku munnaadi oru samosa saapdu, speed theriyum.'),
  },
  daily: {
    dateline: (date, number) => `${date}, edition ${number}`,
    sharing: 'Image ready aagudhu',
    shared: 'Pottaachu',
    saved: 'Image save aachu',
    shareFailed: 'Image varala. Innoru thadava try pannu',
    previous: 'Munnaadi',
    next: 'Adutha',
    close: 'Paper ah close pannu',
    goTo: (n) => `Page ${n} ku po`,
    page: (n, of) => `Page ${n} / ${of}`,
    backPage: 'Campus Back Page',
    noNotices: 'Innaiku notice onnum illa. Nimmadhi ah iru.',
    stats: { title: 'Campus number la', visits: 'per vandhaanga', tasks: 'innaiku velai', streak: 'un streak', attendance: 'attendance', days: (n) => `${n} naal` },
    campusTip: 'Campus tip',
    poll: 'Innaiku vote',
    voted: 'Un vote indha phone la save aachu. Campus total, shared poll open aana apram theriyum.',
    open: 'Paaru',
    toGo: (n) => `Innum ${n} page, briefing over`,
    done: 'Innaiku paper mudichaachu',
    loading: 'Paper varudhu, oru nimisham',
    today: {
      fresh: 'NEW',
      slip: 'NOTICE',
      note: 'Inniku campus la',
      notices: 'Notice board',
      bytes: 'Tech bytes',
      bytesIntro: 'Moonu line podhum, nee up to date.',
      read: (source) => `${source} la padi`,
      concept: 'Indha naal Concept',
      tip: 'Exam tip',
      code: 'Nyabagam vechuko',
      wall: 'Main Block class la Digital Board layum idhu irukku.',
    },
  },
  more: 'Keezha innum irukku',
  canteen: {
    title: 'Namma Canteen',
    close: 'Menu close pannu',
    price: (coins) => `${coins} coins`,
    short: (coins) => `Innum ${coins} venum`,
    effect: { speed: (p) => `Vegam +${p}%`, jump: (p) => `Jump +${p}%`, fresh: (n) => `Fresh +${n}, steady hand`, time: (s) => `${s} seconds` },
    snacks: 'Snacks',
    juices: 'Juice, ella game kum steady hand',
    juicesTab: 'Juice',
    earnTab: 'Coins venuma',
    active: 'Odudhu',
    earnTitle: 'Coins illaya? Kavalai vendaam',
    earnPaper: (coins) => `Paper padi, +${coins}`,
    earnBoard: 'Board la velai paaru',
    handoff: {
      lines: ['Indha, sooda irukku, paathu!', 'Fresh ah irukku, enjoy pannu!', 'Next! Adutha order yaaru?'],
      caption: (name) => `${name} kaila vandhaachu`,
    },
  },
  board: {
    title: 'Campus board',
    intro: 'Velai irukku, coins um irukku.',
    close: 'Board close pannu',
    start: 'Naan ready',
    restart: 'Marubadiyum start',
    soon: 'Seekiram varudhu',
    limit: (s) => `${s} seconds`,
    pays: (coins, left) => `${coins} coins, innaiku innum ${left} thadava`,
    paidOut: 'Innaiku coins over. Record ku aadu',
    paysUpTo: (coins, left) => `${coins} coins varaikkum, innaiku innum ${left} win`,
    best: (s) => `Un best: ${s.toFixed(1)} s`,
    teams: (sizes) => sizes.map((n) => `${n}v${n}`).join(', '),
  },
  league: {
    name: 'Ground-u Gethu Cup',
    squad: {
      title: 'Squad Lobby',
      modes: {
        clash: { name: '4v4 Clash Tag', sub: '15 first ah' },
        duo: { name: '2v2 Duo', sub: '10 first ah' },
        showdown: { name: '1v1 Showdown', sub: '7 first ah' },
        practice: { name: 'Practice', sub: 'Nee plus bots' },
      },
      squad: 'Team Blue',
      rivals: 'Team Orange',
      bot: 'Bot',
      host: 'Host',
      you: 'Nee',
      createRoom: 'Room podu',
      joinCode: 'Code poattu join',
      codePlaceholder: '4 number code',
      join: 'Join',
      roomCode: 'Room code',
      copyInvite: 'Invite copy / share',
      copied: 'Invite copy aachu',
      shareText: (code) => `Ground-u Gethu Cup la en squad ku vaa! Room ${code}:`,
      leaveRoom: 'Room vittu po',
      connecting: 'Connect aagudhu…',
      online: (n, seats) => `${seats} la ${n} per room la`,
      waitHost: 'Host start pannuvaanga, wait pannu…',
      start: 'Match aarambi',
      take: (team) => `Inga ukkaaru: ${team}`,
      open: 'Kaali',
      bots: 'Kaali slot ku bots podu',
      on: 'ON',
      off: 'OFF',
      autofill: 'Kaali slot ah tap panni team maaru. Meedhi slot ku bots varum.',
      playersOnly: (blue, orange) => `${blue}v${orange}, namma pasanga mattum. Kaali slot ah tap panni team maaru.`,
      needBoth: 'Rendu team layum oru aal aavadhu venum, illa bots ah ON pannu.',
      bench: (n) => `${n} per slot ku waiting`,
      how: 'Ethir team Cleanliness zero aagura varaikkum splash pannu. Cover pinnaadi kuni, kunijirukkura team mate ku Proxy kudu.',
      errors: {
        offline: 'Room service kidaikkala. Indha phone laye vilayaadu.',
        notFound: 'Indha code la room illa. Naalu number ah check pannu.',
        full: 'Andha room full.',
        hostLeft: 'Host poyittaanga. Bots oda continue pannu.',
        started: 'Match odikittu irukku: adutha match la nee irukka.',
      },
      lobby: 'Lobby',
    },
    menu: { open: 'Match menu', title: 'Match menu', resume: 'Match ku thirumbu', customHud: '⚙ Custom HUD', customHint: 'Phone buttons ah nagarthu, size maathu' },
    hudEdit: {
      title: 'Custom HUD',
      hint: 'Edhu venaalum drag pannu. Tap panna size, opacity maathalaam.',
      controls: { stick: 'Joystick', splash: 'Splash', jump: 'Jump', duck: 'Kuni', desk: 'Desk', zoom: 'Zoom', dash: 'Dash', gear: 'Gear bar', map: 'Mini-map' },
      size: 'Size',
      opacity: 'Opacity',
      presets: { thumbs: '2-Thumb Default', claw: '3-Finger Claw' },
      reset: 'Reset',
      done: 'Save pannu',
      orientation: { landscape: 'Landscape layout', portrait: 'Portrait layout' },
      pick: 'Oru button ah tap pannu',
    },
    curtain: { sub: 'Sports Day · Floodlight match', back: 'Campus ku thirumbi' },
    hud: {
      mode: 'Team splash-off',
      team: { blue: 'Team Blue', orange: 'Team Orange' },
      leave: 'Veliya vaa',
      leaveHint: 'Ground vittu campus ku thirumbi po',
      map: 'Ground map',
      grid: (n, name) => `Grid ${n} · ${name}`,
      grids: ['Bleachers, ramp', 'Bus 1', 'Blue tent', 'DJ stage, net', 'Bus 2, water can', 'Banner, van', 'Referee tower', 'Food stall'],
    },
    match: {
      firstTo: (n) => `${n} first ah eduthavanga win`,
      go: 'Splash pannu!',
      clean: 'Cleanliness',
      gear: { paper: 'Backbencher Paper Shot', bottle: 'Bisleri Squirt', balloon: 'Rendu Water Balloon' },
      gearShort: { paper: 'Paper', bottle: 'Bisleri', balloon: 'Balloon' },
      desk: 'Pop-Up Exam Desk',
      deskShort: 'Desk',
      crouch: 'Kuni',
      stand: 'Ezhundhu',
      splash: 'Splash',
      keys: 'Click: splash · Right-click: zoom · 1 2 3 illa wheel: gear · X: dash · E illa Q: desk · C: kuni · Space: jump · F pudichu: Proxy · V: view',
      dash: 'Dash',
      calls: { double: 'Double dhool!', triple: 'Triple mass!', monsoon: 'Adai mazhai!', roll: 'Semma form!', spotless: 'Oru kara illa!' },
      views: { third: 'Shoulder', first: 'Kannu' },
      zoom: 'Zoom',
      jump: 'Jump',
      aimPrompt: 'Click panni aim pannu · Esc: cursor',
      aimDrag: 'Drag panni aim pannu · click: splash',
      rotate: 'Thiruppi Full screen pannu',
      rotateHide: 'Sari',
      incoming: 'Indha pakkam irundhu splash vandhuchu',
      soaked: 'Full ah ink! Thudaikkura…',
      soakedShort: 'Nanainjiduchu',
      waitLift: 'Team mate vandhu Proxy kudutha udane ezhundhuruva',
      back: (s) => `${s} la tent ku thirumbi`,
      beingLifted: (name) => `${name} unakku Proxy kudukkuraanga…`,
      lift: (name, touch) => (touch ? `Proxy pudichu vai: ${name} ah ezhuppu` : `F pudichu: ${name} ku Proxy kudu`),
      liftButton: 'Give Proxy',
      crateReady: 'Crate glow aagudhu: odi po pudi!',
      boost: 'Crate boost',
      you: 'Nee',
      feed: {
        soak: (by, who) => `${by} ${who} ah full ah nanaichitaanga`,
        highFive: (by, who) => `${by} ${who} ku Proxy kuduthu ezhuppitaanga`,
        drum: (by) => `${by} colour drum ah odachitaanga`,
        crate: (who) => `${who} crate ah pudichitaanga`,
      },
      end: {
        blue: 'Team Blue jeichiduchu!',
        orange: 'Team Orange jeichiduchu!',
        draw: 'Draw! Rendu team um sema ah nanainjiduchu',
        mvp: 'Match oda hero',
        line: (tags, hits, highFives) => `${tags} pera nanaichaanga · ${hits} splash · ${highFives} Proxy`,
        yours: 'Un match',
        again: 'Innoru match',
        back: 'Campus ku thirumbi po',
        waitHost: 'Adutha match host start pannuvaanga',
        lobby: 'Lobby',
      },
    },
  },
  activity: {
    metres: (n) => `${n} m`,
    quit: 'Podhum, stop',
    sprint: (touch) => (touch ? 'Stick ah kadaisi varaikkum thallu, sprint!' : 'Shift amukki odu (illa R tap pannu)'),
  },
  freshness: { label: 'Energy', value: (n) => `${n}%`, steady: 'Steady hand', tired: 'Tired ah irukka. Canteen juice oru glass podhum' },
  sound: { on: 'Sound on pannu', off: 'Sound off pannu', music: 'Paattu', musicVolume: 'Paattu volume', muted: 'Sound off la irukku' },
  screen: {
    full: 'Full screen',
    exit: 'Full screen off',
    rotate: 'Thiruppi Full screen pannu',
    inApp: 'Instagram portrait la lock pannum — ⋮ (top right) → Open in external browser tap pannu, full landscape kidaikum',
    turn: 'Phone ah side ah thiruppu, full landscape view kidaikum',
    copy: 'Link Copy',
    copied: 'Copy aagiduchu!',
    copyFail: 'Indha link ah copy pannu',
    close: 'Close',
  },
  selfie: {
    button: 'Selfie',
    hint: (touch) => (touch ? 'Drag panni frame set pannu · pose select pannu · shutter amukku' : 'Drag panni frame · 1-3 pose · Space la click · Esc la exit'),
    exit: 'Selfie podhum',
    shutter: 'Click pannu',
    poses: { chill: 'Chill', wave: 'Hi', flex: 'Mass' },
    reach: { arm: 'Kai', stick: 'Stick' },
    frames: { wide: 'Wide', square: 'Square', story: 'Story' },
    looks: { clean: 'Plain', stamp: 'Stamp', polaroid: 'Polaroid' },
    frameLabel: 'Frame',
    lookLabel: 'Look',
    share: 'Share pannu',
    save: 'Save pannu',
    retake: 'Innoru click',
    done: 'Mudinjiduchu',
    shared: 'Share aachu!',
    saved: 'Photo save aachu',
    longPress: 'Illa na photo mela long-press panni save pannu',
    invite: 'Vaa, campus suthi paakalaam',
    shareText: (place) => `${place} la oru selfie, MVIT World la! Nee um vaa:`,
  },
  lobby: {
    place: 'Main Block Lobby',
    tagline: 'Moonu floor height!',
    floors: { G: 'Ground floor', 1: 'First floor', 2: 'Second floor', 3: 'Third floor', 4: 'Fourth floor' },
    wing: (id) => `${id} Wing`,
    directory: {
      title: 'Directory',
      intro: 'Endha room enga irukku? College board la irukkura maadhiriye.',
      close: 'Directory ah moodu',
      floors: 'Floors',
      also: 'Idhuvum inga thaan',
      note: 'Number mattum irundha, andha room board innum padikkala nu artham.',
    },
    lift: {
      title: 'Main Block Lift',
      intro: 'Floor select pannu, illa straight ah class ku po.',
      close: 'Lift ah moodu',
      floors: 'Floor buttons',
      here: 'Nee inga irukka',
      soon: 'Phase 2',
      hereNote: 'Lobby full ah suthi paakkalaam. A, B, C wing ellaam Phase 2 la open aagum.',
      soonNote: 'Innum open aagala. College board la irukkura rooms idho:',
      open: 'Ippo open',
      classroom: 'Classroom',
      classroomNote: 'Digital Board la innaikku concept padi, illa last bench la chalk dodge pannu.',
      concept: 'Concept of the Day',
      dodge: 'Bench Dodge',
    },
  },
  carol: {
    title: 'Lift la Jingle Bells',
    note: 'Anju floor button, anju mani. Light ah follow panni Jingle Bells vaasi.',
    play: 'Vaasikkalaam',
    stop: 'Podhum',
    hint: 'Minnura floor ah amukku',
    muted: 'Sound off la irukku. Light ah paathu vaasi.',
    words: CAROL_WORDS,
    progress: (at, of) => `${at} / ${of}`,
    score: (n, seconds) => `${n}%, ${seconds} s la`,
    verdict: ['Lift eh headphone kekkudhu da.', 'Nalla kaadhu! Lift um kooda paadichu.', 'Vera level! Lift once more kekkudhu.'],
    again: 'Innoru round',
    share: 'Score share pannu',
    saved: 'Card save aachu!',
    shareText: 'MVIT World Main Block lift la Jingle Bells vaasichitten. En score ah beat pannu paakalaam:',
    card: { place: 'Main Block Lift', dare: 'En score ah beat pannu paakalaam' },
  },
  parcel: {
    title: 'Rahasya Santa Parcel',
    desk: '🎁 Rahasya Santa',
    news: { title: 'Reception la Rahasya Santa 🎁', body: 'Main Block lobby la dhinam oru parcel. Dec 29 varaikkum thaan!' },
    close: 'Parcel ah moodu',
    sealed: {
      mine: 'Reception la un perula oru parcel. Yaaru anuppinaanga? "No comment" aam.',
      friend: 'Un friend idha reception la vechuttu odi poyittaanga. Enna nu nee thaan paakkanum.',
      late: 'Santa veetukku poyittaaru. Aana un friend oda parcel unna thedi vandhuduchu.',
    },
    shake: ['Kulukku', 'Nalla kulukku', 'Innum oru thadava!'],
    rattle: ['Etti paakkaadha!', 'Ulla edho asaiyudhu...', 'Veliya vara paakkudhu da!'],
    from: (who) => `${who} kitta irundhu`,
    tomorrow: 'Adutha parcel naalaikku.',
    late: 'Late delivery. Hostel gate la maattikichu.',
    share: 'Enakku enna kedachudhu paaru',
    saved: 'Card save aachu, link copy aachu!',
    shareText: 'MVIT World la Rahasya Santa enakku idha kuduthaaru! Unakkum onnu wait pannudhu:',
    send: 'Friend ku onnu anuppu',
    pick: 'Un friend ku enna anuppalaam?',
    back: 'Back',
    copied: 'Link copy aachu!',
    copyPrompt: 'Indha link ah copy panni friend ku anuppu',
    sendText: '🎁 Main Block reception la un perula oru Rahasya Santa parcel irukku. Return ellaam kidaiyaadhu!',
    mine: 'En parcel ah open pannu',
    lost: { title: 'Parcel label azhinjuduchu', body: 'Reception la padikka mudiyala. Friend kitta thirumba anuppa sollu.' },
    card: { head: 'Enakku enna kedachudhu paaru!', dare: 'Un parcel reception la wait pannudhu' },
    gifts: {
      laps: { from: 'PT Sir', gift: '5 extra laps', note: 'Exchange illa, refund illa. Time start aachu, odu!' },
      samosa: { from: 'Canteen', gift: 'Paadhi samosa', note: 'Meedhi paadhi quality testing ku poyiduchu.' },
      bunk: { from: 'Last bench', gift: 'Oru bunk coupon', note: 'Sunday um leave naalum mattum thaan valid.' },
      chai: { from: 'Un nanban', gift: 'Oru sooda tea', note: 'Kaasu? Adhu un account la already ezhudhiyaachu.' },
      record: { from: 'Lab', gift: 'Oru blank record note', note: '100 pages. Submission nethe mudinjuduchu.' },
      chalk: { from: 'Class munnaadi', gift: 'Oru chalk piece', note: 'Use pannadhu thaan. Epdi vandhudhu nu unakke theriyum.' },
      slipper: { from: 'Biscuit', gift: 'Kadicha oru serupu', note: 'Left kaal serupu. Aamaa, unnodadhu thaan.' },
      attendance: { from: 'Register', gift: '0.9% attendance', note: 'Vaazhthukkal! Ippo nee 74.9%.' },
      charger: { from: 'Roommate', gift: 'Unnoda charger', note: 'Anju nimisham nu vaanginadhu. August la.' },
      wifi: { from: 'Hostel', gift: 'Wi-Fi password', note: 'Kaalaila thaan maathittaanga.' },
      photo: { from: 'Sheru Bhai', gift: 'Autograph potta photo', note: 'Sheru Bhai ku, anbudan Sheru Bhai.' },
      honk: { from: 'Prof. Bora', gift: 'Oru free horn', note: 'Medhuva amukku. Car romba sensitive.' },
      seat: { from: 'College bus', gift: 'Window seat', note: 'Andha window 2014 la irundhu open aagala.' },
      notes: { from: 'Legend senior', gift: 'Final year notes', note: 'Xerox pottu pottu ippo margin mattum thaan theriyudhu.' },
      cake: { from: 'Bakery', gift: 'Plum illaadha plum cake', note: 'Plum Christmas leave la poyiduchu.' },
      lift: { from: 'Lift', gift: 'Oru free ride', note: 'Ground floor la irundhu ground floor ku.' },
    },
  },
  postcard: {
    camera: 'Camera',
    cameraHint: 'Camera: campus postcard illa selfie edu (P)',
    button: 'Postcard',
    exit: 'Camera podhum',
    hint: (touch) => (touch ? 'Drag panni view set pannu, apram shutter amukku' : 'Drag panni view set pannu · Space la click · X la shape maathu · Esc la exit'),
    shapes: { story: 'Story 9:16', wide: 'Wide 16:9' },
    shapeLabel: 'Shape',
    nameLabel: 'Un peru',
    nameOn: 'Podu',
    nameOff: 'Vendaam',
    share: 'Share pannu',
    save: 'PNG save pannu',
    shared: 'Share aachu!',
    saved: 'Postcard save aachu',
    shareHint: 'Insta Story, WhatsApp Status, rendukkum ready',
    longPress: 'Long-press panni Story ku save pannu',
    alt: (place) => `Campus postcard: ${place}`,
    places: { tower: 'Red Tower', tree: 'Christmas Tree' },
    xmas: { top: 'Semma Christmas', bottom: (year) => `MVIT ${year}` },
  },
  sheru: {
    name: 'Sheru Bhai',
    lines: [
      'Naan attendance edukka maaten. Attendance dhaan ennai edukkum.',
      'Cooling glass pottachu. Ini veyil oda problem adhu.',
      'Petition podunga. Padikkaradhu next semester la.',
      'Ennoda oru selfie, unnoda aura full upgrade. Free of cost.',
      'Car park aachu. Vibe mattum park aagaadhu.',
      'Cream suit, gold chain, arrear zero. Mostly.',
      'En bodyguards sirikka maattaanga. Moonu perukkum naane sirippen.',
      'Red carpet ellarukkum. Slow ah nadakkaradhu legends ku mattum.',
    ],
    rain: ['Mazhai varudhu! Golden pass ellarukkum!', 'Full campus ku coupon. Engayum valid illa, aana semma look.', 'En makkalukku thangam! (Summa show ku thaan.)'],
    selfie: ['Left side dhaan en best side.', 'Flash on. Mass on.', 'Heart la tag pannu, machi.', 'Innoru click. Singam ready.'],
    petition: { title: 'Petition Box: poottu', body: 'Samosa size brass poottu. Sheru Bhai next semester la padippaaru.' },
    rainWait: 'Sheru Bhai gold reload panraaru. Oru nimisham.',
    rainButton: 'Gold Mazhai',
  },
  scenic: {
    standUp: 'Ezhundhuko',
    full: 'Bench full ah irukku. Adutha bench paaru!',
    hideHud: 'Button ellam maraikka',
    hidden: { tap: 'Enga venaalum tap pannu, button ellam thirumba varum', key: 'H illana click, button ellam thirumba varum' },
    nextLine: 'Adutha line',
    lines: {
      apj: {
        morning: [
          'Kaalaila indha velicham paartha, first hour ku kooda mood varum.',
          'Innum bell adikkala. Indha amaidhi namakku mattum thaan.',
        ],
        day: [
          'Free hour na library nu solluvom, aana kaal inga thaan varum.',
          'Padhinonnu black frame, oru periya vaanam. Vera enna venum?',
        ],
        golden: [
          'Placement tension ellam konjam side la vai... indha view paaru.',
          'Indha evening light ku filter eh thevai illa.',
        ],
        night: [
          'Main Block light ellam eriyudhu. Yaaro innum record ezhudhuraanga.',
          'Naalaiku viva. Innaiku indha kaathu.',
        ],
        any: [
          'Enna vaazhka da... oru tea, indha kaathu, podhum.',
          'Project idea ellam lab la varaadhu, inga thaan varum.',
        ],
      },
      pond: {
        morning: [
          'Kokku ellam first hour ku munnaadiye present. Namma thaan late.',
          'Kaalai amaidhi. Phone kooda silent la vechuko.',
        ],
        day: [
          'Asaiyaama ukkaaru, kingfisher pakkathula varum.',
          'Internal marks ah patthi meen ku kavalaiye illa.',
        ],
        golden: [
          'Vaanam rendu thadava theriyudhu. Mela onnu, keezha onnu.',
          'Innum oru nimisham. Indha color poidum.',
        ],
        night: [
          'Poochi satham, dhoorathula light. Vera level amaidhi.',
          'Arrear ah irundhaalum, indha kaathu ellaarukkum pass thaan.',
        ],
        any: [
          'Manasu konjam heavy ah? Inga konja neram vechuttu po.',
          'Chinna alai, periya yosanai.',
        ],
      },
      courtyard: {
        morning: [
          'Pudhu naal. Buddha adhe smile oda wait pandraaru.',
          'Ellaarum indha circle ah thaandi poraanga. Ukkaarradhu konja peru thaan.',
        ],
        day: [
          'First year group photo inga thaan. Farewell photo um inga thaan.',
          'Class ku odura koottam nadula, ivar mattum tension free.',
        ],
        golden: [
          'Indha neram la sengal kooda thangam maadhiri irukku.',
          'Day slow aagura first edam idhu thaan.',
        ],
        night: [
          'Courtyard light, amaidhi, konjam kaathu. Thookam kooda nalla varum.',
          'Pagal la evlo satham, ippo paaru evlo amaidhi.',
        ],
        any: [
          'Oru deep breath. Adutha class anga thaan irukkum.',
          'Naalu varusham, indha oru circle. Ellaam nyabagam irukkum.',
        ],
      },
      canteen: {
        morning: [
          'First tea illaama first hour ah? Vaaippe illa.',
          'Steel glass, soodu tea, pudhu paper. Morning set.',
        ],
        day: [
          'Lunch break ku mattum full attendance, paathiya?',
          'Oru samosa, naalu friends. Kanakku la ellaarum pro.',
        ],
        golden: [
          'Class mudinju oru mani neram aachu. Yaarum kelambala.',
          'Naalaiku seminar, innaiku tea. Priority correct ah irukku.',
        ],
        night: [
          'Bulb velicham, oru glass tea, mudivilla kadhai.',
          'Kadaisi round tea ku thaan periya periya kadhai varum.',
        ],
        any: [
          'Yaar kaasu kudukkaradhu nu pesi mudikkave oru mani neram aagum.',
          'Account la ezhudhiko Anna... illa illa, coins irukku!',
        ],
      },
      park: {
        morning: [
          'Kaalai kaathu, pachai pul. Alarm kooda mannichidalaam.',
          'Maram ellam seekiram ezhundhuduchu. Namma thaan late.',
        ],
        day: [
          'Nizhal la ukkaandha, semester kooda chinnadha theriyum.',
          'Phone la 2 percent, manasula 100 percent.',
        ],
        golden: [
          'Padathula climax scene maadhiri irukku indha velicham.',
          'Evening walk nu sollitu, full ah ukkaandhe irukkom.',
        ],
        night: [
          'Ilai satham mattum thaan. Group la kooda message illa.',
          'Naalaiku eppadiyo pogum. Innaiku idhu podhum.',
        ],
        any: [
          'Oru page padi. Illana sutthi paaru, adhuvum padippu thaan.',
          'Inga submit panna onnum illa. Relax.',
        ],
      },
      ground: {
        morning: [
          'Pul la innum pani. Mannu kooda innum cool ah irukku.',
          'Yaaro already laps odraanga. Naama? Naalaiku start pannalaam.',
        ],
        day: [
          'Sivappu mannu, vellai line, mela oru megam kooda illa.',
          'Oru long ball, oru satham, touch line mela thoosi.',
        ],
        golden: [
          'Sivappu roof pinnaadi sooriyan irangudhu. Thoosi kooda gold aagudhu.',
          'Bus kelamburathukku munnaadi last over. Six adi.',
        ],
        night: [
          'Kaaliyaana ground, rendu goal, mela full ah natchathiram.',
          'Modhalla maram irundudhu, apram mannu, apram vaanam.',
        ],
        any: [
          'Indha ground la ella match um "oru game mattum" nu thaan start aachu.',
          'Full ah open. Mind la irukkura idea mattum thaan odanum.',
        ],
      },
      steps: {
        morning: [
          'Kal la innum kulir. Edhirla junction ippo thaan ezhundhirukku.',
          'Corner la ellaarum mella thaan poraanga. Innum thookkam.',
        ],
        day: [
          'Indha maram nizhal la ukkaara oru stop pottu thaan aaganum. Seat full.',
          'Karuppu kal noon la kooda cool. Road ku unna theriyaadhu.',
        ],
        golden: [
          'Road pon niram aagudhu, padi la last veyil.',
          'Bag, bike, friends, ellaarum indha view ah kadandhu thaan poganum.',
        ],
        night: [
          'Junction la lamp, road amaidhi aagiduchu. Chill ah irukku.',
          'Iravu la kal cool aagidum. Aana innum oru kathai kekalaam.',
        ],
        any: [
          'Mela padi la okkaru. Road onnum mukkiyama seyyala, paaru.',
          'Nalla pechu ellam road munnaadi thaan nadakkum.',
        ],
      },
      vip: {
        morning: [
          'Kaalaila velvet sofa. Sheru Bhai ku idhu dhaan early start.',
          'Thoon vazhiya kaalai veyil, chai innum soodaa irukku.',
        ],
        day: [
          'Garden la best seat. Singam unakkaaga vechirukku.',
          'Red carpet nera indha sofa varaikkum. Vera eppadi irukkum?',
        ],
        golden: [
          'Gold trim mela gold veyil. Ellam Sheru Bhai plan thaan.',
          'Dome la last veyil. Samosa la kooda.',
        ],
        night: [
          'Dome kulla oru soodaana lamp. Sutthi garden full ah iruttu.',
          'Velvet sofa la night selfie. Campus full ah pesum.',
        ],
        any: [
          'Chill ah saanjukko. Pechu ellam Sheru Bhai paathukkuvaaru.',
          'Rendu seat, oru singam, ezhundhirukka reason illa.',
        ],
      },
    },
  },
  penFight: {
    title: 'Pen Fight',
    intro: 'Rival pen ah bench la irundhu keezha thallu. First to two.',
    close: 'Close pannu',
    invite: 'Machi, oru pen fight podalaama?',
    rival: 'Yaar kooda match?',
    duo: { name: 'Friend kooda, ore phone', pitch: 'Phone ah naduvula vechu, carrom maadhiri aadunga. Rendu perukkum un pen thaan, so fair match.' },
    pays: (coins) => `${coins} coins`,
    pens: 'Un pen edhu?',
    stats: { weight: 'Weight', spin: 'Spin', grip: 'Grip' },
    inHand: 'Kaila irukku',
    take: 'Idhu podhum',
    buy: (coins) => `${coins} coins`,
    short: (coins) => `Innum ${coins}`,
    orRank: (title) => `illana ${title} rank`,
    start: 'Match start',
    you: 'Nee',
    player: (n) => `Player ${n}`,
    round: (n, last) => (last ? 'Final round!' : `Round ${n}`),
    yourTurn: 'Un turn',
    rivalTurn: (name) => `${name} plan podraaru`,
    handoff: (n) => `Player ${n}, un turn`,
    hint: 'Pen ah touch pannu, back ku drag pannu, vidu. Naduvula straight hit, corner la spin.',
    aim: { ram: 'Straight hit', spin: 'Spin whip', cancel: 'Inga vitta cancel' },
    leave: 'Bench la irundhu kelambu',
    callouts: {
      direct: ['Semma hit!', 'Correct ah pattudhu!', 'Straight ah naduvula!'],
      whip: ['Spin ku oru whistle!', 'Fan maadhiri suthudhu!', 'Semma sweep!'],
      edge: ['Just escape!', 'Nool ezhaila escape!', 'Edge la balance, mass!'],
      ko: ['Pen out!', 'Bench ah vittu keezha!', 'Avlo thaan, kelambu!'],
      self: ['Konjam over power!', 'Thaana poi vizhundhuchu!'],
      double: ['Rendu pen um keezha! Marubadiyum'],
      miss: ['Just miss!', 'Kaathu mattum thaan pattudhu'],
    },
    won: 'Jeyichaachu!',
    lost: 'Just miss!',
    duoWon: (n) => `Player ${n} jeyichaachu!`,
    cheer: {
      won: ['Indha bench ippo unnodadhu. Adutha aal yaaru?', 'Indha flick pathi canteen full ah pesuvaanga.', 'Kai steady, aim sharp. Mass!'],
      lost: ['Oru nalla flick podhum, match maarum. Innoru round?', 'Avanga style ippo theriyum la? Adutha match namakku.', 'Legend kooda first inga thothu thaan kathukittaanga.'],
      duo: ['Rematch kekkaraanga. Vera vazhi illa.', 'Innum oru best of three?'],
    },
    xp: (n) => `+${n} XP`,
    coins: (n) => `+${n} coins`,
    noCoins: 'Innaiku coins over, gethu mattum',
    bonus: { sweep: 'Clean sweep', comeback: 'Final round win', edge: 'Edge escape' },
    newRank: (title) => `Pudhu rank: ${title}`,
    toNext: (xp, title) => `${title} ku innum ${xp} XP`,
    streak: (n) => `Thodarndhu ${n} win`,
    rematch: 'Innoru match!',
    change: 'Rival / pen maathu',
    share: 'Group la gethu kaattu',
    rank: 'Bench Rank',
    record: (wins, matches) => `${matches} la ${wins} win`,
    card: {
      title: 'Pen Fight',
      headline: (name) => `${name} thaan bench oda gethu!`,
      brag: {
        sweep: ['Rendu round, rendu flick, match over. Decider ku velaiye illa.', 'Clean sweep! Rival pen innum keezha thaan irukku.'],
        decider: ['Final round varaikkum ponom. Kadaisi flick la mudichaachu!', 'Last round, oru flick, full bench silent.'],
        streak: ['Thodarndhu win. Adutha aal line la vaanga!', 'Bench ku indha peru nalla theriyum.'],
      },
      against: (rival) => `${rival} kooda match`,
      withPen: (pen) => `Pen: ${pen}`,
      dare: 'Un pen ku dhairiyam irukka?',
      footer: 'Pen Fight, APJ Space. mvit-world.pages.dev',
      text: (rival) => `Pen Fight la ${rival} ah jeyichitten! Nee ready ah? https://mvit-world.pages.dev`,
    },
  },
  progress: {
    title: 'Un kanakku',
    coins: 'Canteen Coins',
    streak: (_days, attendance) => ({ value: `${attendance}%`, label: attendance > 75 ? 'Attendance, safe zone' : 'Attendance, just pass' }),
    week: '7 naal streak',
    weekValue: (n, goal) => `${n}/${goal} naal`,
    today: 'Innaiku velai',
    todayValue: (n, goal) => `${n}/${goal} velai`,
    summary: (coins, _days, attendance) => `${coins} Canteen Coins, attendance ${attendance}%`,
    milestones: { 'press-badge': 'Press badge', 'reader-glasses': 'Padippu glasses', 'gold-lanyard': 'Gold lanyard', 'car-key': 'Car Key kaila' },
    daily: {
      title: 'Innaiku Campus la',
      tasks: {
        paper: 'MVIT Daily la moonu headline padi',
        'gate-id': 'ID pottu gate Anna munnadi nadandhu po',
        dog: 'Biscuit ku oru snack share pannu',
        snack: 'Canteen la edhavadhu vaangu',
        sit: 'Bench la ukkaandhu view paaru',
        'tea-run': 'Oru Tea Run mudi',
        kutty: 'Bora Sir oda Kutty ya kandupidi',
        'pen-win': 'APJ Space la Pen Fight jeyi',
        league: 'Ground League match full ah aadu',
        stone: 'Avenue la oru kal ah hostel varaikkum udhai',
      },
      bonus: (coins) => `Moonum mudicha +${coins} coins, attendance um yerum`,
      allDone: 'Innaiku velai over. Naalaiku kaalaila 7 manikku pudhusu.',
      none: 'Campus ulla vandha innaiku velai theriyum.',
    },
    wardrobe: {
      title: 'Dress code',
      items: {
        cap: { name: 'Campus Cap', blurb: 'Un dept colour la.' },
        backpack: { name: 'Bag', blurb: 'Books illanaalum bag mukkiyam.' },
        glasses: { name: 'Padippu Glasses', blurb: '7 naal streak vechaa unakku.' },
        'press-badge': { name: 'Press Badge', blurb: 'Morning briefing la moonu headline padi.' },
        'gold-lanyard': { name: 'Gold Lanyard', blurb: '100% attendance vaa. ID card pottaa thaan theriyum.' },
      },
      buy: 'Vaangu',
      wear: 'Podu',
      takeOff: 'Kazhatu',
      locked: 'Innum illa',
      heroOnly: 'Indha device la pudhu characters off la irukku, so idhellaam wardrobe la ye irukkum.',
    },
  },
  toasts: {
    briefing: { title: 'Morning briefing mudinjudhu', body: (coins) => `+${coins} Canteen Coins. Innaiku news ellaam theriyum.` },
    task: (name, coins, left) => ({ title: `Mudinjudhu: ${name}`, body: `+${coins} coins. ${left ? `Innum ${left} velai irukku.` : 'Adhu thaan kadaisi.'}` }),
    daily: (coins, _days, attendance) => ({ title: 'Innaiku velai ellaam over!', body: `+${coins} coins. Attendance ippo ${attendance}%, condonation form vendaam.` }),
    wear: (name) => ({ title: `${name} ippo unnodadhu`, body: 'Pottaachu. Profile card la maathikalaam.' }),
    milestone: (id) =>
      id === 'car-key'
        ? { title: 'Car Key kaila!', body: 'Bora Sir spare key kuduthutaaru. V2 la Campus Road Drive open aana, first ride unakku thaan.' }
        : id === 'reader-glasses'
          ? { title: 'Padippu glasses un peru la', body: 'Ezhu naal thodarndhu vandha. Profile card la Dress code la irukku.' }
          : id === 'press-badge'
            ? { title: 'Press badge un peru la', body: 'Moonu headline padichaachu. Badge profile card la Dress code la irukku.' }
            : { title: `${LOCAL.progress.milestones[id]} un peru la`, body: 'Full attendance! Gold lanyard profile card la Dress code la irukku.' },
    voted: { title: 'Vote potaachu', body: 'Kaila mai mattum thaan illa.' },
    snack: (name) => `${name} vandhaachu`,
    pen: (name) => ({ title: `${name} ippo unnodadhu`, body: 'Kaila ready. APJ Space bench ku vaa.' }),
    won: (title, s, coins, best) => ({
      title: best ? `${title}: pudhu record!` : `${title} mudinjudhu`,
      body: `${s.toFixed(1)} seconds. ${coins ? `+${coins} coins, Anna happy.` : 'Innaiku coins over, gethu mattum thaan.'}`,
    }),
    lost: {
      time: { title: 'Tea aaripochu', body: 'Aarina tea yaarukkum venaam. Anna pudhusa poduvaaru, innoru thadava vaa.' },
      travel: { title: 'Map la parandha tea sindhidum', body: 'Idhu nadandhu pona thaan kanakku. Board la irundhu start pannu.' },
      quit: { title: 'Paadhila stop ah?', body: 'Paravaala, board anga thaan irukkum.' },
    },
  },
  festive: {
    star: 'Star ready aagudhu, thodaadha',
    tree: 'APJ Christmas Maram',
    treeHint: 'Maram mela tap pannu',
    wishes: [
      'Merry Christmas machi! APJ full ah jolikkudhu!',
      'Light on aachu. Oru wish pannu, semester pass aaganum!',
      'Plum cake Small Canteen la irukku, December mattum thaan!',
      'Natchathiram ready, vibe ready. Exam mattum apram paakalam.',
    ],
    cardTitle: 'Un natchathiram jolikkudhu',
    pull: 'Choki Edunga',
    again: 'Innoru Choki',
    chitTitle: 'Un Christmas Choki',
    chitFor: (name, dept) => `${name} · ${dept} ku`,
    share: 'WhatsApp la share pannu',
    shared: 'Photo save, link copy aachu!',
    card: { place: 'MVIT APJ Space', season: 'Christmas 2026', dare: 'Un choki ah nee um edu!' },
    shareText: (fortune, link) => `🎄 MVIT APJ maratha kitta en Christmas choki: "${fortune}" Nee um onnu edu: ${link}`,
    pinned: (name) => `${name} oda choki`,
    chits: [
      (name) => `${name}, un attendance correct ah 75% la nikkum. 74.9 illa. Semma escape!`,
      (name) => `Thideer viva varudhu, ${name}. Nee padicha andha ore kelvi thaan varum!`,
      (name) => `Nee canteen pogum bodhu samosa innum irukkum, ${name}. Indha varusha miracle idhu thaan.`,
      (name, dept) => `${dept} seekiram oru cup adikkum. Photo la ${name} last row, kannu moodi.`,
      (name) => `Beach Road sunrise unna koopidudhu, ${name}. 8:55 bell um koopidudhu. Nee ye decide pannu.`,
      (name) => `Record note ore visit la sign aagum, ${name}. "Naalaikku vaa" nu yaarum solla maattaanga.`,
      (name, dept) => `${name}, group project la naalu perum velai seivaanga. ${dept} la yaarum namba maattaanga.`,
      (name) => `Mazhai leave vibe un pakkam, ${name}. Aana assignment ah mudichudu.`,
      (name) => `Un code first time eh odum, ${name}. Apram adha thodaadha. Scroll kooda pannaadha.`,
      (name, dept) => `${dept} senior oruthar andha legend notes ah tharuvaanga, ${name}. Diagram oda!`,
      (name) => `College bus la last seat unakku thaan, ${name}. Adhuvum window side!`,
      (name) => `Un plum cake la cherry irukkum, ${name}. Biscuit paakaama saapidu.`,
      (name) => `Placement unna paathu sirikkudhu, ${name}. Shirt ah ippove iron pannu, kaalaila 7:40 ku illa.`,
      (name, dept) => `Adutha semester ${name} first bench. Ore oru naal. ${dept} la varusha kanakka pesuvaanga.`,
    ],
    ring: 'Bell adi',
    snap: 'Holiday Snap',
    close: 'Close pannu',
    lit: (coins) => ({ title: `Star eththiyaachu! +${coins} Canteen Coins`, body: 'Ippo oru choki edu, maram enna solludhu nu paaru.' }),
    drop: {
      star: { title: 'Golden Pondy Star varudhu!', body: 'Maratha suthi midhakkudhu. Jump panni pidi!' },
      cake: { title: 'Plum cake parakkudhu!', body: 'Maratha suthi midhakkudhu. Jump panni pidi!' },
    },
    caught: {
      star: (coins) => ({ title: coins ? `Star pidichaachu! +${coins} coins` : 'Star pidichaachu!', body: 'Konja neram Santa thoppi unakku thaan. Semma!' }),
      cake: (coins) => ({ title: coins ? `Cake pidichaachu! +${coins} coins` : 'Cake pidichaachu!', body: 'Oru thundu kooda keezha vizhala. Santa thoppi podu!' }),
    },
    friend: (name, dept) => `${name} (${dept}) unakkaga oru star eththirukkaanga!`,
    friendLate: (name, dept) => `${name} (${dept}) Christmas wish anuppinaanga. Konjam late, aana paasam fresh!`,
    waveBack: 'Kai aattu',
    wavedBack: (name) => `${name} ku kai aatuna! Nee um maratha kitta oru star eththi anuppu.`,
  },
  sleigh: {
    soon: (days) => `🎅 Santa Sleigh · Dec 24 ku kelambum · ${days === 1 ? 'naalaikke!' : `innum ${days} naal`}`,
    parked: '🎅 Santa Sleigh · Adutha Christmas la paappom!',
    boarding: (seconds, free) => `🛷 Boarding · ${seconds} s la kelambum · ${free} seat free`,
    flying: '🛷 Santa Sleigh oru round poyirukku · ippo vandhurum',
    boarded: (seat, seconds) => ({ title: `Santa Sleigh la seat ${seat} 🛷`, body: `${seconds} s la take-off. Mela selfie edukkalaam!` }),
    full: (seconds) => ({ title: 'Sleigh full-aa irukku', body: `Adutha round ${seconds} s la boarding.` }),
    landed: { title: 'APJ Space la landing 🎅', body: 'Innoru round venuma? Fly Again amukku.' },
    gone: { title: 'Sleigh pakkathula vandhaachu', body: 'Santa Sleigh la irundhu irangiyaachu.' },
    gift: (coins) =>
      coins ? { title: `Gift poattachu! +${coins} Canteen Coins 🎁`, body: 'Oru round ku oru gift. Merry Christmas machi!' } : { title: 'Gift poattachu! 🎁', body: 'Inniku gift coins ellam mudinjiduchu. Jolly ku poadu.' },
    pilot: 'Santa',
    captions: {
      go: 'Ho ho ho! Gettiya pudichukko, kelambrom!',
      courtyard: 'Keezha paaru, Buddha Courtyard!',
      tower: 'Red Tower ah oru round adippom!',
      avenue: 'Avenue um Auditorium um keezha!',
      busYard: 'Bus Yard mela low-aa! Bus ku tata kaattu!',
      eastRoad: 'East Road vazhiya thirumbi varom!',
      home: 'APJ Space vandhachu. Merry Christmas machi!',
    },
    skySelfie: 'Sky Selfie · Santa Sleigh',
  },
  newYear: {
    bar: 'Kondaadu',
    pickWish: 'Lantern ku oru wish choose pannu',
    back: 'Back',
    lantern: '🏮 Wish Lantern',
    chakkar: '🎇 Chakkar',
    pot: '🎇 Poo-chatti',
    rocket: '🚀 Rocket',
    sparkler: '✨ Kambi Matthaapu',
    sparklerOff: '✨ Anachidu',
    cheer: '☕ Chai Cheers',
    lanternPaid: (coins) => ({ title: `Lantern mela poyiduchu! +${coins} Canteen Coins 🏮`, body: 'Inniku first lantern ku coins. Pakkathula ellarum paapanga.' }),
    lanternUp: { title: 'Lantern mela poyiduchu 🏮', body: 'Un wish oda ellarum paapanga.' },
    wait: (seconds) => `Innum ${seconds} s wait pannu`,
    noRoom: 'Romba crowd-aa irukku. Konjam open place ku po.',
    showNow: { title: 'Fireworks aarambam 🎆', body: 'Mela paaru! Red Tower um Main Block um mela.' },
    chip: (left, year) => `🎆 Pondicherry ku ${year} · innum ${left}`,
    home: 'Namma Pondicherry · MVIT',
    nextShow: (minutes) => (minutes <= 1 ? '🎆 Innum oru nimisham la fireworks' : `🎆 ${minutes} min la fireworks`),
    on: (year) => ({ title: `New Year ${year} aarambam 🎆`, body: 'Celebrate spot la lantern, pattaasu; saayangaalam 6 manikku fireworks; Dec 31 Red Tower la countdown.' }),
    onAfter: (year) => ({ title: `Happy New Year ${year} 🎆`, body: 'Jan 2 varaikkum lantern, pattaasu; saayangaalam 6 manikku fireworks.' }),
    card: { title: (year) => `HAPPY NEW YEAR ${year}`, body: 'Namma Pondicherry, namma MVIT turn vandhaachu! Pudhu varushathukku oru lantern vidu!', close: 'Close' },
    stamp: (year, place) => `New Year ${year} · ${place}`,
    lanterns: (n) => `🏮 Inniku ${n} ${n === 1 ? 'lantern' : 'lanterns'}`,
  },
  world: {
    places: {
      kiritimati: 'Kiritimati', auckland: 'Auckland', suva: 'Fiji', sydney: 'Sydney', adelaide: 'Adelaide', brisbane: 'Brisbane', darwin: 'Darwin', tokyo: 'Tokyo & Seoul', singapore: 'Singapore', bangkok: 'Bangkok',
      yangon: 'Yangon', dhaka: 'Dhaka', male: 'Malé', kabul: 'Kabul', dubai: 'Dubai', tehran: 'Tehran', doha: 'Doha', cairo: 'Cairo', paris: 'Paris', london: 'London', praia: 'Cape Verde', nuuk: 'Greenland',
      rio: 'Rio de Janeiro', stjohns: 'St. John’s', halifax: 'Halifax', newyork: 'New York', chicago: 'Chicago', denver: 'Denver', losangeles: 'Los Angeles', anchorage: 'Alaska', marquesas: 'Marquesas', honolulu: 'Honolulu',
      pagopago: 'Pago Pago', baker: 'Baker Island',
    },
    lines: {
      kiritimati: 'Ulagathulaye first. Deadline solradhukku munnaadiye submit pannuvaanga.',
      auckland: 'Avanga already naalaikku la irukkaanga. Surprise test irukka nu kelu.',
      sydney: 'Anga Harbour la vedi, inga Red Tower la vedi. Parking namakku thaan easy.',
      tokyo: 'Anga train correct time. Varushamum correct time.',
      singapore: 'Yaaroda cousin o ippo dhaan story potturukkaan.',
      bangkok: 'Same night, street food semma. Canteen Anna kitta sollaadha.',
      dhaka: 'Pakkathu veedu ready. Adutha turn namma dhaan!',
      male: 'Seniors oda Goa plan maadhiri, idhuvum plan dhaan.',
      dubai: 'Ellaaroda maama vum balcony la video eduthutu irukkaaru.',
      doha: 'Innum rendu chai break, Europe start aagidum.',
      cairo: 'Pyramid idha 4,500 thadava paathurukku.',
      paris: 'Inspection annaikku lab maadhiri ore velicham.',
      london: 'Big Ben adikkudhu. Namma bell maadhiri illa, correct time.',
      praia: 'Suthi kadal, aanaalum on time.',
      nuuk: 'Seminar hall AC vida anga kulir.',
      rio: 'Ellaarum beach la vellai dress. Lab coat illa.',
      stjohns: 'Ellaarukkum arai mani late. Ovvoru class layum oruthan irukkaan.',
      newyork: 'Ball keezha vizhudhu. Yaar thappu nu yaarum kekkala.',
      chicago: 'Anga kaathu jaasthi. Record note ah pidichikko.',
      losangeles: 'Hollywood climax. Credits la arrear illa.',
      honolulu: 'Late dhaan, aana attendance irukku.',
      pagopago: 'Calendar ah kadaisi ah maathura aalunga.',
      baker: 'Anga yaarume illa. Aanaalum kadaisi clock correct ah mudichiduchu.',
    },
    chip: (place, minutes, year, echo) => (echo ? `🌍 ${minutes} min la ${place} ku once more` : `🌍 ${minutes} min la ${place} ku ${year}`),
    soon: (place, seconds, year, echo) => (echo ? `🌍 ${place} late comers ku once more · ${seconds} s` : `🌍 ${place} ku ${year} · innum ${seconds} s`),
    ten: (place, echo) => (echo ? `${place}, once more!` : place),
    title: (place, echo) => (echo ? `${place} ku once more!` : `Happy New Year, ${place}!`),
    home: (left) => `Namma turn innum ${left} la`,
    here: 'Namma already vandhaachu. Vaanga vaanga!',
    ask: '📣 PT Sir ah kelu',
    rehearsal: {
      soon: (seconds) => `📣 Rehearsal innum ${seconds} s`,
      ten: 'Rehearsal. Saththama!',
      title: 'Nalla irukku. Innoru thadava, feel oda!',
      body: 'PT Sir: “Nejam Dec 31 midnight la. Yaarum late ah varakoodaadhu.”',
    },
    sir: {
      yes: { title: 'PT Sir: “Rehearsal! Line la nillunga!”', body: 'Pathu la irundhu onnu varaikkum, ellaarum serndhu. Vaanatha paaru.' },
      busy: { title: 'PT Sir: “Iru, nejamaana show varudhu.”', body: 'Ippo oru show irukku, illa start aaga pogudhu. Adhukku apram kelu.' },
      chasing: { title: 'Avar ippo rehearsal mood la illa', body: 'Modhalla thappichu po, apram kelu.' },
    },
    stampChip: (left) => `📮 Postcard la midnight stamp: innum ${left}`,
    stamp: { top: 'Midnight la', mid: 'naan inga!', bottom: (year) => `MVIT ${year}` },
    lobby: {
      title: (left) => `🎆 Midnight ku ${left}. Mela roof!`,
      body: 'Vedi Red Tower mela dhaan. Courtyard ku veliya vaa.',
      now: '🎆 Midnight aayiduchu! Vedi ellaam veliya',
      go: 'Veliya kootitu po',
      stay: 'Ingaye iruken',
    },
    mini: (left, year) => `🎆 ${year} ku ${left}`,
  },
  chaiCheers: {
    shout: 'ORU CHAI\nORU CHEERS!',
    waiting: { title: 'Glass ah thookku! ☕', body: 'Pakkathula innum rendu cheers, oru mega rocket pogum.' },
    three: { title: 'Moonu glass, orey rocket! 🚀', body: 'Mela paaru, apram group postcard edu.' },
    withStudent: (name) => ({ title: `${name} un kooda cheers ☕`, body: 'Inga yaarum thaniya cheers panna maattaanga. Mela paaru!' }),
    withDog: { title: 'Biscuit um cheers ku vandhaachu ☕🐶', body: 'Avanukku paal dhaan. Mela paaru!' },
    withBoth: (name) => ({ title: `${name} um Biscuit um vandhaachu ☕🐶`, body: 'Moonu glass, orey mega rocket. Mela paaru!' }),
    snap: 'Cheers postcard',
  },
  tomorrow: {
    title: 'Naalaikku Paper, Innikke!',
    desk: '🗞 Naalaikku paper, innikke',
    news: { title: 'Naalaikku MVIT Daily reception la ready 🗞', body: 'Main Block lobby ku vaa, oru 2027 resolution edu, front page la nee dhaan.' },
    pick: 'Un 2027 resolution ah edu. Meedhi ellaam press paathukkum.',
    close: 'Close',
    again: 'Vera resolution',
    share: 'En front page ah share pannu',
    saved: 'Front page save aayiduchu',
    shareText: 'Naalaikku MVIT Daily front page la naan dhaan! Un resolution enna?',
    someone: 'Oru MVIT student',
    picks: {
      class855: { pick: '8:55 class ku 8:55 kke poradhu', head: (n) => `${n} 8:55 ku class la! Theriyaama illa, therinje.`, body: 'Sir clock ah rendu thadava paathaaru. Bench ah thodachu vechaanga. “Summa dhaan vandhen,” nu sonnaanga. Kannu nalla thorandhu irundhuchu.', caption: 'Bell ku munnaadi door. Idhukku munnaadi photo illa.' },
      arrears: { pick: 'Zero arrear', head: (n) => `${n} ku oru arrear kooda illa. Exam cell la poo kuduthaanga.`, body: 'Result page first time e load aachu, ellaam pachai. Naalu second la treat kettaanga friends. Campus record!', caption: 'All pass. Nambaama onbadhu thadava refresh pannaanga.' },
      gym: { pick: 'Jan 3 ku apramum gym', head: (n) => `${n} innum gym poraanga. Ippo February!`, body: 'Moonu naal dhaan nu ellaarum sonnaanga. Treadmill ku pere therinjuduchu. Canteen la samosa sale konjam down.', caption: 'Thookinadhu: oru dumbbell, ellaaroda nambikkai.' },
      record: { pick: 'Record note correct time la', head: (n) => `Deadline ku munnaadiye record note! ${n} saadhanai`, body: 'Lab la ID proof kettaanga. Diagram ellaam sondha kai la varanjadhu. Mudhal thadavaye sign kedachuduchu.', caption: 'Sign irukku. Date irukku. Xerox illa.' },
      attendance: { pick: 'Attendance 75 ku mela', head: (n) => `${n} 75% thaandiyaachu. Letter venaam!`, body: 'OD illa, medical illa, cousin kalyaanam illa. Summa class ku vandhaanga. Attendance register leave kekkudhu.', caption: '75.2%. Innum nikkudhu.' },
      canteen: { pick: 'Canteen kaasu naane kudukkuren', head: (n) => `Canteen kaasu ${n} e kuduthaanga! Friends shock`, body: '“En account la podunga” nu yaarum sollala. Anna kaasa rendu thadava ennitu, shock la oru free tea kuduthaaru.', caption: 'Oru samosa. Full payment.' },
      sleep: { pick: '12 mani ku munnaadi thoongudhal', head: (n) => `11 ku ellaam ${n} thoongiyaachu. Group la orey bayam`, body: '41 message kaalai varaikkum padikkala. Alarm ku munnaadiye ezhundhu, tiffin saaptadha paathavanga solraanga.', caption: 'Last seen: nethu 10:58 PM.' },
      code: { pick: 'Dhinam konjam code', head: (n) => `${n} code first time e run aayiduchu!`, body: 'Error illa, warning illa. Edho thappu irukku nu pathu nimisham screen ah e paathutu irundhaanga.', caption: '0 errors. Laptop ah check panraanga.' },
      bench: { pick: 'First bench la ukkaaradhu', head: (n) => `${n} first bench ku maariyaachu. Last bench la sogam`, body: 'Rendu period ku naduvula farewell nadandhuchu. Mudhal naale oru doubt kettaanga. Sandhegam theera innonnum.', caption: 'Thookina kai, kitta irundhu.' },
      reels: { pick: 'Class la reels illa', head: (n) => `Full class um skip pannaama paathaanga ${n}`, body: 'Ambadhu nimisham, ad illa, orey speaker. “Kadhai nalla irukku,” nu sonnaanga. Lunch la phone 90%.', caption: 'Screen time: blackboard.' },
      placement: { pick: 'Placement ku ready', head: (n) => `“Tell me about yourself” ku ${n} orey moochula badhil!`, body: 'Formal shirt rendu pakkamum iron. Interviewer moonu thadava thalai aattinaaru. Placement cell la idhu dhaan pechu.', caption: 'Shoe pala pala. Resume orey page.' },
      bus: { pick: 'First bus ah vidave maatten', head: (n) => `Bus ku ${n} wait panraanga. Bus kaaranukke shock`, body: 'Ivlo naal bus dhaan wait pannuchu. Driver oru salute adichaaru. Window seat ku avanga pere vechaachu.', caption: '7:40 ku stop la. Sooriyan innum varala.' },
    },
    page: {
      masthead: 'The MVIT Daily',
      price: 'Vilai: oru chai',
      edition: 'Naalaikku paper, innikke print',
      exclusive: 'EXCLUSIVE',
      briefs: [
        { head: 'Vaanilai', body: 'Veyil. Surprise test varalaam.' },
        { head: 'Canteen', body: 'Chai steady. Samosa oru kadi increase.' },
        { head: 'Kaanavillai', body: 'Oru 2026. Yaarum thirumba kekkala.' },
      ],
      dare: 'Un headline enna?',
    },
    arrears: { title: '2026 arrear edhavadhu irukka?', body: 'Anju slip campus la kedakku. Thedi eduthu inge ye kizhichu podu.', go: 'Clear pannu machi' },
  },
  arrears: {
    title: 'Arrear Clear Pannu Machi',
    pitch: 'Campus la anju arrear slip kedakku. Thedi eduthu Main Block reception la kizhichu podu. PT Sir round la irukkaaru, paathu! Endha order um OK, best time dhaan mukkiyam.',
    hunt: 'Arrear slip ah thedu',
    shredIt: 'Anjum kedachaachu! Main Block reception la kizhi',
    found: (n, of) => `Slip ${n} / ${of}`,
    all: 'Avlo dhaan, ellaam kedachaachu. Main Block reception ku odu!',
    slips: {
      record: { name: 'Submit pannaadha record note', line: '“Naalaikku submit panren” nu sonna record note. August la irundhu.' },
      lab: { name: 'Skip panna lab', line: 'Nee varaadha lab. Nee illaama experiment nallaa vandhuchu.' },
      sign: { name: 'Kedaikkaadha sign', line: 'Oru sign baakki. Nee irundha appo Sir illa.' },
      library: { name: 'Library fine', line: 'Library fine. Book un table kaal ku keezha irukku.' },
      assignment: { name: 'Late assignment', line: 'Assignment 3. Copy adikkavum late, thappu kooda maaripochu.' },
      od: { name: 'OD letter', line: 'Endha event ku nu yaarukkum theriyaadha OD letter.' },
      xerox: { name: 'Xerox kaasu', line: 'Thorakkave illaadha notes ku xerox bill.' },
      viva: { name: 'Viva retake', line: 'Viva retake. Badhil un pinnaadi board laye irundhuchu.' },
    },
    start: { title: 'Anju slip, anju nimisham 🧾', body: 'Arrow vazhiya po, pink ring la slip irukku. PT Sir suthuraaru, nadakkaadha, odu!' },
    sir: { title: 'PT Sir: “Yaarudhu andha slip?”', body: 'Odu machi! Maattina oru slip thirumba poidum.' },
    caught: (slip) => ({ title: 'Maattikitta! Oru slip thirumba pochu', body: `PT Sir: “${slip}? Eduthaa edathulaye vai.”` }),
    advice: (seconds) => ({ title: `Maattikitta! ${seconds} s advice`, body: 'PT Sir: “Enga kaalathula arrear e illa.”' }),
    slow: { title: 'Anju nimisham mudinjuduchu', body: 'Slip ellaam adutha sem ku. Vazhakkam pola. Campus Board illa reception la irundhu thirumba try pannu.' },
    certificate: {
      office: 'MVIT World · Mudikkaadha Velai Office',
      title: (year) => `No Dues ${year}`,
      certify: 'Idhanaal therivippadhu ennavendraal',
      student: 'Romba fast aana oru student',
      body: 'andha varusha arrear slip anjaiyum thedi, eduthu, kizhichaachu. Pudhu varushathukku kadan illa, oru chai mattum baakki.',
      time: (clock) => `${clock} la clear`,
      best: (clock) => `Best: ${clock}`,
      cleared: 'CLEARED',
      caught: (n) => (n === 0 ? 'PT Sir kitta maattave illa' : `PT Sir kitta ${n} thadava maattiyaachu`),
      small: 'Idhu game certificate. Nejamaana exam cell la kaattaadha.',
      dare: 'En time ah beat pannu:',
    },
    share: 'Certificate share pannu',
    saved: 'Certificate save aayiduchu',
    shareText: 'No dues machi! 2026 arrear ellaam MVIT campus la clear. En time ah beat pannu:',
    again: 'Innoru thadava',
    close: 'Close',
  },
  pongal: {
    pot: 'Pongal paanai · ippo pongum paaru',
    cheer: 'Pongalo Pongal!',
    greet: {
      bhogi: { title: 'Bhogi Nalvaazhthukkal! 🔥', body: 'Pazhaiyana kazhidhalum, pudhiyana pugudhalum. Arrear um serndhu pogattum! Courtyard la paanai ready.' },
      thai: { title: 'Iniya Pongal Nalvaazhthukkal! 🌾', body: 'Thai pirandhaal vazhi pirakkum! Buddha Courtyard la paanai kitta vandhu "Pongalo Pongal!" nu saththam podu.' },
      mattu: { title: 'Mattu Pongal Nalvaazhthukkal! 🐂', body: 'Kolam pakkathula namma kaalai nikkudhu, semma gethu. Paanai innum pongudhu, vaa!' },
      kaanum: { title: 'Kaanum Pongal Nalvaazhthukkal! 👋', body: 'Ellaaraiyum paakkura naal idhu. Gang oda kolam kitta vaa, oru postcard edu!' },
      pongal: { title: 'Pongal vandhaachu! 🌾', body: 'Buddha Courtyard la kolam, karumbu, pongura paanai. Vandhu oru saththam podu!' },
    },
    palanTitle: 'Un Pongal palan',
    paid: (coins) => `Pongalo Pongal! +${coins} Canteen Coins`,
    palan: [
      'Un pakkam thaan pongichu! Attendance um appadiye 75 thaandi pongum.',
      'Karumbu maadhiri inikkura naal. Surprise test la nee padichadhu mattum thaan varum!',
      'Thai pirandhaal vazhi pirakkum. Un vazhi straight ah placement ku thaan!',
      'Inniku oruthar notes um vada um share pannuvaanga. Rendukkum OK sollu.',
      'Record note first visit la sign aagum. Idhu thaan unmaiyaana aruvadai!',
      'Leave karumbu maadhiri neelam. Ore kadi la mudichudaadha!',
      'Inniku kai steady. Kolam, lab drawing, bike parking, ellaam straight ah varum.',
      'Kaalai unna paathu thalai aattichu. Monday varaikkum yaarum unkitta vaadham panna maattaanga.',
      'Paal pongichu, luck um pongum. 4:10 ku canteen la un favourite ready!',
      'Un code um paal maadhiri pongum. Paathutte iru, correct time la stove off pannu!',
    ],
    stamp: (year, place) => `Pongal ${year} · ${place}`,
  },
  chat: {
    message: '💬 Message pannu',
    title: (name) => `💬 ${name}`,
    only: (name) => `Private · ${name} mattum thaan paapanga`,
    empty: 'Hi sollu! Letters, numbers, konjam emoji.',
    placeholder: 'Note type pannu',
    send: 'Anuppu',
    why: {
      empty: 'Mudhalla edhavadhu type pannu.',
      long: '80 letters kulla mudichiru.',
      chars: 'Letters, numbers, . , ! ? and campus emoji mattum.',
      link: 'Chat la link venaam.',
      handle: 'Handle, app ID venaam: campus kulla pesu.',
      phone: 'Phone number venaam pa.',
      words: 'Indha note anuppa mudiyaadhu. Friendly ah pesu!',
      fast: 'Mella! Konjam gap vittu anuppu.',
      same: 'Idhe note ippo thaan anuppina.',
      blocked: 'Reports naala un notes ippo pause la irukku.',
      off: 'Chat ippo rest la irukku. Apram try pannu!',
      busy: 'Anuppa mudiyala. Konjam neram kazhichu try pannu.',
    },
    room: {
      button: 'Chat',
      hint: 'Ellaar kittayum pesu (C)',
      title: '💬 Campus chat',
      only: (n) => (n > 0 ? `Campus la ellaarum paapaanga · innum ${n} per online` : 'Campus la ellaarum paapaanga · ippo nee mattum thaan'),
      quiet: 'Chat ku connect aagudhu…',
      empty: 'Innum yaarum pesala. Nee hi sollu!',
      placeholder: 'Ellaar kittayum edhavadhu sollu',
      mute: (name) => `${name} ah mute pannu`,
      unmute: (n) => `${n} per ah unmute pannu`,
    },
    report: 'Indha note ah report pannu',
    reported: { title: 'Report aachu. Nandri', body: 'Note maranjiduchu. Rendu report vandha sender pause aaiduvaanga.' },
    mute: '🔇 Mute pannu',
    unmute: '🔈 Unmute pannu',
    muted: (name) => ({ title: `${name} mute la irukkaanga`, body: 'Avanga notes, bubbles, invites indha device la theriyaadhu.' }),
    from: (name) => `💬 ${name}`,
    petition: { title: 'Petition sign aachu! 🗳️', body: 'Full Campus Chat ku un vote vandhaachu. Sheru Bhai approved.' },
  },
  duel: {
    ask: { pen: '✏️ Pen Fight', league: '⚡ 1v1 League', dodge: '🎯 Bench Dodge' },
    game: { pen: 'Pen Fight', league: '1v1 League', dodge: 'Bench Dodge' },
    waiting: (name) => `${name} ku wait pannrom…`,
    cancel: 'Venaam',
    asks: (name, game) => `${name} ${game} ku koopdraanga!`,
    accept: 'Ready!',
    decline: 'Apram',
    secs: (n) => `${n}s`,
    notes: {
      declined: (name) => `${name} ippo venaamnu sollitaanga.`,
      busy: (name) => `${name} ippo busy ah irukkaanga.`,
      timeout: (name) => `${name} answer pannala.`,
      cancelled: (name) => `${name} invite ah cancel pannitaanga.`,
      gone: (name) => `${name} campus vittu poyitaanga.`,
      missed: (name) => `${name} oda invite miss aayiduchu.`,
    },
    blocked: {
      old: 'Avanga app pazhasu: duel innum illa',
      away: 'Avanga ippo campus la illa',
      match: 'Avanga ippo match la irukkaanga',
      muted: 'Nee avangala mute panniruka',
      busy: 'Mudhalla idha mudi',
      pending: 'Oru invite already pogudhu',
      cooldown: 'Konjam gap kudu',
      hub: 'Hub oda app pazhasu: duel innum pogaadhu',
    },
    why: {
      hub: 'Hub app pazhasu',
      old: 'App update venum',
      away: 'Campus la illa',
      match: 'Match la',
      muted: 'Mute la',
      busy: 'Busy',
      pending: 'Invite pogudhu',
      cooldown: 'Wait pannu',
    },
    again: (s) => `${s}s kazhichu thirumba kelu`,
    challenge: 'Live player ah koopdu',
    challengeOne: 'Koopdu',
    nobody: 'Ippo campus la vera yaarum illa',
    connecting: (name) => `${name} ku wait pannrom…`,
    theirTurn: (name) => `${name} oda turn`,
    won: (name) => `${name} ah jeyichitta!`,
    lost: (name) => `${name} jeyichitaanga`,
    left: (name) => `${name} duel vittu poyitaanga`,
    backIn: (n) => `Campus ku poghalam (${n})`,
    ground: (name) => `${name} ground ku varaanga…`,
    noShow: (name) => `${name} vara mudiyala. Campus ku poghalam.`,
  },
  conduct: {
    meter: (style) => (style === 'girl' ? 'Nalla Ponnu Meter' : style === 'neutral' ? 'Discipline Meter' : 'Nalla Paiyan Meter'),
    tiers: { high: 'Sirappu Student', mid: 'Classic Backbencher', low: 'Gate Rebel' },
    tierHint: {
      high: 'Security salute adikkum, gate la daily 10 Canteen Coins bonus.',
      mid: 'ID podu, paper padi, help pannu: ellame count aagum.',
      low: 'Security innum kooda gavanikkum. ID potta seekiram meter yerum.',
    },
    idOn: 'ID on',
    idOff: 'ID off',
    wearId: 'ID podu',
    removeId: 'ID kazhatu',
    idHint: 'College ID lanyard. Security check pannuvaanga.',
    banner: {
      'gate-id': ['MAGIZHCHI!', 'SIRAPPU!', 'SEMMA DISCIPLINE!', 'FIRST BENCH VIBE'],
      paper: ['PAPER PADICHACHU!', 'NEWS GYAANI'],
      kutty: ['KUTTY SAFE!', 'BORA SIR HAPPY'],
      'fair-play': ['NERMAI!', 'CLEAN GAME'],
      'gate-skip': ['ATTITUDE-AH?'],
      unhook: ['ID KAZHATITTA'],
      'unhook-seen': ['PAATHUTTAARU!'],
      'horn-spam': ['HORN PODHUM!'],
      caught: ['MAATIKITTA!', 'SIKKITTA!'],
      'dog-fed': ['BISCUIT KU BEST FRIEND'],
      lap: ['LAP MUDINJIDUCHU!', 'PT SIR APPROVED'],
    },
    bonus: (coins) => ({ title: 'Sirappu Student', body: `Gate la salute, plus ${coins} Canteen Coins inniki.` }),
  },
  guards: {
    names: { gate: 'Selvam Anna', parking: 'Raju Anna', ground: 'Velu Anna' },
    check: (style) => ({ title: `Selvam Anna: ${addr(style)}, ID enga?`, body: 'ID podu, button up pannu, apram ulla po.' }),
    remind: (style) => ({ title: 'Anna innum wait panraaru', body: `Avaroda ID ah thatti kaatraaru. Podu ${addr(style)}!` }),
    skip: { title: 'ATTITUDE-AH?', body: 'Anna pinnaadi irundhu thalaiya aatturaaru.' },
    dig: { title: 'Bag la thedurom...', body: 'Notebook, charger, calculator, paadhi samosa...' },
    found: { title: 'Lab record keezha irundhuchu!', body: 'Anna porumaiya wait panni, nod pannaaru.' },
    snap: { title: 'ID on', body: 'Lanyard pottaachu, collar straight. Anna thumbs up kaattuvaaru.' },
    salute: { title: 'Gate la salute!', body: 'Sirappu Student. Anna straight ah ulla vidraaru.' },
    squint: { title: 'Anna mel irundhu keezha paakuraaru', body: 'ID irukku, aanaalum register la edho ezhudharaaru.' },
    spotted: {
      parking: { title: 'Raju Anna paakuraaru!', body: 'ID illa. Car pinnaadi olinjuko, illa ID podu.' },
      ground: { title: 'Bunking patrol varaaru!', body: 'Class time la ground ah? Avar kann la padaama po, illa ID podu.' },
    },
    caught: {
      parking: { title: 'MAATIKITTA!', body: 'Whistle adichu oru warning.' },
      ground: { title: 'BUNKING-AH?', body: 'Block ah kaatti, class ku po nu solraaru.' },
    },
    escaped: { title: 'Thappichitta!', body: 'Anna shoulder ah thookittu round ku thirumbi poraaru.' },
    smoothed: { title: 'ID kaattiyaachu', body: 'Anna nod pannaaru, okay.' },
    alert: { title: 'Horn sound ku security alert!', body: 'Raju Anna ippo car ah dhaan paakuraaru. ID potrukkiyaa?' },
    unhook: { title: 'ID kazhatitta', body: 'Gate thaandina udane ellarum panraanga. Aana security gavanikkum.' },
    unhookSeen: { title: 'Anna paathuttaaru!', body: 'Avar munnaadiye ID ah kazhatitta.' },
    chat: {
      gate: (style) => `Vanakkam ${addr(style)}! Ulla ID kandippa podanum.`,
      parking: (style) => `Car kitta horn adikkaadha ${addr(style)}, sariyaa?`,
      ground: (style) => `Ground practice ku, bunk ku illa ${addr(style)}!`,
    },
    tease: [
      'Security anna unna dhaan theduraaru!',
      'Gate register la un peru first page la irukku.',
      'Discipline meter red la irukku. Oru naal ID potu paaru.',
    ],
  },
  carry: {
    eat: 'Saapdu',
    drink: 'Sip pannu',
    hint: (name) => `${name} kaila irukku. Nee saapdu, illa canteen kitta Biscuit ku kudu`,
    ate: (name) => `${name} kaali!`,
    swap: (name) => `Modhalla ${name} ah mudichitta`,
  },
  dog: {
    name: 'Biscuit',
    noticed: { title: 'Biscuit un snack ah paakudhu!', body: 'Periya kannu, romba polite ah ukkaandhirukku. Share pannu, illa nadandhu po.' },
    fed: [
      { title: 'Biscuit full happy!', body: 'Oru smell, oru gulp, vaal nikkave illa. Ippo Biscuit un pinnaadi dhaan varum.' },
      { title: 'Friendship confirm!', body: 'Crumbs kooda micham illa. Biscuit un kooda trip ku ready.' },
      { title: 'Treat accepted machi', body: 'Last bell maadhiri saapduchu. Ippo nee single illa, Biscuit irukku.' },
    ],
    pat: [
      { title: 'Biscuit ku semma jolly', body: 'Full wiggle mode, oru chinna yip.' },
      { title: 'Good boy Biscuit', body: 'Kann paadhi moodi, vaal tharaila thattudhu.' },
    ],
    winded: { title: 'Biscuit ku moochu vaanguthu!', body: 'Ivlo sprint ah? Naakku veliya potu ukkaandhuduchu. Give up panradhukku munnaadi thirumbi vaa.' },
    lost: { title: 'Biscuit ah vittutta!', body: 'Romba fast ah poita. Biscuit konja neram wait pannum, seekiram thirumbi vaa.' },
    back: { title: 'Biscuit thirumba un kooda!', body: 'Vaal ceiling fan maadhiri suthudhu.' },
    home: { title: 'Biscuit canteen ku poiduchu', body: 'Innoru snack vaangi kudutha thirumbi varum.' },
    horn: { title: 'Biscuit um horn ku reply!', body: 'Bora Sir car ku rendu bark. Full competition.' },
    whistle: { title: 'Whistle sound ku Biscuit bayandhuduchu', body: 'Kaadhu keezha, un kaal pinnaadi olinjukkuchu.' },
  },
  look: {
    open: 'Look ah maathu',
    note: 'Shirt, pattern, hair ellaam. Original eppovum oru tap la thirumbum.',
    standFirst: 'Mudhalla ezhundhiru, apparam look maathalaam.',
    title: 'Un Look',
    dragTouch: 'Suthi paakka screen ah izhu',
    dragMouse: 'Suthi paakka picture ah izhu',
    tabs: { sets: 'Set', shirt: 'Shirt', trousers: 'Pant', hair: 'Mudi', extras: 'Extra' },
    groups: { colour: 'Colour', pattern: 'Design', second: 'Rendaavadhu colour', cut: 'Cutting', cap: 'Cap colour', bag: 'Bag colour' },
    presets: { og: 'Original', freshers: 'Freshers Day', match: 'Match Day', checks: 'Kattam Shirt', night: 'Night Aandhai', kaapi: 'Filter Kaapi', beach: 'Rock Beach', topper: 'First Bench' },
    weaves: { plain: 'Plain', hoops: 'Kodu', pin: 'Nool kodu', checks: 'Kattam', band: 'Nenju patti', split: 'Paadhi paadhi', jersey: 'Jersey' },
    cuts: { og: 'Original', big: 'Periya mudi', quiff: 'Mela thookku', short: 'Summer cut' },
    colours: LOOK_COLOURS,
    heroOnly: (look) => `Design, cutting, extra ellaam ${look} look ku mattum thaan. Profile card la adha select pannu.`,
    original: 'Original',
    surprise: 'Edhaavadhu podu',
    done: 'Super, podhum',
  },
  figure: {
    note: 'Mugam, mudi, dress ellaam un ishtam.',
    tabs: { sets: 'Set', face: 'Mugam', hair: 'Mudi', clothes: 'Dress', extras: 'Extra' },
    groups: { skin: 'Skin tone', eyes: 'Kannu', mouth: 'Sirippu', beard: 'Meesai, thaadi', cut: 'Hairstyle', colour: 'Colour', outfit: 'Dress', top: 'Mela colour', bottom: 'Keezha colour', shoes: 'Shoes', frames: 'Specs' },
    sets: { own: 'Daily look', fest: 'Fest Day', lab: 'Lab Hour', placement: 'Placement Day', hostel: 'Hostel Sunday', ground: 'Ground Star', coder: 'Hackathon', gethu: 'Gethu Look' },
    tone: (n) => `Skin tone ${n}`,
    eyes: { round: 'Urundai', almond: 'Almond', sleepy: 'Thookkam', sharp: 'Sharp' },
    mouth: { smile: 'Sirippu', calm: 'Amaidhi', grin: 'Pallu theriya', smirk: 'Nakkal' },
    beard: { clean: 'Clean shave', stubble: 'Light thaadi', pencil: 'Mellisa meesai', thick: 'Gethu meesai', goatee: 'Goatee', full: 'Full thaadi' },
    hair: { fade: 'Short fade', curls: 'Surutta mudi', sidepart: 'Side vagidu', slick: 'Pinnadi vaaru', quiff: 'Spike', buzz: 'Summer cut', ponytail: 'Ponytail', braid: 'Pinnal', wavy: 'Free hair', bun: 'Kondai', bob: 'Bob cut', long: 'Neela mudi' },
    outfit: { formal: 'Formals', kurti: 'Kurti, churidar', labcoat: 'Lab coat', hoodie: 'Hoodie', tee: 'Loose tee' },
    shoes: { formal: 'Formal', sneakers: 'Sneakers', casual: 'Seruppu' },
    frames: { rect: 'Rectangle', round: 'Round', shades: 'Cooling glass' },
    colours: FIGURE_COLOURS,
    reset: 'Pazhaya padi',
  },
  ride: {
    name: 'Campus Ride',
    curtain: { sub: 'Mani 8:25. Bell 8:30 ku!', back: 'Campus ku thirumbi' },
    pick: {
      title: '8:25 Rush',
      sub: 'Nee dhaan driver. Arrow paathu stop ku po, seconds thirumba kidaikum. Vandi pakkathula nuzhanju po, points! Idicha time pogum.',
      mode: 'Rush ah, free ride ah',
      choose: 'Edhula poga pora?',
      vehicles: { scooter: { name: 'Scooty', line: 'Saanju thirumbum. Endha gap layum nuzhaiyum.', free: 'Light vandi. Speed breaker la parakkum!' }, auto: { name: 'Auto', line: 'Weight vandi, rendu wheel la nikkum. Points ×1.5.', free: 'Weight vandi, mella dhaan pogum. Aana gethu!' } },
      view: { first: 'View: un kannula', chase: 'View: pinnaadi irundhu' },
      best: (n) => `Best ${n.toLocaleString('en-IN')}`,
      start: 'Kelambu!',
    },
    free: {
      title: 'Free Ride',
      sub: 'Timer illa, task illa. Campus full ah suthu, online la irukkuravanga unna paapaanga. Enga venumnaalum irangikko.',
      start: 'Suthalaam vaa!',
      bell: 'Bell',
      auto: 'Auto',
      autoLong: 'Thaana poikitte irukkum',
      off: 'Irangu',
      air: (s) => `${s.toFixed(1)} sec aagaayathula!`,
      on: {
        scooter: { title: 'Scooty start aayiduchu!', body: 'W po, A D thiruppu, S brake, Space boost, H horn, V view, E la irangu.' },
        auto: { title: 'Auto start aayiduchu, Anna!', body: 'W po, A D thiruppu, S brake, Space boost, H horn, V view, E la irangu.' },
        moto: { title: 'Helmet pottaachu, kelambalaam!', body: 'W po, A D thiruppu, S brake, Space boost. Arch thaandi veliya poi right eduthuko!' },
      },
      touchOn: {
        scooter: { title: 'Scooty start aayiduchu!', body: 'Left viral thiruppum, right viral ottum. Thirumbumbodhu mella po!' },
        auto: { title: 'Auto start aayiduchu, Anna!', body: 'Left viral thiruppum, right viral ottum. Thirumbumbodhu mella po!' },
        moto: { title: 'Helmet pottaachu, kelambalaam!', body: 'Semma speed vandi, bend ku munnaadi brake podu. Arch thaandi poi right eduthuko!' },
      },
      parked: 'Vandi inga dhaan nikkudhu. Vandhu eduthukko.',
      back: 'Un vandi adhoda stand ku thirumbi pochu.',
    },
    highway: {
      plate: { title: 'Highway Ride', line: 'Arch la irundhu Thiruvandarkoil' },
      places: { highway: 'NH332', madagadipet: 'Madagadipet', thirubuvanai: 'Thirubuvanai', thiruvandarkoil: 'Thiruvandarkoil' },
      reached: { highway: 'NH332 vandhaachu. Murukku!', madagadipet: 'Madagadipet vandhaachu', thirubuvanai: 'Thirubuvanai vandhaachu', thiruvandarkoil: 'Thiruvandarkoil vandhaachu!' },
      walk: { title: 'Indha road vandi ku mattum', body: 'Arch ku ulla nikkura bike ah eduthutu veliya po!' },
      km: (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`),
      best: (t) => `Best ${t}`,
      chain: (n) => `Thodarndhu ${n} escape!`,
      slip: 'Kaathu maraivu! Boost yerudhu',
      home: 'MVIT ku thirumbu',
      sure: 'Innoru vaati amuthu',
      card: { line: (t) => `Arch la irundhu ${t}`, newBest: 'Un best time idhu dhaan!', near: (n) => `${n} escape`, top: (n) => `Top speed ${n} km/h`, on: 'Innum suthu, illa MVIT ku thirumbu.' },
    },
    leave: 'Podhum',
    hud: { bell: 'Bell ku innum evlo second', metres: (n) => `${n} m`, gas: 'Po', boost: 'Boost', brake: 'Brake', reverse: 'Reverse', horn: 'Horn', view: 'View maathu', reset: 'Road la vidu' },
    cues: { straight: 'Nera po', left: 'Left la thirumbu', right: 'Right la thirumbu', 'bear-left': 'Left pakkam po', 'bear-right': 'Right pakkam po', back: 'Vandi ah thiruppu', road: 'Road ku vaa', here: 'Gate ulla po', now: 'Ippo!' },
    keys: 'W po · A D thiruppu · S brake, reverse · Space boost · H horn · R road ku · V view',
    touchHint: 'Left viral thiruppum, right viral ottum',
    stations: { arch: 'Arch Gate', plaza: 'Globe Yard', mainGate: 'Main Gate', apj: 'APJ Space', eastRoad: 'East Road', auditorium: 'Auditorium', canteen: 'Canteen', parking: 'West Parking', nandhini: 'Nandhini Canteen', porch: 'Main Block Steps' },
    errands: {
      arch: ['Bus la vandha friend ah yethu', 'Arch la parcel vaangu', 'Chief guest ku poochendu kondu vaa'],
      plaza: ['Record ku print-out', 'Drone team ku battery', 'Kadan vaangina kudai kudu'],
      mainGate: ['8:30 attendance podu', 'ID card check pannu', 'Late aana friend ah irakku'],
      apj: ['Project file submit pannu', 'Poster roll kudu', 'Lab manual thirumba kudu'],
      eastRoad: ['Team ku cricket kit', 'First year ku lab coat', 'Bus driver Anna ku charger'],
      auditorium: ['Show ku mic kondu po', 'Dance team ku costume', 'Stage ku extension box'],
      canteen: ['Last bench ku rendu tea', '₹500 ku chillarai', 'Theerura munnaadi rendu puffs'],
      parking: ['Kadaisi parking slot ah pudi', 'Bora Sir spare key ah vechudu', 'Extra helmet ah kudu'],
      nandhini: ['Hostel ku thayir packet', 'Team ku idli parcel', 'HOD ku nei mysore pak'],
      porch: ['First hour ku munnaadi lab record', 'Buddha ku fresh ah poo', 'Principal marandha file ah kudu'],
    },
    done: {
      arch: ['Friend yeriyaachu!', 'Parcel vandhaachu!', 'Poochendu fresh ah irukku!'],
      plaza: ['Print-out kuduthaachu!', 'Battery reached!', 'Kudai kuduthaachu!'],
      mainGate: ['Attendance pottaachu!', 'ID check aachu!', 'Correct time la irakkiyaachu!'],
      apj: ['Project submit aachu!', 'Poster reached!', 'Manual kuduthaachu!'],
      eastRoad: ['Kit reached!', 'Lab coat kuduthaachu!', 'Charge yerudhu!'],
      auditorium: ['Mic check, one two!', 'Costume reached!', 'Stage la current vandhaachu!'],
      canteen: ['Oru sottu kooda sindhala!', 'Chillarai kedachuduchu!', 'Puffs innum soodu!'],
      parking: ['Slot kedachuduchu!', 'Key vechaachu. Sir ku theriyaadhu!', 'Helmet kuduthaachu!'],
      nandhini: ['Thayir reached!', 'Idli innum soodu!', 'HOD sirichittaar!'],
      porch: ['Record la sign vaangiyaachu!', 'Poo vechaachu!', 'File bathirama reached!'],
    },
    calls: {
      go: 'Odu!',
      near: ['Pakkathula!', 'Romba pakkam!', 'Mudi alavu gap!'],
      oncoming: 'Edhirla vandhavan escape!',
      seconds: (n) => `+${n} sec`,
      bump: { scooter: 'Sorry Boss!', auto: 'Auto Anna moraikkiraar!', car: 'Bumper pochu!', bus: 'Bus kitta mudiyuma?', lorry: 'Lorry kitta modhaadha!', bike: 'Paathu paathu!', cycle: 'Mella po da!' },
      lost: '−3 sec',
      wall: 'Suvaru nagaraadhu Boss!',
      air: 'Parandhutta!',
      fall: {
        bend: ['Konjam slow-a thiruppu machi!', 'Ivlo speed la yaaru da thiruppuvaa!', 'Bend jeyichuduchu, nee thothuta!', 'Race track nu nenachiya?'],
        edge: ['Road vittu poita machi!', 'Pul la grip kedaiyaadhu da!', 'Orama ponaa ipdi dhaan!'],
        wall: ['Suvaru nagaraadhu, nee dhaan vizhundha!', 'Suvaru kitta mudhala horn adi!'],
        knock: ['Periya vandi kitta modhaadha machi!', 'Avanga weight jaasthi da!'],
      },
      up: ['Dhoosi thattiyaachu. Yaarum paakkala, po!', 'Adi illa, gethu mattum pochu!', 'Seri seri, thirumba kelambu!', 'Ippo mella thiruppu, seriya?'],
      low: 'Bell ku pathu second!',
      over: 'Bell adichaachu!',
    },
    ranks: {
      absent: { stamp: 'Absent', line: 'Bell jeyichuduchu. Modhal stop aavadhu pudi, attendance kidaikum.' },
      late: { stamp: 'Late', line: 'Pinnaadi kadhavu vazhiya entry. Register paathuduchu.' },
      proxy: { stamp: 'Proxy', line: 'Friend “present sir” nu sollitaan. Samaalichaachu.' },
      present: { stamp: 'Present', line: 'Correct time. Helmet hair style oda entry!' },
      full: { stamp: '100%', line: 'Bell ku munnaadi, register la modhal peru. Mass!' },
    },
    card: { title: '8:30, register moodiyaachu', best: (n) => `Best ${n.toLocaleString('en-IN')}`, newBest: 'Pudhu best!', stops: 'Stops', near: 'Nuzhanjadhu', chain: 'Best chain', again: 'Innoru round' },
  },
  classroom: {
    name: 'Main Block Classroom',
    tease: {
      tag: 'Lobby open aagiduchu',
      title: 'Main Block',
      body: 'Main Block lobby open aagiduchu! Aduthu A, B & C wing ulla poganuma? Main Block ku gethu kuduthutte iru!',
      wing: (id) => `Lobby open aagiduchu! Aduthu ${id} Wing ulla poganuma? Main Block ku gethu kuduthutte iru!`,
      go: 'Class ku po',
    },
    news: 'Pudhusu: Last Bench Dodge, Main Block door la 🏫',
    curtain: { sub: 'Main Block · Ground floor', back: 'Campus ku thirumbi' },
    door: {
      title: 'Classroom',
      hint: (touch) => (touch ? 'Digital Board illa last bench ah tap pannu' : 'Digital Board illa last bench ah click pannu'),
      board: 'Digital Board',
      bench: 'Last Bench',
      leave: 'Kelambu',
      challenge: 'Live player ah koopdu',
    },
    back: 'Back',
    board: { title: 'Indha naal Concept', today: 'Inniku', depts: 'Inniku, apram departments', example: 'Udhaaranam', loading: 'Innaiku concept load aagudhu…', keys: '← → dept maathu' },
    dodge: {
      score: 'Score',
      best: 'Best',
      wave: (n) => (n >= 2 ? 'Wave 3: full department ae vandhaachu' : 'Wave 2: innoru Sir vandhaachu'),
      waveTag: (n) => `Round ${n + 1}`,
      keys: 'A / D saayu · S kuni · Space notebook',
      touchHint: 'Side ah pidi saayu · naduvula pidi kuni',
      left: 'Saayu',
      right: 'Saayu',
      duck: 'Kuni',
      cover: 'Notebook',
      locked: (n) => `${n} la Notebook`,
      unlocked: 'Notebook Cover ready: rendu save',
      close: 'Konjam la thappichaa!',
      blocked: 'Notebook kaapathuchu!',
      out: 'Maatikitta!',
      card: {
        title: 'Last bench la maatikitta',
        score: 'Dodge pannadhu',
        best: 'Unnoda best',
        newBest: 'Pudhu best!',
        close: 'Close calls',
        blocks: 'Notebook save',
        wave: 'Wave',
        retry: 'Innoru vaati',
        back: 'Class ku thirumbi',
        lines: [
          { upTo: 4, text: 'Mudhal chalk eppovume loud dhaan. Arc ah paaru, apram nagaru.' },
          { upTo: 14, text: 'Paravaillaye! 15 la notebook unlock aagum.' },
          { upTo: 29, text: 'Last bench ae unna paathu perumai padudhu.' },
          { upTo: 59, text: 'Moonu Sir, innum ukkaandhutu irukka. Semma!' },
          { upTo: Infinity, text: 'Last bench legend nee. Staff room full ah un pechu dhaan.' },
        ],
      },
      board: {
        title: 'Global Board',
        today: 'Innaiku',
        all: 'All-Time',
        top: 'Global #1',
        newTop: 'Pudhu Global #1!',
        empty: 'Innum yaarum score podala. Nee first!',
        explorer: 'Explorer',
        preview: 'Preview: score save aagaadhu',
      },
    },
    duel: {
      vs: 'vs',
      half: (n) => `Half ${n}`,
      throws: (name) => `${name} veesuraanga`,
      youThrow: 'Nee veesu',
      youDodge: 'Nee thappichu',
      swap: 'Role maarudhu!',
      lives: 'Uyir',
      kinds: { lob: 'Lob', straight: 'Chalk', duster: 'Duster' },
      lanes: { left: 'Left', centre: 'Naduvu', right: 'Right' },
      power: 'Power',
      throwKeys: '1 2 3 edu · A W D left, naduvu, right veesu',
      dodgeKeys: 'A / D saayu · S kuni',
      refused: { phase: 'Innum illa', side: 'Un turn illa', busy: 'Kai innum keezha varala', desk: 'Mudhal chalk ku romba pakkam', late: 'Bell adikka pogudhu' },
      hit: 'Pattuchu!',
      hitRival: (points) => `Pattuchu! +${points}`,
      out: 'Out!',
      outRival: (name) => `${name} out!`,
      dodged: 'Thappichaa!',
      result: {
        title: 'Bench Dodge duel',
        won: 'Nee jeyichitta!',
        lost: (name) => `${name} jeyichaanga`,
        draw: 'Draw!',
        by: { score: 'points la', hits: 'adicha hits la', close: 'close dodge la', draw: 'ellaame samam' },
        dodges: 'Dodges',
        hits: 'Adicha hits',
        survived: 'Thappichaa',
        total: 'Total',
        coins: 'Private duel: coins illa',
      },
      leave: 'Duel vittu po',
      challengeSub: 'Nee first veesu, apram role maarum.',
    },
  },
  hall: {
    name: 'MVIT Auditorium',
    curtain: { sub: 'MVIT Culturals · Open Mic night', back: 'Campus ku thirumbi' },
    door: {
      title: 'Auditorium',
      hint: (touch) => (touch ? 'Stage ku po, illa seat la ukkaaru' : 'Stage ku po, illa seat la ukkaaru. Keys 1, 2'),
      perform: 'Stage eru',
      watch: 'Seat pudi',
      leave: 'Kelambu',
    },
    back: 'Back',
    pick: {
      title: 'Unga act enna?',
      sub: 'Beat ring kitta varumbodhu adi. 24 second Hype meter keezha vizhakoodadhu.',
      acts: {
        dance: { name: 'Kollywood Dance', line: 'Fast beat, mass steps. Front row full ah ready.' },
        mimicry: { name: 'Mimicry Skit', line: 'Unga best HOD voice. Timing dhaan ellaame.' },
        pitch: { name: 'Symposium Pitch', line: 'Nidhaanama: oru idea, anju slides, full clap.' },
        standup: { name: 'Stand-Up', line: 'Hostel saapadu, 8 mani lab, nikkaama pogura bus.' },
      },
    },
    play: {
      hype: 'Hype',
      score: 'Score',
      combo: (n) => `${n} combo`,
      ready: 'Ready ah?',
      tap: 'HYPE',
      keys: 'Beat ring kitta vandha Space, Enter illa J',
      grade: { perfect: 'Semma!', good: 'Nalla', miss: 'Miss', stray: 'Beat illa' },
    },
    card: {
      pass: 'Crowd full gethu aayiduchu!',
      fail: 'Indha crowd konjam tough. Innoru try?',
      score: (n) => `Score ${n}`,
      hits: (h, n) => `${n} la ${h} beats`,
      paid: 'Hall vittu kelambumbodhu coins varum.',
      encore: 'Once more!',
      acts: 'Vera act',
      leave: 'Kelambu',
    },
    watch: { title: 'Front row seat', body: 'Campus edhukku vote podudhu nu screen la paaru. Stage eppo venaalum un dhaan.', perform: 'Stage eru' },
    screen: { banner: 'MVIT CULTURALS', sub: 'Open Mic & Hype Stage', votes: 'Campus vote podradhu' },
  },
  superOver: {
    target: (n) => `Target ${n}`,
    need: (runs, balls) => `${balls} ball la ${runs} venum`,
    wickets: (n, of) => `${n}/${of} wkt`,
    ready: 'Bowler odi varaan…',
    ground: 'Keezha adi',
    loft: 'Thooki adi',
    groundHint: 'Safe: four varaikkum',
    loftHint: 'Six, illa catch',
    keys: 'Ball crease kitta vandha J keezha · K thooki',
    calls: { six: 'SIX!', four: 'FOUR!', two: 'Rendu run', one: 'Single', dot: 'Dot ball', bowled: 'Bowled!', caught: 'Catch!' },
    lines: {
      big: ['Canteen roof mela poiduchu!', 'Ground ah vittu veliya!', 'Hostel full ah kettuchu indha shot!'],
      out: ['Stumps ellaam kalainjiduchu.', 'Long-on kaila nera poiduchu.', 'Thirumbi vaa, champ.'],
      quiet: ['Bowler tight ah podraan.', 'Strike vechiko, cool ah iru.', 'Ball ah paaru, crowd ah illa.'],
    },
    card: {
      won: 'Target adichaachu!',
      lost: 'Inniku illa. Innoru over?',
      score: (runs, target, wickets) => `${target} la ${runs} · ${wickets} out`,
      paid: 'Strip vittu kelambumbodhu coins varum.',
      again: 'Innoru over',
      leave: 'Kelambu',
    },
  },
  pt: {
    name: 'PT Sir',
    role: 'PE Department, Ground Boss',
    spotted: (touch) =>
      touch
        ? { title: 'PT Sir pinnaadi varraaru!', body: 'Stick ah kadaisi varaikkum thallu, sprint pannu! Illa ground ku kootittu povaaru.' }
        : { title: 'PT Sir pinnaadi varraaru! Shift amukki odu!', body: 'Thappichiko, illa ground ku kootittu povaaru. R amukkuna odite iruppa.' },
    nightDuty: (touch) =>
      touch
        ? { title: 'Night Duty! PT Sir emergency patrol la varraaru', body: 'Un conduct naala ivlo late ah kooda vandhuttaaru. Stick ah kadaisi varaikkum thallu, sprint pannu!' }
        : { title: 'Night Duty! PT Sir emergency patrol la varraaru', body: 'Un conduct naala ivlo late ah kooda vandhuttaaru. Shift amukki odu, thappichiko!' },
    warning: {
      patrol: 'PT Sir round la · conduct 50 keezha',
      night: 'Night Duty · PT Sir patrol varraaru',
      rounds: 'PT Sir suthuraaru!',
      chase: (touch) => (touch ? 'PT Sir thorathuraaru! Odu' : 'PT Sir thorathuraaru! Shift amukku'),
      hidden: 'Avar kannula padala. Odu',
      label: 'PT Sir warning',
    },
    cue: {
      'lost-sight': { title: 'Kannula mannu thoovitta!', body: 'Avar innum pinnaadi dhaan varraaru. Nikkaadha, odu.' },
      'close-call': { title: 'Just miss!', body: 'Ippo slow aagaadha.' },
    },
    escaped: {
      gap: { title: 'PT Sir ah thappichitta!', body: 'Kaal mela kai vechu mootchu vaangi, "Adutha vaati lap confirm!" nu kathuraaru.' },
      time: { title: 'PT Sir give up!', body: 'Stopwatch ah paathutu ground ku thirumbi poraaru.' },
    },
    cut: ['Maatikitta! Holiday maadhiri suthuriya?', 'Meter ivlo keezha? En ground la, adhukku oru lap.', 'Oru lap, ettu gate. Ready... odu!'],
    skip: 'Skip',
    lapTitle: 'PT Sir lap',
    lapPitch: 'Sports Ground la oru lap, ettu gate, PT Sir stopwatch kooda.',
    gate: (n, total) => (n >= total ? 'Start line ku odu!' : `Gate ${n}/${total}, odu!`),
    shouts: [
      { title: 'Speed ah? Idhu walking race illa!', body: 'Kai aatu, kaal thookku!' },
      { title: 'Paadhi lap mudinjiduchu!', body: 'Stopwatch unakkaga wait pannaadhu.' },
      { title: 'Last stretch machi!', body: 'Full power la mudi!' },
    ],
    done: (seconds) => ({ title: 'Lap mudinjiduchu!', body: `Stopwatch click: ${seconds} seconds. "Idhu dhaan discipline!" PT Sir happy.` }),
    withDog: { title: 'Biscuit um oru lap!', body: 'Oru hop, oru yip, vaal full proud.' },
    slow: (touch) => ({
      title: 'Time mudinjiduchu!',
      body: `"Adutha vaati innum fast ah," nu PT Sir thalaiya aatturaaru. ${touch ? 'Stick ah kadaisi varaikkum thallu, sprint!' : 'Shift amukki gate ellam odi thaandu!'}`,
    }),
    bail: { title: 'Lap ah paadhila vittutta!', body: 'Pinnaadi oru long whistle. Inniki nee Gate Rebel dhaan!' },
  },
};

export const COPY: Record<Vibe, Copy> = { general: GENERAL, local: LOCAL };

/** The right half of a text that travels with data, such as a headline in the news feed */
export const voice = (text: TwoVoices, vibe: Vibe): string => text[vibe];
