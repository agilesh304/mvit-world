import { isPreviewHost } from '../core/net/host';
import { demoSummary, OPS_DAYS, type Count, type OpsReply, type OpsScope, type OpsSummary } from '../core/telemetry/summary';
import './ops.css';
import { ACTION_NAMES, count, ENTRY_NAMES, hourName, hourSpan, kpis, peakOf, roundUp, share, spell, TIMES_NAMES, visits, whenIst, ZONE_NAMES } from './words';

/**
 * /ops: who came, when, and what they did, for the owner's phone. A page of its own (ops.html, Vite's second entry), so the game never loads
 * it and it never loads the game. No library: elements and CSS. The passcode is asked by the server (functions/api/ops-stats.ts), kept for
 * this tab only, and never put in the address. Text only ever goes in as text, never as HTML.
 */
const KEY = 'mvit-ops-key';
const root = document.getElementById('ops') as HTMLDivElement;
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const state = {
  key: read(),
  days: 7 as (typeof OPS_DAYS)[number],
  scope: (isPreviewHost(location.hostname) ? 'preview' : 'live') as OpsScope,
  asked: 0,
};

function read(): string {
  try {
    return sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}
function keep(key: string): void {
  state.key = key;
  try {
    if (key) sessionStorage.setItem(KEY, key);
    else sessionStorage.removeItem(KEY);
  } catch {
    // blocked: asked again after a refresh
  }
}

type Child = Node | string | null | false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string | number | boolean> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v !== false) e.setAttribute(k, v === true ? '' : String(v));
  e.append(...children.filter((c): c is Node | string => c !== null && c !== false));
  return e;
}

// ---- the passcode

function gate(problem = ''): void {
  const input = el('input', { type: 'password', name: 'passcode', id: 'passcode', autocomplete: 'current-password', autocapitalize: 'none', spellcheck: 'false', required: true });
  const button = el('button', { class: 'go', type: 'submit' }, 'Open');
  const form = el('form', { class: 'gate' },
    el('h1', {}, 'MVIT World visits'),
    el('label', { for: 'passcode' }, 'Passcode'),
    el('div', { class: 'gate-row' }, input, button),
    el('p', { class: 'problem', role: 'alert' }, problem));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    button.disabled = true;
    keep(input.value.trim());
    void load();
  });
  root.replaceChildren(form);
  input.focus();
}

// ---- the figures

type Got = OpsReply | 'locked' | 'wait';
async function ask(): Promise<Got> {
  try {
    const r = await fetch(`/api/ops-stats?days=${state.days}&scope=${state.scope}`, { headers: { 'x-ops-key': state.key }, cache: 'no-store', credentials: 'same-origin' });
    if (r.status === 401) return 'locked';
    if (r.status === 429) return 'wait';
    const body = (await r.json()) as Partial<OpsReply>;
    if (body.why === 'setup') return { why: 'setup', summary: null };
    // the function has read the summary already; its own names are the ones `OpsSummary` has
    if (r.ok && body.why === 'ok' && body.summary && Array.isArray(body.summary.hours)) return { why: 'ok', summary: body.summary };
    return { why: local ? 'setup' : 'down', summary: null };
  } catch {
    // on this computer the functions are missing (`npm run dev`) or refuse the address: the made-up figures, as on a Preview without the table
    return { why: local ? 'setup' : 'down', summary: null };
  }
}

async function load(): Promise<void> {
  const mine = ++state.asked;
  const body = root.querySelector('.body');
  if (body) body.setAttribute('aria-busy', 'true');
  else root.replaceChildren(el('p', { class: 'loading', role: 'status' }, 'Loading the visits\u2026'));
  const got = await ask();
  if (mine !== state.asked) return; // a later question is on its way
  if (got === 'locked') {
    keep('');
    return gate('That passcode is not right.');
  }
  if (got === 'wait') return gate('Too many wrong tries. Wait five minutes, then try again.');
  draw(got);
}

