import * as THREE from 'three';

export interface WorldPalette {
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  fogNear: number;
  fogFar: number;
  dayFactor: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  grass: string;
  grassTrim: string;
  openGroundTurf: string;
  courtyardStone: string;
  courtyardRing: string;
  courtyardCurb: string;
  asphalt: string;
  curb: string;
  roadMarking: string;
  wallCream: string;
  wallPilasterYellow: string;
  rotundaCrimson: string;
  rotundaGlass: string;
  rotundaGlassEmissive: string;
  windowGlass: string;
  windowEmissive: string;
  windowEmissiveIntensity: number;
  solarPanel: string;
  solarFrame: string;
  auditoriumVault: string;
  auditoriumBlueRib: string;
  auditoriumOliveWall: string;
  apjBrick: string;
  terracotta: string;
  treeFoliageA: string;
  treeFoliageB: string;
  treeFoliageC: string;
  treeTrunk: string;
  lampPole: string;
  lampBulbEmissive: string;
  lampBulbIntensity: number;
  isNight: boolean;
  /** 0 in daylight, 1 at night, eased through dusk and dawn (drives shaders) */
  nightFactor: number;
  /** warm glow of the haze around the sun */
  haze: number;
  /** 0..1 share of the sky covered by cloud */
  cloudCover: number;
  /** 0 by day, 1 at night: how far the evening has got through switching the campus's windows on, one by one (off again at dawn) */
  windowWake: number;
  /** the afterglow low over the sunset side at blue hour: its colour, already scaled by how strong it is (black when there is none) */
  afterglow: string;
  /** haze that lies low and thickens along the whole ray near the ground (aerial perspective); 0 in the game, the film's look sets it */
  lowAir: number;
  /** the weather's (core/weather/look.ts), 0 in the hour's own palette: how wet the ground is, and how hard it rains (0..1) */
  wet: number;
  rain: number;
  timeLabel: string;
}

const BASE_MATERIALS = {
  grass: '#79a358',
  grassTrim: '#85b352',
  openGroundTurf: '#7ba65a',
  courtyardStone: '#dcc5a1',
  courtyardRing: '#c68064',
  courtyardCurb: '#dcd8cf',
  asphalt: '#42474f',
  curb: '#dcd8cf',
  roadMarking: '#ede7da',
  wallCream: '#f3ede2',
  wallPilasterYellow: '#e5b935',
  rotundaCrimson: '#9c2932',
  rotundaGlass: '#3b5972',
  windowGlass: '#3b5972',
  solarPanel: '#1b3556',
  solarFrame: '#d0d7de',
  auditoriumVault: '#efece4',
  auditoriumBlueRib: '#244d9c',
  auditoriumOliveWall: '#7b9c44',
  apjBrick: '#d4a382',
  terracotta: '#cb8e6c',
  treeFoliageA: '#3b6d34',
  treeFoliageB: '#4e8340',
  treeFoliageC: '#2f5a2b',
  treeTrunk: '#755945',
  lampPole: '#3b404a',
};

interface Keyframe {
  hour: number;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  windowEmissive: string;
  windowEmissiveIntensity: number;
  rotundaGlassEmissive: string;
  lampBulbEmissive: string;
  lampBulbIntensity: number;
}

