/**
 * Headless screenshots of the built app: `npm run shots` (builds first). No window opens.
 * Uses the Microsoft Edge already installed on this machine through playwright-core, which downloads no browser.
 * Serves dist/ itself, takes the shots below into tmp_shots/ and fails on any page error, console error or shader error.
 *
 *   npm run shots                 all shots
 *   npm run shots -- gate seat    only these (by name)
 *   npm run shots -- =gpu-gate    exactly this one
 *   SHOTS_CHANNEL=chrome npm run shots   use Chrome instead of Edge
 */
import { createServer } from 'node:http';
import { readFile, mkdir, rm } from 'node:fs/promises';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const out = path.join(root, 'tmp_shots');

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
/** A phone held sideways with a camera cut-out or notch on the left: the safe-area insets are forced through the DevTools protocol */
const LANDSCAPE = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, insets: { top: 0, left: 48, bottom: 21, right: 48 } };
const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };
/** The 2017 photo's own shape, and a square for the plan (`block-*`) */
const SURVEY_PHOTO = { viewport: { width: 1206, height: 801 }, deviceScaleFactor: 1 };
const SURVEY_SQUARE = { viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 1 };
/** The drone clip's shape */
const SURVEY_FILM = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 };
/** Only the canvas in the picture */
const BARE = 'body *:not(:has(canvas)):not(canvas) { visibility: hidden !important }';
/** The narrowest phone the HUD is laid out for */
const PHONE_360 = { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
/** a 360 x 800 phone, the width the top HUD must hold together at */
const PHONE_360_TALL = { viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
/** a saved record with Campus Conduct at 38: PT Sir takes an interest (ptSir.ts PT_CONDUCT) */
const LOW_CONDUCT = { mvit_world_progress_v1: JSON.stringify({ version: 1, conduct: { score: 38 } }) };
/** Today on Campus with 'sit' still to do */
const SIT_OPEN = {
  mvit_world_progress_v1: JSON.stringify({ version: 1, coins: 0, daily: { day: '2026-12-18', tasks: ['tea-run', 'snack', 'sit'], done: [] } }),
};
/** Today on Campus half done and a cap bought, on a fixed day (`&day=2026-12-18`) */
const WARDROBE_DAY = {
  mvit_world_progress_v1: JSON.stringify({
    version: 1, coins: 95, streak: { count: 3, best: 3, lastDay: '2026-12-17' }, attendance: 90,
    daily: { day: '2026-12-18', tasks: ['tea-run', 'paper', 'sit'], done: ['sit'] }, wardrobe: { owned: ['cap'], worn: ['cap'] },
  }),
};
/** two pages of the day's briefing read, the paper among the day's tasks: the next page finishes both */
const PAPER_NEARLY = {
  mvit_world_progress_v1: JSON.stringify({
    version: 1, coins: 40, today: { day: '2026-12-22', storyIds: ['2026-12-22-bytes', '2026-12-22-concept'], briefingDone: false }, milestones: { 'press-badge': '2026-12-20' },
    daily: { day: '2026-12-22', tasks: ['paper', 'snack', 'sit'], done: [] },
  }),
};
/** the shortest phone on its side: a 360 px tall landscape */
const LANDSCAPE_360 = { viewport: { width: 800, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

/** name, device, URL query, seconds to let the scene settle (camera glides, arena shot) */
/** The phone the user measured on, held sideways: Smooth caps it at dpr 1, a 950 x 426 canvas */
const PHONE_950 = { viewport: { width: 950, height: 426 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true };
/**
 * `npm run shots -- gpu-`: where Smooth's GPU time goes, read off the frame meter (`?fps=1`, GPU time by timer queries where the browser
 * has them): the gate on arrival and down the avenue at 18:59, whole and with one kind of thing cut at a time (`&cut=`), one resolution
 */
const GPU_VIEWS = { gate: '', avenue: '&at=-19.5,-61.4,-1.5708' };
const GPU_CUTS = ['', 'foliage', 'buildings', 'ground', 'shade', 'pools', 'sky'];
const GPU_SHOTS = Object.entries(GPU_VIEWS).flatMap(([view, at]) =>
  GPU_CUTS.map((cut) => ({
    name: `gpu-${view}${cut ? `-no-${cut}` : ''}`,
    device: PHONE_950,
    query: `autospawn&touch=1&lowspec=1&fps=1&adapt=0&time=18:59${at}${cut ? `&cut=${cut}` : ''}`,
    wait: 10,
  }))
);
// shadows at noon on the avenue, Smooth (one tap, far trees casting) beside High (five taps, full trees): they should read alike
GPU_SHOTS.push(
  { name: 'shadows-smooth-noon', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&time=12:30&at=-8,-61.4,-1.5708', wait: 8 },
  { name: 'shadows-high-noon', device: PHONE_950, query: 'autospawn&touch=1&lowspec=0&time=12:30&at=-8,-61.4,-1.5708', wait: 8 }
);
/** Sheru Bhai's VIP corner from the plaza on Smooth, still and with Make It Rain held mid-flight: against gpu-gate */
GPU_SHOTS.push(
  { name: 'gpu-vip', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&fps=1&adapt=0&time=18:59&at=-25.34,19.96,-0.247', wait: 10 },
  { name: 'gpu-vip-rain', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&fps=1&adapt=0&time=18:59&at=-25.34,19.96,-0.247&rain=0.42', wait: 10 }
);
/** running down the avenue (Shift + W held 4 s): the shadow map is redrawn as the player crosses its cells; the meter shows the last one */
/** The classroom on Smooth, the dodge mid-run (three lecturers by then, chalk in the air): against gpu-gate */
GPU_SHOTS.push({ name: 'gpu-classroom', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&fps=1&adapt=0&play=class&class=bench&dodge=bot', wait: 16 });
GPU_SHOTS.push({ name: 'gpu-run', device: PHONE_950, query: 'autospawn&lowspec=1&fps=1&adapt=0&time=18:59&at=-19.5,-61.4,-1.5708', wait: 12, hold: ['ShiftLeft', 'KeyW'], holdFor: 4 });

const SHOTS = [
  { name: 'gate-front', device: PHONE, query: 'autospawn&touch=1&view=front&time=10:00', wait: 6 },
  // `?fps=1`, the frame meter (perf/FrameMeter.tsx) on Smooth at the hour the phone stuttered: it reads, and stays clear of the HUD
  { name: 'fps-meter', device: LANDSCAPE, query: 'autospawn&touch=1&lowspec=1&fps=1&time=17:47', wait: 8 },
  // The hero (characters/heroRig.ts), in the game's Front camera swung round him (`orbit`, radians from his front): front, the four
  // three-quarter views, side and rear; ID off, the Santa hat, the old body behind the switch, tea in hand, a seat, both Ground League
  // jerseys with the other seven as heroes; and frames of the motion (`gait` + `phase`, `kick`) for the strip
  { name: 'hero-front', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=0', wait: 7 },
  { name: 'hero-045', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=0.785', wait: 7 },
  { name: 'hero-135', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=2.356', wait: 7 },
  { name: 'hero-225', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=3.927', wait: 7 },
  { name: 'hero-315', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=5.498', wait: 7 },
  { name: 'hero-side', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571', wait: 7 },
  { name: 'hero-rear', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=3.1416', wait: 7 },
  // the neck close up (`shotfov` a long lens, `shotaim` the aim's height above the capsule centre): front, side and three-quarter rear
  { name: 'neck-front', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=0&shotfov=5&shotaim=0.43', wait: 10 },
  { name: 'neck-045', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=0.785&shotfov=5&shotaim=0.43', wait: 10 },
  { name: 'neck-side', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&shotfov=5&shotaim=0.43', wait: 10 },
  { name: 'neck-rear', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=2.5&shotfov=5&shotaim=0.43', wait: 10 },
  { name: 'hero-noid', device: PHONE, query: 'autospawn&touch=1&id=0&at=-25,37,0&view=front&orbit=0.5&time=16:30', wait: 7 },
  // the wardrobe: cap, backpack and glasses all worn (`wear=7`), round the hero; the Santa hat takes the cap's place
  { name: 'hero-wear-front', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=0&wear=7', wait: 7 },
  { name: 'hero-wear-045', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=0.785&wear=7', wait: 7 },
  { name: 'hero-wear-side', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&wear=7', wait: 7 },
  { name: 'hero-wear-135', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=2.356&wear=7', wait: 7 },
  { name: 'hero-wear-rear', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=3.1416&wear=7', wait: 7 },
  { name: 'hero-wear-run', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.2&gait=sprint&phase=0.8&wear=7', wait: 7 },
  // the milestone pieces: the press badge and the gold lanyard (`wear=24`), then everything at once (`wear=31`)
  { name: 'hero-wear-pins', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=0.35&wear=24', wait: 7 },
  { name: 'hero-wear-all', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=0.785&wear=31', wait: 7 },
  { name: 'hero-wear-pins-dusk', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=18:30&orbit=0.2&wear=24', wait: 7 },
  { name: 'hero-wear-hat', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&orbit=0.6&hat=1&season=christmas&time=10:00&wear=7', wait: 7 },
  { name: 'panel-profile', device: DESKTOP, query: 'autospawn&id=1&open=profile&day=2026-12-18&time=10:00', wait: 8, storage: WARDROBE_DAY },
  { name: 'panel-profile-phone', device: PHONE, query: 'autospawn&touch=1&id=1&open=profile&day=2026-12-18&time=10:00', wait: 8, storage: WARDROBE_DAY },
  // a task booked in play: seated on a bench with 'sit' still open, then the board must show it ticked
  // Oru Kal: the stone on its chalk cross from behind (K hint), on a phone (Kick beside Jump), sideways, mid-run, at dusk, the ring, a kick
  { name: 'stone-start', device: DESKTOP, query: 'autospawn&id=1&at=-19.5,-61.4,-1.5708&time=10:00', wait: 7 },
  { name: 'stone-phone', device: PHONE, query: 'autospawn&touch=1&id=1&at=-19.5,-61.4,-1.5708&time=10:00', wait: 7 },
  { name: 'stone-land', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&at=-19.5,-61.4,-1.5708&time=10:00', wait: 7 },
  { name: 'stone-run', device: PHONE, query: 'autospawn&touch=1&id=1&play=stone&stone=8,-60.6&at=3.5,-61.2,-1.5708&time=16:00', wait: 8 },
  { name: 'stone-dusk', device: DESKTOP, query: 'autospawn&id=1&at=-19.5,-61.4,-1.5708&time=18:40', wait: 7 },
  // the measured main block from the cameras it was surveyed with (`?survey=`, core/world/surveyCamera.ts), nothing over the picture
  ...[['match', 'match2017', SURVEY_PHOTO], ['plan', 'plan', SURVEY_SQUARE], ['courtyard', 'courtyard', DESKTOP], ['porch', 'porch', DESKTOP], ['tower', 'tower', DESKTOP], ['stack', 'stack', DESKTOP], ['aend', 'aEnd', DESKTOP], ['rear', 'rear', DESKTOP], ['far', 'rear&lod=far', DESKTOP], ['mid', 'courtyard&lod=mid', DESKTOP]].map(
    ([name, survey, device]) => ({ name: `block-${name}`, device, query: `autospawn&id=1&time=${name === 'plan' ? '12:00' : '15:00'}&survey=${survey}`, wait: 6, css: BARE })
  ),
  // the lobby: the drone clip's own frame (`lobby.matchCamera`, 16:9), then its left side, the corridors' mouths, the lifts, and the glass from the
  // porch, by day; the first and the last again after dark
  ...[['match', 'lobby'], ['left', 'lobbyLeft'], ['ring', 'lobbyRing'], ['a', 'lobbyA'], ['lifts', 'lobbyLifts'], ['c', 'lobbyC'], ['glass', 'lobbyGlass'], ['night', 'lobby', '20:30'], ['glass-night', 'lobbyGlass', '20:30'],
    ['noon', 'lobby', '12:00'], ['evening', 'lobby', '19:03'], ['lifts-evening', 'lobbyLifts', '19:03'], ['c-evening', 'lobbyC', '19:03'], ['porch-evening', 'porch', '19:03']].map(
    ([name, survey, time = '15:00']) => ({ name: `lobby-${name}`, device: SURVEY_FILM, query: `autospawn&id=1&time=${time}&survey=${survey}`, wait: 6, css: BARE })
  ),
  // the player in the lobby (spawned over its floor), by day, by night and on Smooth; the Directory and the Lift on a phone held sideways, upright and on a laptop
  ...[['walk', '0,-18.4,0'], ['walk-night', '0,-18.4,0', '20:30'], ['walk-lift', '-3.2,-31.4,0.83'], ['walk-door', '0.1,-15.9,0'], ['walk-out', '0,-22,3.1416'], ['walk-board', '1.3,-24.4,-0.6'], ['walk-smooth', '0,-18.4,0', '15:00', '&lowspec=1']].map(
    ([name, at, time = '15:00', more = '']) => ({ name: `lobby-${name}`, device: LANDSCAPE, query: `autospawn&touch=1&id=1&at=${at}&time=${time}${more}`, wait: 8 })
  ),
  ...[['directory', LANDSCAPE], ['directory-phone', PHONE], ['directory-desk', DESKTOP], ['lift', LANDSCAPE], ['lift-phone', PHONE], ['lift-desk', DESKTOP]].map(
    ([name, device]) => ({ name: `lobby-ui-${name}`, device, query: `autospawn&id=1${device === DESKTOP ? '' : '&touch=1'}&at=0,-18.4,0&time=15:00&open=${name.split('-')[0]}`, wait: 8 })
  ),
  // the rotunda's entrance from the courtyard (the reel's flare cut lands here): the lobby's shell behind the glass, maroon canopy and columns
  // every printed sign shares one mesh and one shader (materials.ts createSignMaterial): each sheet once, the gate and the canteen after dark too
  { name: 'signs-gate-day', device: DESKTOP, query: 'autospawn&id=1&view=first&at=10,20.5,0.05&time=11:00', wait: 7 },
  { name: 'signs-gate-night', device: DESKTOP, query: 'autospawn&id=1&view=first&at=10,20.5,0.05&time=21:00', wait: 7 },
  { name: 'signs-canteen-day', device: DESKTOP, query: 'autospawn&id=1&view=first&at=4.4,-72.35,1.5708&time=11:00', wait: 7 },
  { name: 'signs-canteen-night', device: DESKTOP, query: 'autospawn&id=1&view=first&at=4.4,-72.35,1.5708&time=21:00', wait: 7 },
  { name: 'signs-news', device: DESKTOP, query: 'autospawn&id=1&view=first&at=4.5,-8.2,-0.48&time=16:30', wait: 7 },
  { name: 'signs-dining', device: DESKTOP, query: 'autospawn&id=1&view=first&at=38.6,-72.5,-1.5708&time=16:30', wait: 7 },
  { name: 'entrance-noon', device: DESKTOP, query: 'autospawn&id=1&at=1.6,-3.5,0&time=12:00', wait: 7 },
  { name: 'entrance-dusk', device: DESKTOP, query: 'autospawn&id=1&at=1.6,-3.5,0&time=18:45', wait: 7 },
  { name: 'entrance-night', device: DESKTOP, query: 'autospawn&id=1&at=1.6,-3.5,0&time=21:00', wait: 7 },
  { name: 'entrance-side', device: DESKTOP, query: 'autospawn&id=1&at=5.5,-7.5,0.6&time=12:00', wait: 7 },
  // on Smooth it should still read as a lit lobby behind the doors
  { name: 'entrance-smooth-noon', device: DESKTOP, query: 'autospawn&id=1&lowspec=1&at=1.6,-3.5,0&time=12:00', wait: 7 },
  { name: 'entrance-smooth-night', device: DESKTOP, query: 'autospawn&id=1&lowspec=1&at=1.6,-3.5,0&time=21:00', wait: 7 },
  // BootCompile: the meter's program count is the same at the gate (the stone hidden, far away) and by the stone: nothing compiles on sight
  { name: 'perf-programs-gate', device: DESKTOP, query: 'autospawn&lowspec=0&fps=1&time=17:47', wait: 8 },
  { name: 'perf-programs-stone', device: DESKTOP, query: 'autospawn&lowspec=0&fps=1&at=-19.5,-61.4,-1.5708&time=17:47', wait: 8 },
  { name: 'bluehour-1830', device: DESKTOP, query: 'autospawn&id=1&at=0,8,3.14&time=18:30', wait: 7 },
  { name: 'bluehour-1855', device: DESKTOP, query: 'autospawn&id=1&at=0,8,3.14&time=18:55', wait: 7 },
  { name: 'bluehour-1915', device: DESKTOP, query: 'autospawn&id=1&at=0,8,3.14&time=19:15', wait: 7 },
  { name: 'bluehour-1945', device: DESKTOP, query: 'autospawn&id=1&at=0,8,3.14&time=19:45', wait: 7 },
  { name: 'bluehour-west', device: DESKTOP, query: 'autospawn&id=1&at=-20,20,-2.3&time=18:55', wait: 7 },
  { name: 'stone-night', device: DESKTOP, query: 'autospawn&id=1&at=-19.5,-61.4,-1.5708&time=21:30', wait: 7 },
  { name: 'stone-home', device: DESKTOP, query: 'autospawn&id=1&stone=45.9,-61.9&at=39.5,-61.4,-1.5708&time=10:00', wait: 7 },
  { name: 'stone-kick', device: DESKTOP, query: 'autospawn&id=1&stone=-15.3,-61.4&at=-16,-61.4,-1.5708&view=front&orbit=1.25&kick=0.44&time=10:00', wait: 7 },
  // a bench's three places: the left and the right one of a courtyard bench (the camera is the bench's own, the player moves in it)
  { name: 'bench-left', device: DESKTOP, query: 'autospawn&id=1&seat=courtyard-nw&slot=0&time=10:00', wait: 10 },
  { name: 'bench-right', device: PHONE, query: 'autospawn&touch=1&id=1&seat=courtyard-nw&slot=2&time=10:00', wait: 10 },
  // the West Parking cycles: the stand, a rider (the hero and the classic body, by keys and on a phone), and the motorbikes' "Coming soon"
  { name: 'bike-stand', device: DESKTOP, query: 'autospawn&id=1&at=-41,-27.2,3.1416&time=10:00', wait: 7 },
  { name: 'bike-ride', device: DESKTOP, query: 'autospawn&id=1&ride=1&at=-38,-31,3.1416&view=front&orbit=1.15&time=10:00', wait: 9 },
  { name: 'bike-ride-back', device: DESKTOP, query: 'autospawn&id=1&ride=0&at=-38,-31,3.1416&time=10:00', wait: 9 },
  { name: 'bike-ride-old', device: DESKTOP, query: 'autospawn&id=1&hero=0&ride=2&at=-38,-31,3.1416&view=front&orbit=1.15&time=10:00', wait: 9 },
  { name: 'bike-ride-phone', device: PHONE, query: 'autospawn&touch=1&id=1&ride=1&time=10:00', wait: 10 },
  { name: 'ride-tease', device: DESKTOP, query: 'autospawn&id=1&at=-36.6,-22.4,3.1416&time=10:00', wait: 7 },
  { name: 'task-sit', device: DESKTOP, query: 'autospawn&id=1&seat=canteen-shed&open=board&day=2026-12-18&time=10:00', wait: 10, storage: SIT_OPEN },
  { name: 'panel-board-today', device: PHONE, query: 'autospawn&touch=1&id=1&open=board&day=2026-12-18&time=10:00', wait: 8, storage: WARDROBE_DAY },
  { name: 'hero-hat', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&orbit=0.6&hat=1&season=christmas&time=10:00', wait: 7 },
  { name: 'hero-off', device: DESKTOP, query: 'autospawn&id=1&view=front&hero=0&time=10:00', wait: 9 },
  { name: 'hero-hold', device: DESKTOP, query: 'autospawn&id=1&view=front&hold=tea&at=4.4,-71.6,-1.571&time=10:00', wait: 7 },
  { name: 'hero-seat', device: DESKTOP, query: 'autospawn&id=1&seat=ground-east&view=front&orbit=0.7&time=10:00', wait: 9 },
  { name: 'hero-seat-side', device: DESKTOP, query: 'autospawn&id=1&seat=canteen-shed&time=10:00', wait: 10 },
  { name: 'hero-seat-old', device: DESKTOP, query: 'autospawn&id=1&hero=0&seat=canteen-shed&time=10:00', wait: 10 },
  { name: 'hero-league-blue', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&team=blue', wait: 12 },
  { name: 'hero-league-drone', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&view=drone&at=102.8,-160.2,1.571', wait: 12 },
  { name: 'hero-league-orange', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&team=orange', wait: 12 },
  { name: 'hero-walk-0', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=walk&phase=0', wait: 7 },
  { name: 'hero-walk-1', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=walk&phase=0.8', wait: 7 },
  { name: 'hero-walk-2', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=walk&phase=1.6', wait: 7 },
  { name: 'hero-walk-3', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=walk&phase=2.4', wait: 7 },
  { name: 'hero-run-0', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=run&phase=0', wait: 7 },
  { name: 'hero-run-1', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=run&phase=0.8', wait: 7 },
  { name: 'hero-run-2', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=run&phase=1.6', wait: 7 },
  { name: 'hero-run-3', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=run&phase=2.4', wait: 7 },
  { name: 'hero-sprint-0', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=sprint&phase=0', wait: 7 },
  { name: 'hero-sprint-1', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=sprint&phase=0.8', wait: 7 },
  { name: 'hero-sprint-2', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=sprint&phase=1.6', wait: 7 },
  { name: 'hero-sprint-3', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&gait=sprint&phase=2.4', wait: 7 },
  { name: 'hero-kick-0', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&kick=0.25', wait: 7 },
  { name: 'hero-kick-1', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&kick=0.45', wait: 7 },
  { name: 'hero-kick-2', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&kick=0.6', wait: 7 },
  { name: 'hero-kick-3', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&view=front&time=10:00&orbit=1.571&kick=0.8', wait: 7 },
  // the main block stand, seen through the open gate between the leaves and the lintel
  { name: 'gate-arrival', device: PHONE, query: 'autospawn&touch=1&day=2026-12-11&time=10:00', wait: 6 },
  { name: 'courtyard-seat', device: PHONE, query: 'autospawn&touch=1&seat=courtyard-nw&time=10:00', wait: 8 },
  { name: 'shed-front', device: PHONE, query: 'autospawn&touch=1&view=front&at=-1.2,-68,0&time=10:00', wait: 6 },
  { name: 'pen-fight', device: PHONE, query: 'autospawn&touch=1&play=pens&time=10:00', wait: 10 },
  { name: 'canteen-dusk', device: DESKTOP, query: 'autospawn&at=7,-72,1.571&time=18:30', wait: 6 },
  { name: 'drone', device: DESKTOP, query: 'autospawn&view=drone&time=10:00', wait: 7 },
  // The real Sports Ground east of the yellow arched block: from above (looking west over it to the red-roofed blocks), on arrival, and from a bench
  { name: 'ground-drone', device: DESKTOP, query: 'autospawn&view=drone&at=106,-158,1.571&time=12:30', wait: 7 },
  { name: 'ground-arrival', device: PHONE, query: 'autospawn&touch=1&at=84.2,-142.8,-0.89&time=10:00', wait: 6 },
  { name: 'ground-seat', device: PHONE, query: 'autospawn&touch=1&seat=ground-east&time=17:00', wait: 8 },
  { name: 'bus-yard', device: DESKTOP, query: 'autospawn&view=drone&at=22,-112,0&time=10:00', wait: 7 },
  // Prof. Bora and his car in West Parking: the car, the plates and the padlock; then on a phone, Kutty missing (thought bubble, quest card)
  { name: 'parking-car', device: DESKTOP, query: 'autospawn&at=-32.0,-30.9,-1.161&time=10:00', wait: 6 },
  { name: 'parking-kutty', device: PHONE, query: 'autospawn&touch=1&at=-32.0,-30.9,-1.161&play=kutty&time=16:30', wait: 8 },
  // Campus security: the gate guard asks for the ID (whistle, question mark, his cone on the bricks, the button), wide and on a phone;
  // the ID lanyard up close; the parking guard noticing a player without one at dusk; the Sports Ground patrol from above in class hours
  { name: 'guard-gate', device: DESKTOP, query: 'autospawn&id=0&time=09:00', wait: 5 },
  { name: 'guard-gate-phone', device: PHONE, query: 'autospawn&touch=1&id=0&at=1.0,17.2,0.85&time=09:00', wait: 5 },
  { name: 'guard-lanyard', device: PHONE, query: 'autospawn&touch=1&view=front&id=1&time=10:00', wait: 6 },
  { name: 'guard-parking', device: DESKTOP, query: 'autospawn&id=0&at=-33.5,-27.0,1.29&time=18:45', wait: 6 },
  { name: 'guard-ground', device: DESKTOP, query: 'autospawn&id=0&at=97,-151,1.25&time=11:00', wait: 8 },
  // Pondicherry Christmas (on all December; forced here so the shots hold in any month): the Starlight Tree and the light canopy at
  // night, wide and on a phone; from the drone; the pen fight at night under the canopy; the gate stars and the roof festoon at dusk;
  // the canteen with its star and plum cake on the menu; APJ Space by day (bulbs unlit, the tree's shadow)
  { name: 'xmas-apj-night', device: DESKTOP, query: 'autospawn&season=christmas&id=1&at=25.9,-8.3,-1.746&time=20:30', wait: 6 },
  { name: 'xmas-apj-phone', device: PHONE, query: 'autospawn&touch=1&season=christmas&id=1&at=25.9,-8.3,-1.746&time=19:00', wait: 6 },
  { name: 'xmas-drone', device: DESKTOP, query: 'autospawn&season=christmas&id=1&view=drone&at=30,-2,-2.4&time=21:00', wait: 7 },
  { name: 'xmas-pens', device: PHONE, query: 'autospawn&touch=1&season=christmas&id=1&play=pens&time=19:30', wait: 10 },
  { name: 'xmas-gate-dusk', device: DESKTOP, query: 'autospawn&season=christmas&id=1&time=18:40', wait: 6 },
  { name: 'xmas-canteen', device: DESKTOP, query: 'autospawn&season=christmas&id=1&at=7,-72,1.571&time=19:00', wait: 6 },
  { name: 'xmas-apj-day', device: DESKTOP, query: 'autospawn&season=christmas&id=1&at=25.9,-8.3,-1.746&time=11:00', wait: 6 },
  // Living world: Biscuit the canteen dog lying at home south of the stall; a tea in the hand, seen from the front at the counter; Biscuit
  // following (already a friend) with a samosa still in hand, from the front on a phone; and from the eyes, the held chip on the HUD
  // the reaction bar (ui/SayBar.tsx) open on a desktop and a phone, and a phrase floating over the player's head
  { name: 'say-bar', device: DESKTOP, query: 'autospawn&id=1&at=9.5,-62,1.25&time=10:00&say=open', wait: 7 },
  { name: 'say-bar-phone', device: PHONE, query: 'autospawn&touch=1&id=1&at=9.5,-62,1.25&time=10:00&say=open', wait: 7 },
  { name: 'say-bubble', device: DESKTOP, query: 'autospawn&id=1&view=front&at=9.5,-62,1.25&time=10:00&say=2', wait: 8 },
  { name: 'dog-home', device: DESKTOP, query: 'autospawn&id=1&at=9.5,-62,1.25&time=10:00', wait: 6 },
  { name: 'canteen-hold', device: PHONE, query: 'autospawn&touch=1&id=1&view=front&hold=tea&at=4.4,-71.6,-1.571&time=10:00', wait: 7 },
  { name: 'dog-follow', device: PHONE, query: 'autospawn&touch=1&id=1&view=front&hold=samosa&dog=follow&at=5.5,-60,3.14&time=16:30', wait: 8 },
  // Follow camera (open-world framing): whole body above the buttons, Biscuit at heel, the canteen ahead; and under the veranda posts
  { name: 'follow-desktop', device: DESKTOP, query: 'autospawn&id=1&hold=samosa&dog=follow&at=9.5,-62,1.25&time=10:00', wait: 7 },
  { name: 'follow-phone', device: PHONE_360, query: 'autospawn&touch=1&id=1&hold=samosa&dog=follow&at=9.5,-62,1.25&time=10:00', wait: 7 },
  { name: 'dog-eyes', device: DESKTOP, query: 'autospawn&id=1&view=first&hold=rose-milk&at=7.5,-63.5,1.009&time=10:00', wait: 6 },
  // Front campus (real-photo pass): the gazebo garden from the road, the black steps across from it, the Main Gate, the Central Park globe,
  // the entry road signs, and the HUD on a landscape phone
  { name: 'front-gazebo', device: DESKTOP, query: 'autospawn&id=1&at=-25,37,0&time=16:30', wait: 6 },
  { name: 'front-steps', device: DESKTOP, query: 'autospawn&id=1&at=-31,41,-2.23&time=16:30', wait: 6 },
  { name: 'front-steps-seat', device: DESKTOP, query: 'autospawn&id=1&seat=steps-west&time=17:00', wait: 8 },
  { name: 'front-gate', device: DESKTOP, query: 'autospawn&id=1&at=3,19,0.2&time=11:00', wait: 6 },
  { name: 'front-globe', device: DESKTOP, query: 'autospawn&id=1&at=6.6,56,0&time=16:30', wait: 6 },
  { name: 'front-signs', device: DESKTOP, query: 'autospawn&id=1&at=-17,26.5,-1.04&time=11:00', wait: 6 },
  { name: 'front-plastic', device: DESKTOP, query: 'autospawn&id=1&at=17,22,0.55&time=11:00', wait: 6 },
  { name: 'front-drone', device: DESKTOP, query: 'autospawn&id=1&view=drone&at=-8,24,0.3&time=15:30', wait: 7 },
  { name: 'front-rose', device: DESKTOP, query: 'autospawn&id=1&at=8,55,3.14&time=16:30', wait: 6 },
  { name: 'front-night', device: DESKTOP, query: 'autospawn&id=1&at=-17,26.5,-1.04&time=19:45', wait: 6 },
  // Park black steps seen from above, as in the reference, and APJ Space's right-hand lawn from the brick walk (the retaining wall, the striped bed)
  { name: 'front-steps-drone', device: DESKTOP, query: 'autospawn&id=1&season=christmas&view=drone&at=-27,43,-1.0&time=13:30', wait: 7 },
  { name: 'apj-right', device: DESKTOP, query: 'autospawn&id=1&season=christmas&at=18.7,-1.9,-1.45&time=13:55', wait: 6 },
  { name: 'apj-right-drone', device: DESKTOP, query: 'autospawn&id=1&season=christmas&view=drone&at=20,0,-1.45&time=13:55', wait: 7 },
  { name: 'apj-bed', device: DESKTOP, query: 'autospawn&id=1&season=christmas&at=15,-1.5,-2.55&time=13:55', wait: 6 },
  { name: 'apj-bed-drone', device: DESKTOP, query: 'autospawn&id=1&season=christmas&view=drone&at=22,6,3.0&time=13:55', wait: 7 },
  { name: 'apj-corner', device: DESKTOP, query: 'autospawn&id=1&season=christmas&view=drone&at=41,13.5,0.8&time=16:43', wait: 7 },
  { name: 'front-landscape', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&view=drone&time=13:15', wait: 7 },
  // PT Sir: running at you across the Sports Ground (seen from the front); the cut-scene held on its close-up and on its wide beat (phone);
  // the lap at the start line with Biscuit and the stopwatch; on a phone, four gates in (the beacon on the fifth, a sideline shout)
  { name: 'pt-chase', device: DESKTOP, query: 'autospawn&id=1&view=front&at=100,-150,0&pt=chase&ptfreeze=1&time=10:00', wait: 12 },
  { name: 'pt-cut-close', device: DESKTOP, query: 'autospawn&id=1&at=100,-150,0&pt=cut&beat=0&time=10:00', wait: 8 },
  { name: 'pt-cut-wide', device: PHONE_360, query: 'autospawn&touch=1&id=1&at=100,-150,0&pt=cut&beat=2&time=10:00', wait: 13 },
  { name: 'pt-lap', device: DESKTOP, query: 'autospawn&id=1&pt=lap&dog=follow&at=91.85,-156.48,0&time=10:00', wait: 8 },
  { name: 'pt-lap-gate', device: PHONE_360, query: 'autospawn&touch=1&id=1&pt=lap&gate=4&time=10:00', wait: 9 },
  // MVIT Ground League (core/league): the floodlit arena over the sleeping campus, its climbs, and its HUD upright and sideways
  // The Squad Lobby on the pitch (no `autostart`): the mode picker, the squad's seats, Create room / Join code; laptop, sideways phone, upright
  { name: 'squad-lobby', device: DESKTOP, query: 'autospawn&arena=1', wait: 10 },
  { name: 'squad-lobby-landscape', device: LANDSCAPE, query: 'autospawn&touch=1&arena=1', wait: 10, overlap: true },
  { name: 'squad-lobby-phone', device: PHONE, query: 'autospawn&touch=1&arena=1', wait: 10 },
  // Declutter: a 4v4 on a sideways phone with the micro kill-feed full (top right, the crosshair clear) and you kneeling (the slim pill above
  // the gear bar); the same on a laptop; high ground on the tower aiming down (the head under the team chip)
  { name: 'match-feed', device: LANDSCAPE, query: 'autospawn&touch=1&arena=1&autostart=1&feed=demo&down=1', wait: 14, overlap: true },
  { name: 'match-feed-desktop', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&feed=demo&down=1', wait: 14 },
  { name: 'match-tower-down', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&at=112.4,-168.8,3.1416,3.0&pitch=0.85', wait: 12 },
  { name: 'match-tower-down-phone', device: LANDSCAPE, query: 'autospawn&touch=1&arena=1&autostart=1&at=112.4,-168.8,3.1416,3.0&pitch=1.1', wait: 12, overlap: true },
  { name: 'match-bus1-down-phone', device: LANDSCAPE, query: 'autospawn&touch=1&arena=1&autostart=1&at=94.4,-154.2,0.14,3.7&pitch=1.1', wait: 12 },
  { name: 'match-bus1-down', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&at=94.4,-154.2,0.14,3.7&pitch=0.95', wait: 12 },
  // Open world: Follow looking up at the APJ Space Christmas canopy at night
  { name: 'follow-sky', device: DESKTOP, query: 'autospawn&season=christmas&id=1&at=25.9,-8.3,-1.746&time=20:30&look=-0.55', wait: 7 },
  { name: 'league-wide', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&view=drone', wait: 10 },
  { name: 'league-player', device: DESKTOP, query: 'autospawn&arena=1&autostart=1', wait: 10 },
  { name: 'league-ramp', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&at=96.5,-139.0,0.14,1.2', wait: 10 },
  { name: 'league-bridge', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&at=94.4,-154.2,0.14,3.7', wait: 10 },
  { name: 'league-tower', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&at=112.4,-168.8,3.1416,3.0', wait: 10 },
  { name: 'league-hud-phone', device: PHONE, query: 'autospawn&touch=1&arena=1&autostart=1', wait: 10 },
  { name: 'league-hud-landscape', device: LANDSCAPE, query: 'autospawn&touch=1&arena=1&autostart=1', wait: 10 },
  { name: 'league-debug', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&debug', wait: 10 },
  // Phase 2A: the match. Cover round the middle from above, Orange's crate stair up bus 2, the rubber band in the hand (Follow and Eyes),
  // a match under way on a laptop and a phone both ways, and the end card (a 3-second clock)
  { name: 'match-cover', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&view=drone&at=102.8,-160.2,1.571', wait: 12 },
  { name: 'match-bus2-climb', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&at=92.0,-173.2,3.28', wait: 12 },
  { name: 'match-paper-follow', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&gear=paper&firing=1&at=98.8,-149.2,2.5', wait: 14 },
  { name: 'match-paper-eyes', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&gear=paper&firing=1&view=first&at=98.8,-149.2,2.5', wait: 14 },
  { name: 'match-desktop', device: DESKTOP, query: 'autospawn&arena=1&autostart=1', wait: 20 },
  { name: 'match-phone', device: PHONE, query: 'autospawn&touch=1&arena=1&autostart=1', wait: 20 },
  { name: 'match-landscape', device: LANDSCAPE, query: 'autospawn&touch=1&arena=1&autostart=1', wait: 20 },
  { name: 'match-end', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&clock=3', wait: 18 },
  { name: 'league-desk', device: DESKTOP, query: 'autospawn&at=84.7,-140.4,-1.571&time=18:30', wait: 6 },
  // The shooter camera (tpsCamera.ts): strafing right with D held from Blue's spawn (the body keeps facing the crosshair), Eyes ducked
  // nose-to-nose with the DJ stage's ground speaker (never a black frame), and the touch HUD both ways up with no two controls overlapping
  { name: 'tps-strafe', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&gear=paper', wait: 12, hold: ['KeyD'], holdFor: 1.4 },
  { name: 'tps-eyes-speaker', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&view=first&duck=1&gear=bottle&at=106.85,-149.85,3.38', wait: 12 },
  { name: 'tps-shoulder-speaker', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&duck=1&at=106.85,-149.85,3.38', wait: 12 },
  { name: 'tps-hud-landscape', device: LANDSCAPE, query: 'autospawn&touch=1&arena=1&autostart=1', wait: 14, overlap: true },
  { name: 'tps-hud-portrait', device: PHONE, query: 'autospawn&touch=1&arena=1&autostart=1', wait: 14, overlap: true },
  // UI V2 (2026-12-15): the live title screen at the gate both ways up; the open-world HUD V2 and the tactical panels; the Ground League
  // Custom HUD editor; the arm, legs and gear in hand mid-match (the squeeze bottle and Double Balloon, raised while splashing)
  // the avenue outside (core/world/south): from the junction and from the Main Gate down it, half way to the Arch Gate, at the gate and its mouth on
  // the main road, back at the campus from half way and from the barricades, the same by night with the season's lights up, and the big map there
  ...[
    ['junction', '-32.4,50,2.85'], ['gate', '0,15.4,3.1416'], ['half', '-26.4,108,3.05'], ['arch', '-37.6,146,3.2'], ['mouth', '-38,164.6,3.05'],
    ['hospital', '-24,116,0.75'], ['steps', '-26.2,112,0.5'], ['entry', '-43.6,165,0.25'], ['temple', '-38.4,166.4,-0.9'], ['plaza', '-27.4,87.9,-1.5'], ['portico', '-11.4,84.5,-1.57'], ['pond', '-17.4,87.5,-2.2'], ['canteen', '-8.4,76,-1.57'], ['palms', '-31.4,137,0.25'], ['yard', '-35.4,57,3.1'], ['rusi', '-43.4,181,2.95'],
    ['back', '-29.6,131,0.25'], ['back-end', '-38,181.6,0.05'], ['swap', '-26.2,99,0'],
  ].map(([name, at]) => ({ name: `south-${name}`, device: LANDSCAPE, query: `autospawn&touch=1&id=1&season=default&time=16:00&at=${at}`, wait: 7 })),
  // from where the user's own drone pictures were taken (surveyCamera.ts), and the college's front in its light after dark
  ...['college', 'plaza', 'hospital', 'forecourt', 'south', 'balcony', 'backGate'].map((s) => ({ name: `south-survey-${s}`, device: DESKTOP, query: `autospawn&id=1&season=default&time=${s === 'hospital' ? '10:00' : '14:30'}&survey=${s}`, wait: 7, css: BARE })),
  { name: 'south-college-night', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&season=default&time=20:30&at=-28.6,85.5,-1.57', wait: 7 },
  { name: 'south-xmas', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&xmas=1&time=19:30&at=-29.6,131,0.25', wait: 7 },
  { name: 'south-gate-night', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&season=default&time=20:30&at=-38,181.6,0.05', wait: 7 },
  { name: 'south-newyear', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&newyear=1&nyshow=2&time=19:30&at=-26.3,101,-0.1', wait: 7 },
  { name: 'south-smooth', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&lowspec=1&fps=1&season=default&time=16:00&at=-26.4,108,3.05', wait: 9 },
  { name: 'south-map', device: DESKTOP, query: 'autospawn&id=1&season=default&time=16:00&at=-26.4,108,3.05', wait: 8, hold: ['KeyM'], holdFor: 1.5 },
  { name: 'title-portrait', device: PHONE, query: 'touch=1&time=20:40', wait: 9 },
  { name: 'title-landscape', device: DESKTOP, query: 'time=20:40', wait: 9 },
  { name: 'title-phone-landscape', device: LANDSCAPE, query: 'touch=1&time=20:40', wait: 9 },
  { name: 'hud-v2', device: DESKTOP, query: 'autospawn&id=1&time=20:40', wait: 7 },
  { name: 'hud-v2-phone', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&time=20:40', wait: 7 },
  { name: 'panel-daily', device: DESKTOP, query: 'autospawn&id=1&open=paper&time=20:40', wait: 8 },
  { name: 'panel-board', device: DESKTOP, query: 'autospawn&id=1&open=board&time=20:40', wait: 8 },
  { name: 'panel-canteen', device: DESKTOP, query: 'autospawn&id=1&open=canteen&time=20:40', wait: 8 },
  { name: 'panel-canteen-phone', device: PHONE, query: 'autospawn&touch=1&id=1&open=canteen&time=20:40', wait: 8 },
  { name: 'panel-daily-phone', device: PHONE, query: 'autospawn&touch=1&id=1&open=paper&time=20:40', wait: 8 },
  // a phone on its side: the ✕ always on screen, the canteen and the board two across
  { name: 'panel-daily-land', device: LANDSCAPE_360, query: 'autospawn&touch=1&id=1&open=paper&time=20:40', wait: 8 },
  { name: 'panel-canteen-land', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&open=canteen&time=20:40', wait: 8 },
  { name: 'panel-canteen-land360', device: LANDSCAPE_360, query: 'autospawn&touch=1&id=1&open=canteen&time=20:40', wait: 8 },
  { name: 'panel-board-land', device: LANDSCAPE_360, query: 'autospawn&touch=1&id=1&open=board&time=20:40', wait: 8 },
  { name: 'hud-editor-landscape', device: LANDSCAPE, query: 'autospawn&touch=1&arena=1&autostart=1&hud=edit', wait: 14 },
  { name: 'hud-editor-lobby', device: PHONE, query: 'autospawn&touch=1&arena=1&hud=edit', wait: 12 },
  { name: 'gear-bottle', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&gear=bottle&firing=1&at=98.8,-149.2,2.5', wait: 14 },
  { name: 'gear-balloon', device: DESKTOP, query: 'autospawn&arena=1&autostart=1&gear=balloon&at=98.8,-149.2,2.5', wait: 14 },
  { name: 'gear-bottle-phone', device: LANDSCAPE, query: 'autospawn&touch=1&arena=1&autostart=1&gear=bottle&firing=1', wait: 14, overlap: true },
  // The open-world top HUD on upright phones: the place (APJ SPACE and the hour) never under the status strip, and PT Sir's warning under
  // the ID chip with Conduct at 38: on patrol by day, Night Duty after hours, and the chase
  { name: 'hud-360-patrol', device: PHONE_360_TALL, query: 'autospawn&touch=1&id=1&at=25.9,-8.3,-1.746&time=10:00', wait: 12, overlap: true, storage: LOW_CONDUCT },
  { name: 'hud-390-night', device: PHONE, query: 'autospawn&touch=1&id=1&at=25.9,-8.3,-1.746&time=22:30', wait: 12, overlap: true, storage: LOW_CONDUCT },
  { name: 'hud-360-chase', device: PHONE_360_TALL, query: 'autospawn&touch=1&id=1&at=25.9,-8.3,-1.746&time=16:00&pt=chase&ptfreeze=1', wait: 12, overlap: true, storage: LOW_CONDUCT },
  // Selfie Mode: the live framing on a phone held sideways (Smooth), upright, and on a desktop with the stick; the preview's Story and Wide
  // (`photo: true` also writes the finished picture as <name>-photo.jpg); the HUD's selfie chip in the sideways phone layout
  { name: 'selfie-side-wave', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&time=16:40&selfie=1&pose=wave', wait: 11, overlap: true },
  { name: 'selfie-upright-flex', device: PHONE, query: 'autospawn&touch=1&lowspec=1&time=10:30&selfie=1&pose=flex', wait: 11, overlap: true },
  { name: 'selfie-desk-stick', device: DESKTOP, query: 'autospawn&time=17:50&selfie=1&pose=chill&reach=stick&syaw=0.5', wait: 11 },
  { name: 'selfie-preview-story', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&time=18:40&selfie=1&pose=wave&snap=1', wait: 17, photo: true, storage: { mvit_world_selfie_frame: 'story', mvit_world_selfie_look: 'polaroid' } },
  { name: 'selfie-preview-square', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&time=12:10&selfie=1&pose=chill&snap=1', wait: 17, photo: true, storage: { mvit_world_selfie_frame: 'square', mvit_world_selfie_look: 'clean' } },
  { name: 'selfie-preview-wide', device: DESKTOP, query: 'autospawn&time=11:00&selfie=1&pose=flex&snap=1', wait: 17, photo: true, storage: { mvit_world_selfie_frame: 'wide', mvit_world_selfie_look: 'stamp' } },
  // the daily autopilot (docs/DAILY_AUTOPILOT.md) on a phone's side, `day-*`: the paper's front page, bytes and concept, the stand's headline board by day and
  // from where a player stops, the slip on the campus board, the classroom wall from the door and its card, the window with the tasks
  { name: 'day-paper', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&open=paper&time=10:00', wait: 8, overlap: true },
  { name: 'day-paper-bytes', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&open=paper&time=10:00', wait: 9, overlap: true, hold: ['ArrowRight'] },
  { name: 'day-paper-concept', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&open=paper&time=10:00', wait: 9, overlap: true, hold: ['ArrowRight', 'ArrowRight'] },
  { name: 'day-paper-back', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&open=paper&time=10:00', wait: 9, overlap: true, hold: ['ArrowRight', 'ArrowRight', 'ArrowRight'] },
  { name: 'day-paper-phone', device: PHONE, query: 'autospawn&touch=1&id=1&open=paper&time=10:00', wait: 8, overlap: true },
  // the third page read with the paper open: the DONE toast keeps to the free part of the screen (`apart`: no box of the first on any of the second)
  { name: 'day-paper-toast', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&open=paper&time=10:00&day=2026-12-22', wait: 8, until: '.toast-compact:has-text("three headlines")', apart: ['.toast-column > *', '.tac-panel'], storage: PAPER_NEARLY },
  { name: 'day-paper-toast-phone', device: PHONE, query: 'autospawn&touch=1&id=1&open=paper&time=10:00&day=2026-12-22', wait: 8, until: '.toast-compact:has-text("three headlines")', apart: ['.toast-column > *', '.tac-panel'], storage: PAPER_NEARLY },
  { name: 'day-paper-toast-360', device: LANDSCAPE_360, query: 'autospawn&touch=1&id=1&open=paper&time=10:00&day=2026-12-22&vibe=local', wait: 8, until: '.toast-compact:has-text("moonu headline")', apart: ['.toast-column > *', '.tac-panel'], storage: PAPER_NEARLY },
  { name: 'day-stand', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&at=4.6,-8.4,-0.48&time=10:00', wait: 8, overlap: true },
  { name: 'day-stand-close', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&view=first&at=4.3,-7.9,-0.48&time=10:00', wait: 8 },
  { name: 'day-stand-night', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&view=first&at=4.3,-7.9,-0.48&time=21:00', wait: 8 },
  { name: 'day-slip', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&view=first&at=8.27,-72.4,0&time=11:00', wait: 8 },
  { name: 'day-wall', device: LANDSCAPE, query: 'autospawn&touch=1&play=class', wait: 12, overlap: true },
  { name: 'day-wall-print', device: LANDSCAPE, query: 'autospawn&touch=1&play=class&class=board', wait: 12, css: '.class-board-card { visibility: hidden }' },
  { name: 'day-wall-card', device: LANDSCAPE, query: 'autospawn&touch=1&play=class&class=board', wait: 12, overlap: true },
  { name: 'day-wall-card-phone', device: PHONE, query: 'autospawn&touch=1&play=class&class=board', wait: 12, overlap: true },
  { name: 'day-board', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&open=board&time=10:00', wait: 8 },
  // New Year on its own dates (`ny-*`): the night campus with a show held in the sky, by day, the last seconds of the year, and Smooth
  { name: 'ny-night', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&newyear=1&at=2,24,0&time=21:00&nyshow=21&nyfreeze=1', wait: 10, overlap: true },
  { name: 'ny-night-court', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&newyear=1&at=-3,4.5,0&time=21:00&nyshow=21&nyfreeze=1', wait: 10, overlap: true },
  { name: 'ny-night-plaza', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&newyear=1&at=20,2,0.9&time=21:00&nyshow=14&nyfreeze=1', wait: 10, overlap: true },
  { name: 'ny-night-drone', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&newyear=1&view=drone&zoom=48&dpitch=0.35&at=4,20,0&time=21:00&nyshow=21&nyfreeze=1', wait: 10 },
  { name: 'ny-night-fast', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&lowspec=1&newyear=1&at=2,24,0&time=21:00&nyshow=14&nyfreeze=1', wait: 10, overlap: true },
  { name: 'ny-day', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&newyear=1&at=-3,4.5,0&time=11:00&nyshow=14&nyfreeze=1', wait: 10, overlap: true },
  // Pongal (Jan 14 to 17, `?pongal=1` early): the courtyard from the south, the pot, the Main Gate; and the three Spider-Men with two made-up friends
  { name: 'pongal-court', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&pongal=1&at=0,10.4,0&time=07:30', wait: 10, overlap: true },
  { name: 'pongal-gate', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&pongal=1&at=0,17.2,0&time=07:30', wait: 10, overlap: true },
  { name: 'pongal-top', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&pongal=1&view=drone&zoom=9&dpitch=1.4&at=0,9.6,0&time=09:00', wait: 10 },
  { name: 'spiderman', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&emote=spiderman&time=10:00', wait: 10, overlap: true },
  { name: 'ny-count', device: LANDSCAPE, query: 'autospawn&touch=1&id=1&newyear=1&nycountdown=1&at=2,24,0&time=23:59', wait: 14, overlap: true },
  // Instagram's own browser: the line on the title screen, and the postcard that is kept by a long press
  { name: 'inapp-title', device: LANDSCAPE, query: 'touch=1&inapp=1&time=20:40', wait: 9 },
  { name: 'inapp-title-phone', device: PHONE, query: 'touch=1&inapp=1&time=20:40', wait: 9 },
  { name: 'inapp-card', device: LANDSCAPE, query: 'autospawn&touch=1&lowspec=1&inapp=1&time=17:10&at=0,7.8,0&selfie=card&fmt=story&snap=1', wait: 17 },
  // the campus postcard: lined up, then printed in both shapes; and what can be played now: rings, minimap dots, the first visit's nudge
  { name: 'card-aim-upright', device: PHONE, query: 'autospawn&touch=1&lowspec=1&time=17:10&at=0,7.8,0&selfie=card&fmt=story', wait: 11, overlap: true },
  { name: 'card-story-courtyard', device: PHONE, query: 'autospawn&touch=1&lowspec=1&time=17:10&at=0,7.8,0&selfie=card&fmt=story&snap=1', wait: 17 },
  { name: 'card-wide-gate', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&time=16:10&selfie=card&fmt=wide&snap=1', wait: 17 },
  { name: 'play-now-tree', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&time=19:20&at=21,-3.6,-1.45&guide=1', wait: 11, overlap: true },
  // the gate guard behind the hero: his vision cone (and every game mark) steps out of a selfie
  { name: 'selfie-gate-cones', device: DESKTOP, query: 'autospawn&time=09:30&at=-0.6,15.2,1.13&selfie=1&pose=flex&syaw=2.0', wait: 11 },
  { name: 'selfie-gate-follow', device: DESKTOP, query: 'autospawn&time=09:30&at=-0.6,15.2,1.13', wait: 11 },
  // Sheru Bhai's VIP corner: the car, the box and the carpet up the steps from the plaza by day and night (Full); in the gazebo, his lounge
  // from the walk by day and night, the rain on a phone (Smooth), the open seat beside him, and a selfie from it (live and the photo)
  // The Main Block classroom (core/classroom): the tease at the glass doors, then the room's three views on a phone upright, on its side and a laptop
  { name: 'class-tease', device: DESKTOP, query: 'autospawn&time=10:30&at=0,-11.4,0', wait: 9 },
  { name: 'class-tease-phone', device: PHONE, query: 'autospawn&touch=1&time=10:30&at=0,-11.4,0', wait: 9, overlap: true },
  { name: 'class-tease-landscape', device: LANDSCAPE, query: 'autospawn&touch=1&time=10:30&at=0,-11.4,0', wait: 9, overlap: true },
  { name: 'class-tease-far-phone', device: PHONE, query: 'autospawn&touch=1&time=10:30&at=0,-9.3,0', wait: 9, overlap: true },
  { name: 'class-curtain-phone', device: PHONE, query: 'autospawn&touch=1&curtain=class', wait: 6 },
  { name: 'class-curtain-desktop', device: DESKTOP, query: 'autospawn&curtain=class', wait: 6 },
  { name: 'class-door-phone', device: PHONE, query: 'autospawn&touch=1&play=class', wait: 12, overlap: true },
  { name: 'class-door-landscape', device: LANDSCAPE, query: 'autospawn&touch=1&play=class', wait: 12, overlap: true },
  { name: 'class-door-desktop', device: DESKTOP, query: 'autospawn&play=class', wait: 12, overlap: true },
  // the Digital Board: the day's concept for the player's department (a saved ECE student's on the phone), the pills to switch
  { name: 'class-board-phone', device: PHONE, query: 'autospawn&touch=1&play=class&class=board', wait: 12, overlap: true, storage: { mvit_world_profile: JSON.stringify({ name: 'Kavya', dept: 'ECE', color: '#d47f2a', style: 'girl' }) } },
  { name: 'class-board-landscape', device: LANDSCAPE, query: 'autospawn&touch=1&play=class&class=board', wait: 12, overlap: true },
  { name: 'class-board-desktop', device: DESKTOP, query: 'autospawn&play=class&class=board', wait: 12, overlap: true },
  { name: 'class-board-local', device: DESKTOP, query: 'autospawn&play=class&class=board&vibe=local', wait: 12 },
  // Last Bench Dodge: the perfect bot mid-run (the touch kit both ways up, the keys on a laptop), and a player who never moves, caught:
  // the knockout's camera with the scorecard beside the fall
  { name: 'class-bench-phone', device: PHONE, query: 'autospawn&touch=1&play=class&class=bench&dodge=bot', wait: 16, overlap: true },
  { name: 'class-bench-landscape', device: LANDSCAPE, query: 'autospawn&touch=1&play=class&class=bench&dodge=bot', wait: 16, overlap: true },
  { name: 'class-bench-desktop', device: DESKTOP, query: 'autospawn&play=class&class=bench&dodge=bot', wait: 16, overlap: true },
  { name: 'class-ko-phone', device: PHONE, query: 'autospawn&touch=1&play=class&class=bench', wait: 20, overlap: true },
  { name: 'class-ko-landscape', device: LANDSCAPE, query: 'autospawn&touch=1&play=class&class=bench', wait: 20, overlap: true },
  { name: 'class-ko-desktop', device: DESKTOP, query: 'autospawn&play=class&class=bench', wait: 20, overlap: true },
  { name: 'vip-corner-day', device: DESKTOP, query: 'autospawn&time=10:30&at=-26.1,32.7,0.17', wait: 11 },
  { name: 'vip-corner-night', device: DESKTOP, query: 'autospawn&time=20:30&at=-26.1,32.7,0.17', wait: 11 },
  { name: 'vip-lounge-day', device: DESKTOP, query: 'autospawn&time=11:00&at=-25.34,19.96,-0.247', wait: 11 },
  { name: 'vip-lounge-night', device: DESKTOP, query: 'autospawn&time=20:30&at=-25.34,19.96,-0.247', wait: 11 },
  { name: 'vip-rain-phone', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&time=16:30&at=-25.34,19.96,-0.247&rain=0.42', wait: 12 },
  { name: 'vip-sofa-seat', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&time=17:00&seat=vip-sofa', wait: 13, overlap: true },
  { name: 'vip-sofa-selfie', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&time=11:00&seat=vip-sofa&selfie=1&pose=wave', wait: 14, overlap: true },
  { name: 'vip-sofa-selfie-night', device: DESKTOP, query: 'autospawn&time=20:40&seat=vip-sofa&selfie=1&pose=flex&snap=1', wait: 19, photo: true, storage: { mvit_world_selfie_frame: 'wide', mvit_world_selfie_look: 'clean' } },
  { name: 'vip-sofa-selfie-rain', device: DESKTOP, query: 'autospawn&time=16:40&seat=vip-sofa&selfie=1&pose=chill&rain=0.5&snap=1', wait: 19, photo: true, storage: { mvit_world_selfie_frame: 'wide', mvit_world_selfie_look: 'stamp' } },
  // The soundtrack (musicManifest.ts): unlocked by a key, each moment's recorded loop playing (the title and night on the night track, the
  // day on the day's, the lounge low-passed, PT Sir's chase on the chase track), the synth with `?music=synth`, nothing fetched when muted
  { name: 'music-title', device: DESKTOP, query: 'time=20:40&musicdebug=1', wait: 16, music: { mode: 'title', track: 'night', playing: true } },
  { name: 'music-day', device: DESKTOP, query: 'autospawn&time=10:30&musicdebug=1', wait: 16, music: { mode: 'day', track: 'day', playing: true } },
  { name: 'music-night', device: PHONE_950, query: 'autospawn&touch=1&lowspec=1&time=21:30&musicdebug=1', wait: 16, music: { mode: 'night', track: 'night', playing: true } },
  { name: 'music-lounge', device: DESKTOP, query: 'autospawn&time=11:00&at=-25.34,19.96,-0.247&musicdebug=1', wait: 18, music: { mode: 'lounge', track: 'night', playing: true, filter: 1500 } },
  { name: 'music-chase', device: DESKTOP, query: 'autospawn&time=10:30&pt=chase&ptfreeze=1&musicdebug=1', wait: 18, music: { mode: 'chase', track: 'chase', playing: true } },
  // the classroom: the day track through its walls (low-passed), then the chase loop punched in once the bot's streak runs high
  { name: 'music-class', device: DESKTOP, query: 'autospawn&play=class&musicdebug=1', wait: 16, music: { mode: 'class', track: 'day', playing: true, filter: 1100 } },
  { name: 'music-class-rush', device: DESKTOP, query: 'autospawn&play=class&class=bench&dodge=bot&musicdebug=1', wait: 44, music: { mode: 'chase', track: 'chase', playing: true } },
  { name: 'music-synth', device: DESKTOP, query: 'autospawn&time=10:30&music=synth&musicdebug=1', wait: 14, music: { mode: 'day', synth: 'day', track: null } },
  { name: 'music-muted', device: DESKTOP, query: 'autospawn&time=10:30&musicdebug=1', wait: 14, storage: { mvit_world_muted: '1' }, music: { mode: 'day', track: null, playing: false } },
  // the gazebo garden's walks from above (`zoom`, `dpitch`: the drone's distance and pitch): no walk may stop short in the lawn
  { name: 'gazebo-drone', device: DESKTOP, query: 'autospawn&time=11:30&view=drone&zoom=30&dpitch=1.32&at=-25.6,22.4,0.17', wait: 11 },
  { name: 'gazebo-drone-wide', device: DESKTOP, query: 'autospawn&time=11:30&view=drone&zoom=48&dpitch=1.35&at=-27,19,0', wait: 11 },
  { name: 'selfie-hud-chip', device: LANDSCAPE, query: 'autospawn&touch=1&time=10:00', wait: 9, overlap: true },
  ...GPU_SHOTS,
];

/**
 * Every visible control on the HUD (buttons and the stick ring) and every HUD panel (score, meter, map) as a box; two that are not one
 * inside the other and share more than a couple of pixels overlap. Returns the overlapping pairs
 */
async function overlaps(page) {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll('button, [role="button"], [data-hud="stick"], .panel, .league-score, .hud-loc, .hud-strip, .pt-warning')].filter((e) => {
      // a toast passes over the top of the screen for a few seconds and takes no taps: it is not part of the layout
      if (e.closest('.toast-in')) return false;
      const s = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && r.width > 2 && r.height > 2 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
    });
    const name = (e) => e.getAttribute('aria-label') || e.getAttribute('data-hud') || e.className.toString().split(' ').find((c) => c.startsWith('league-')) || e.textContent.trim().slice(0, 18);
    const bad = [];
    for (let i = 0; i < els.length; i++)
      for (let j = i + 1; j < els.length; j++) {
        const a = els[i];
        const b = els[j];
        if (a.contains(b) || b.contains(a)) continue;
        const p = a.getBoundingClientRect();
        const q = b.getBoundingClientRect();
        const w = Math.min(p.right, q.right) - Math.max(p.left, q.left);
        const h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        if (w > 2 && h > 2) bad.push(`${name(a)} x ${name(b)} (${Math.round(w)} x ${Math.round(h)} px)`);
      }
    return { count: els.length, bad };
  });
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

function serve() {
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
    let file = path.join(dist, url);
    if (!file.startsWith(dist) || !existsSync(file) || url.endsWith('/')) file = path.join(dist, 'index.html');
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** Messages that mean the picture is wrong, even when the page goes on running */
const BAD = /error|shader|WebGLProgram|GL_INVALID|CONTEXT_LOST|NaN/i;

const wanted = process.argv.slice(2);
// a name matches by part, or exactly with a leading `=` (`=gpu-gate` without its `-no-...` variants)
const shots = wanted.length ? SHOTS.filter((s) => wanted.some((w) => (w.startsWith('=') ? s.name === w.slice(1) : s.name.includes(w)))) : SHOTS;
if (!existsSync(path.join(dist, 'index.html'))) {
  console.error('No dist/ build. Run `npm run shots` (it builds first) or `npx vite build`.');
  process.exit(1);
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const server = await serve();
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({
  channel: process.env.SHOTS_CHANNEL || 'msedge',
  headless: true,
  // the laptop's own GPU through ANGLE, so the real GLSL compiles; software rendering only as a fallback
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--mute-audio'],
});

const problems = [];
try {
  for (const shot of shots) {
    const { insets, ...device } = shot.device;
    const context = await browser.newContext(device);
    // a saved record to start from (`storage`: localStorage keys and values), written before the app reads it
    if (shot.storage) await context.addInitScript((entries) => Object.entries(entries).forEach(([k, v]) => localStorage.setItem(k, v)), shot.storage);
    const page = await context.newPage();
    if (insets) await (await context.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets });
    const said = [];
    let note = '';
    page.on('pageerror', (e) => said.push(`page error: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' || (m.type() === 'warning' && BAD.test(m.text()))) said.push(`${m.type()}: ${m.text().slice(0, 300)}`);
    });
    const started = Date.now();
    await page.goto(`${base}?${shot.query}&solo=1`, { waitUntil: 'load', timeout: 60000 });
    // no canvas: say what the page said (a boot error) rather than stop every shot after it
    const canvas = await page.waitForSelector('canvas', { timeout: 30000 }).then(() => true, () => false);
    if (!canvas) {
      await page.screenshot({ path: path.join(out, `${shot.name}.png`) }).catch(() => {});
      said.push(`page: ${await page.evaluate(() => document.body.innerText.slice(0, 200)).catch(() => 'unreadable')}`);
      await context.close();
      console.log(`FAIL  ${shot.name.padEnd(15)} no canvas after 30 s`);
      for (const s of said) console.log(`      ${s}`);
      problems.push(shot.name);
      continue;
    }
    // `music`: a key press unlocks the sound (as a player's first key would), then the soundtrack's state (`?musicdebug=1`) is sampled
    // through the wait and checked against what the shot expects: the moment, the recorded track (or the synth), playing, no file failed
    if (shot.music) {
      await page.waitForTimeout(2500);
      await page.keyboard.press('Shift');
      await page.waitForTimeout((shot.wait - 6) * 1000);
      const seen = await page.evaluate(async () => {
        const read = window.__music;
        if (!read) return null;
        const levels = [];
        let last = read();
        for (let i = 0; i < 12; i++) {
          await new Promise((r) => setTimeout(r, 250));
          last = read();
          if (last.rms !== null && last.rms > -100) levels.push(last.rms);
        }
        return { ...last, level: levels.length ? +(levels.reduce((a, b) => a + b, 0) / levels.length).toFixed(1) : null };
      });
      if (!seen) said.push('no soundtrack (window.__music missing)');
      else {
        const want = shot.music;
        for (const [k, v] of Object.entries(want)) if (JSON.stringify(seen[k]) !== JSON.stringify(v)) said.push(`music: ${k} ${JSON.stringify(seen[k])}, wanted ${JSON.stringify(v)}`);
        if (seen.failed?.length) said.push(`music: failed to load ${seen.failed.join(', ')}`);
        note += `  music ${seen.mode} / ${seen.track ?? `synth ${seen.synth}`} at ${seen.position ?? '-'} s, ${seen.level ?? '-'} dBFS${seen.filter && seen.filter < 20000 ? `, low-pass ${seen.filter} Hz` : ''}`;
      }
    }
    // keys held through the last part of the wait (A/D strafe), let go after the picture
    const holdFor = shot.hold ? (shot.holdFor ?? 1) : 0;
    // `until`: as soon as this is on the page (a toast is up for four seconds), at the latest after the wait
    if (shot.until) await page.waitForSelector(shot.until, { timeout: (shot.wait + 12) * 1000 }).then(() => page.waitForTimeout(450), () => said.push(`never saw ${shot.until}`));
    else await page.waitForTimeout((shot.wait - holdFor) * 1000);
    for (const key of shot.hold ?? []) await page.keyboard.down(key);
    if (holdFor) await page.waitForTimeout(holdFor * 1000);
    const gl = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      const ctx = c && (c.getContext('webgl2') || c.getContext('webgl'));
      const info = ctx && ctx.getExtension('WEBGL_debug_renderer_info');
      return { lost: ctx ? ctx.isContextLost() : true, renderer: info ? ctx.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown' };
    });
    if (gl.lost) said.push('WebGL context lost or missing');
    // the frame meter (`?fps=1`), read before the keys are let go: printed with the shot's line
    const meter = await page.evaluate(() => document.getElementById('frame-meter')?.textContent ?? '');
    // `css`: a rule for the picture only (the classroom's screen without the card that lies on it)
    if (shot.css) await page.addStyleTag({ content: shot.css });
    const file = path.join(out, `${shot.name}.png`);
    await page.screenshot({ path: file });
    for (const key of shot.hold ?? []) await page.keyboard.up(key);
    if (shot.photo) {
      // the finished picture the preview made (a blob URL), as it would be shared
      const data = await page.evaluate(async () => {
        const img = document.querySelector('.selfie-photo img');
        if (!img) return null;
        const blob = await (await fetch(img.src)).blob();
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return { b64: btoa(bin), w: img.naturalWidth, h: img.naturalHeight };
      });
      if (!data) said.push('no selfie photo in the preview');
      else {
        writeFileSync(path.join(out, `${shot.name}-photo.jpg`), Buffer.from(data.b64, 'base64'));
        note += `  photo ${data.w} x ${data.h}`;
      }
    }
    if (shot.apart) {
      const [a, b] = await page.evaluate((sels) => sels.map((s) => [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect().toJSON()).filter((r) => r.width && r.height)), shot.apart);
      const gap = Math.min(...a.flatMap((p) => b.map((q) => Math.max(q.left - p.right, p.left - q.right, q.top - p.bottom, p.top - q.bottom))));
      note += `  ${gap.toFixed(0)} px between ${shot.apart.join(' and ')}`;
      if (!(gap >= 0)) said.push(`apart: ${shot.apart.join(' lies on ')} by ${-gap} px`);
    }
    if (shot.overlap) {
      const o = await overlaps(page);
      note += `  ${o.count} controls, ${o.bad.length} overlapping`;
      for (const b of o.bad) said.push(`overlap: ${b}`);
    }
    await context.close();
    const ok = said.length === 0;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${shot.name.padEnd(15)} ${((Date.now() - started) / 1000).toFixed(1)} s  ${path.relative(root, file)}${note}${shot === shots[0] ? `  (${gl.renderer})` : ''}`);
    if (meter) console.log(meter.replace(/^/gm, '      | '));
    for (const s of said) console.log(`      ${s}`);
    if (!ok) problems.push(shot.name);
  }
} finally {
  await browser.close();
  server.close();
}
if (problems.length) {
  console.log(`\n${problems.length} shot(s) with errors: ${problems.join(', ')}`);
  process.exit(1);
}
console.log(`\n${shots.length} shots in tmp_shots/`);
