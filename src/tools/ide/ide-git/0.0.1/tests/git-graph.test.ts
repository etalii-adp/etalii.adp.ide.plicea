/* The graph of the Git log and the labels on its commits (src/tools/ide/ide-git/0.0.1/client/git-graph.ts), from commits alone. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commitKey, graphOf, labelsOf, rowFinder, ROW_HEIGHT } from '../client/git-graph';
import type { Commit, GitRef } from '../../../../../core/client/portal/tool/kit';
import { standIn } from '../../../../../../test/support/stand-in';
import { nth } from '../../../../../core/platform/present';

const commit = (hash: string, lane: number, parents: string[], parentLanes: number[] = [], root = ''): Commit =>
  standIn<Commit>({
    hash,
    full: hash,
    root,
    lane,
    parents,
    parentLanes,
    message: hash,
    author: 'a',
    committer: '',
    at: new Date(0),
    touched: [],
  });
const ref = (name: string, hash: string, kind: string): GitRef => standIn<GitRef>({ name, hash, kind });

/* a merge of a side branch: m has the parents a (lane 0) and s (lane 1), which both come from b */
const LOG = [commit('m', 0, ['a', 's']), commit('s', 1, ['b']), commit('a', 0, ['b']), commit('b', 0, [])];

test('a commit is found by its repository and its hash, however git abbreviates its parent', () => {
  const rowOf = rowFinder([commit('abcdef1', 0, []), commit('abcdef1', 0, [], [], 'link'), commit('1234567', 0, [])]);
  assert.equal(rowOf('', 'abcdef1'), 0);
  assert.equal(rowOf('link', 'abcdef1'), 1);
  assert.equal(rowOf('', '1234'), 2, 'a parent that is abbreviated shorter');
  assert.equal(rowOf('', '123456789'), 2, 'a parent that is abbreviated longer');
  assert.equal(rowOf('link', '1234567'), undefined, 'a commit of another repository');
});

test('the graph has a dot a commit and a line to each parent, in the lane the line runs in', () => {
  const graph = graphOf(LOG, true, false);
  assert.equal(graph.height, 4 * ROW_HEIGHT);
  assert.deepEqual(
    graph.dots.map(dot => [dot.x, dot.y]),
    [
      [14, 13],
      [28, 39],
      [14, 65],
      [14, 91],
    ],
  );
  assert.equal(graph.width, 64, 'two lanes fit the narrowest graph');
  assert.deepEqual(
    graph.lines.map(line => line.d),
    [
      /* m to a, straight down its own lane */
      'M14 13L14 65',
      /* m to s: out into the lane of s, and down it to s */
      'M14 13C14 26 28 26 28 39L28 39',
      /* s to b, down its lane and then over into the lane of b */
      'M28 39L28 65C28 78 14 78 14 91',
      'M14 65L14 91',
    ],
  );
  assert.deepEqual(
    graph.lines.map(line => line.colour),
    ['var(--blue)', 'var(--green)', 'var(--green)', 'var(--blue)'],
  );
  /* the lane the storage names for a line is the one it runs in, and makes the graph as wide as it needs */
  const wide = graphOf([commit('m', 0, ['b'], [5]), commit('x', 0, []), commit('b', 0, [])], true, false);
  assert.equal(nth(wide.lines, 0).d, 'M14 13C14 26 84 26 84 39L84 39C84 52 14 52 14 65');
  assert.equal(wide.width, 84 + 22);
  /* no row between a commit and its parent for the lane the line runs in: straight from the one into the other */
  const near = graphOf([commit('m', 0, ['b'], [2]), commit('b', 1, [])], true, false);
  assert.equal(nth(near.lines, 0).d, 'M14 13C14 26 28 26 28 39');
});

test('a parent that is not read has a line to the end only where there is more to read, and a log that is kept to something has no lines', () => {
  const cut = LOG.slice(0, 3);
  assert.equal(graphOf(cut, true, false).lines.length, 2);
  const more = graphOf(cut, true, true);
  assert.equal(more.lines.length, 4);
  assert.equal(nth(more.lines, 2).d, `M28 39L28 ${3 * ROW_HEIGHT}`);
  const kept = graphOf(LOG, false, true);
  assert.deepEqual(kept.lines, []);
  assert.ok(
    kept.dots.every(dot => dot.x === 14),
    'every commit is in the first lane',
  );
});

test('the labels of a commit are the branches and tags at it in its repository, the one that is checked out marked', () => {
  const labels = labelsOf([
    {
      root: '',
      refs: [ref('main', 'm', 'local'), ref('origin/main', 'm', 'remote'), ref('v1', 'b', 'tag')],
      head: 'main',
    },
    { root: 'link', refs: [ref('main', 'm', 'local')], head: 'v2' },
  ]);
  assert.deepEqual(labels.get(commitKey('', 'm')), [
    { name: 'main', head: true, colour: 'green' },
    { name: 'origin/main', head: false, colour: 'purple' },
  ]);
  assert.deepEqual(labels.get(commitKey('', 'b')), [{ name: 'v1', head: false, colour: 'yellow' }]);
  assert.deepEqual(labels.get(commitKey('link', 'm')), [{ name: 'main', head: false, colour: 'blue' }]);
});
