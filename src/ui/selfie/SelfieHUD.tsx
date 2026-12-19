import React, { useEffect, useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { useStore } from '../../core/activities/store';
import { SELFIE_POSES, selfiePose, selfieReach, setSelfieReach } from '../../core/selfie/selfie';

interface SelfieHUDProps {
  isTouchDevice: boolean;
  onShutter: () => void;
  onExit: () => void;
  /** Make It Rain, offered while Sheru Bhai is in reach of the picture (E, or the gold pill above the poses) */
  onRain?: () => void;
}

/**
 * Selfie Mode's controls, made for one thumb on a phone held sideways: the shutter low on the right, the poses and the reach above it, the way
 * out top left. A drag anywhere else frames the picture (Player.tsx). Keys: Space or Enter shoots, 1-3 pose, X arm or stick, Esc or P leaves,
 * E Make It Rain beside Sheru Bhai.
 * None of this is in the photo: the shutter copies the 3D canvas only
 */
export const SelfieHUD: React.FC<SelfieHUDProps> = ({ isTouchDevice, onShutter, onExit, onRain }) => {
  const copy = useCopy();
  const pose = useStore(selfiePose);
  const reach = useStore(selfieReach);
  const [hint, setHint] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setHint(false), 5500);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (e.ctrlKey || e.metaKey || e.altKey || typing) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        if (!e.repeat) onShutter();
        return;
      }
      if (e.repeat) return;
      if (e.key === 'Escape' || e.code === 'KeyP') onExit();
      else if (e.code === 'KeyE' && onRain) onRain();
      else if (e.code === 'KeyX') setSelfieReach(selfieReach.get() === 'arm' ? 'stick' : 'arm');
      else {
        const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
        if (n >= 0) selfiePose.set(SELFIE_POSES[n]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onShutter, onExit, onRain]);

  return (
    <div className="selfie-hud pointer-events-none fixed inset-0 z-20">
      <button
        type="button"
        data-ui-control="true"
        className="hud-chip selfie-exit pointer-events-auto px-3"
        onClick={(e) => {
          e.currentTarget.blur();
          onExit();
        }}
        aria-label={copy.selfie.exit}
        title={copy.selfie.exit}
      >
        <span aria-hidden="true" className="text-[15px] leading-none">✕</span>
        <span className="font-display font-extrabold uppercase">{copy.selfie.button}</span>
        {!isTouchDevice && <kbd className="key">Esc</kbd>}
      </button>

      {hint && <div className="selfie-hint">{copy.selfie.hint(isTouchDevice)}</div>}

      <div className="selfie-kit" data-ui-control="true">
        <div className="selfie-poses">
          {onRain && (
            <button
              type="button"
              data-ui-control="true"
              className="selfie-pill selfie-pill-rain pointer-events-auto"
              onPointerDown={onRain}
              onClick={(e) => e.currentTarget.blur()}
            >
              {copy.sheru.rainButton}
              {!isTouchDevice && <kbd className="key">E</kbd>}
            </button>
          )}
          {SELFIE_POSES.map((p, i) => (
            <button
              key={p}
              type="button"
              data-ui-control="true"
              aria-pressed={pose === p}
              className="selfie-pill pointer-events-auto"
              onPointerDown={() => selfiePose.set(p)}
              onClick={(e) => e.currentTarget.blur()}
            >
              {copy.selfie.poses[p]}
              {!isTouchDevice && <kbd className="key">{i + 1}</kbd>}
            </button>
          ))}
          <button
            type="button"
            data-ui-control="true"
            aria-pressed={reach === 'stick'}
            className="selfie-pill selfie-pill-reach pointer-events-auto"
            onPointerDown={() => setSelfieReach(reach === 'arm' ? 'stick' : 'arm')}
            onClick={(e) => e.currentTarget.blur()}
            title={copy.selfie.reach[reach]}
          >
            {copy.selfie.reach.stick}
            {!isTouchDevice && <kbd className="key">X</kbd>}
          </button>
        </div>
        <button
          type="button"
          data-ui-control="true"
          className="selfie-shutter pointer-events-auto"
          aria-label={copy.selfie.shutter}
          title={copy.selfie.shutter}
          onClick={(e) => {
            e.currentTarget.blur(); // or Space would press it again
            onShutter();
          }}
        >
          <span aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

/** The white flash: a new `key` plays it again */
export const SelfieFlash: React.FC = () => <div className="selfie-flash pointer-events-none fixed inset-0 z-30" aria-hidden="true" />;