function choice<T extends string | number>(label: string, all: ReadonlyArray<readonly [T, string]>, now: T, pick: (v: T) => void): HTMLElement {
  const box = el('div', { class: 'choice', role: 'group', 'aria-label': label });
  for (const [v, name] of all) {
    const b = el('button', { type: 'button', 'aria-pressed': v === now ? 'true' : 'false' }, name);
    b.addEventListener('click', () => {
      for (const other of box.children) other.setAttribute('aria-pressed', other === b ? 'true' : 'false');
      pick(v);
      void load();
    });
    box.append(b);
  }
  return box;
}

function draw(reply: OpsReply): void {
  const lock = el('button', { type: 'button', class: 'quiet' }, 'Lock');
  lock.addEventListener('click', () => {
    state.asked++;
    keep('');
    gate();
  });
  const again = el('button', { type: 'button', class: 'quiet' }, 'Refresh');
  again.addEventListener('click', () => void load());
  const head = el('header', {},
    el('div', { class: 'title' }, el('h1', {}, 'MVIT World visits'), again, lock),
    el('div', { class: 'filters' },
      choice('Days', OPS_DAYS.map((d) => [d, d === 1 ? '24 hours' : `${d} days`] as const), state.days, (d) => (state.days = d)),
      choice('Site', [['live', 'Live site'], ['preview', 'Preview']] as const, state.scope, (v) => (state.scope = v))));

  const body = el('main', { class: 'body' });
  if (reply.why === 'setup') {
    body.append(el('section', { class: 'demo', role: 'status' },
      el('strong', {}, 'Demo data. These numbers are made up.'),
      el('p', {}, 'Nothing is being counted yet. To start, open Supabase, choose SQL Editor, paste the whole of ', el('code', {}, 'supabase/004_ops_analytics.sql'), ' and press Run. Then press Refresh here.')),
    ...panels(demoSummary(Date.now())));
  } else if (reply.why === 'down' || !reply.summary) {
    body.append(el('section', { class: 'empty', role: 'alert' }, el('strong', {}, 'The database did not answer.'), el('p', {}, 'The game is not affected. Wait a minute, then press Refresh.')));
  } else if (reply.summary.sessions === 0) {
    body.append(el('section', { class: 'empty' }, el('strong', {}, `No visits in the last ${state.days === 1 ? '24 hours' : `${state.days} days`}.`),
      el('p', {}, state.scope === 'live' ? 'The live site starts counting once this version is on it. Until then, look at Preview.' : 'Open the game on this Preview, walk about for a minute, then press Refresh.')));
  } else body.append(...panels(reply.summary));
  root.replaceChildren(head, body);
}

// ---- the charts: elements with a width or a height, nothing else

const panel = (title: string, note: string, cls: string, ...children: Child[]): HTMLElement => el('section', { class: `panel ${cls}` }, el('h2', {}, title), note ? el('p', { class: 'note' }, note) : null, ...children);

function hoursChart(hours: readonly number[]): HTMLElement {
  const peak = peakOf(hours);
  const top = roundUp(Math.max(0, ...hours));
  const said = peak === null ? '' : `Busiest: ${hourSpan(peak)}, ${visits(hours[peak])}.`;
  const readout = el('p', { class: 'readout', 'aria-live': 'polite' }, said);
  const plot = el('div', { class: 'hours' }, el('i', { class: 'line', style: 'bottom:100%' }, el('span', {}, count(top))), el('i', { class: 'line', style: 'bottom:50%' }, el('span', {}, count(top / 2))));
  const bars = el('div', { class: 'hour-bars' });
  hours.forEach((n, h) => {
    const line = `${hourSpan(h)}: ${visits(n)}`;
    const bar = el('button', { type: 'button', class: h === peak ? 'hour peak' : 'hour', 'aria-label': line }, el('i', { style: `height:${(n / top) * 100}%` }));
    const say = () => (readout.textContent = `${line}.`);
    bar.addEventListener('pointerenter', say);
    bar.addEventListener('focus', say);
    bar.addEventListener('click', say);
    bars.append(bar);
  });
  plot.append(bars);
  plot.addEventListener('pointerleave', () => (readout.textContent = said));
  const ticks = el('div', { class: 'ticks', 'aria-hidden': 'true' }, ...[0, 6, 12, 18].map((h) => el('span', {}, hourName(h))));
  return panel('Peak hours, India time', 'Visits by the hour they began. Touch a bar for its number.', 'wide', readout, plot, ticks);
}

