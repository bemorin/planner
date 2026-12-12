/**
 * /?open=<section>: a link that opens the planner on one of its sections, to
 * send to someone. Above all /?open=plan-year (short link: /plan-your-year),
 * which opens “Plan your year”; `&year=2027` picks the year when it is one
 * the session offers.
 *
 * Read once, as the planner loads (app.js, on the frame first-run setup is
 * handled), then taken out of the address (history.replaceState), like
 * ?help (src/features/help-link.js): a reload, a bookmark or the installed
 * app's next start opens the planner as usual.
 *
 * - A first run: first-run setup comes first; the section opens when setup
 *   finishes, in place of the planner tour (still offered later).
 * - Otherwise the section opens on the same frame, before the planner's
 *   entrance plays: the entrance finds a dialog open and steps aside.
 * - An unknown section is ignored: the planner opens as usual.
 */

export const OPEN_PARAM = 'open';
export const YEAR_PARAM = 'year';

/** The sections a link can open, by the name the address uses. */
export const LINKED_SECTIONS = Object.freeze(['plan-year', 'year-review', 'horizon', 'journal', 'stats', 'insights', 'settings', 'help']);

/** Other spellings people are likely to type, to the section they mean. */
const ALIASES = Object.freeze({
  'plan-your-year': 'plan-year',
  plan: 'plan-year',
  'year-plan': 'plan-year',
  review: 'year-review',
  'year-in-review': 'year-review',
  year: 'horizon',
  progress: 'stats',
  'time-stats': 'stats'
});

/**
 * What the address asks to open: { section, year } (year a number, or null),
 * or null when it asks for nothing the planner knows.
 */
export function linkedSection(search = '') {
  let params;
  try { params = new URLSearchParams(search || ''); } catch (_) { return null; }
  const asked = String(params.get(OPEN_PARAM) || '').trim().toLowerCase();
  const section = ALIASES[asked] || asked;
  if (!LINKED_SECTIONS.includes(section)) return null;
  const year = Number(params.get(YEAR_PARAM));
  return { section, year: Number.isInteger(year) && year >= 1970 && year <= 9999 ? year : null };
}

/** The address without ?open and ?year, as a path for history.replaceState (the rest of the query and the hash stay). */
export function addressWithoutSection(href) {
  const url = new URL(href);
  url.searchParams.delete(OPEN_PARAM);
  url.searchParams.delete(YEAR_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The link that opens `section` on the planner at `base` (its address, e.g. location.href). */
export function sectionLink(base, section, { year = null } = {}) {
  const url = new URL('./', base);
  url.search = '';
  url.hash = '';
  url.searchParams.set(OPEN_PARAM, section);
  if (year) url.searchParams.set(YEAR_PARAM, String(year));
  return url.href;
}

/**
 * Handles ?open once, as the planner loads: takes it (and ?year) out of the
 * address, then calls `open(section, year)` at once, or hands the request to
 * `later` on a first run (to open once setup finishes). Returns what was
 * asked ({ section, year }) or null.
 */
export function openSectionFromAddress({ open, later, firstRun = false, location = globalThis.location, history = globalThis.history } = {}) {
  const search = location?.search || '';
  const asked = linkedSection(search);
  if (!asked && !new URLSearchParams(search).has(OPEN_PARAM)) return null;
  try { history.replaceState(history.state, '', addressWithoutSection(location.href)); } catch (_) {}
  if (!asked) return null;
  if (firstRun) later?.(asked);
  else open?.(asked.section, asked.year);
  return asked;
}
