import React, { useEffect, useRef, useState } from 'react';
import type { Graphics } from '../../core/perf/quality';
import { useVibe } from '../../core/copy/VibeContext';
import { AVATAR_STYLES } from '../../core/characters/avatarMesh';
import { DEPT_OPTIONS, saveProfile, type PlayerProfile } from '../SpawnModal';
import { GraphicsToggle } from '../SettingsDrawer';
import { VibeToggle } from '../VibeToggle';
import { SoundButton } from '../SoundButton';
import { ScreenButton } from '../ScreenButton';
import { MusicSlider } from '../MusicSlider';
import { soundtrack } from '../../core/audio/soundtrack';
import { OSM_CREDIT, OSM_LINK } from '../../core/world/south/osmRoads';
import { VisitPill } from '../VisitPill';
import { InAppHint } from './InAppHint';

type Item = 'enter' | 'league' | 'customize' | 'settings' | 'credits' | 'teaser';
const ITEMS: readonly Item[] = ['enter', 'league', 'customize', 'settings', 'credits', 'teaser'];

interface TitleScreenProps {
  profile: PlayerProfile;
  /** a pick on the quick bar or in Customize: the avatar at the gate changes at once (saved on the way in) */
  onProfile: (profile: PlayerProfile) => void;
  graphics: Graphics;
  onGraphics: (g: Graphics) => void;
  /** in through the gate, or straight to the Sports Ground's Ground League */
  /** Run inside the Play tap itself, before the fade: full screen and sound are allowed only there (core/fullscreen.ts) */
  onTap: () => void;
  onEnter: (profile: PlayerProfile, to: 'campus' | 'league') => void;
  seasonBadge?: string;
  /** the announcement that is on (Supabase campus_notices), if any */
  notice?: string;
}

/**
 * The live title screen, as in an open-world game: the 3D campus stays on behind it (App frames the player's avatar outside the Main Gate at
 * night, titleShot.ts), the menu on the left, the quick bar (name, department, avatar) along the bottom. Arrow keys and Enter work too
 */
