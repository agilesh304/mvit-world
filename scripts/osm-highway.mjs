/**
 * Bakes the road from the Arch Gate to Thiruvandarkoil out of an OpenStreetMap extract, once, by hand: the game never asks OpenStreetMap (or anybody
 * else) for anything. It reads a saved Overpass answer from disk and writes src/core/data/osm/highway-roads.json: the ways as they were mapped,
 * longitude and latitude untouched, under the ODbL. What the game makes of them is src/core/highway/route.ts.
 *
 *   node scripts/osm-highway.mjs path/to/overpass.json
 *
 * Any Overpass answer in JSON with `out tags geom` that holds the ways below will do.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const OUT = 'src/core/data/osm/highway-roads.json';
/** In the order they are ridden: the game joins each list into one line */
const LISTS = {
  /** the road past the Arch Gate, and the service road it meets */
  village: [340086975],
  service: [1353084750],
  /** NH332 towards Puducherry, and the carriageway back, ridden the other way */
  out: [1539000125, 1353084751, 1353083576, 1353083577, 1353083574, 1353079934, 1353079935, 1353079927, 1353078588, 1353078589, 1353078585, 1353077704, 1353059795, 1352778454],
  back: [1353059796, 1353077705, 1353078586, 1353078590, 1353078591, 1353079928, 1353079937, 1353079936, 1353083575, 1353083579, 1353083578, 1353084752, 1539000124],
  /** the service roads beside it */
  beside: [1353079933, 1353079932, 1353059804, 1352884279],
  /** what joins or crosses it */
  side: [359214912, 164697211, 205042216, 205042486, 1353079931, 496600225, 1489517941, 1489516739, 1335365907, 259753115, 1489516730, 1489516731, 1335364459, 819047213, 1194239944, 820856414, 820103710, 819047205, 820103711, 819803947, 819803948, 819047219, 819047220, 820856411],
};
const file = process.argv[2];
if (!file) throw new Error('usage: node scripts/osm-highway.mjs path/to/overpass.json');
const raw = JSON.parse(readFileSync(file, 'utf8'));
let nodes = 0;
const wayOf = (id) => {
  const w = raw.elements.find((e) => e.type === 'way' && e.id === id);
  if (!w?.geometry) throw new Error(`way ${id} is not in the extract`);
  nodes += w.geometry.length;
  return `{ "id": ${id}, "highway": ${JSON.stringify(w.tags.highway)}, "bridge": ${w.tags.bridge ? 'true' : 'false'}, "nodes": ${JSON.stringify(w.geometry.map((p) => [p.lon, p.lat]))} }`;
};
const head = {
  attribution: '© OpenStreetMap contributors',
  licence: 'Open Database License (ODbL) 1.0',
  licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
  copyrightUrl: 'https://www.openstreetmap.org/copyright',
  extracted: raw.osm3s?.timestamp_osm_base ?? '',
  note: 'Road centre lines only, as mapped: [longitude, latitude]. Widths, kerbs, bridges and everything beside the road are made in src/core/highway, not here',
};
const rows = Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
const lists = Object.entries(LISTS).map(([k, ids]) => `  ${JSON.stringify(k)}: [\r\n${ids.map((id) => `    ${wayOf(id)}`).join(',\r\n')}\r\n  ]`);
writeFileSync(OUT, ['{', ...rows, lists.join(',\r\n'), '}', ''].join('\r\n'));
console.log(`${OUT}: ${Object.values(LISTS).flat().length} ways, ${nodes} nodes`);