const TIME_KEYFRAMES: Keyframe[] = [
  {
    hour: 0,
    skyTop: '#0a1230',
    skyHorizon: '#23355c',
    fogColor: '#23355c',
    sunColor: '#a9c3ff',
    sunIntensity: 0.62,
    hemiSky: '#44609c',
    hemiGround: '#2a3040',
    hemiIntensity: 1.42,
    windowEmissive: '#ffc873',
    windowEmissiveIntensity: 0.95,
    rotundaGlassEmissive: '#3c6fa3',
    lampBulbEmissive: '#ffd28a',
    lampBulbIntensity: 2.4,
  },
  {
    hour: 5.5,
    skyTop: '#24407a',
    skyHorizon: '#e39a78',
    fogColor: '#e39a78',
    sunColor: '#ffb17a',
    sunIntensity: 1.3,
    hemiSky: '#8fa0cc',
    hemiGround: '#6b5a50',
    hemiIntensity: 1.21,
    windowEmissive: '#ffc873',
    windowEmissiveIntensity: 0.4,
    rotundaGlassEmissive: '#355473',
    lampBulbEmissive: '#ffd28a',
    lampBulbIntensity: 1.1,
  },
  {
    hour: 7.5,
    skyTop: '#3f8ed4',
    skyHorizon: '#f3dfc2',
    fogColor: '#f3dfc2',
    sunColor: '#ffe6bd',
    sunIntensity: 2.9,
    hemiSky: '#bcdcf8',
    hemiGround: '#a39172',
    hemiIntensity: 1.35,
    windowEmissive: '#000000',
    windowEmissiveIntensity: 0,
    rotundaGlassEmissive: '#1e3d57',
    lampBulbEmissive: '#fff4de',
    lampBulbIntensity: 0.05,
  },
  {
    hour: 12.5,
    skyTop: '#2c7ccb',
    skyHorizon: '#cfe4ee',
    fogColor: '#cfe4ee',
    sunColor: '#fff6e6',
    sunIntensity: 3.3,
    hemiSky: '#c4e0f8',
    hemiGround: '#a89a78',
    hemiIntensity: 1.42,
    windowEmissive: '#000000',
    windowEmissiveIntensity: 0,
    rotundaGlassEmissive: '#1c3e59',
    lampBulbEmissive: '#ffffff',
    lampBulbIntensity: 0,
  },
  {
    hour: 15.5,
    skyTop: '#3581cc',
    skyHorizon: '#eadfc9',
    fogColor: '#eadfc9',
    sunColor: '#ffedcc',
    sunIntensity: 3.3,
    hemiSky: '#b9d6f3',
    hemiGround: '#a08c6c',
    hemiIntensity: 1.28,
    windowEmissive: '#000000',
    windowEmissiveIntensity: 0,
    rotundaGlassEmissive: '#224563',
    lampBulbEmissive: '#fff2d6',
    lampBulbIntensity: 0.05,
  },
  {
    hour: 16.75,
    skyTop: '#3f82c4',
    skyHorizon: '#f6d09c',
    fogColor: '#f6d09c',
    sunColor: '#ffd08a',
    sunIntensity: 3.1,
    hemiSky: '#c3cfe6',
    hemiGround: '#a3835e',
    hemiIntensity: 1.21,
    windowEmissive: '#000000',
    windowEmissiveIntensity: 0,
    rotundaGlassEmissive: '#2a4d6b',
    lampBulbEmissive: '#ffe0a8',
    lampBulbIntensity: 0.15,
  },
  {
    hour: 18.0,
    skyTop: '#3d5f9e',
    skyHorizon: '#f4a873',
    fogColor: '#f4a873',
    sunColor: '#ffa35c',
    sunIntensity: 2.2,
    hemiSky: '#b3a6cc',
    hemiGround: '#7a6050',
    hemiIntensity: 1.21,
    windowEmissive: '#ffc873',
    windowEmissiveIntensity: 0.3,
    rotundaGlassEmissive: '#33587a',
    lampBulbEmissive: '#ffd28a',
    lampBulbIntensity: 1.0,
  },
  {
    hour: 18.6,
    skyTop: '#273a72',
    skyHorizon: '#d97e62',
    fogColor: '#d97e62',
    sunColor: '#ff8c58',
    sunIntensity: 1.2,
    hemiSky: '#7090b2',
    hemiGround: '#4a4246',
    hemiIntensity: 1.28,
    windowEmissive: '#ffc873',
    windowEmissiveIntensity: 0.75,
    rotundaGlassEmissive: '#3e6d9e',
    lampBulbEmissive: '#ffd28a',
    lampBulbIntensity: 1.9,
  },
  // blue hour: a teal sky and teal ambient light (it was lilac, and washed the white walls lavender) under amber windows and lamps; the
  // afterglow low over the sunset (`afterglow`) keeps a warm band on the horizon
  {
    hour: 19.2,
    skyTop: '#16295a',
    skyHorizon: '#47698f',
    fogColor: '#47698f',
    sunColor: '#9fb7e8',
    sunIntensity: 0.75,
    hemiSky: '#5079a3',
    hemiGround: '#343a46',
    hemiIntensity: 1.36,
    windowEmissive: '#ffc873',
    windowEmissiveIntensity: 0.9,
    rotundaGlassEmissive: '#3f70a3',
    lampBulbEmissive: '#ffcf85',
    lampBulbIntensity: 2.3,
  },
  {
    hour: 20.0,
    skyTop: '#0d1738',
    skyHorizon: '#2b3d68',
    fogColor: '#2b3d68',
    sunColor: '#a9c3ff',
    sunIntensity: 0.62,
    hemiSky: '#48649f',
    hemiGround: '#2c3242',
    hemiIntensity: 1.42,
    windowEmissive: '#ffc873',
    windowEmissiveIntensity: 1.0,
    rotundaGlassEmissive: '#4173a8',
    lampBulbEmissive: '#ffd28a',
    lampBulbIntensity: 2.5,
  },
  {
    hour: 24,
    skyTop: '#0a1230',
    skyHorizon: '#23355c',
    fogColor: '#23355c',
    sunColor: '#a9c3ff',
    sunIntensity: 0.62,
    hemiSky: '#44609c',
    hemiGround: '#2a3040',
    hemiIntensity: 1.42,
    windowEmissive: '#ffc873',
    windowEmissiveIntensity: 0.95,
    rotundaGlassEmissive: '#3c6fa3',
    lampBulbEmissive: '#ffd28a',
    lampBulbIntensity: 2.4,
  },
];