export const TitleScreen: React.FC<TitleScreenProps> = ({ profile, onProfile, graphics, onGraphics, onTap, onEnter, seasonBadge, notice }) => {
  const { copy } = useVibe();
  const t = copy.title;
  const [focus, setFocus] = useState(0);
  const [panel, setPanel] = useState<Item | null>(null);
  const [leaving, setLeaving] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  const finalProfile = (): PlayerProfile => ({ ...profile, name: profile.name.trim() || copy.arrival.fallbackName });
  const go = (to: 'campus' | 'league') => {
    if (leaving) return;
    onTap(); // first, still inside the tap: full screen asked after the fade's timer would be refused
    const p = finalProfile();
    saveProfile(p);
    setLeaving(true);
    // a short fade to black: the night of the title gives way to the real hour behind it
    window.setTimeout(() => onEnter(p, to), 380);
  };
  const choose = (item: Item) => {
    if (item === 'enter') go('campus');
    else if (item === 'league') go('league');
    else if (item === 'teaser') {
      soundtrack.hush(); // the teaser has its own score
      window.location.assign(`${window.location.pathname}?teaser=1`);
    }
    else setPanel((p) => (p === item ? null : item));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
      if (e.key === 'Escape') setPanel(null);
      if (panel) return;
      if (e.key === 'ArrowDown') setFocus((f) => (f + 1) % ITEMS.length);
      else if (e.key === 'ArrowUp') setFocus((f) => (f + ITEMS.length - 1) % ITEMS.length);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel]);
  useEffect(() => {
    (menu.current?.querySelectorAll('button')[focus] as HTMLButtonElement | undefined)?.focus({ preventScroll: true });
  }, [focus]);

  const dept = DEPT_OPTIONS.find((d) => d.dept === profile.dept) ?? DEPT_OPTIONS[0];
  const pickDept = (d: (typeof DEPT_OPTIONS)[number]) => onProfile({ ...profile, dept: d.dept, color: d.color });

  return (
    <div className={`title-wrap fixed inset-0 z-40 ${leaving ? 'title-leaving' : ''}`} data-ui-control="true">
      <div className="title-shade" aria-hidden="true" />
      <div className="title-logo" aria-hidden="true">
        <div className="boot-logo">
          <div className="boot-sun" />
          <div className="boot-tri" />
          <div className="boot-word">MVIT</div>
          <div className="boot-ribbon"><span>WALK AROUND</span></div>
        </div>
      </div>
      <h1 className="sr-only">MVIT World</h1>

      {/* the voice, before anything else: new players see at once that there is Tanglish */}
      <VibeToggle full className="title-vibe" />
      <div className="title-notes">
        <InAppHint />
        {notice && <p className="title-note">📌 {notice}</p>}
      </div>

      <nav ref={menu} className="title-menu" aria-label="MVIT Walk Around">
        {ITEMS.map((item, i) => (
          <button
            key={item}
            type="button"
            onClick={() => choose(item)}
            onMouseEnter={() => setFocus(i)}
            onFocus={() => setFocus(i)}
            aria-expanded={item === 'customize' || item === 'settings' || item === 'credits' ? panel === item : undefined}
            className={`title-item ${item === 'enter' ? 'title-item-main' : ''} ${focus === i ? 'title-item-on' : ''}`}
          >
            <span>{t.menu[item]}</span>
            {item === 'league' && <span className="title-tag">{t.leagueTag}</span>}
          </button>
        ))}
      </nav>

      {/* the quick bar: name, department (the shirt), avatar */}
      <div className="title-bottom">
        <div className="title-bar">
          <label className="title-field">
            <span className="title-key">{t.name}</span>
            <input
              value={profile.name}
              maxLength={24}
              onChange={(e) => onProfile({ ...profile, name: e.target.value })}
              placeholder={copy.arrival.fallbackName}
              autoComplete="given-name"
              aria-label={copy.arrival.name}
              className="title-input"
            />
          </label>
          <span className="title-sep" aria-hidden="true" />
          <div className="title-field title-field-avatar" role="radiogroup" aria-label={copy.arrival.style}>
            <span className="title-key">{t.avatar}</span>
            <span className="title-picks">
              {AVATAR_STYLES.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={s === profile.style} onClick={() => onProfile({ ...profile, style: s })} className={`title-pick ${s === profile.style ? 'title-pick-on' : ''}`}>
                  {copy.arrival.styles[s]}
                </button>
              ))}
            </span>
          </div>
          <span className="title-sep title-sep-wide" aria-hidden="true" />
          <div className="title-field title-field-dept" role="radiogroup" aria-label={copy.arrival.dept}>
            <span className="title-key">{t.dept}</span>
            <span className="title-picks">
              {DEPT_OPTIONS.map((d) => (
                <button key={d.dept} type="button" role="radio" aria-checked={d.dept === dept.dept} onClick={() => pickDept(d)} className={`title-pick ${d.dept === dept.dept ? 'title-pick-on' : ''}`}>
                  <span className="title-dot" style={{ background: d.color }} aria-hidden="true" />
                  {d.dept}
                </button>
              ))}
            </span>
          </div>
        </div>
        <div className="title-foot">
          <p className="title-intro">
            {seasonBadge ? `${seasonBadge}. ` : ''}
            {copy.arrival.intro}
          </p>
          <div className="title-foot-end">
            <VisitPill />
            <span className="title-version">{t.version}</span>
            <span className="title-osm">{OSM_CREDIT}</span>
          </div>
        </div>
      </div>

      {panel && panel !== 'enter' && panel !== 'league' && (
        <div className="title-panel-wrap" onClick={() => setPanel(null)}>
          <section className="tac-panel title-panel" role="dialog" aria-label={t.menu[panel]} onClick={(e) => e.stopPropagation()}>
            <header className="tac-head">
              <h2 className="tac-title">{panel === 'customize' ? t.customize.title : panel === 'settings' ? t.menu.settings : t.credits.title}</h2>
              <button type="button" onClick={() => setPanel(null)} aria-label={t.back} className="tac-close">✕</button>
            </header>
            <div className="tac-body">
              {panel === 'customize' && (
                <>
                  <p className="tac-intro">{t.customize.intro}</p>
                  <label className="tac-label" htmlFor="title-name">{copy.arrival.name}</label>
                  <input id="title-name" value={profile.name} maxLength={24} onChange={(e) => onProfile({ ...profile, name: e.target.value })} placeholder="Anirudh" className="tac-input" />
                  <div className="tac-label">{copy.arrival.dept}</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {DEPT_OPTIONS.map((d) => (
                      <button key={d.dept} type="button" aria-pressed={d.dept === dept.dept} onClick={() => pickDept(d)} className={`tac-chip ${d.dept === dept.dept ? 'tac-chip-on' : ''}`}>
                        <span className="title-dot" style={{ background: d.color }} aria-hidden="true" />
                        {d.dept}
                      </button>
                    ))}
                  </div>
                  <div className="tac-label">{copy.arrival.style}</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {AVATAR_STYLES.map((s) => (
                      <button key={s} type="button" aria-pressed={s === profile.style} onClick={() => onProfile({ ...profile, style: s })} className={`tac-chip ${s === profile.style ? 'tac-chip-on' : ''}`}>
                        {copy.arrival.styles[s]}
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={() => go('campus')} className="tac-cta mt-4 w-full">{copy.arrival.enter}</button>
                </>
              )}
              {panel === 'settings' && (
                <div className="flex flex-col gap-3">
                  <div className="tac-row"><span>{t.settings.voice}</span><VibeToggle full /></div>
                  <div className="tac-row">
                    <span>{t.settings.graphics}</span>
                    <GraphicsToggle graphics={graphics} onPick={onGraphics} />
                  </div>
                  <div className="tac-row"><span>{t.settings.sound}</span><SoundButton className="panel panel-button px-3" /></div>
                  <div className="tac-row"><MusicSlider /></div>
                  <div className="tac-row"><span>{t.settings.screen}</span><ScreenButton className="panel panel-button px-3" /></div>
                </div>
              )}
              {panel === 'credits' && (
                <ul className="flex flex-col gap-2.5">
                  {t.credits.lines.map((l) => (
                    <li key={l} className="tac-card text-[13px] leading-snug">
                      {l.split(OSM_CREDIT).map((part, i) => (
                        <React.Fragment key={part}>
                          {i > 0 && <a href={OSM_LINK} target="_blank" rel="noopener noreferrer" className="underline">{OSM_CREDIT}</a>}
                          {part}
                        </React.Fragment>
                      ))}
                    </li>
                  ))}
                  <li className="tac-card text-[13px] leading-snug"><a href="/about" className="underline">About MVIT World</a></li>
                </ul>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
