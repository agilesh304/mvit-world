/**
 * Bakes the roads round the campus out of an OpenStreetMap extract, once, by hand: the game never asks OpenStreetMap (or anybody else) for
 * anything. It reads a saved Overpass answer from disk and writes src/core/data/osm/surroundings-roads.json: the ways as they were mapped,
 * longitude and latitude untouched, under the ODbL. What the game makes of them is src/core/world/south/osmRoads.ts.
 *
 *   node scripts/osm-roads.mjs path/to/overpass.json
 *
 * Any Overpass answer in JSON with `out geom` that holds the ways below will do.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const OUT = 'src/core/data/osm/surroundings-roads.json';
/** The ways that are drawn, and the avenue's own (the game's avenue is measured by hand; verify holds the two together) */
const WAYS = [
  340086975, 340086973, 359214912, 205040934, // the road past the Arch Gate, the road east of the pond, and the main roads they meet
  1335364454, 1335364453, 1335364455, 1335364456, // the avenue, the lane behind the hospital, the college's drive and its spur
  1335364457, 1335364458, 1335364459, 1335364460, 1335364461, 1335364465, 1335364466, // the village's lanes
];
const file = process.argv[2];
if (!file) throw new Error('usage: node scripts/osm-roads.mjs path/to/overpass.json');
const raw = JSON.parse(readFileSync(file, 'utf8'));
const ways = WAYS.map((id) => {
  const w = raw.elements.find((e) => e.type === 'way' && e.id === id);
  if (!w?.geometry) throw new Error(`way ${id} is not in the extract`);
  return { id, highway: w.tags.highway, nodes: w.geometry.map((p) => [p.lon, p.lat]) };
});
const head = {
  attribution: '© OpenStreetMap contributors',
  licence: 'Open Database License (ODbL) 1.0',
  licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
  copyrightUrl: 'https://www.openstreetmap.org/copyright',
  extracted: raw.osm3s?.timestamp_osm_base ?? '',
  note: 'Road centre lines only, as mapped: [longitude, latitude]. Everything placed by hand is in src/core/world/south/shell.ts, not here',
};
const rows = Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
const lines = ways.map((w) => `    { "id": ${w.id}, "highway": ${JSON.stringify(w.highway)}, "nodes": ${JSON.stringify(w.nodes)} }`);
writeFileSync(OUT, ['{', ...rows, '  "ways": [', lines.join(',\r\n'), '  ]', '}', ''].join('\r\n'));
console.log(`${OUT}: ${ways.length} ways, ${ways.reduce((n, w) => n + w.nodes.length, 0)} nodes`);
