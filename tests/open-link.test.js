import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LINKED_SECTIONS, addressWithoutSection, linkedSection, openSectionFromAddress, sectionLink } from '../src/features/open-link.js';
import { parseRedirects, redirectFor } from '../scripts/redirects.mjs';
import { cleanHref } from '../src/ui/back-stack.js';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

function page(href) {
  const url = new URL(href);
  const calls = [];
  return {
    calls,
    location: { href: url.href, search: url.search },
    history: { state: { kept: true }, replaceState: (state, _title, path) => calls.push({ state, path }) }
  };
}

test('?open names a section the planner knows; ?year picks the year', () => {
  assert.ok(LINKED_SECTIONS.includes('plan-year'));
  assert.deepEqual(linkedSection('?open=plan-year'), { section: 'plan-year', year: null });
  assert.deepEqual(linkedSection('?open=plan-year&year=2027'), { section: 'plan-year', year: 2027 });
  assert.deepEqual(linkedSection('?open=Plan-Your-Year'), { section: 'plan-year', year: null }, 'other spellings, any case');
  assert.deepEqual(linkedSection('?open=plan'), { section: 'plan-year', year: null });
  assert.deepEqual(linkedSection('?open=journal&year=abc'), { section: 'journal', year: null });
  assert.equal(linkedSection('?open=nowhere'), null);
  assert.equal(linkedSection('?help'), null);
  assert.equal(linkedSection(''), null);
  assert.equal(linkedSection(undefined), null);
});

test('?open and ?year leave the address; the rest of the query and the hash stay', () => {
  assert.equal(addressWithoutSection('https://planner.example/?open=plan-year&year=2027'), '/');
  assert.equal(addressWithoutSection('https://planner.example/?open=plan-year&theme=dark#today'), '/?theme=dark#today');
  assert.equal(cleanHref('https://planner.example/?open=plan-year&year=2027'), '/', 'and never come back through Back');
});

test('the link to send: the planner’s own address with ?open', () => {
  assert.equal(sectionLink('https://planner.example/?help#x', 'plan-year'), 'https://planner.example/?open=plan-year');
  assert.equal(sectionLink('https://planner.example/index.html', 'plan-year', { year: 2027 }), 'https://planner.example/?open=plan-year&year=2027');
});

test('the section opens at once, or after first-run setup', () => {
  const opened = [];
  const later = [];
  const open = (section, year) => opened.push([section, year]);
  const shared = page('https://planner.example/?open=plan-year&year=2027');
  assert.deepEqual(openSectionFromAddress({ open, later: asked => later.push(asked), location: shared.location, history: shared.history }), { section: 'plan-year', year: 2027 });
  assert.deepEqual(opened, [['plan-year', 2027]]);
  assert.deepEqual(shared.calls, [{ state: { kept: true }, path: '/' }]);

  const fresh = page('https://planner.example/?open=plan-year');
  openSectionFromAddress({ open, later: asked => later.push(asked), firstRun: true, location: fresh.location, history: fresh.history });
  assert.equal(opened.length, 1, 'nothing over setup');
  assert.deepEqual(later, [{ section: 'plan-year', year: null }]);
  assert.equal(fresh.calls.length, 1, 'the address is cleaned all the same');

  const unknown = page('https://planner.example/?open=nowhere&theme=dark');
  assert.equal(openSectionFromAddress({ open, location: unknown.location, history: unknown.history }), null);
  assert.deepEqual(unknown.calls.map(call => call.path), ['/?theme=dark'], 'an unknown section only leaves the address');

  const plain = page('https://planner.example/?help');
  assert.equal(openSectionFromAddress({ open, location: plain.location, history: plain.history }), null);
  assert.deepEqual(plain.calls, []);

  const locked = page('https://planner.example/?open=journal');
  locked.history.replaceState = () => { throw new Error('SecurityError'); };
  openSectionFromAddress({ open, location: locked.location, history: locked.history });
  assert.deepEqual(opened.at(-1), ['journal', null], 'a refused replaceState never stops the section');
});

test('the planner reads ?open on the frame of first-run setup; the section waits for setup to finish', () => {
  const app = read('app.js');
  assert.match(app, /import \{ openSectionFromAddress \} from '\.\/src\/features\/open-link\.js';/);
  assert.match(app, /openSectionFromAddress\(\{ firstRun, open: openLinkedSection, later: asked => \{ linkAfterSetup = asked; \} \}\);/);
  assert.match(app, /startTour: \(\) => \(linkAfterSetup \? openLinkedSection\(linkAfterSetup\.section, linkAfterSetup\.year\) : tour\.startWhenIdle\(\)\)/);
  assert.ok(app.indexOf('openSectionFromAddress({') < app.indexOf('showPlanner({'));
  for (const section of LINKED_SECTIONS) assert.match(app, new RegExp(`'?${section}'?: `), `${section} has an opener`);
  assert.match(read('sw.js'), /'\.\/src\/features\/open-link\.js'/, 'offline too');
});

test('/plan-your-year is the short link to send', () => {
  const rules = parseRedirects(read('_redirects'));
  for (const path of ['/plan-your-year', '/plan-your-year/']) {
    assert.deepEqual(redirectFor(rules, path, ''), { status: 302, location: '/?open=plan-year' }, path);
  }
});
