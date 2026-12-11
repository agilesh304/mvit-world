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
    skyTop: '#141f3d',
    skyHorizon: '#24355c',
    fogColor: '#1e2c4f',
    sunColor: '#a8c4ff',
    sunIntensity: 0.55,
    hemiSky: '#3b558a',
    hemiGround: '#263040',
    hemiIntensity: 0.95,
    windowEmissive: '#ffcb74',
    windowEmissiveIntensity: 0.85,
    rotundaGlassEmissive: '#3c6fa3',
    lampBulbEmissive: '#ffd588',
    lampBulbIntensity: 2.3,
  },
  {
    hour: 5.5,
    skyTop: '#263966',
    skyHorizon: '#de9273',
    fogColor: '#cf8e78',
    sunColor: '#ffb982',
    sunIntensity: 1.05,
    hemiSky: '#8796c4',
    hemiGround: '#594b45',
    hemiIntensity: 0.82,
    windowEmissive: '#ffcb74',
    windowEmissiveIntensity: 0.35,
    rotundaGlassEmissive: '#355473',
    lampBulbEmissive: '#ffd588',
    lampBulbIntensity: 1.0,
  },
  {
    hour: 7.5,
    skyTop: '#5ca3db',
    skyHorizon: '#f5e4c8',
    fogColor: '#e8dfd0',
    sunColor: '#fff2d6',
    sunIntensity: 1.95,
    hemiSky: '#c4e2ff',
    hemiGround: '#9c907c',
    hemiIntensity: 0.92,
    windowEmissive: '#000000',
    windowEmissiveIntensity: 0,
    rotundaGlassEmissive: '#1e3d57',
    lampBulbEmissive: '#fff4de',
    lampBulbIntensity: 0.05,
  },
  {
    hour: 12.5,
    skyTop: '#4c96d6',
    skyHorizon: '#dfeef8',
    fogColor: '#d9e8f2',
    sunColor: '#fffaf0',
    sunIntensity: 2.15,
    hemiSky: '#d4ebff',
    hemiGround: '#a89b84',
    hemiIntensity: 0.96,
    windowEmissive: '#000000',
    windowEmissiveIntensity: 0,
    rotundaGlassEmissive: '#1c3e59',
    lampBulbEmissive: '#ffffff',
    lampBulbIntensity: 0,
  },
  {
    hour: 15.5,
    skyTop: '#5497cf',
    skyHorizon: '#f2dec2',
    fogColor: '#e8dcc9',
    sunColor: '#fff3de',
    sunIntensity: 2.35,
    hemiSky: '#b9d5f2',
    hemiGround: '#7b7263',
    hemiIntensity: 0.55,
    windowEmissive: '#000000',
    windowEmissiveIntensity: 0,
    rotundaGlassEmissive: '#224563',
    lampBulbEmissive: '#fff2d6',
    lampBulbIntensity: 0.05,
  },
  {
    hour: 16.5,
    skyTop: '#5a94cc',
    skyHorizon: '#f7d5ad',
    fogColor: '#edd5b8',
    sunColor: '#ffd99e',
    sunIntensity: 2.05,
    hemiSky: '#ffe0bd',
    hemiGround: '#8f7a62',
    hemiIntensity: 0.72,
    windowEmissive: '#000000',
    windowEmissiveIntensity: 0,
    rotundaGlassEmissive: '#2a4d6b',
    lampBulbEmissive: '#ffe0a8',
    lampBulbIntensity: 0.15,
  },
  {
    hour: 18.0,
    skyTop: '#456ba3',
    skyHorizon: '#f0b184',
    fogColor: '#dfb08e',
    sunColor: '#ffb578',
    sunIntensity: 1.5,
    hemiSky: '#b5a8c9',
    hemiGround: '#6a5b52',
    hemiIntensity: 0.72,
    windowEmissive: '#000000',
    windowEmissiveIntensity: 0,
    rotundaGlassEmissive: '#33587a',
    lampBulbEmissive: '#ffd588',
    lampBulbIntensity: 0.8,
  },
  {
    hour: 18.5,
    skyTop: '#31447a',
    skyHorizon: '#e89066',
    fogColor: '#cc826c',
    sunColor: '#ff9b5e',
    sunIntensity: 1.15,
    hemiSky: '#8c7eb0',
    hemiGround: '#4a3e3c',
    hemiIntensity: 0.82,
    windowEmissive: '#ffcb74',
    windowEmissiveIntensity: 0.58,
    rotundaGlassEmissive: '#3e6d9e',
    lampBulbEmissive: '#ffd588',
    lampBulbIntensity: 1.5,
  },
  {
    hour: 20.5,
    skyTop: '#162345',
    skyHorizon: '#283b66',
    fogColor: '#1f2e52',
    sunColor: '#a8c4ff',
    sunIntensity: 0.55,
    hemiSky: '#3b558a',
    hemiGround: '#263040',
    hemiIntensity: 0.95,
    windowEmissive: '#ffcb74',
    windowEmissiveIntensity: 0.88,
    rotundaGlassEmissive: '#4173a8',
    lampBulbEmissive: '#ffd588',
    lampBulbIntensity: 2.4,
  },
  {
    hour: 24,
    skyTop: '#141f3d',
    skyHorizon: '#24355c',
    fogColor: '#1e2c4f',
    sunColor: '#a8c4ff',
    sunIntensity: 0.55,
    hemiSky: '#3b558a',
    hemiGround: '#263040',
    hemiIntensity: 0.95,
    windowEmissive: '#ffcb74',
    windowEmissiveIntensity: 0.85,
    rotundaGlassEmissive: '#3c6fa3',
    lampBulbEmissive: '#ffd588',
    lampBulbIntensity: 2.3,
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
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeParam.trim());
  if (!match) return getCurrentISTHour();
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return {
    hourFloat: h + m / 60,
    label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} IST`,
  };
}

export function buildWorldPalette(
  timeParam?: string | null,
  patch?: Partial<WorldPalette>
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

  let sunPosition: [number, number, number];
  if (!isNight) {
    const dayProgress = (hourFloat - 5.75) / (19.25 - 5.75);
    const angle = dayProgress * Math.PI;
    // Crisp ~38-deg afternoon diagonal sun ([28, 36, 22] around 15:30 IST)
    const x = Math.cos(angle) * 42 + 34;
    const y = Math.max(24, Math.sin(angle) * 48);
    const z = 22;
    sunPosition = [x, y, z];
  } else {
    sunPosition = [24, 54, 30];
  }

  const base: WorldPalette = {
    ...BASE_MATERIALS,
    skyTop: lerpColorHex(k0.skyTop, k1.skyTop, t),
    skyHorizon,
    fogColor: skyHorizon,
    fogDensity: isNight ? 0.0058 : 0.0038,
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
    timeLabel: label,
  };

  return patch ? { ...base, ...patch } : base;
}
