import React, { useEffect, useState } from 'react';
import { useStore } from '../core/activities/store';
import { sfx } from '../core/audio/sfx';
import { keepFigure, myFigures } from '../core/avatar/myFigure';
import { BEARDS, BOTTOM_COLOURS, HAIR_COLOURS, HAIR_STYLES, MOUTHS, OUTFITS, SHOES, SKIN_TONES } from '../core/avatar/spec';
import { thumbStick } from '../core/controller/sprintStick';
import { useCopy } from '../core/copy/VibeContext';
import { EYES, FRAMES, SETS, baseFigure, sameFigure, setOf, setsOf, surpriseFigure, topOf, type FigureLook, type FigurePart, type FigureStyle } from '../core/data/figure';
import { SHIRTS } from '../core/data/look';
import type { PlayerProgress } from '../core/data/types';
import { wearing, type WearId } from '../core/data/wardrobe';
import { lookStage } from '../core/scenic/lookStage';
import { Swatches } from './LookSheet';
import { ScrollArea } from './ScrollArea';
import { Wardrobe } from './Wardrobe';

const TABS = ['sets', 'face', 'hair', 'clothes', 'extras'] as const;
type Tab = (typeof TABS)[number];
/** The lens comes in on the head for these */
const CLOSE: readonly Tab[] = ['face', 'hair'];
/** A lab coat is white, whatever the shirt under it */
const COAT = '#eceff0';
/** The skin tones from the lightest to the deepest */
const TONES = SKIN_TONES.map((_, i) => i).sort((a, b) => parseInt(SKIN_TONES[b][0].slice(1, 3), 16) - parseInt(SKIN_TONES[a][0].slice(1, 3), 16));

/** One row of choices by name: a radio group */
function Chips<K extends string>({ label, options, names, at, onPick }: { label: string; options: readonly K[]; names: Record<K, string>; at: number; onPick: (i: number) => void }) {
  return (
    <div className="look-group">
      <h3>{label}</h3>
      <div className="look-cuts" role="radiogroup" aria-label={label}>
        {options.map((o, i) => (
          <button key={o} type="button" role="radio" aria-checked={i === at} data-ui-control="true" className={`look-cut ${i === at ? 'is-on' : ''}`} onClick={() => onPick(i)}>
            {names[o]}
          </button>
        ))}
      </div>
    </div>
  );
}

interface FigureSheetProps {
  style: FigureStyle;
  /** the department's colour: the top's until another is chosen */
  dept: string;
  progress: PlayerProgress;
  onBuy: (id: WearId) => void;
  onToggle: (id: WearId) => void;
  onClose: () => void;
  isTouchDevice: boolean;
}

/**
 * Your Look for the girl and the neutral character: the OG's editor (LookSheet.tsx, the same sheet, lens and buttons) with what these two have
 * to choose, a face among it. Every choice is kept as it is made
 */
export const FigureSheet: React.FC<FigureSheetProps> = ({ style, dept, progress, onBuy, onToggle, onClose, isTouchDevice }) => {
  const all = useCopy();
  const copy = all.look;
  const text = all.figure;
  const look = useStore(myFigures)[style];
  const [tab, setTab] = useState<Tab>('sets');
  useEffect(() => {
    thumbStick.release();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  useEffect(() => {
    lookStage.close = CLOSE.includes(tab);
    return () => void (lookStage.close = false);
  }, [tab]);
  const put = (next: FigureLook) => {
    sfx.unlock();
    sfx.tagged();
    keepFigure(style, next);
  };
  const pick = (part: FigurePart) => (i: number) => put({ ...look, [part]: i });
  const set = setOf(style, look);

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
            {text.tabs[t]}
          </button>
        ))}
      </div>
      <div className="look-body">
        <ScrollArea className="look-scroll" key={tab}>
          {tab === 'sets' && (
            <div className="look-sets" role="radiogroup" aria-label={text.tabs.sets}>
              {setsOf(style).map((id) => {
                const p = SETS[style][id];
                return (
                  <button key={id} type="button" role="radio" aria-checked={set === id} data-ui-control="true" className={`look-set ${set === id ? 'is-on' : ''}`} onClick={() => put(p)}>
                    <span className="look-set-art" aria-hidden="true">
                      <i style={{ background: HAIR_COLOURS[p.hairColour][0] }} />
                      <i style={{ background: OUTFITS[p.outfit] === 'labcoat' ? COAT : topOf(p, dept) }} />
                      <i style={{ background: BOTTOM_COLOURS[p.bottom] }} />
                    </span>
                    {text.sets[id]}
                  </button>
                );
              })}
            </div>
          )}
          {tab === 'face' && (
            <>
              <Swatches label={text.groups.skin} colours={TONES.map((i) => SKIN_TONES[i][0])} names={TONES.map((_, n) => text.tone(n + 1))} at={TONES.indexOf(look.skin)} onPick={(n) => pick('skin')(TONES[n])} />
              <Chips label={text.groups.eyes} options={EYES} names={text.eyes} at={look.eyes} onPick={pick('eyes')} />
              <Chips label={text.groups.mouth} options={MOUTHS} names={text.mouth} at={look.mouth} onPick={pick('mouth')} />
              {style !== 'girl' && <Chips label={text.groups.beard} options={BEARDS} names={text.beard} at={look.beard} onPick={pick('beard')} />}
            </>
          )}
          {tab === 'hair' && (
            <>
              <Chips label={text.groups.cut} options={HAIR_STYLES} names={text.hair} at={look.hair} onPick={pick('hair')} />
              <Swatches label={text.groups.colour} colours={HAIR_COLOURS.map(([c]) => c)} names={text.colours.hairs} at={look.hairColour} onPick={pick('hairColour')} />
            </>
          )}
          {tab === 'clothes' && (
            <>
              <Chips label={text.groups.outfit} options={OUTFITS} names={text.outfit} at={look.outfit} onPick={pick('outfit')} />
              <Swatches label={text.groups.top} colours={[dept, ...SHIRTS.slice(1)]} names={[copy.colours.dept, ...copy.colours.shirts.slice(1)]} at={look.top} onPick={pick('top')} />
              <Swatches label={text.groups.bottom} colours={BOTTOM_COLOURS} names={text.colours.bottoms} at={look.bottom} onPick={pick('bottom')} />
              <Chips label={text.groups.shoes} options={SHOES} names={text.shoes} at={look.shoes} onPick={pick('shoes')} />
            </>
          )}
          {tab === 'extras' && (
            <>
              <Wardrobe progress={progress} onBuy={onBuy} onToggle={onToggle} />
              {wearing(progress, 'glasses') && <Chips label={text.groups.frames} options={FRAMES} names={text.frames} at={look.frames} onPick={pick('frames')} />}
            </>
          )}
        </ScrollArea>
      </div>
      <footer className="look-foot">
        <button type="button" data-ui-control="true" className="class-choice class-choice-leave" disabled={sameFigure(look, baseFigure(style))} onClick={() => put(baseFigure(style))}>
          <span className="class-choice-label">{text.reset}</span>
        </button>
        <button type="button" data-ui-control="true" className="class-choice class-choice-leave" onClick={() => put(surpriseFigure(style))}>
          <span className="class-choice-label">{copy.surprise}</span>
        </button>
        <button type="button" data-ui-control="true" className="class-choice class-choice-main" onClick={onClose}>
          <span className="class-choice-label">{copy.done}</span>
        </button>
      </footer>
    </section>
  );
};
export default FigureSheet;
