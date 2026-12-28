/* The Commit tool window without a page: the changelists and the files git does not track as it lists them, the rows
   that show of them, which files a row stands for, what the menu of a row offers, and what it asks of git. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import '../../../../../../test/support/no-page';
import { standIn } from '../../../../../../test/support/stand-in';
import type {
  ChangedFile,
  Changelist,
  Item,
  MenuEntry,
  PageReach,
  ProjectStorage,
} from '../../../../../core/client/portal/tool/kit';
import { nth, present } from '../../../../../core/platform/present';
import { reachOf } from '../../../ide-git/0.0.1/client/reach';
import {
  allNew,
  chooses,
  choosesAsBefore,
  closesRow,
  everyChange,
  everyChosen,
  filesOf,
  listed,
  opensEveryRow,
  shownOf,
  ticked,
  trackedOf,
} from '../client/commit';
import { type CommitLine, byRepository, countOf, movedFrom, rowClass } from '../client/commit-shared';
import { rowEntries } from '../client/render-commit/commit-shared';
import { firstLine } from '../client/text-of';

const item = (id: string, more: Partial<Item> = {}): Item => standIn<Item>({ id, name: id, ...more });
const file = (name: string, vcs: ChangedFile['vcs'], changelist = 'changes'): ChangedFile =>
  standIn<ChangedFile>({ file: name, vcs, changelist });
const changelist = (id: string, active = false): Changelist => ({ id, name: id, active });

const PLAN = item('plan');
const CODE = item('code');
const SHARED = item('shared');

/* what git says, which each test may change, and what was asked of it */
const said = { linked: false, changelists: [changelist('changes', true), changelist('later')] };
let asked: Array<readonly unknown[]> = [];
const asks =
  (name: string) =>
  (...args: readonly unknown[]): Promise<{ ok: true }> => {
    asked.push([name, ...args]);
    return Promise.resolve({ ok: true });
  };
const git = standIn<ProjectStorage['git']>({
  get changelists() {
    return said.changelists;
  },
  get linked() {
    return [{ id: 'link', name: 'Design system', editable: said.linked }];
  },
  get changes() {
    return [
      { root: '', item: PLAN, files: [file('plan.md', 'M'), file('old.md', 'D', 'later')] },
      { root: '', item: CODE, files: [file('new.ts', 'A', 'gone')] },
      { root: 'link', item: SHARED, files: [file('tokens.css', 'M')] },
    ];
  },
  unversioned: [{ root: '', item: CODE, files: [file('scratch.ts', 'U')] }],
  add: asks('add'),
  setActiveChangelist: asks('setActiveChangelist'),
  removeChangelist: asks('removeChangelist'),
});
reachOf(
  standIn<PageReach>({
    project: () => standIn<ProjectStorage>({ git, info: { name: 'Atlas' } }),
    act: (command: Promise<unknown>) => command,
    own: () => ({ read: () => undefined, changed: () => undefined }),
    model: {
      byId: (id: string) => [PLAN, CODE, SHARED].find(one => one.id === id),
      storedAsFiles: () => false,
      asText: () => true,
    },
  }),
);

beforeEach(() => {
  said.linked = false;
  said.changelists = [changelist('changes', true), changelist('later')];
  asked = [];
  opensEveryRow();
  for (const key of everyChosen()) {
    choosesAsBefore(key);
  }
});

const names = (lines: readonly CommitLine[]): string[] =>
  lines.map(
    line => line.file?.file ?? line.group?.item.id ?? (line.repository ? `[${line.list.repository}]` : line.list.name),
  );
const lineOf = (key: string): CommitLine =>
  present(
    shownOf(listed()).find(line => line.key === key),
    key,
  );
const labels = (entries: readonly MenuEntry[]): string[] =>
  entries.flatMap(one => (one && one !== '-' && 'label' in one ? [String(one.label)] : []));
const entry = (entries: readonly MenuEntry[], label: string): { disabled?: string | null; action: () => void } =>
  standIn(
    present(
      entries.find(one => one && one !== '-' && 'label' in one && one.label === label),
      label,
    ) as object,
  );

test('every changelist is listed with its files, one whose changelist is gone in the active one, and what git does not track last', () => {
  assert.deepEqual(names(shownOf(listed())), [
    ...['changes', 'plan', 'plan.md', 'code', 'new.ts'],
    ...['later', 'plan', 'old.md'],
    ...['Unversioned Files', 'code', 'scratch.ts'],
  ]);
  assert.equal(countOf(listed()), 4, 'the change of a link that is only read is not one to commit');
  said.changelists = [];
  assert.deepEqual(
    listed().map(list => [list.name, list.active, countOf([list])]),
    [
      ['Changes', true, 3],
      ['Unversioned Files', false, 1],
    ],
    'a project without changelists has one, which holds every change',
  );
});

