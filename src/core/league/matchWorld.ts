import { ColliderSet, type Solid } from '../world/geo';
import { SPORTS_GROUND_SPEC } from '../world/layout';
import { DRUM, DRUMS, inArena, toWorld } from './arenaLayout';
import { buildArena } from './buildArena';
import type { MatchWorld } from './leagueMatch';
import { buildNav } from './navGrid';
import { padOf } from './leagueMatch';
import { CoverIndex } from './splash';

/** A drum as a collider (world space): the player bumps into it while it stands, the bots always walk round it */
export function drumSolid(i: number): Solid {
  const [x, z] = toWorld(DRUMS[i].u, DRUMS[i].v);
  return new ColliderSet().cyl('prop', x, z, DRUM.radius + 0.02, 0, DRUM.height, 10).solids[0];
}

/** The campus's own goal posts stand inside the barricade (the arena only adds nets): the bots walk round them too */
function goalPosts(): Solid[] {
  const set = new ColliderSet();
  for (const su of [-1, 1]) for (const sv of [-1, 1]) set.cyl('prop', ...toWorld(su * SPORTS_GROUND_SPEC.pitch.hl, sv * 2.6), 0.12, 0, 2.2, 8);
  return set.solids;
}

const cache = new Map<boolean, MatchWorld>();

/** The walking map and the splash cover for one detail tier, built once (about 0.3 s on a laptop, behind the countdown) */
export function matchWorld(highDetail: boolean): MatchWorld {
  const hit = cache.get(highDetail);
  if (hit) return hit;
  const g = buildArena(highDetail);
  const drums = DRUMS.map((_, i) => drumSolid(i));
  const pad = padOf('blue', 0);
  const nav = buildNav([...g.solids, ...g.thinSolids, ...drums, ...goalPosts()], [pad.x, pad.z], (x, z) => inArena(x, z, 0.1));
  const world: MatchWorld = { nav, cover: new CoverIndex(g.cover) };
  cache.set(highDetail, world);
  return world;
}