function rows(title: string, note: string, list: ReadonlyArray<{ name: string; n: number }>, most?: number): HTMLElement {
  const top = most ?? Math.max(1, ...list.map((r) => r.n));
  const ol = el('ol', { class: 'rows' }, ...list.map((r) => el('li', {}, el('span', { class: 'name' }, r.name), el('b', {}, count(r.n)), el('span', { class: 'track', 'aria-hidden': 'true' }, r.n > 0 && el('i', { style: `width:${(r.n / top) * 100}%` })))));
  return panel(title, note, '', list.length ? ol : el('p', { class: 'none' }, 'Nothing yet.'));
}
const named = <T extends string>(list: readonly Count<T>[], names: Readonly<Record<T, string>>, most = 10) => list.slice(0, most).map((c) => ({ name: names[c.id], n: c.n }));

function split(name: string, a: readonly [string, number], b: readonly [string, number]): HTMLElement {
  const all = a[1] + b[1];
  const part = ([what, n]: readonly [string, number], cls: string): Child => n > 0 && el('i', { class: cls, style: `flex-grow:${n}`, title: `${what}: ${count(n)}` }, share(n, all) >= 14 ? `${share(n, all)}%` : '');
  const key = ([what, n]: readonly [string, number], cls: string) => el('span', { class: 'key' }, el('i', { class: cls }), `${what} `, el('b', {}, count(n)));
  return el('div', { class: 'split' }, el('h3', {}, name), el('div', { class: 'split-bar', role: 'img', 'aria-label': `${a[0]} ${a[1]}, ${b[0]} ${b[1]}` }, part(a, 'one'), part(b, 'two')), el('div', { class: 'keys' }, key(a, 'one'), key(b, 'two')));
}
const of = (list: readonly Count[], id: string): number => list.find((c) => c.id === id)?.n ?? 0;

function recent(s: OpsSummary): HTMLElement {
  const items = s.recent.map((v) =>
    el('li', {},
      el('div', { class: 'visit-top' }, el('b', {}, spell(v.secs)), el('span', {}, whenIst(v.at)), el('code', {}, v.who)),
      el('p', {}, [v.device === 'mobile' ? 'Phone' : 'Computer', v.quality === 'fast' ? 'Fast' : 'Full', v.voice === 'local' ? 'Local' : 'General', ENTRY_NAMES[v.entry]].join(' \u00b7 ')),
      v.zones.length > 0 && el('p', {}, el('span', { class: 'dim' }, 'Went to '), v.zones.map((z) => ZONE_NAMES[z]).join(', ')),
      v.actions.length > 0 && el('p', {}, el('span', { class: 'dim' }, 'Played '), v.actions.map((a) => ACTION_NAMES[a]).join(', '))));
  return panel('Last 20 visits', 'The code is made from a random number in the browser. It names nobody.', 'wide', el('ol', { class: 'visits' }, ...items));
}

function panels(s: OpsSummary): HTMLElement[] {
  return [
    el('section', { class: 'kpis', 'aria-label': 'Summary' }, ...kpis(s).map((k) => el('div', { class: 'kpi' }, el('span', {}, k.label), el('b', {}, k.value), el('small', {}, k.note)))),
    hoursChart(s.hours),
    rows('How often people come', 'Viewers, by number of visits in this period.', TIMES_NAMES.map((name, i) => ({ name, n: s.times[i] }))),
    rows('Where they came from', 'Visits.', named(s.entries, ENTRY_NAMES)),
    rows('Top places', 'Visits that stayed there 3 seconds or more.', named(s.zones, ZONE_NAMES)),
    rows('Top activities', 'Visits that did it at least once.', named(s.actions, ACTION_NAMES)),
    panel('How they play', 'Visits.', 'wide splits',
      split('Device', ['Phone', of(s.devices, 'mobile')], ['Computer', of(s.devices, 'desktop')]),
      split('Graphics', ['Fast', of(s.qualities, 'fast')], ['Full', of(s.qualities, 'full')]),
      split('Voice', ['Local', of(s.voices, 'local')], ['General', of(s.voices, 'general')])),
    recent(s),
  ];
}

if (state.key) void load();
else gate();
