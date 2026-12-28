/* The places of the tool windows: the layout a window starts with, what is taken from a layout that was kept, and
   what a move does. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  defaultLayout,
  layoutFrom,
  moveTo,
  PLACE_NAMES,
  PLACES,
  PLACES_OF,
} from '../../src/core/client/portal/ide/window/places';

test('places: every side has two places, six in all, each with the name a JetBrains IDE gives it', () => {
  assert.deepEqual(PLACES, ['left-top', 'left-bottom', 'bottom-left', 'bottom-right', 'right-top', 'right-bottom']);
  assert.deepEqual(
    Object.entries(PLACES_OF).map(([side, places]) => side + ': ' + places.join(' ')),
    ['left: left-top left-bottom', 'bottom: bottom-left bottom-right', 'right: right-top right-bottom'],
  );
  assert.deepEqual(
    PLACES.map(place => PLACE_NAMES[place]),
    ['Left Top', 'Left Bottom', 'Bottom Left', 'Bottom Right', 'Right Top', 'Right Bottom'],
  );
});

test('places: a new window shows the Toolbox over the Properties, and every place shows a tool window of its own', () => {
  const [docked, shown] = defaultLayout();
  assert.deepEqual([docked.toolbox, docked.properties], ['right-top', 'right-bottom']);
  assert.deepEqual([shown['right-top'], shown['right-bottom']], ['toolbox', 'properties']);
  for (const place of PLACES) {
    if (shown[place]) {
      assert.deepEqual(docked[shown[place]], place, place);
    }
  }
  /* what is handed out is a copy: changing it leaves the next window as it was */
  docked.toolbox = 'left-bottom';
  shown['right-top'] = null;
  assert.deepEqual(defaultLayout()[0].toolbox, 'right-top');
  assert.deepEqual(defaultLayout()[1]['right-top'], 'toolbox');
});

test('places: a layout that was kept comes back as it was, with a place that showed nothing showing nothing', () => {
  const [docked, shown] = defaultLayout();
  moveTo(docked, shown, 'commit', 'left-bottom');
  moveTo(docked, shown, 'problems', 'bottom-right');
  shown['bottom-left'] = null;
  const kept = Object.fromEntries(PLACES.map(place => [place, shown[place] ?? '']));
  assert.deepEqual(layoutFrom({ ...docked }, kept), [docked, shown]);
});

test('places: a layout that was kept before a side had two groups starts anew', () => {
  const old = {
    explorer: 'left',
    commit: 'left',
    properties: 'bottom',
    toolbox: 'right',
    problems: 'right',
    agent: 'right',
    git: 'right',
  };
  assert.deepEqual(layoutFrom(old, { left: 'commit', right: 'git', bottom: 'properties' }), defaultLayout());
  /* and so does a window nothing was kept of */
  assert.deepEqual(layoutFrom({}, {}), defaultLayout());
});

test('places: a place shows only a tool window that is docked there, and a tool window nothing was kept of is where a new window has it', () => {
  const [docked, shown] = layoutFrom(
    { explorer: 'left-top', git: 'right-bottom', properties: 'left-bottom', nothing: 'left-top' },
    { 'left-top': 'git', 'right-bottom': 'git', 'left-bottom': 'properties', 'bottom-left': 'git', 'right-top': '' },
  );
  assert.deepEqual(docked.git, 'right-bottom');
  assert.deepEqual(docked.toolbox, 'right-top');
  assert.deepEqual(Object.keys(docked).includes('nothing'), false);
  assert.deepEqual(shown, {
    'left-top': null,
    'left-bottom': 'properties',
    'bottom-left': null,
    'bottom-right': null,
    'right-top': null,
    'right-bottom': 'git',
  });
  /* a place nothing was kept of shows what a new window shows there, unless that is docked elsewhere now */
  const [, sparse] = layoutFrom({ git: 'right-top' }, {});
  assert.deepEqual([sparse['bottom-left'], sparse['right-top']], [null, 'toolbox']);
});

test('places: a tool window that moves shows where it goes, and the place it leaves shows another of its own or nothing', () => {
  const [docked, shown] = defaultLayout();
  moveTo(docked, shown, 'toolbox', 'left-bottom');
  assert.deepEqual([docked.toolbox, shown['left-bottom'], shown['right-top']], ['left-bottom', 'toolbox', 'problems']);
  /* one that was not showing moves without changing what the place it leaves shows */
  moveTo(docked, shown, 'agent', 'bottom-right');
  assert.deepEqual([shown['right-top'], shown['bottom-right']], ['problems', 'agent']);
  /* the last one of a place leaves it empty */
  moveTo(docked, shown, 'git', 'bottom-right');
  assert.deepEqual([shown['bottom-left'], shown['bottom-right']], [null, 'git']);
  /* and a move to where it is changes nothing */
  shown['bottom-right'] = 'agent';
  moveTo(docked, shown, 'git', 'bottom-right');
  assert.deepEqual(shown['bottom-right'], 'agent');
});