test('a repository a link reads has its own changelists under its name, and then the project has a row of its own too', () => {
  said.linked = true;
  assert.deepEqual(
    byRepository(listed()).map(one => [one.repository, one.root, one.lists.map(({ list }) => list.name)]),
    [
      ['Atlas', '', ['changes', 'later', 'Unversioned Files']],
      ['Design system', 'link', ['changes']],
    ],
  );
  closesRow('r:');
  assert.deepEqual(names(shownOf(listed())), ['[Atlas]', '[Design system]', 'changes', 'shared', 'tokens.css']);
  const atlas = lineOf('r:');
  assert.equal(rowClass(atlas), 'cm-r');
  assert.equal(rowClass(lineOf('l:link:changes')), 'cm-l on cm-u');
  /* the whole repository, and what of it can be rolled back: a file git does not track has no change to take back */
  assert.equal(filesOf(listed(), atlas.row).length, 4);
  assert.deepEqual(
    trackedOf(listed(), '').map(one => one.file),
    ['plan.md', 'new.ts', 'old.md'],
  );
});

test('nothing is in the next commit until it is ticked, and every row over a file counts its tick', () => {
  assert.deepEqual(lineOf('l::changes').ticks, [false, false]);
  chooses('code/new.ts', true);
  assert.equal(ticked('code', 'new.ts'), true);
  assert.deepEqual(lineOf('l::changes').ticks, [false, true]);
  assert.deepEqual(lineOf('g::changes:code').ticks, [true]);
  assert.deepEqual(lineOf('f::changes:code/new.ts').ticks, [true]);
  closesRow('g::changes:code');
  assert.deepEqual(names(shownOf(listed())).slice(0, 5), ['changes', 'plan', 'plan.md', 'code', 'later']);
  assert.deepEqual(lineOf('g::changes:code').ticks, [true], 'a closed row still says what is under it');
});

test('a row stands for the files under it, and only new files can be deleted', () => {
  const lists = listed();
  const of = (key: string): string[] => filesOf(lists, lineOf(key).row).map(one => one.file);
  assert.deepEqual(of('l::changes'), ['plan.md', 'new.ts']);
  assert.deepEqual(of('g::changes:plan'), ['plan.md']);
  assert.deepEqual(of('f::changes:code/new.ts'), ['new.ts']);
  assert.deepEqual(
    everyChange().map(one => one.file),
    ['plan.md', 'old.md', 'new.ts', 'tokens.css'],
  );
  const news = (key: string): boolean => allNew(lineOf(key).list, filesOf(lists, lineOf(key).row));
  assert.deepEqual(['l::changes', 'f::changes:plan/plan.md', 'f::changes:code/new.ts', 'l::'].map(news), [
    false,
    false,
    true,
    true,
  ]);
});

test('the menu of a row offers what its files allow, and says why not of the rest', () => {
  const lists = listed();
  const menuOf = (key: string): MenuEntry[] => rowEntries(lists, lineOf(key));
  assert.ok(!labels(menuOf('f::changes:plan/plan.md')).includes('Delete'), 'a file that was committed is not deleted');
  const fresh = menuOf('f::changes:code/new.ts');
  assert.ok(labels(fresh).includes('Delete'));
  const under = present(
    fresh.find(one => one && one !== '-' && 'label' in one && one.label === 'Git'),
    'Git',
  ) as { submenu: MenuEntry[] };
  assert.equal(entry(under.submenu, 'Show History').disabled, 'This file is not committed yet');
  const untracked = menuOf('f:::code/scratch.ts');
  assert.ok(labels(untracked).includes('Add to VCS') && !labels(untracked).includes('Rollback'));
  entry(untracked, 'Add to VCS').action();
  assert.deepEqual(asked, [['add', [{ item: CODE, file: 'scratch.ts', vcs: 'U' }]]]);
});

test('the active changelist can be neither set active again nor deleted, and another one can', () => {
  const active = rowEntries(listed(), lineOf('l::changes'));
  assert.match(String(entry(active, 'Set Active Changelist').disabled), /is the active/);
  assert.match(String(entry(active, 'Delete Changelist').disabled), /set another one active first/);
  const other = rowEntries(listed(), lineOf('l::later'));
  entry(other, 'Set Active Changelist').action();
  entry(other, 'Delete Changelist').action();
  assert.deepEqual(asked, [
    ['setActiveChangelist', 'later'],
    ['removeChangelist', 'later'],
  ]);
  /* the menu of a repository rolls back only where git tracks a change of it */
  said.linked = true;
  const repository = rowEntries(listed(), lineOf('r:link'));
  assert.equal(entry(repository, 'Rollback').disabled, null);
});

test('a file that moved says from where, and a long message is cut to a line of the menu', () => {
  assert.equal(movedFrom('b.md', 'docs/a.md'), 'renamed from docs/a.md');
  assert.equal(movedFrom('a.md', 'docs/old/a.md'), 'moved from docs/old');
  assert.equal(movedFrom('a.md', 'a.md'), 'moved from the root folder');
  assert.equal(firstLine('Add a plan\n\nWith a reason'), 'Add a plan');
  const cut = firstLine('x'.repeat(80));
  assert.equal(cut.length, 60);
  assert.equal(nth([...cut], 59), '…');
});
