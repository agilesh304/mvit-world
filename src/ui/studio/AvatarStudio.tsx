import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { useStore } from '../../core/activities/store';
import { AVATAR_STYLES } from '../../core/characters/avatarMesh';
import { sfx } from '../../core/audio/sfx';
import {
  BEARDS,
  BOTTOM_COLOURS,
  BROW_SHAPES,
  EYEWEAR,
  EYE_COLOURS,
  EYE_SHAPES,
  HAIR_COLOURS,
  HAIR_STYLES,
  MOUTHS,
  NOSE_SHAPES,
  OUTFITS,
  PRESETS,
  SHIRT_COLOURS,
  SHOES,
  SKIN_TONES,
  defaultLook,
  type LookField,
} from '../../core/avatar/spec';
import { loadLook, setMyLook } from '../../core/avatar/myLook';
import {
  POSES,
  STUDIO_TABS,
  THUMB_PX,
  UNDO_STEPS,
  draftKey,
  fromPreset,
  sameDraft,
  shuffled,
  studioDraft,
  studioReady,
  studioStage,
  studioTab,
  thumbs,
  withField,
  withStyle,
  type FramingId,
  type StudioDraft,
  type StudioTab,
} from '../../core/avatar/studio';
import { useSheetFocus } from '../hudFocus';
import { LanyardIcon } from '../conduct/IdChip';
import { DEPT_OPTIONS, saveProfile, type PlayerProfile } from '../SpawnModal';

const deptColour = (dept: string): string => (DEPT_OPTIONS.find((d) => d.dept === dept) ?? DEPT_OPTIONS[0]).color;
/** The draft a profile starts from: a shirt in its own department's colour follows the department */
const startDraft = (p: PlayerProfile, id: boolean): StudioDraft => ({
  style: p.style,
  shirt: DEPT_OPTIONS.some((d) => d.color === p.color) ? null : p.color,
  look: { ...(loadLook() ?? defaultLook(p.style)), id: id ? 1 : 0 },
});

interface AvatarStudioProps {
  profile: PlayerProfile;
  /** the college ID as it really is (the conduct's), and the switch for it */
  idWorn: boolean;
  onToggleId: () => void;
  /** the wardrobe's bits on the avatar now, and taking its glasses or bag off when the studio's own choice says otherwise */
  wear: number;
  onDropWear: (piece: 'glasses' | 'backpack') => void;
  onProfile: (profile: PlayerProfile) => void;
  onClose: () => void;
}

/** One option as a little picture of the player's own avatar wearing it */
const Thumb: React.FC<{ draft: StudioDraft; dept: string; framing: FramingId; turn?: number; ready: boolean }> = ({ draft, dept, framing, turn = 0.42, ready }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = `${framing}|${turn}|${draftKey(draft, dept)}`;
  const latest = useRef(draft);
  latest.current = draft;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !ready) return;
    thumbs.want({ key, draft: latest.current, dept, framing, turn, canvas });
    return () => thumbs.drop(canvas);
  }, [key, dept, framing, turn, ready]);
  return <canvas ref={ref} width={THUMB_PX} height={THUMB_PX} aria-hidden="true" className="studio-thumb" />;
};

