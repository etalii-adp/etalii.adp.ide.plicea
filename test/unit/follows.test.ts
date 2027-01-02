/* What a check follows (src/core/platform/service/follows.ts): each file it read or looked for and each folder it
   listed, so that a change says which checks are made again, however the change is named. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Changes, Follows } from '../../src/core/platform/service/follows';

const touched = (follows: Follows, ...paths: string[]): string[] => [...follows.touchedBy(new Changes(paths))].sort();

test('a check is made again when a file it read changed, and when one it looked for is there', () => {
  const follows = new Follows();
  const a = follows.begin('a.md');
  a.reads('pics/one.png');
  a.reads('pics/none.png');
  follows.begin('b.md').reads('other.md');
  assert.deepEqual(touched(follows, 'pics/one.png'), ['a.md']);
  assert.deepEqual(touched(follows, 'pics/none.png'), ['a.md']);
  assert.deepEqual(touched(follows, 'other.md', 'pics/one.png'), ['a.md', 'b.md']);
  assert.deepEqual(touched(follows, 'pics/two.png', 'pics/one.png.bak', 'pi'), []);
});

test('a folder that is renamed, and one of which nothing says what changed in it, touch what was read in it', () => {
  const follows = new Follows();
  follows.begin('a.md').reads('docs/pics/one.png');
  follows.begin('b.md').reads('side/two.png');
  assert.deepEqual(touched(follows, 'docs'), ['a.md']);
  assert.deepEqual(touched(follows, 'docs/pics'), ['a.md']);
  assert.deepEqual(touched(follows, 'docs/.'), ['a.md']);
  assert.deepEqual(touched(follows, '.'), ['a.md', 'b.md']);
  assert.deepEqual(touched(follows, 'doc/.', 'sid'), []);
});

test('a check that listed a folder is made again for anything in it but what it leaves out', () => {
  const follows = new Follows();
  const src = follows.begin('src');
  src.lists('src', path => path.startsWith('src/out/'));
  assert.deepEqual(touched(follows, 'src/new.ts'), ['src']);
  assert.deepEqual(touched(follows, 'src/deep/.'), ['src']);
  assert.deepEqual(touched(follows, '.'), ['src']);
  assert.deepEqual(touched(follows, 'src/out/made.js', 'readme.md', 'srcs/a.ts'), []);
  assert.deepEqual(touched(follows, 'src'), [], 'what is new in it is named by itself');
  follows.begin('').lists('');
  assert.deepEqual(touched(follows, 'readme.md'), ['']);
});

test('a check that begins anew follows what it reads now, and one that was replaced notes nothing more', () => {
  const follows = new Follows();
  const was = follows.begin('a.md');
  was.reads('one');
  const now = follows.begin('a.md');
  was.reads('late');
  now.reads('two');
  assert.deepEqual(touched(follows, 'one', 'late'), []);
  assert.deepEqual(touched(follows, 'two'), ['a.md']);
  follows.forget('a.md');
  assert.deepEqual(touched(follows, 'two', '.'), []);
  follows.begin('b.md').lists('');
  follows.begin('c.md').reads('one');
  follows.clear();
  assert.deepEqual(touched(follows, '.'), []);
});