function lerpColorHex(a: string, b: string, t: number): string {
  const c1 = new THREE.Color(a);
  const c2 = new THREE.Color(b);
  c1.lerp(c2, t);
  return `#${c1.getHexString()}`;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function getCurrentISTHour(now: Date = new Date()): { hourFloat: number; label: string } {
  const istString = now.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  });
  const [hStr, mStr] = istString.split(':');
  // 0 is a real hour/minute (never `|| fallback`), and some engines print midnight as "24"
  const h = Number(hStr) % 24;
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return { hourFloat: 16.5, label: '16:30 IST' };
  return {
    hourFloat: h + m / 60,
    label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} IST`,
  };
}

export function parseTimeParam(timeParam?: string | null): { hourFloat: number; label: string } {
  if (!timeParam) return getCurrentISTHour();
  // seconds are optional: the trailer's timelapse moves the hour a few seconds at a time (`teaser/cine.ts`)
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(timeParam.trim());
  if (!match) return getCurrentISTHour();
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  const s = Math.min(59, Math.max(0, Number(match[3] ?? 0)));
  return {
    hourFloat: h + m / 60 + s / 3600,
    label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} IST`,
  };
}

/**
 * 0 by day, 1 at night: how far the evening has got switching the campus's windows on (off again in the same order at dawn). The game
 * drives it from the live clock (App), not the hour the page loaded at, so each room's switch-on finishes instead of blinking forever
 */
export function windowWakeAt(hourFloat: number): number {
  return Math.max(THREE.MathUtils.smoothstep(hourFloat, 17.4, 20.2), 1 - THREE.MathUtils.smoothstep(hourFloat, 5.3, 6.7));
}

/**
 * `cinematic`: the film's look (`?cine=1`, the reel and the teaser), never the game's: a sun that sinks lower at golden hour for long
 * shadows, and low-lying haze. Kept apart so the game's light only changes on purpose
 */
export interface PaletteLook {
  cinematic?: boolean;
}

/** A season's touch on the light: fixed values, or worked out from the hour's own palette (a golden morning that leaves the night alone) */
export type PalettePatch = Partial<WorldPalette> | ((base: WorldPalette, hour: number) => Partial<WorldPalette>);

