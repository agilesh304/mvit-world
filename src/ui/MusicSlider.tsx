import React from 'react';
import { useStore } from '../core/activities/store';
import { muted, sfx } from '../core/audio/sfx';
import { musicVolume, setMusicVolume, soundtrack } from '../core/audio/soundtrack';
import { useCopy } from '../core/copy/VibeContext';

/** The soundtrack's volume (audio/soundtrack.ts), 0 to 100, kept on the device. The sound switch silences it along with everything else */
export const MusicSlider: React.FC = () => {
  const t = useCopy().sound;
  const level = Math.round(useStore(musicVolume) * 100);
  const silent = useStore(muted);
  return (
    <label className="music-slider" data-ui-control="true">
      <span className="music-slider-name">♪ {t.music}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={level}
        aria-label={t.musicVolume}
        aria-valuetext={silent ? `${level}%, ${t.muted}` : `${level}%`}
        onPointerDown={() => {
          sfx.unlock(); // a tap: the music may start now
          soundtrack.start();
        }}
        onChange={(e) => setMusicVolume(Number(e.currentTarget.value) / 100)}
        onKeyUp={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()} // arrows move the slider, not the player
      />
      <span className="music-slider-value tabular-nums">{silent ? t.muted : `${level}%`}</span>
    </label>
  );
};
