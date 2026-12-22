import React, { useEffect, useRef, useState } from 'react';
import { useCopy } from '../core/copy/VibeContext';
import { BAR_EMOTES, type EmoteKind } from '../core/presence/emotes';
import { emoteRest } from '../core/presence/flair';

/** After a phrase, the bar rests this long before the next (the bubble stays up longer: crowd.ts SAY_SECONDS) */
export const SAY_COOLDOWN = 2.5;
/** An open bar nobody uses closes by itself after this long, seconds */
const IDLE_CLOSE = 20;

interface SayBarProps {
  isTouchDevice: boolean;
  /** on their own two feet: the reactions are poses of the whole body, so on a cycle or a back seat only the phrases are offered */
  onFoot: boolean;
  /** performance.now() until which the last phrase still rests (SAY_COOLDOWN) */
  coolUntil: number;
  /** say phrase `i` (person.phrases); false if it did not go (too soon) */
  onPick: (i: number) => boolean;
  /** play a reaction; false if it did not go (too soon: presence/emotes.ts EMOTE_GUARD) */
  onEmote: (kind: EmoteKind) => boolean;
  onClose: () => void;
}

/**
 * The quick reactions (presence/emotes.ts): Point, Wave, Laugh, Hype, PT Sir! and 1v1?, one tap each, nothing typed. On a phone it is a small
 * pad over Jump, under the right thumb, so the middle of the screen stays free to see it played; on a desktop a row along the bottom. It stays
 * open between taps, and folds away by its chip, ✕, or by itself. 💬 turns it over to the six ready-made campus phrases (`person.phrases`,
 * a bubble over the player's head). Keys: 1 to 6 pick, 0 turns it over, Escape closes
 */
export const SayBar: React.FC<SayBarProps> = ({ isTouchDevice, onFoot, coolUntil, onPick, onEmote, onClose }) => {
  const t = useCopy().person;
  const [saying, setSaying] = useState(!onFoot);
  const phrases = saying || !onFoot;
  const [cooling, setCooling] = useState(false);
  const cool = useRef(0);
  const closing = useRef(0);
  const idle = useRef(0);
  /** the pads dim while the last one rests */
  const rest = (ms: number) => {
    window.clearTimeout(cool.current);
    setCooling(ms > 0);
    if (ms > 0) cool.current = window.setTimeout(() => setCooling(false), ms);
  };
  const awake = () => {
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(onClose, IDLE_CLOSE * 1000);
  };
  const awakeRef = useRef(awake);
  awakeRef.current = awake;
  useEffect(() => {
    rest(phrases ? coolUntil - performance.now() : emoteRest() * 1000);
  }, [phrases, coolUntil]);
  useEffect(() => {
    awakeRef.current();
    return () => {
      window.clearTimeout(idle.current);
      window.clearTimeout(cool.current);
      window.clearTimeout(closing.current);
    };
  }, []);
  const pick = (i: number) => {
    awake();
    if (cooling) return;
    if (phrases) {
      if (!onPick(i)) return;
      setCooling(true);
      closing.current = window.setTimeout(onClose, 450);
      return;
    }
    const kind = BAR_EMOTES[i];
    if (kind && onEmote(kind)) rest(emoteRest() * 1000);
  };
  const turnOver = () => {
    awake();
    if (onFoot) setSaying((v) => !v);
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;
  const turnRef = useRef(turnOver);
  turnRef.current = turnOver;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing) return;
      const n = /^Digit([0-6])$/.exec(e.code);
      if (n) {
        e.preventDefault();
        if (n[1] === '0') turnRef.current();
        else pickRef.current(Number(n[1]) - 1);
      } else if (e.code === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  /** blur, or Space would press it again instead of jumping */
  const press = (f: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    f();
  };
  return (
    <section data-ui-control="true" aria-label={phrases ? t.sayHint : t.reactHint} className={`say-bar pointer-events-auto${phrases ? ' is-phrases' : ' is-emotes'}${isTouchDevice ? ' is-touch' : ''}${cooling ? ' is-cooling' : ''}`}>
      {phrases
        ? t.phrases.map((line, i) => (
            <button key={i} type="button" className="say-pill" onClick={press(() => pick(i))}>
              {!isTouchDevice && <kbd className="say-pill-key">{i + 1}</kbd>}
              {line}
            </button>
          ))
        : BAR_EMOTES.map((kind, i) => (
            <button key={kind} type="button" className={`emote-pad${kind === 'point' ? ' is-point' : ''}`} aria-label={t.emotes[kind].label} onClick={press(() => pick(i))}>
              <span className="emote-pad-icon" aria-hidden="true">{t.emotes[kind].icon}</span>
              <span className="emote-pad-label">
                {!isTouchDevice && <kbd className="say-pill-key">{i + 1}</kbd>}
                {t.emotes[kind].label}
              </span>
            </button>
          ))}
      <span className="say-bar-side">
        <button type="button" className="say-bar-tab" onClick={press(onClose)} aria-label={t.reactClose} title={t.reactClose}>
          ✕
        </button>
        {onFoot && (
          <button type="button" className="say-bar-tab" onClick={press(turnOver)} aria-label={phrases ? t.reactHint : t.sayHint} title={phrases ? t.reactHint : t.sayHint}>
            {phrases ? '👉' : '💬'}
          </button>
        )}
      </span>
    </section>
  );
};
