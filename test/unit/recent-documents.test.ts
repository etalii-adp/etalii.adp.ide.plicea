/* The order the Switcher lists the open documents in, and the line it starts at (portal/ide/documents/switcher/recent-documents.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  byLastShown,
  type Place,
  shownFirst,
  startsAt,
  stepped,
} from '../../src/core/client/portal/ide/documents/switcher/recent-documents';
import { pressesOf, withShift } from '../../src/core/client/portal/keys';

const at = (id: string, group = 'g1'): Place => ({ group, id });
const ids = (places: readonly Place[]): string => places.map(one => `${one.group}:${one.id}`).join(' ');

test('the document shown last is first, once for each group it is in', () => {
  let places: Place[] = [];
  for (const one of [at('a'), at('b'), at('a', 'g2'), at('a')]) {
    places = shownFirst(places, one);
  }
  assert.equal(ids(places), 'g1:a g2:a g1:b');
});

test('the tabs are listed by when they were shown, and those not shown yet after them in the order of the tabs', () => {
  const tabs = [at('a'), at('b'), at('c'), at('d')];
  assert.equal(ids(byLastShown(tabs, [at('c'), at('gone'), at('a')])), 'g1:c g1:a g1:b g1:d');
});

test('it starts at the document that showed before, or at the last one to go back', () => {
  const tabs = [at('a'), at('b'), at('c')];
  assert.equal(startsAt(tabs, at('a'), true), 1);
  assert.equal(startsAt(tabs, at('a'), false), 2);
  assert.equal(startsAt([at('a')], at('a'), true), 0, 'the only one there is');
  assert.equal(startsAt([], at('a'), true), 0);
});

test('a step goes round', () => {
  assert.equal(stepped(2, 1, 3), 0);
  assert.equal(stepped(0, -1, 3), 2);
  assert.equal(stepped(0, 1, 0), 0);
});

test('the keys that go back are those that go on, with Shift', () => {
  assert.equal(withShift('Ctrl+Tab, Alt+Q'), 'Shift+Ctrl+Tab, Shift+Alt+Q');
  assert.equal(withShift('Ctrl+Shift+E'), '');
  assert.deepEqual(pressesOf(withShift('Ctrl++')), [['Shift', 'Ctrl', '+']]);
});
