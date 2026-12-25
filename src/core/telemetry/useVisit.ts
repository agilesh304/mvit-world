import { useEffect } from 'react';
import { useStore } from '../activities/store';
import { classView } from '../classroom/classroomState';
import { startTracking, trackAction, trackSettings, trackZone } from './sessionTracker';
import type { ActionId, ZoneId } from './shape';

/** The activities that are a plugin of their own (core/activities/registry.ts): starting one is doing it */
const PLUGIN_ACTIONS: Readonly<Record<string, ActionId>> = {
  'arrear-clearance': 'arrears', 'ground-league': 'league', 'pen-fight': 'pens', 'oru-kal': 'stone', 'pt-lap': 'lap', 'lost-elephant': 'elephant',
};
const PLUGIN_ZONES: Readonly<Record<string, ZoneId>> = { classroom: 'classroom', 'ground-league': 'league', 'auditorium-stage': 'hall' };
/** Somewhere counts once you have been there this long: walking past is not a visit */
const STAY_MS = 3000;

/** The visit, as App sees it: when it begins, where the player is, what they play and with what settings (sessionTracker.ts sends it) */
export function useVisit(at: { arrived: boolean; district: ZoneId; indoors: boolean; plugin: string | null; fast: boolean; local: boolean; mobile: boolean }): void {
  const { arrived, district, indoors, plugin, fast, local, mobile } = at;
  const view = useStore(classView);
  trackSettings({ quality: fast ? 'fast' : 'full', voice: local ? 'local' : 'general', device: mobile ? 'mobile' : 'desktop' });
  useEffect(() => {
    if (!arrived) return;
    return startTracking();
  }, [arrived]);
  const zone = (plugin && PLUGIN_ZONES[plugin]) || (indoors ? 'lobby' : district);
  useEffect(() => {
    if (!arrived) return;
    const id = window.setTimeout(() => trackZone(zone), STAY_MS);
    return () => window.clearTimeout(id);
  }, [arrived, zone]);
  useEffect(() => {
    const did = plugin ? PLUGIN_ACTIONS[plugin] : undefined;
    if (did) trackAction(did);
  }, [plugin]);
  // the bench is where Last Bench Dodge is played (the board and the door are only looked at)
  useEffect(() => {
    if (plugin === 'classroom' && view === 'bench') trackAction('dodge');
  }, [plugin, view]);
}
