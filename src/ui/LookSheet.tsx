import React, { useEffect, useState } from 'react';
import { useStore } from '../core/activities/store';
import { sfx } from '../core/audio/sfx';
import { keepLook, playerLookNow } from '../core/characters/heroLook';
import { heroEnabled } from '../core/characters/heroRig';
import type { AvatarStyle } from '../core/characters/avatarMesh';
import { thumbStick } from '../core/controller/sprintStick';
import { useCopy } from '../core/copy/VibeContext';
import { BAGS, CUTS, HAIRS, OG, PRESETS, PRESET_IDS, SHIRTS, TRIM, TROUSERS, WEAVES, isOg, presetOf, surpriseLook, type HeroLook, type LookPart, type Weave } from '../core/data/look';
import type { PlayerProgress } from '../core/data/types';
import { wearing, type WearId } from '../core/data/wardrobe';
import { ScrollArea } from './ScrollArea';
import { Wardrobe } from './Wardrobe';

const TABS = ['sets', 'shirt', 'trousers', 'hair', 'extras'] as const;
type Tab = (typeof TABS)[number];

/** A pattern as a small picture of itself */
const weaveArt = (w: Weave, a: string, b: string): React.CSSProperties =>
  ({
    plain: { background: a },
    hoops: { background: `repeating-linear-gradient(${a} 0 5px, ${b} 5px 10px)` },
    pin: { background: `repeating-linear-gradient(90deg, ${a} 0 6px, ${b} 6px 8px)` },
    checks: { background: `repeating-linear-gradient(${b}80 0 6px, transparent 6px 12px), repeating-linear-gradient(90deg, ${b}80 0 6px, transparent 6px 12px), ${a}` },
    band: { background: `linear-gradient(${a} 32%, ${b} 32% 62%, ${a} 62%)` },
    split: { background: `linear-gradient(90deg, ${a} 50%, ${b} 50%)` },
    jersey: { background: `linear-gradient(90deg, ${b} 22%, ${a} 22% 78%, ${b} 78%)` },
  })[w];

/** One row of colours: a radio group, the first of it always the original */
const Swatches: React.FC<{ label: string; colours: readonly string[]; names: readonly string[]; at: number; onPick: (i: number) => void }> = ({ label, colours, names, at, onPick }) => (
  <div className="look-group">
    <h3>{label}</h3>
    <div className="look-swatches" role="radiogroup" aria-label={label}>
      {colours.map((c, i) => (
        <button key={i} type="button" role="radio" aria-checked={i === at} aria-label={names[i]} title={names[i]} data-ui-control="true" className={`look-swatch ${i === at ? 'is-on' : ''}`} style={{ '--c': c } as React.CSSProperties} onClick={() => onPick(i)} />
      ))}
    </div>
  </div>
);

interface LookSheetProps {
  /** the body picked on the profile card: patterns, haircuts and the wardrobe are the hero's */
  style: AvatarStyle;
  progress: PlayerProgress;
  onBuy: (id: WearId) => void;
  onToggle: (id: WearId) => void;
  onClose: () => void;
  isTouchDevice: boolean;
}

/**
 * The look editor: the player stands on campus in front of the lens (scenic/LookStudio.tsx) and wears each choice at once; the sheet has the side of
 * a wide screen, the lower half of an upright phone. Every choice is kept as it is made, and Original puts the character back as it was
 */