const TAB_ICON: Record<StudioTab, React.ReactNode> = {
  quick: <path d="M13 2 5 13h6l-1 9 9-12h-6z" />,
  base: (
    <>
      <circle cx="12" cy="6.5" r="3.6" />
      <path d="M5 21c0-5 3-8 7-8s7 3 7 8" />
    </>
  ),
  face: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M8.8 10v.6M15.2 10v.6M8.4 14.4c1 1.4 2.2 2 3.6 2s2.600-.6 3.600-2" />
    </>
  ),
  hair: <path d="M4.500 15C3.500 8 7 3.500 12 3.500S20.500 8 19.500 15c-1-2.500-1.800-4.200-2.200-5.600-3 1.400-7.500 1.200-9.800-.6-.4 2-1.500 3.700-3 6.200z" />,
  beard: <path d="M12 11c-1.500-1.500-3.600-1.200-4.600.2C6.500 12.500 5 13 3.500 12.600 5 16 9.500 16.400 12 14c2.500 2.400 7 2 8.500-1.400-1.500.4-3-.1-3.900-1.400-1-1.400-3.100-1.700-4.600-.2z" />,
  glasses: (
    <>
      <circle cx="7" cy="13" r="3.600" />
      <circle cx="17" cy="13" r="3.600" />
      <path d="M10.600 12.500c.9-.7 1.900-.7 2.800 0M3.400 12 4.800 8M20.600 12 19.200 8" />
    </>
  ),
  outfit: <path d="M8.500 3.500 3.500 6.500l1.800 4 2.200-.8V20.500h9V9.700l2.200.8 1.800-4-5-3c-.6 1.500-1.900 2.300-3.500 2.300s-2.900-.8-3.500-2.300z" />,
  gear: (
    <>
      <path d="M6 9.500C6 6 8.500 4 12 4s6 2 6 5.500V20H6z" />
      <path d="M9 13.500h6V20H9zM10 4c0-1.200.8-1.800 2-1.800s2 .6 2 1.800" />
    </>
  ),
};

/**
 * The avatar studio: the 3D avatar on its stage (core/avatar/StudioScene.tsx, drawn by the game's own canvas) and this panel. On its side a
 * phone has the stage left and the panel right, upright the stage is on top. What is picked is worn at once; Done (or ✕) keeps it: the look
 * on the device, the silhouette, shirt, name and department in the profile. Undo steps back through the whole visit.
 */
