/* Where the elements of a drawing went when somebody else changed it (client/follow.ts), of a drawing whose elements have
   no ids, as most programs write one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followElements, movedKey } from '../client/follow';
import { grouped } from '../format/arrange';
import { setStyle, without } from '../format/elements';
import { moved } from '../format/matrix';
import { readSvg } from '../format/read';
import { each, transformed } from '../format/transform';

const DRAWING = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">
  <rect x="10" y="10" width="20" height="10" fill="red"/>
  <circle cx="50" cy="20" r="10"/>
  <g transform="translate(5 5)"><circle cx="50" cy="20" r="10"/><text x="10" y="90">Hello</text></g>
  <rect id="named" x="90" y="10" width="20" height="10"/>
</svg>
`;
const keys = [...readSvg(DRAWING).byKey.keys()].filter(key => readSvg(DRAWING).byKey.get(key)?.parent);
const [red, dot, group, inner, words] = keys as [string, string, string, string, string];
const after = (now: string, ...of: string[]): Array<string | undefined> =>
  of.map(key => followElements({ text: DRAWING }, { text: now }).at(key));
/* what an element says, by its key in a text */
const says = (text: string, key: string | undefined): string | undefined => {
  const node = key === undefined ? undefined : readSvg(text).byKey.get(key);
  return node && text.slice(node.element.span.start, node.element.span.end);
};

test('every element is found again once one before it is gone, twins by the group they are in', () => {
  const now = without(DRAWING, [red]);
  assert.deepEqual(after(now, red), [undefined]);
  for (const key of [dot, group, inner, words, 'named']) {
    const [at] = after(now, key);
    assert.equal(says(now, at), says(DRAWING, key));
  }
  assert.notEqual(after(now, dot)[0], after(now, inner)[0]);
});

test('an element that was painted, moved or put into a group is still the one it was', () => {
  const painted = setStyle(DRAWING, [red], { fill: 'blue' });
  assert.match(says(painted, after(painted, red)[0]) ?? '', /^<rect .*blue/);
  const placed = transformed(DRAWING, each([dot], moved(5, 5)));
  assert.match(says(placed, after(placed, dot)[0]) ?? '', /cx="55"/);
  const together = grouped(DRAWING, [red, dot]);
  assert.equal(says(together.text, after(together.text, red)[0]), says(DRAWING, red));
});

test('what is remembered of elements goes with them, and is forgotten once they are gone', () => {
  const at = (key: string): string | undefined => ({ a: 'b', c: 'd' })[key];
  assert.deepEqual(movedKey({ key: 'a' }, at), { key: 'b' });
  assert.equal(movedKey({ key: 'gone' }, at), null);
});