export const LookSheet: React.FC<LookSheetProps> = ({ style, progress, onBuy, onToggle, onClose, isTouchDevice }) => {
  const all = useCopy();
  const copy = all.look;
  const look = useStore(playerLookNow);
  const [tab, setTab] = useState<Tab>('sets');
  const hero = style === 'boy' && heroEnabled();
  useEffect(() => {
    thumbStick.release();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const put = (next: HeroLook) => {
    sfx.unlock();
    sfx.tagged();
    keepLook(next);
  };
  const pick = (part: LookPart) => (i: number) => put({ ...look, [part]: i });
  const preset = presetOf(look);
  const second = look.trim ? SHIRTS[look.trim] : TRIM;
  const heroOnly = !hero && <p className="look-note">{copy.heroOnly(all.arrival.styles.boy)}</p>;

  return (
    <section className="look-sheet pointer-events-auto" data-ui-control="true" role="dialog" aria-label={copy.title}>
      <header className="look-head">
        <div>
          <h2>{copy.title}</h2>
          <p>{isTouchDevice ? copy.dragTouch : copy.dragMouse}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={copy.done} data-ui-control="true" className="person-close hover:bg-slate-line">
          ✕
        </button>
      </header>
      <div className="look-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} data-ui-control="true" className={`look-tab ${tab === t ? 'is-on' : ''}`} onClick={() => setTab(t)}>
            {copy.tabs[t]}
          </button>
        ))}
      </div>
      <div className="look-body">
        <ScrollArea className="look-scroll" key={tab}>
          {tab === 'sets' && (
            <div className="look-sets" role="radiogroup" aria-label={copy.tabs.sets}>
              {PRESET_IDS.map((id) => {
                const p: HeroLook = PRESETS[id];
                return (
                  <button key={id} type="button" role="radio" aria-checked={preset === id} data-ui-control="true" className={`look-set ${preset === id ? 'is-on' : ''}`} onClick={() => put(p)}>
                    <span className="look-set-art" aria-hidden="true">
                      <i style={{ background: HAIRS[p.hair] }} />
                      <i style={weaveArt(WEAVES[p.weave], SHIRTS[p.shirt], p.trim ? SHIRTS[p.trim] : TRIM)} />
                      <i style={{ background: TROUSERS[p.trousers] }} />
                    </span>
                    {copy.presets[id]}
                  </button>
                );
              })}
            </div>
          )}
          {tab === 'shirt' && (
            <>
              <Swatches label={copy.groups.colour} colours={SHIRTS} names={copy.colours.shirts} at={look.shirt} onPick={pick('shirt')} />
              {heroOnly}
              {hero && (
                <div className="look-group">
                  <h3>{copy.groups.pattern}</h3>
                  <div className="look-weaves" role="radiogroup" aria-label={copy.groups.pattern}>
                    {WEAVES.map((w, i) => (
                      <button key={w} type="button" role="radio" aria-checked={look.weave === i} data-ui-control="true" className={`look-weave ${look.weave === i ? 'is-on' : ''}`} onClick={() => pick('weave')(i)}>
                        <i aria-hidden="true" style={weaveArt(w, SHIRTS[look.shirt], second)} />
                        {copy.weaves[w]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {hero && look.weave > 0 && <Swatches label={copy.groups.second} colours={[TRIM, ...SHIRTS.slice(1)]} names={[copy.colours.cream, ...copy.colours.shirts.slice(1)]} at={look.trim} onPick={pick('trim')} />}
            </>
          )}
          {tab === 'trousers' && <Swatches label={copy.groups.colour} colours={TROUSERS} names={copy.colours.trousers} at={look.trousers} onPick={pick('trousers')} />}
          {tab === 'hair' && (
            <>
              <Swatches label={copy.groups.colour} colours={HAIRS} names={copy.colours.hairs} at={look.hair} onPick={pick('hair')} />
              {heroOnly}
              {hero && (
                <div className="look-group">
                  <h3>{copy.groups.cut}</h3>
                  <div className="look-cuts" role="radiogroup" aria-label={copy.groups.cut}>
                    {CUTS.map((c, i) => (
                      <button key={c} type="button" role="radio" aria-checked={look.cut === i} data-ui-control="true" className={`look-cut ${look.cut === i ? 'is-on' : ''}`} onClick={() => pick('cut')(i)}>
                        {copy.cuts[c]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
          {tab === 'extras' && (
            <>
              <Wardrobe progress={progress} style={style} onBuy={onBuy} onToggle={onToggle} />
              {hero && wearing(progress, 'cap') && <Swatches label={copy.groups.cap} colours={['conic-gradient(#2d6a9f 0 33%, #a62632 0 66%, #4e8a48 0)', ...BAGS.slice(1)]} names={[copy.colours.dept, ...copy.colours.bags.slice(1)]} at={look.cap} onPick={pick('cap')} />}
              {hero && wearing(progress, 'backpack') && <Swatches label={copy.groups.bag} colours={BAGS} names={copy.colours.bags} at={look.bag} onPick={pick('bag')} />}
            </>
          )}
        </ScrollArea>
      </div>
      <footer className="look-foot">
        <button type="button" data-ui-control="true" className="class-choice class-choice-leave" disabled={isOg(look)} onClick={() => put(OG)}>
          <span className="class-choice-label">{copy.original}</span>
        </button>
        <button type="button" data-ui-control="true" className="class-choice class-choice-leave" onClick={() => put(surpriseLook())}>
          <span className="class-choice-label">{copy.surprise}</span>
        </button>
        <button type="button" data-ui-control="true" className="class-choice class-choice-main" onClick={onClose}>
          <span className="class-choice-label">{copy.done}</span>
        </button>
      </footer>
    </section>
  );
};
export default LookSheet;
