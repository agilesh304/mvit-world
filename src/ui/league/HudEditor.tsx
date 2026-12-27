import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { thumbStick } from '../../core/controller/sprintStick';
import { GEAR_ORDER } from '../../core/league/leagueRules';
import {
  HUD_CONTROLS,
  HUD_LIMITS,
  HUD_PRESETS,
  hudEditing,
  hudLayouts,
  hudStyle,
  setHudLayout,
  tweakHud,
  useHudOrientation,
  type HudControlId,
} from '../../core/league/hudLayout';
import { ArenaMap } from './LeagueHUD';

/**
 * The Custom HUD editor, over the live arena (from the Squad Lobby or the match menu). It draws its own copy of the phone kit with the very
 * classes the match uses, so what you arrange is what you get: drag any piece, tap one to tune its size and opacity, pick a preset or reset.
 * Each way up keeps its own layout (hudLayout.ts saves it at once)
 */
export const HudEditor: React.FC = () => {
  const copy = useCopy();
  const t = copy.league.hudEdit;
  const m = copy.league.match;
  const orientation = useHudOrientation();
  const all = useStore(hudLayouts);
  const layout = all[orientation];
  const [picked, setPicked] = useState<HudControlId | null>(null);
  const drag = useRef<{ id: HudControlId; pointer: number; x: number; y: number; from: { x: number; y: number } } | null>(null);

  useEffect(() => {
    thumbStick.release();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hudEditing.set(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** A piece of the kit: picks itself on touch and follows the finger, as a share of the screen */
  const handle = (id: HudControlId, cls: string, fadeOuter = true) => ({
    'data-ui-control': 'true',
    'data-hud-edit': id,
    style: { ...hudStyle(layout[id]), opacity: fadeOuter ? layout[id].alpha : undefined, touchAction: 'none' } as React.CSSProperties,
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.stopPropagation();
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setPicked(id);
      drag.current = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, from: { x: layout[id].x, y: layout[id].y } };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || d.pointer !== e.pointerId) return;
      tweakHud(orientation, d.id, { x: d.from.x + (e.clientX - d.x) / window.innerWidth, y: d.from.y + (e.clientY - d.y) / window.innerHeight });
    },
    onPointerUp: () => (drag.current = null),
    onPointerCancel: () => (drag.current = null),
    className: `${cls} pointer-events-auto hud-edit-piece ${picked === id ? 'hud-edit-on' : ''}`,
  });
  const tweak = picked ? layout[picked] : null;

  return (
    <div className="hud-edit fixed inset-0 z-[70]" role="dialog" aria-label={t.title}>
      {/* the kit, as the match lays it out */}
      <div className="pointer-events-none absolute inset-0">
        <div {...handle('stick', 'fixed league-stick-rest', false)}>
          <div className="relative flex h-[124px] w-[124px] items-center justify-center rounded-full" style={{ opacity: layout.stick.alpha }}>
            <div className="touch-ring flex h-[94px] w-[94px] items-center justify-center rounded-full">
              <div className="bg-steel h-[44px] w-[44px] rounded-full shadow-md" />
            </div>
          </div>
        </div>
        <div {...handle('gear', 'league-gearbar')}>
          {GEAR_ORDER.map((g) => (
            <div key={g} className={`league-gear ${g === 'paper' ? 'league-gear-on' : ''}`}>
              <span className="text-[11px] leading-none font-bold">{m.gearShort[g]}</span>
            </div>
          ))}
        </div>
        <div className="league-arc">
          <div {...handle('splash', 'league-fire grid place-items-center')}>
            {m.splash}
          </div>
          {(['zoom', 'desk', 'duck', 'jump', 'dash'] as const).map((id) => (
            <div key={id} {...handle(id, `league-round league-arc-${id}`)}>
              <span className="text-[12px] font-bold">{id === 'zoom' ? m.zoom : id === 'desk' ? m.deskShort : id === 'duck' ? m.crouch : id === 'dash' ? m.dash : m.jump}</span>
            </div>
          ))}
        </div>
        <div {...handle('map', 'hud-edit-map panel p-1.5')}>
          <ArenaMap u={0} v={0} headingDeg={0} label={t.controls.map} />
        </div>
      </div>

      {/* the tools: middle of the screen, out of the kit's way */}
      <div className="hud-edit-tools panel pointer-events-auto" data-ui-control="true" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-display text-[17px] leading-tight font-extrabold">{t.title}</div>
            <div className="text-steel-dim truncate text-[11px]">{t.orientation[orientation]} · {picked ? t.controls[picked] : t.pick}</div>
          </div>
          <button type="button" onClick={() => hudEditing.set(false)} className="action-button shrink-0 px-4 text-[13px]">
            {t.done}
          </button>
        </div>
        {tweak && picked ? (
          <div className="mt-2 grid gap-1.5">
            <label className="hud-edit-slider">
              <span>{t.size}</span>
              <input type="range" min={HUD_LIMITS.size[0] * 100} max={HUD_LIMITS.size[1] * 100} step={5} value={Math.round(tweak.size * 100)} onChange={(e) => tweakHud(orientation, picked, { size: Number(e.target.value) / 100 })} />
              <b>{Math.round(tweak.size * 100)}%</b>
            </label>
            <label className="hud-edit-slider">
              <span>{t.opacity}</span>
              <input type="range" min={HUD_LIMITS.alpha[0] * 100} max={HUD_LIMITS.alpha[1] * 100} step={5} value={Math.round(tweak.alpha * 100)} onChange={(e) => tweakHud(orientation, picked, { alpha: Number(e.target.value) / 100 })} />
              <b>{Math.round(tweak.alpha * 100)}%</b>
            </label>
          </div>
        ) : (
          <p className="text-steel-dim mt-1.5 text-[12px] leading-snug">{t.hint}</p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(['thumbs', 'claw'] as const).map((p) => (
            <button key={p} type="button" onClick={() => setHudLayout(orientation, HUD_PRESETS[p][orientation])} className="hud-edit-chip">
              {t.presets[p]}
            </button>
          ))}
          <button type="button" onClick={() => (picked ? tweakHud(orientation, picked, { x: 0, y: 0, size: 1, alpha: 1 }) : setHudLayout(orientation, HUD_PRESETS.thumbs[orientation]))} className="hud-edit-chip hud-edit-reset">
            {t.reset}
            {picked ? ` · ${t.controls[picked]}` : ''}
          </button>
        </div>
      </div>
    </div>
  );
};

/** Every control the editor knows, for verify and the shots */
export const HUD_EDITOR_CONTROLS = HUD_CONTROLS;
