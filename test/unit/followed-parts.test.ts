/* Where the parts of a file went that says of few of them what they are called (portal/tool/kit/together/followed-parts.ts), as
   a drawing or a scene of another program: a part is known again by its id, by what the file holds of it, and by where
   it lies. And what an editor makes of it (ide/tools/tool-parts/followed.ts, documents.ts): what a change is about is asked
   for in the document it is made of, over every change since, and a change of what is gone is not made. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type FilePart, followParts } from '../../src/core/client/portal/tool/kit/together/followed-parts';
import { followSteps, namedBy, unlessGone } from '../../src/core/client/portal/ide/tools/tool-parts/followed';

/* a document whose parts are called by their places: '0', '1', and '0.0' for one that '0' holds */
interface Part {
  says: string;
  id?: string;
  fixed?: boolean;
  holds?: Part[];
}
interface File {
  parts: Part[];
}
const follow = followParts<File>(doc => {
  const all: FilePart[] = [];
  const read = (parts: File['parts'], within: string | undefined): void => {
    for (const [at, { holds, ...part }] of parts.entries()) {
      const element = within === undefined ? String(at) : `${within}.${at}`;
      all.push({ ...part, element, within });
      read(holds ?? [], element);
    }
  };
  read(doc.parts as Part[], undefined);
  return all;
});
const file = (...parts: Array<Part | string>): File => ({
  parts: parts.map(part => (typeof part === 'string' ? { says: part } : part)),
});
const went = (from: File, to: File, ...elements: string[]): Array<string | undefined> =>
  elements.map(element => follow(from, to).at(element));

test('a part without an id is where it went when one before it was added or taken away', () => {
  const was = file('red circle', 'blue square', 'long line');
  assert.deepEqual(went(was, file('new', 'red circle', 'blue square', 'long line'), '0', '1', '2'), ['1', '2', '3']);
  assert.deepEqual(went(was, file('blue square', 'long line'), '0', '1', '2'), [undefined, '0', '1']);
  assert.equal(follow(was, file('red circle', 'blue square', 'long line', 'new')).still, true);
});

test('a part that was changed is the one between the same neighbours', () => {
  const was = file('red circle', 'blue square', 'long line');
  const now = file('new', 'red circle', 'green square', 'long line');
  assert.deepEqual(went(was, now, '0', '1', '2'), ['1', '2', '3']);
});

test('what was put in the place of a part that is gone is not taken for it', () => {
  assert.deepEqual(went(file('red circle', 'x'), file('A quite other text', 'x'), '0'), [undefined]);
});

test('the same parts in two groups are told apart by the group they are in', () => {
  const twins = (first: string, second: string): File =>
    file({ says: first, id: 'one', holds: [{ says: 'dot' }] }, { says: second, id: 'two', holds: [{ says: 'dot' }] });
  const swapped = file(
    { says: 'b', id: 'two', holds: [{ says: 'dot' }] },
    { says: 'a', id: 'one', holds: [{ says: 'dot' }] },
  );
  assert.deepEqual(went(twins('a', 'b'), swapped, '0.0', '1.0'), ['1.0', '0.0']);
});

test('a part that was put into a group is known again there', () => {
  const now = file({ says: 'group', holds: [{ says: 'red circle' }] }, 'long line');
  assert.deepEqual(went(file('red circle', 'long line'), now, '0', '1'), ['0.0', '1']);
});

test('a part whose id was changed is known by what it says, unless its id is never changed', () => {
  const was = (fixed: boolean): File => file({ says: 'red circle', id: 'a', fixed });
  const now = file('new', { says: 'red circle', id: 'b' });
  assert.deepEqual(went(was(false), now, '0'), ['1']);
  assert.deepEqual(went(was(true), now, '0'), [undefined]);
});

test('what is no part of the file stays what it is called', () => {
  assert.deepEqual(went(file('a'), file('b', 'a'), 'the drawing'), ['the drawing']);
});

test('a part that two changes made another is followed over both, where the two together would lose it', () => {
  const docs = [file('red circle'), file('red-----circle and more'), file('new', 'a-----circle and more')] as const;
  assert.equal(follow(docs[0], docs[2]).at('0'), undefined);
  const { saw, follow: over } = followSteps(follow);
  for (const doc of docs) {
    saw('item', doc);
  }
  assert.equal(over?.(docs[0], docs[2]).at('0'), '1');
});

test('a change asks for what it is about by where that is now, and is not made of what is gone', () => {
  const named = namedBy(element => ({ a: 'x', b: 'y' })[element]);
  assert.equal(named.one('a'), 'x');
  assert.deepEqual(named.all(['a', 'gone', 'b']), ['x', 'y']);
  assert.deepEqual(named.all([]), []);
  assert.equal(named.at('gone'), undefined);
  for (const asks of [() => named.one('gone'), () => named.all(['gone'])]) {
    try {
      asks();
      assert.fail('it was named');
    } catch (error) {
      /* nothing is wrong: somebody else took it away */
      unlessGone(error);
    }
  }
  assert.throws(() => {
    unlessGone(new Error('another'));
  }, /another/);
});
