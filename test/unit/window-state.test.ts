/* The window's state as signals and the parts that show it (etalii.adp spec 109, T043, FR-017, FR-021): a part is
   drawn again when something it read changed, once for a batch, and at no other time; a part that went without
   something the page asked for is drawn when it arrives, and no other. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import './no-page';
import { arrived, part, waitsHere } from '../../src/core/client/portal/ide/window/parts';
import {
  changes,
  fillState,
  NOT_OPEN,
  state,
  unbindState,
  update,
  type State,
} from '../../src/core/client/portal/ide/state';
import type { Item } from '../../src/core/client/portal/ide/types';
import { standIn } from '../support/stand-in';

const stops: Array<() => void> = [];
afterEach(() => {
  for (const stop of stops.splice(0)) {
    stop();
  }
  unbindState();
});

const item = (id: string): Item => standIn<Item>({ id, name: id });
function open(): void {
  const root = item('root');
  fillState(
    {
      selected: root,
      document: root,
      tabs: [root],
      editors: { group: 'g0', tabs: [root], document: root },
      expanded: new Set(['root']),
      documentModes: {},
      search: '',
      inspected: null,
      renaming: null,
      views: {},
      ownViews: new Set(),
      canvasLevel: null,
      fitCanvas: null,
      animated: false,
      commitMessage: undefined,
      shownSeverities: { error: true, warning: true, info: true },
      docks: standIn<State['docks']>(),
      active: standIn<State['active']>(),
      windowDocuments: [],
      git: { root: '*', branch: null, user: null, days: null, search: '', selected: '', selectedOf: '' },
      runTarget: null,
      conversationId: '',
      showsConversations: false,
      redrawn: { view: 0, sheet: 0, page: 0 },
    },
    false,
  );
}
/* registers a part that reads what read() reads, and counts how often it was drawn */
function counted(name: Parameters<typeof part>[0], read: () => unknown): () => number {
  let runs = 0;
  stops.push(
    part(name, () => {
      read();
      runs++;
    }),
  );
  return () => runs;
}

test('a read of the state before the project is open throws, and says so', () => {
  assert.throws(() => state.selected, { message: NOT_OPEN });
  assert.throws(() => state.search, { message: NOT_OPEN });
  open();
  assert.equal(state.selected.id, 'root');
});

test('a change of one remembered thing draws the parts that read it, and no other', () => {
  open();
  const explorer = counted('explorer', () => state.search);
  const agent = counted('agent', () => state.conversationId);
  assert.deepEqual([explorer(), agent()], [1, 1], 'a part is drawn once when it is registered');
  state.search = 'grid';
  assert.deepEqual([explorer(), agent()], [2, 1]);
  state.conversationId = 'c1';
  assert.deepEqual([explorer(), agent()], [2, 2]);
  /* the same value again is no change */
  state.search = 'grid';
  assert.deepEqual([explorer(), agent()], [2, 2]);
});

test('two parts that read the same thing are each drawn once for its change', () => {
  open();
  const explorer = counted('explorer', () => state.selected);
  const properties = counted('properties', () => [state.selected, state.selected]);
  state.selected = item('a');
  assert.deepEqual([explorer(), properties()], [2, 2]);
});

test('several changes in one batch draw a part once', () => {
  open();
  const title = counted('title', () => [state.selected, state.document, state.tabs]);
  const a = item('a');
  changes(() => {
    state.selected = a;
    state.document = a;
    state.tabs = [...state.tabs, a];
  });
  assert.equal(title(), 2);
});

test('a part that went without something the page asked for is drawn when it arrives, and no other is', () => {
  open();
  let here = false;
  let waited = 0;
  const status = counted('status', () => {
    if (!here && waitsHere()) {
      waited++;
    }
  });
  const git = counted('git', () => state.git);
  here = true;
  arrived();
  assert.deepEqual([status(), git(), waited], [2, 1, 1]);
  /* it did not wait this time, so what arrives next draws nothing */
  arrived();
  assert.deepEqual([status(), git()], [2, 1]);
});

test('a list, a set or a record is replaced by update, and an update that changes nothing draws nothing', () => {
  open();
  const explorer = counted('explorer', () => state.expanded);
  const before = state.expanded;
  update('expanded', set => void set.add('a'));
  assert.notEqual(state.expanded, before, 'the set was changed in place');
  assert.deepEqual([...state.expanded], ['root', 'a']);
  assert.equal(explorer(), 2);
  update('expanded', set => void set.add('a'));
  assert.equal(explorer(), 2);
});
