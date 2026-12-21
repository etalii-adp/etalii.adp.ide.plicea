/* The breakpoints of a project as debugging keeps them: by file, each line once and in order, set and taken away by a
   click, kept after each change, and read back from what was kept, of which what is no breakpoint is left out. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Breakpoints, type Kept } from '../client/breakpoints';

test('a click sets a breakpoint on a line, another takes it away, and each change is kept', () => {
  const kept: Array<Kept | null> = [];
  const points = new Breakpoints(null, one => kept.push(one));
  assert.deepEqual(points.toggle('src/App/Program.cs', 16), [16]);
  assert.deepEqual(points.toggle('src/App/Program.cs', 4), [4, 16]);
  assert.deepEqual(points.toggle('src/Lib/Feeder.cs', 9), [9]);
  assert.deepEqual(points.all(), [
    ['src/App/Program.cs', [4, 16]],
    ['src/Lib/Feeder.cs', [9]],
  ]);
  assert.deepEqual(points.toggle('src/App/Program.cs', 16), [4]);
  assert.deepEqual(points.remove('src/Lib/Feeder.cs', 9), []);
  assert.deepEqual(points.lines('src/Lib/Feeder.cs'), []);
  assert.deepEqual(kept.at(-1), { 'src/App/Program.cs': [4] });
  /* the last one taken away forgets them */
  points.toggle('src/App/Program.cs', 4);
  assert.equal(kept.at(-1), null);
});

test('what was kept is read back as breakpoints, and what is none is left out', () => {
  const points = new Breakpoints({ 'a.cs': [9, 2, 2, 0, -1, 1.5, 'x'], 'b.cs': 'no', 'c.cs': [] }, () => undefined);
  assert.deepEqual(points.all(), [['a.cs', [2, 9]]]);
  for (const nothing of [null, 'text', [1, 2], 7]) {
    assert.deepEqual(new Breakpoints(nothing, () => undefined).all(), []);
  }
});
