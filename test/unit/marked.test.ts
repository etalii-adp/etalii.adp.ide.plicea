/* What stays marked on a shared document that another changed (src/core/client/common/tool/shared/marked.ts): a mark
   follows its element to the place another's change gave it, and a mark the person set in the moment a change was held
   and not yet drawn is kept, as the element that was drawn where they clicked. The second is what the host of a mind
   map lost now and then: its click on a branch went back to the branch that was marked before it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markKept, type Marked, type Marks } from '../../src/core/client/common/tool/shared/marked';

/* a document of elements that are marked by their place in it */
interface Listed { ids: readonly string[] }
const marks: Marks<Listed> = {
  idAt: (doc, picked) => doc.ids[Number(picked)],
  placeOf: (doc, id) => (doc.ids.includes(id) ? String(doc.ids.indexOf(id)) : undefined),
};
const before: Listed = { ids: ['a', 'b', 'c'] };
/* what a page that marked a place of the document before remembers */
const markedAt = (picked: string): Marked<Listed> => markKept({}, before, picked, marks).marked;

test('a mark is remembered by the id of what is marked, and nothing is marked instead while the document stays', () => {
  assert.deepEqual(markKept({}, before, '1', marks), { marked: { id: 'b', doc: before, picked: '1' } });
  assert.equal(markKept(markedAt('1'), before, '2', marks).pick, undefined);
  assert.equal(markKept(markedAt('1'), before, '2', marks).marked.id, 'c');
});

test("a mark follows its element to the place another's change gave it", () => {
  const after: Listed = { ids: ['new', 'a', 'b', 'c'] };
  assert.deepEqual(markKept(markedAt('1'), after, '1', marks), {
    marked: { id: 'b', doc: after, picked: '2' },
    pick: '2',
  });
});

test("a mark whose element kept its place stays where it is after another's change", () => {
  const after: Listed = { ids: ['a', 'b', 'c', 'new'] };
  assert.deepEqual(markKept(markedAt('1'), after, '1', marks), { marked: { id: 'b', doc: after, picked: '1' } });
});

test('a mark whose element another took away marks what is at its place now', () => {
  const after: Listed = { ids: ['a', 'c'] };
  assert.deepEqual(markKept(markedAt('1'), after, '1', marks), { marked: { id: 'c', doc: after, picked: '1' } });
});

test("a mark the person set while another's change was not drawn yet is kept, not taken back to the mark before it", () => {
  /* a was marked; another's change that moves nothing arrives, and the person clicks c before it is drawn */
  const after: Listed = { ids: ['a', 'b', 'c', 'new'] };
  assert.deepEqual(markKept(markedAt('0'), after, '2', marks), { marked: { id: 'c', doc: after, picked: '2' } });
});

test("a mark the person set while another's change was not drawn yet marks the element that was drawn there", () => {
  /* a was marked; another adds an element at the start, and the person clicks what is drawn third, which is c */
  const after: Listed = { ids: ['new', 'a', 'b', 'c'] };
  assert.deepEqual(markKept(markedAt('0'), after, '2', marks), {
    marked: { id: 'c', doc: after, picked: '3' },
    pick: '3',
  });
});

test('where several elements or none are marked, nothing is marked instead', () => {
  const none: Marks<Listed> = { ...marks, idAt: () => undefined };
  const after: Listed = { ids: ['new', 'a', 'b', 'c'] };
  assert.deepEqual(markKept(markKept({}, before, '0 1', none).marked, after, '0 1', none), {
    marked: { id: undefined, doc: after, picked: '0 1' },
  });
});
