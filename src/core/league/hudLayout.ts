import { useEffect, useState, type CSSProperties } from 'react';
import { createStore, useStore } from '../activities/store';

/**
 * Ground League's Custom HUD (the phone kit only; the open-world HUD never reads this). Every control keeps its place from `index.css` and
 * takes a nudge on top: an offset as a share of the screen (so a layout fits any phone of the same shape), a size and an opacity. The live
 * HUD and the editor both draw through `hudStyle`, with CSS `translate` and `scale`, which stack on the classes' own `transform`.
 * Phones held sideways and upright keep separate layouts, in localStorage.
 */
export type HudControlId = 'stick' | 'splash' | 'jump' | 'duck' | 'desk' | 'zoom' | 'dash' | 'gear' | 'map';
export const HUD_CONTROLS: readonly HudControlId[] = ['stick', 'splash', 'jump', 'duck', 'desk', 'zoom', 'dash', 'gear', 'map'];
export type HudOrientation = 'landscape' | 'portrait';

export interface HudTweak {
  /** offset from the default place, as a share of the screen's width and height */
  x: number;
  y: number;
  /** 0.7 .. 1.4 */
  size: number;
  /** 0.4 .. 1 */
  alpha: number;
}
export type HudLayout = Record<HudControlId, HudTweak>;
export type HudLayouts = Record<HudOrientation, HudLayout>;

export const HUD_LIMITS = { size: [0.7, 1.4], alpha: [0.4, 1] } as const;
const STORAGE_KEY = 'mvit_league_hud_v1';
const SAME: HudTweak = { x: 0, y: 0, size: 1, alpha: 1 };

const layoutOf = (over: Partial<Record<HudControlId, Partial<HudTweak>>> = {}): HudLayout =>
  Object.fromEntries(HUD_CONTROLS.map((id) => [id, { ...SAME, ...over[id] }])) as HudLayout;

/**
 * Two starting points. **2-Thumb**: everything where index.css puts it. **3-Finger Claw**: the left index finger takes Jump and Duck at the
 * top of the right side while the right thumb stays on Splash, which comes up and in a little; Zoom moves beside it
 */
export const HUD_PRESETS: Record<'thumbs' | 'claw', HudLayouts> = {
  thumbs: { landscape: layoutOf(), portrait: layoutOf() },
  claw: {
    landscape: layoutOf({
      jump: { x: -0.2, y: -0.33, size: 1.1 },
      duck: { x: -0.34, y: -0.2, size: 1.05 },
      splash: { x: -0.03, y: -0.05, size: 1.1 },
      zoom: { x: 0.1, y: 0.14 },
      desk: { x: -0.06, y: 0.08 },
      dash: { x: -0.01, y: 0.03 },
    }),
    portrait: layoutOf({
      jump: { x: -0.32, y: -0.17, size: 1.05 },
      duck: { x: -0.5, y: -0.1 },
      splash: { x: -0.04, y: -0.03, size: 1.08 },
      zoom: { x: 0.14, y: 0.06 },
    }),
  },
};

const clamp = (v: number, lo: number, hi: number, fallback: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);
function clean(t: Partial<HudTweak> | undefined): HudTweak {
  return {
    x: clamp(Number(t?.x), -0.95, 0.95, 0),
    y: clamp(Number(t?.y), -0.95, 0.95, 0),
    size: clamp(Number(t?.size), HUD_LIMITS.size[0], HUD_LIMITS.size[1], 1),
    alpha: clamp(Number(t?.alpha), HUD_LIMITS.alpha[0], HUD_LIMITS.alpha[1], 1),
  };
}

function load(): HudLayouts {
  const fresh = { landscape: layoutOf(), portrait: layoutOf() };
  if (typeof window === 'undefined') return fresh;
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Record<HudOrientation, Partial<Record<HudControlId, Partial<HudTweak>>>>> | null;
    if (!raw) return fresh;
    const read = (o: HudOrientation) => Object.fromEntries(HUD_CONTROLS.map((id) => [id, clean(raw[o]?.[id])])) as HudLayout;
    return { landscape: read('landscape'), portrait: read('portrait') };
  } catch {
    return fresh;
  }
}

export const hudLayouts = createStore<HudLayouts>(load());

function save(all: HudLayouts): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // private mode or a full store: the layout lasts for this visit
  }
}

/** Change one control of one orientation's layout, and keep it */
export function tweakHud(o: HudOrientation, id: HudControlId, change: Partial<HudTweak>): void {
  const all = hudLayouts.get();
  const next = { ...all, [o]: { ...all[o], [id]: clean({ ...all[o][id], ...change }) } };
  hudLayouts.set(next);
  save(next);
}

/** Put a whole orientation's layout in place: a preset, or back to the default */
export function setHudLayout(o: HudOrientation, layout: HudLayout): void {
  const next = { ...hudLayouts.get(), [o]: Object.fromEntries(HUD_CONTROLS.map((id) => [id, clean(layout[id])])) as HudLayout };
  hudLayouts.set(next);
  save(next);
}

/** The phone's way up, as the HUD lays itself out (the same media query as index.css) */
export function useHudOrientation(): HudOrientation {
  const query = '(orientation: portrait)';
  const [o, setO] = useState<HudOrientation>(() => (typeof window !== 'undefined' && window.matchMedia?.(query).matches ? 'portrait' : 'landscape'));
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setO(mq.matches ? 'portrait' : 'landscape');
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return o;
}

/** A control's nudge as inline style: CSS `translate` and `scale` (they stack on the class's own transform) and its opacity */
export function hudStyle(t: HudTweak): CSSProperties {
  if (t.x === 0 && t.y === 0 && t.size === 1 && t.alpha === 1) return {};
  return { translate: `${(t.x * 100).toFixed(2)}vw ${(t.y * 100).toFixed(2)}vh`, scale: String(t.size), opacity: t.alpha };
}

/** This orientation's layout, live */
export function useHudLayout(): { orientation: HudOrientation; layout: HudLayout } {
  const orientation = useHudOrientation();
  const all = useStore(hudLayouts);
  return { orientation, layout: all[orientation] };
}

/** The editor is open: the live kit steps aside for the editor's own copy of it */
export const hudEditing = createStore(false);
