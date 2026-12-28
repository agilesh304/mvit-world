export interface QualitySettings {
  lowSpec: boolean;
  dpr: [number, number];
  shadows: boolean;
  /** Bump-mapped surfaces and the 512px texture array; off = 256px, no bump */
  highDetail: boolean;
  shadowMapSize: 2048 | 1024;
  treeDensity: number;
  isTouchDevice: boolean;
  isMobile: boolean;
  ultraPost: boolean;
  /** the third choice: High finished in core/scene/cinemaPass.ts */
  cinema: boolean;
}

export type Graphics = 'smooth' | 'high' | 'cinema';

const LOW_SPEC_STORAGE_KEY = 'mvit_lowspec_v2';
const CINEMA_STORAGE_KEY = 'mvit_cinema_v1';

export function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches
  );
}

/** A phone or a tablet, also an iPad that calls itself a Mac; a laptop with a touch screen still points with a mouse, and is not one */
export function isHandheld(): boolean {
  if (typeof window === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.matchMedia?.('(pointer: coarse)').matches === true;
}

export function detectAutoLowSpec(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const urlOverride = params.get('lowspec');
  if (urlOverride === '1' || urlOverride === 'true') return true;
  if (urlOverride === '0' || urlOverride === 'false') return false;

  const saved = window.localStorage.getItem(LOW_SPEC_STORAGE_KEY);
  if (saved === 'true') return true;
  if (saved === 'false') return false;

  // Phones and tablets start on Smooth
  return isHandheld();
}

export function persistLowSpecPreference(lowSpec: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LOW_SPEC_STORAGE_KEY, String(lowSpec));
}

/** Cinema is a computer's: a phone is never offered it, whatever its store says. `?cinema=1` for the pictures */
export function detectCinema(): boolean {
  if (typeof window === 'undefined' || isHandheld()) return false;
  const asked = new URLSearchParams(window.location.search).get('cinema');
  if (asked) return asked === '1';
  try {
    return window.localStorage.getItem(CINEMA_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function persistGraphics(g: Graphics): void {
  persistLowSpecPreference(g === 'smooth');
  if (typeof window !== 'undefined') window.localStorage.setItem(CINEMA_STORAGE_KEY, String(g === 'cinema'));
}

export function getQualitySettings(lowSpec: boolean, cinema = false): QualitySettings {
  const isTouch = detectTouchDevice();
  const isMobile =
    typeof window !== 'undefined' &&
    (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
      isTouch);
  const isUltra =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('ultra') === '1';
  if (lowSpec) {
    return {
      lowSpec: true,
      dpr: [1, 1.0],
      shadows: true,
      highDetail: false,
      shadowMapSize: 1024,
      treeDensity: 0.65,
      isTouchDevice: isTouch,
      isMobile,
      ultraPost: false,
      cinema: false,
    };
  }
  return {
    lowSpec: false,
    dpr: [1, 1.15],
    shadows: true,
    highDetail: true,
    shadowMapSize: isMobile ? 1024 : 2048,
    treeDensity: isTouch ? 0.78 : 1,
    isTouchDevice: isTouch,
    isMobile,
    ultraPost: isUltra && !isMobile && !cinema,
    cinema,
  };
}
