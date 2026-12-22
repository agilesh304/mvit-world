import React, { useEffect, useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { useStore } from '../../core/activities/store';
import { SELFIE_POSES, selfiePose, selfieReach, setSelfieReach } from '../../core/selfie/selfie';
import { cardFormat, cardRig, chooseCardFormat, chooseSnapMode, snapMode, type SnapMode } from '../../core/selfie/postcard';

interface SelfieHUDProps {
  isTouchDevice: boolean;
  onShutter: () => void;
  onExit: () => void;
  /** Make It Rain, offered while Sheru Bhai is in reach of the picture (E, or the gold pill above the poses) */
  onRain?: () => void;
}

const MODES: readonly SnapMode[] = ['card', 'selfie'];

/**
 * The camera's controls, made for one thumb on a phone held sideways: the shutter low on the right, the poses and the picture's shape (a
 * selfie: arm or stick) above it, the way out top left with Postcard or Selfie beside it. A postcard shows its own frame in the middle of the
 * screen, the rest dimmed. A drag anywhere frames the picture (Player.tsx). Keys: Space or Enter shoots, 1-3 pose, X the shape or the stick,
 * C postcard or selfie, Esc or P leaves, E Make It Rain beside Sheru Bhai.
 * None of this is in the photo: the shutter copies the 3D canvas only
 */
export const SelfieHUD: React.FC<SelfieHUDProps> = ({ isTouchDevice, onShutter, onExit, onRain }) => {
  const copy = useCopy();
  const pose = useStore(selfiePose);
  const reach = useStore(selfieReach);
  const mode = useStore(snapMode);
  const format = useStore(cardFormat);
  const card = mode === 'card';
  // a standoff's postcard (presence/emotes.ts): everybody in it keeps their pose, and it is no selfie: only the frame, the shape, the shutter
  const group = card && cardRig.group !== null;
  const [hint, setHint] = useState(true);
  useEffect(() => {
    setHint(true);
    const id = window.setTimeout(() => setHint(false), 5500);
    return () => window.clearTimeout(id);
  }, [mode]);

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
      else if (cardRig.group && e.code !== 'KeyX') return;
      else if (e.code === 'KeyE' && onRain) onRain();
      else if (e.code === 'KeyC') chooseSnapMode(snapMode.get() === 'card' ? 'selfie' : 'card');
      else if (e.code === 'KeyX' && snapMode.get() === 'card') chooseCardFormat(cardFormat.get() === 'story' ? 'wide' : 'story');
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
      {card && <div className={`card-guide is-${format}`} aria-hidden="true" />}
      <div className="selfie-top">
        <button
          type="button"
          data-ui-control="true"
          className="hud-chip selfie-exit pointer-events-auto"
          onClick={(e) => {
            e.currentTarget.blur();
            onExit();
          }}
          aria-label={copy.postcard.exit}
          title={copy.postcard.exit}
        >
          <span aria-hidden="true" className="text-[15px] leading-none">✕</span>
          {!isTouchDevice && <kbd className="key">Esc</kbd>}
        </button>
        {!group && <div className="selfie-modes pointer-events-auto" role="radiogroup" aria-label={copy.postcard.camera} data-ui-control="true">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              data-ui-control="true"
              aria-checked={mode === m}
              onClick={(e) => {
                e.currentTarget.blur();
                chooseSnapMode(m);
              }}
            >
              {m === 'card' ? copy.postcard.button : copy.selfie.button}
            </button>
          ))}
        </div>}
      </div>

      {hint && !group && <div key={mode} className="selfie-hint">{(card ? copy.postcard : copy.selfie).hint(isTouchDevice)}</div>}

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
          {!group && SELFIE_POSES.map((p, i) => (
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
          {card ? (
          <button
            type="button"
            data-ui-control="true"
            className="selfie-pill selfie-pill-reach pointer-events-auto"
            onPointerDown={() => chooseCardFormat(format === 'story' ? 'wide' : 'story')}
            onClick={(e) => e.currentTarget.blur()}
            aria-label={`${copy.postcard.shapeLabel}: ${copy.postcard.shapes[format]}`}
          >
            <span className={`card-shape is-${format}`} aria-hidden="true" />
            {copy.postcard.shapes[format]}
            {!isTouchDevice && <kbd className="key">X</kbd>}
          </button>
          ) : (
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
          )}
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