export function buildWorldPalette(
  timeParam?: string | null,
  patch?: PalettePatch,
  look: PaletteLook = {}
): WorldPalette {
  const { hourFloat, label } = parseTimeParam(timeParam);

  let k0 = TIME_KEYFRAMES[0];
  let k1 = TIME_KEYFRAMES[TIME_KEYFRAMES.length - 1];
  for (let i = 0; i < TIME_KEYFRAMES.length - 1; i++) {
    if (hourFloat >= TIME_KEYFRAMES[i].hour && hourFloat <= TIME_KEYFRAMES[i + 1].hour) {
      k0 = TIME_KEYFRAMES[i];
      k1 = TIME_KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.001, k1.hour - k0.hour);
  const t = Math.min(1, Math.max(0, (hourFloat - k0.hour) / span));

  const isNight = hourFloat < 5.75 || hourFloat >= 19.25;
  const dayFactor = isNight
    ? 0
    : Math.sin(Math.min(1, Math.max(0, (hourFloat - 5.75) / (19.25 - 5.75))) * Math.PI);
  const skyHorizon = lerpColorHex(k0.skyHorizon, k1.skyHorizon, t);

  // Art-directed sun path: it stays on the gate side so the facade is lit all day, climbs to ~62 deg at noon and
  // sinks to ~18 deg by 17:30 for long golden-hour shadows. At night the same light is the moon.
  let sunPosition: [number, number, number];
  if (!isNight) {
    const p = Math.min(1, Math.max(0, (hourFloat - 5.75) / (18.9 - 5.75)));
    // the film's sun keeps the noon height but sinks to about 11 degrees at 17:40 and 8 at 18:00 (the game's is at 18 and 13: low enough to rake, high enough that the shadow square still holds what throws)
    const arc = Math.sin(p * Math.PI);
    const elevation = THREE.MathUtils.degToRad(look.cinematic ? 3 + 59 * Math.pow(arc, 1.6) : 6 + 56 * Math.pow(arc, 1.35));
    const azimuth = THREE.MathUtils.degToRad(62 - 112 * p); // from +X/+Z in the morning to -X/+Z at sunset
    sunPosition = [
      Math.sin(azimuth) * Math.cos(elevation) * 90,
      Math.sin(elevation) * 90,
      Math.cos(azimuth) * Math.cos(elevation) * 90,
    ];
  } else {
    sunPosition = [38, 66, 48];
  }
  const nightFactor = Math.max(
    THREE.MathUtils.smoothstep(hourFloat, 17.9, 19.4),
    1 - THREE.MathUtils.smoothstep(hourFloat, 5.0, 6.4)
  );
  const goldenHour = Math.max(
    THREE.MathUtils.smoothstep(hourFloat, 14.8, 17.6) * (1 - THREE.MathUtils.smoothstep(hourFloat, 18.4, 19.2)),
    THREE.MathUtils.smoothstep(hourFloat, 5.2, 6.2) * (1 - THREE.MathUtils.smoothstep(hourFloat, 6.8, 9.0))
  );

  const base: WorldPalette = {
    ...BASE_MATERIALS,
    skyTop: lerpColorHex(k0.skyTop, k1.skyTop, t),
    skyHorizon,
    fogColor: skyHorizon,
    fogDensity: isNight ? 0.0046 : 0.0034,
    fogNear: isNight ? 72 : 84,
    fogFar: isNight ? 200 : 220,
    dayFactor,
    sunColor: lerpColorHex(k0.sunColor, k1.sunColor, t),
    sunIntensity: lerpNum(k0.sunIntensity, k1.sunIntensity, t),
    sunPosition,
    hemiSky: lerpColorHex(k0.hemiSky, k1.hemiSky, t),
    hemiGround: lerpColorHex(k0.hemiGround, k1.hemiGround, t),
    hemiIntensity: lerpNum(k0.hemiIntensity, k1.hemiIntensity, t),
    windowEmissive: lerpColorHex(k0.windowEmissive, k1.windowEmissive, t),
    windowEmissiveIntensity: lerpNum(k0.windowEmissiveIntensity, k1.windowEmissiveIntensity, t),
    rotundaGlassEmissive: lerpColorHex(k0.rotundaGlassEmissive, k1.rotundaGlassEmissive, t),
    lampBulbEmissive: lerpColorHex(k0.lampBulbEmissive, k1.lampBulbEmissive, t),
    lampBulbIntensity: lerpNum(k0.lampBulbIntensity, k1.lampBulbIntensity, t),
    isNight,
    nightFactor,
    haze: 0.1 + goldenHour * 0.32,
    cloudCover: 0.55,
    windowWake: windowWakeAt(hourFloat),
    afterglow: `#${new THREE.Color('#f2a24e').multiplyScalar(0.45 * THREE.MathUtils.smoothstep(hourFloat, 18.2, 18.9) * (1 - THREE.MathUtils.smoothstep(hourFloat, 19.45, 20.15))).getHexString()}`,
    lowAir: look.cinematic ? (isNight ? 0.3 : 0.55) : 0,
    wet: 0,
    rain: 0,
    timeLabel: label,
  };

  if (!patch) return base;
  return { ...base, ...(typeof patch === 'function' ? patch(base, hourFloat) : patch) };
}