export const AvatarStudio: React.FC<AvatarStudioProps> = ({ profile, idWorn, onToggleId, wear, onDropWear, onProfile, onClose }) => {
  const copy = useCopy();
  const t = copy.studio;
  const tab = useStore(studioTab);
  const ready = useStore(studioReady);
  const [name, setName] = useState(profile.name);
  const [dept, setDept] = useState(profile.dept);
  const [draft, setDraft] = useState<StudioDraft>(() => startDraft(profile, idWorn));
  const [past, setPast] = useState<StudioDraft[]>([]);
  const [spun, setSpun] = useState(false);
  const colour = deptColour(dept);
  const view = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const touched = useRef({ glasses: false, bag: false });
  useSheetFocus('studio');

  // the ID is the conduct's, whatever the draft was made with
  const shown = useMemo<StudioDraft>(() => (draft.look.id === (idWorn ? 1 : 0) ? draft : withField(draft, 'id', idWorn ? 1 : 0)), [draft, idWorn]);
  // what the wardrobe adds: not the cap while the hair is chosen, and not what this visit has chosen otherwise
  const bits = wear & ~(tab === 'hair' ? 1 : 0) & ~(touched.current.bag ? 2 : 0) & ~(touched.current.glasses ? 4 : 0);
  useLayoutEffect(() => {
    studioDraft.set({ draft: shown, dept: colour, wear: bits });
  }, [shown, colour, bits]);

  const wearIt = useCallback(
    (next: StudioDraft, smile = false) => {
      if (sameDraft(next, draft)) return;
      setPast((p) => [...p.slice(1 - UNDO_STEPS), draft]);
      setDraft(next);
      if (smile) studioStage.smileUntil = performance.now() / 1000 + 1.5;
      sfx.tick();
    },
    [draft]
  );
  const pick = (field: LookField, value: number) => {
    if (field === 'glasses') touched.current.glasses = true;
    if (field === 'bag') {
      touched.current.bag = true;
      // round to the back when it goes on, to the front when it comes off
      studioStage.table.face(value ? 2.5 : 0.34);
    }
    wearIt(withField(draft, field, value));
  };
  const undo = () => {
    const last = past[past.length - 1];
    if (!last) return;
    setPast((p) => p.slice(0, -1));
    setDraft(last);
    sfx.tick();
  };
  const pose = () => {
    const now = performance.now() / 1000;
    const s = studioStage.pose;
    const at = POSES.findIndex((p) => p.id === s.id);
    // the first tap waves; the next ones go through the rest
    s.id = POSES[s.at < 0 ? 0 : (at + 1) % POSES.length].id;
    s.at = now;
    studioStage.table.face(0.34);
    sfx.tick();
  };
  const openTab = (id: StudioTab) => {
    studioTab.set(id);
    studioStage.zoom = 1;
    if (body.current) body.current.scrollTop = 0;
    if (Math.abs(Math.sin(studioStage.table.turn / 2)) > 0.5) studioStage.table.face(0.34);
    sfx.tick();
  };

  const close = useCallback(() => {
    setMyLook(draft.look);
    const p: PlayerProfile = { name: name.trim() || profile.name, dept, color: draft.shirt ?? colour, style: draft.style };
    saveProfile(p);
    onProfile(p);
    if (touched.current.glasses && wear & 4 && draft.look.glasses !== 2) onDropWear('glasses');
    if (touched.current.bag && wear & 2 && !draft.look.bag) onDropWear('backpack');
    onClose();
  }, [draft, name, dept, colour, profile.name, wear, onProfile, onDropWear, onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [close]);
  useEffect(
    () => () => {
      studioDraft.set(null);
      studioStage.pose.at = -1e9;
      studioStage.pose.id = 'wave';
      studioStage.zoom = 1;
    },
    []
  );

  // where the avatar stands: the free part of the stage, measured (a phone that turns is measured again)
  useLayoutEffect(() => {
    const el = view.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      Object.assign(studioStage.box, { x: r.left, y: r.top, w: r.width, h: r.height });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // drag to turn, pinch or wheel to come nearer, a tap for a pose
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef({ at: 0, moved: 0, gap: 0 });
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag.current = { at: e.timeStamp, moved: 0, gap: spread() };
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const f = fingers.current.get(e.pointerId);
    if (!f) return;
    const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
    f.x = e.clientX;
    f.y = e.clientY;
    const d = drag.current;
    if (fingers.current.size > 1) {
      const gap = spread();
      if (d.gap > 0 && gap > 0) studioStage.zoom = Math.min(1.7, Math.max(1, studioStage.zoom * (gap / d.gap)));
      d.gap = gap;
      d.moved = 99;
      return;
    }
    d.moved += Math.abs(dx) + Math.abs(dy);
    studioStage.table.drag(dx, dy, Math.min(0.05, Math.max(0.004, (e.timeStamp - d.at) / 1000)));
    d.at = e.timeStamp;
    if (d.moved > 24 && !spun) setSpun(true);
  };
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId);
    studioStage.table.release();
    if (e.type === 'pointerup' && drag.current.moved < 6) pose();
  };
  const wheel = (e: React.WheelEvent) => {
    studioStage.zoom = Math.min(1.7, Math.max(1, studioStage.zoom * Math.exp(-e.deltaY * 0.0012)));
  };

  // ---- the panel's rows
  const row = (id: keyof typeof t.parts, children: React.ReactNode) => (
    <section className="studio-row" key={id}>
      <h3 className="studio-key">{t.parts[id]}</h3>
      {children}
    </section>
  );
  const pictures = <K extends string>(field: LookField, list: readonly K[], names: Record<K, string>, framing: FramingId, turn?: number) => (
    <div className="studio-cards" role="radiogroup">
      {list.map((o, i) => (
        <button key={o} type="button" role="radio" aria-checked={shown.look[field] === i} onClick={() => pick(field, i)} className={`studio-card ${shown.look[field] === i ? 'is-on' : ''}`}>
          <Thumb draft={withField(shown, field, i)} dept={colour} framing={framing} turn={turn} ready={ready} />
          <span>{names[o]}</span>
        </button>
      ))}
    </div>
  );
  const swatches = (label: string, colours: readonly string[], on: number, choose: (i: number) => void, first?: React.ReactNode, last?: React.ReactNode) => (
    <div className="studio-swatches" role="radiogroup" aria-label={label}>
      {first}
      {colours.map((c, i) => (
        <button key={c} type="button" role="radio" aria-checked={on === i} aria-label={t.swatch(label, i + 1)} onClick={() => choose(i)} className={`studio-swatch ${on === i ? 'is-on' : ''}`} style={{ background: c }} />
      ))}
      {last}
    </div>
  );
  const fieldSwatches = (part: keyof typeof t.parts, field: LookField, colours: readonly string[]) => row(part, swatches(t.parts[part], colours, shown.look[field], (i) => pick(field, i)));

  const ownShirt = draft.shirt !== null && !(SHIRT_COLOURS as readonly string[]).includes(draft.shirt);
  const parts: Record<StudioTab, () => React.ReactNode> = {
    quick: () => (
      <>
        <button type="button" onClick={() => wearIt(shuffled(draft), true)} className="studio-dice">
          <span aria-hidden="true">🎲</span> {t.random}
        </button>
        <section className="studio-row">
          <h3 className="studio-key">{t.presetsTitle}</h3>
          <div className="studio-presets">
            {PRESETS.map((p) => (
              <button key={p.key} type="button" onClick={() => wearIt(fromPreset(draft, p.key), true)} className={`studio-card studio-preset ${sameDraft(fromPreset(draft, p.key), draft) ? 'is-on' : ''}`}>
                <Thumb draft={{ style: p.style, shirt: p.shirt, look: p.look }} dept={colour} framing="whole" ready={ready} />
                <span>
                  <b>{t.presets[p.key].name}</b>
                  <small>{t.presets[p.key].line}</small>
                </span>
              </button>
            ))}
          </div>
        </section>
      </>
    ),
    base: () => (
      <>
        {row(
          'style',
          <div className="studio-cards studio-three" role="radiogroup">
            {AVATAR_STYLES.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={draft.style === s} onClick={() => wearIt(withStyle(draft, s))} className={`studio-card ${draft.style === s ? 'is-on' : ''}`}>
                <Thumb draft={withStyle(shown, s)} dept={colour} framing="whole" ready={ready} />
                <span>{copy.arrival.styles[s]}</span>
              </button>
            ))}
          </div>
        )}
        {fieldSwatches('skin', 'skin', SKIN_TONES.map(([c]) => c))}
        {row('name', <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder={copy.arrival.fallbackName} autoComplete="given-name" aria-label={t.parts.name} className="tac-input studio-name" />)}
        {row(
          'dept',
          <div className="studio-depts" role="radiogroup" aria-label={t.parts.dept}>
            {DEPT_OPTIONS.map((d) => (
              <button key={d.dept} type="button" role="radio" aria-checked={d.dept === dept} onClick={() => setDept(d.dept)} className={`tac-chip ${d.dept === dept ? 'tac-chip-on' : ''}`}>
                <span className="title-dot" style={{ background: d.color }} aria-hidden="true" />
                {d.dept}
              </button>
            ))}
          </div>
        )}
      </>
    ),
    face: () => (
      <>
        {row('eyes', pictures('eyes', EYE_SHAPES, t.options.eyes, 'eyes', 0.12))}
        {fieldSwatches('eyeColour', 'eyeColour', EYE_COLOURS)}
        {row('brows', pictures('brows', BROW_SHAPES, t.options.brows, 'eyes', 0.12))}
        {row('nose', pictures('nose', NOSE_SHAPES, t.options.nose, 'nose', 0.62))}
        {row('mouth', pictures('mouth', MOUTHS, t.options.mouth, 'mouth', 0.12))}
      </>
    ),
    hair: () => (
      <>
        {fieldSwatches('hairColour', 'hairColour', HAIR_COLOURS.map(([c]) => c))}
        {row('hair', pictures('hair', HAIR_STYLES, t.options.hair, 'head', 0.7))}
      </>
    ),
    beard: () => row('beard', pictures('beard', BEARDS, t.options.beard, 'portrait', 0.4)),
    glasses: () => row('glasses', pictures('glasses', EYEWEAR, t.options.glasses, 'portrait', 0.4)),
    outfit: () => (
      <>
        {row('outfit', pictures('outfit', OUTFITS, t.options.outfit, 'torso'))}
        {row(
          'shirt',
          swatches(
            t.parts.shirt,
            SHIRT_COLOURS,
            draft.shirt === null ? -1 : (SHIRT_COLOURS as readonly string[]).indexOf(draft.shirt),
            (i) => wearIt({ ...draft, shirt: SHIRT_COLOURS[i] }),
            <button key="dept" type="button" role="radio" aria-checked={draft.shirt === null} aria-label={t.deptShirt(dept)} title={t.deptShirt(dept)} onClick={() => wearIt({ ...draft, shirt: null })} className={`studio-swatch studio-swatch-dept ${draft.shirt === null ? 'is-on' : ''}`} style={{ background: colour }}>
              {dept.slice(0, 3)}
            </button>,
            <label key="own" title={t.ownShirt} className={`studio-swatch studio-swatch-own ${ownShirt ? 'is-on' : ''}`} style={ownShirt ? { background: draft.shirt! } : undefined}>
              <input type="color" value={draft.shirt ?? colour} aria-label={t.ownShirt} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && setDraft((d) => ({ ...d, shirt: e.target.value.toLowerCase() }))} />
            </label>
          )
        )}
        {fieldSwatches('bottom', 'bottom', BOTTOM_COLOURS)}
      </>
    ),
    gear: () => (
      <>
        {row(
          'extras',
          <div className="studio-switches">
            <button type="button" role="switch" aria-checked={idWorn} onClick={onToggleId} className={`studio-switch ${idWorn ? 'is-on' : ''}`}>
              <LanyardIcon on={idWorn} />
              <span>
                <b>{t.id}</b>
                <small>{t.idLine}</small>
              </span>
              <i aria-hidden="true" />
            </button>
            <button type="button" role="switch" aria-checked={shown.look.bag === 1} onClick={() => pick('bag', shown.look.bag ? 0 : 1)} className={`studio-switch ${shown.look.bag ? 'is-on' : ''}`}>
              <svg viewBox="0 0 24 24" className="studio-icon" aria-hidden="true">{TAB_ICON.gear}</svg>
              <span>
                <b>{t.bag}</b>
                <small>{t.bagLine}</small>
              </span>
              <i aria-hidden="true" />
            </button>
          </div>
        )}
        {row('shoes', pictures('shoes', SHOES, t.options.shoes, 'feet', 0.8))}
        <p className="studio-note">{t.wardrobe}</p>
      </>
    ),
  };

  return (
    <div className="studio" role="dialog" aria-modal="true" aria-label={t.title} data-ui-control="true">
      <div className={`studio-curtain ${ready ? 'is-open' : ''}`} aria-hidden="true" />
      <div className="studio-stage">
        <header className="studio-head">
          <button type="button" onClick={close} className="studio-back" aria-label={t.done} title={t.done}>
            <svg viewBox="0 0 24 24" className="studio-icon" aria-hidden="true"><path d="m14.500 5-7 7 7 7" /></svg>
          </button>
          <h2 className="studio-title">{t.title}</h2>
        </header>
        <div ref={view} className="studio-view" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
          {!spun && <span className="studio-hint">⟲ {t.hint}</span>}
        </div>
        <div className="studio-tools">
          <button type="button" onClick={undo} disabled={past.length === 0} className="studio-tool" aria-label={t.undo} title={t.undo}>
            <svg viewBox="0 0 24 24" className="studio-icon" aria-hidden="true"><path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
          </button>
          <button type="button" onClick={() => wearIt(shuffled(draft), true)} className="studio-tool" aria-label={t.random} title={t.random}>
            <span aria-hidden="true">🎲</span>
          </button>
          <button type="button" onClick={pose} className="studio-tool studio-tool-wide">
            <span aria-hidden="true">👋</span> {t.pose}
          </button>
        </div>
      </div>
      <section className="studio-panel">
        <nav className="studio-tabs" role="tablist" aria-label={t.title}>
          {STUDIO_TABS.map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => openTab(id)} className={`studio-tab ${tab === id ? 'is-on' : ''}`}>
              <svg viewBox="0 0 24 24" className="studio-icon" aria-hidden="true">{TAB_ICON[id]}</svg>
              <span>{t.tabs[id]}</span>
            </button>
          ))}
        </nav>
        <div ref={body} className="studio-body">
          {parts[tab]()}
        </div>
        <footer className="studio-foot">
          <button type="button" onClick={close} className="tac-cta w-full">{t.done}</button>
        </footer>
      </section>
    </div>
  );
};
export default AvatarStudio;
