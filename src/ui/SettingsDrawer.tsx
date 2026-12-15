import React, { useEffect } from 'react';
import { useCopy } from '../core/copy/VibeContext';
import { VibeToggle } from './VibeToggle';

/** Smooth | High, as two pills like the voice switch */
export const GraphicsToggle: React.FC<{ lowSpec: boolean; onToggle: () => void }> = ({ lowSpec, onToggle }) => {
  const t = useCopy().hud;
  return (
    <div role="group" aria-label={t.settings.graphics} data-ui-control="true" className="panel pointer-events-auto flex rounded-full p-[3px]">
      {[true, false].map((smooth) => (
        <button
          key={String(smooth)}
          type="button"
          aria-pressed={lowSpec === smooth}
          onClick={(e) => {
            e.currentTarget.blur(); // or Space would press it again instead of jumping
            if (lowSpec !== smooth) onToggle();
          }}
          className={`min-h-[34px] rounded-full px-3.5 text-[13px] font-semibold transition-colors ${lowSpec === smooth ? 'bg-canary text-[#231d05]' : 'text-steel-dim hover:text-steel'}`}
        >
          {smooth ? t.fastShort : t.fullShort}
        </button>
      ))}
    </div>
  );
};

interface SettingsDrawerProps {
  lowSpec: boolean;
  onToggleLowSpec: () => void;
  onClose: () => void;
}

/** Under the ⚙ in the HUD's top right corner: the voice of the app and the graphics. Escape or a tap anywhere else closes it */
export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({ lowSpec, onToggleLowSpec, onClose }) => {
  const t = useCopy().hud;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div data-ui-control="true" className="pointer-events-auto fixed inset-0 z-40" onClick={onClose}>
      <section role="dialog" aria-label={t.settings.title} onClick={(e) => e.stopPropagation()} className="settings-drawer panel toast-in">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[16px] font-extrabold">⚙ {t.settings.title}</h2>
          <button type="button" onClick={onClose} aria-label={t.settings.close} className="person-close hover:bg-slate-line">
            ✕
          </button>
        </div>
        <div className="settings-row">
          <span>{t.settings.voice}</span>
          <VibeToggle full />
        </div>
        <div className="settings-row">
          <span>{t.settings.graphics}</span>
          <GraphicsToggle lowSpec={lowSpec} onToggle={onToggleLowSpec} />
        </div>
        <p className="text-steel-dim mt-1.5 text-[12px] leading-snug">{lowSpec ? t.fastHint : t.fullHint}</p>
      </section>
    </div>
  );
};
