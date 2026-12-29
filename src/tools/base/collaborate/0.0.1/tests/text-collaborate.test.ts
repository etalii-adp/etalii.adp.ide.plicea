/* Collaborate on a text document (spec 107, FR-036, research R6): a text is its blocks, and what two people type in
   one block at once is merged. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applied,
  changeFrom,
  changeOf,
  mergedChange,
  patchOf,
  sentChange,
  Steps,
  type Change,
} from '../../../../ide/ide-collaboration/0.0.1/public';
import { blocksIn, mergedText } from '../../../../../core/storage/merge-text';
import { sharedOfText, TEXT_LINES, textForm, textOfShared, type TextBlock, type TextShared } from '../service/text';
import type { DocumentIdentity } from '../../../../../core/platform/adp-file';
import { GuestCollaboration } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { HostCollaboration } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type { Shared } from '../../../../ide/ide-collaboration/0.0.1/public';
import { Room, settle } from '../../../../../../test/support/for-tools';
import { nth, present } from '../../../../../core/platform/present';

/* ---- Collaborate on a text document (spec 107, FR-036, research R6) ------------------------------------------- */

test('a text is its blocks, which put together are the text to the character, and keep their ids as it changes', () => {
  for (const text of ['', 'one', '# A\n\nB\n', '# A\r\n\r\nB', '\n\n\nx\n\n\n', 'a\n  \nb\n\n\nc']) {
    assert.equal(blocksIn(text).join(''), text, JSON.stringify(text));
  }
  const shared = sharedOfText('# Title\n\nFirst.\n\nSecond.\n');
  assert.deepEqual(
    shared.objects.map(block => block.text),
    ['# Title\n\n', 'First.\n\n', 'Second.\n'],
  );
  /* typing in one block changes that block alone */
  const typed = sharedOfText('# Title\n\nFirst, typed.\n\nSecond.\n', shared);
  assert.deepEqual(
    changeOf(shared, typed, TEXT_LINES).set.map(block => block.text),
    ['First, typed.\n\n'],
  );
  /* a block more comes between its neighbours, and the others keep their ids */
  const added = sharedOfText('# Title\n\nFirst.\n\nNew.\n\nSecond.\n', shared);
  const change = changeOf(shared, added, TEXT_LINES);
  assert.deepEqual([change.set.map(block => block.text), change.remove], [['New.\n\n'], []]);
  assert.equal(textOfShared(applied(shared, change, TEXT_LINES)), '# Title\n\nFirst.\n\nNew.\n\nSecond.\n');
  /* a block less is removed */
  const less = changeOf(shared, sharedOfText('# Title\n\nSecond.\n', shared), TEXT_LINES);
  assert.deepEqual([less.set.length, less.remove], [0, [nth(shared.objects, 1).id]]);
});

test('two people typing in one block at once both keep every character they typed', () => {
  const was = 'The quick fox.';
  /* at the start and at the end */
  assert.equal(mergedText(was, 'Lo! The quick fox.', 'The quick fox jumps.'), 'Lo! The quick fox jumps.');
  /* at one place: in the order they reached the host */
  assert.equal(mergedText(was, 'The very quick fox.', 'The so quick fox.'), 'The very so quick fox.');
  /* one deletes what the other types in: what was typed is kept */
  assert.equal(mergedText(was, 'The fox.', 'The quick red fox.'), 'The red fox.');
  /* one changed nothing */
  assert.equal(mergedText(was, was, 'The fox.'), 'The fox.');

  /* one takes away an element and the other changes the next, which begins like it: as in a drawing on one line */
  const text = (x: string, y: number): string => `<text x="${x}" y="${y}">T</text>`;
  const drawn = `<svg>${text('40', 110)}${text('40', 170)}</svg>`;
  const [taken, moved] = [`<svg>${text('40', 170)}</svg>`, `<svg>${text('40', 110)}${text('140.8', 170)}</svg>`];
  assert.equal(mergedText(drawn, taken, moved), `<svg>${text('140.8', 170)}</svg>`);
  assert.equal(mergedText(drawn, moved, taken), `<svg>${text('140.8', 170)}</svg>`);

  /* a thousand random pairs of changes: no character either inserted is lost */
  let seed = 7;
  const random = (most: number): number => (((seed = (seed * 1103515245 + 12345) % 2147483648) % most) + most) % most;
  const edit = (text: string, mark: string): { text: string; put: string } => {
    const from = random(text.length + 1);
    const to = from + random(Math.min(4, text.length - from) + 1);
    const put = mark.repeat(random(4));
    return { text: text.slice(0, from) + put + text.slice(to), put };
  };
  for (let round = 0; round < 1000; round++) {
    const base = 'abcdefghij'.slice(0, 1 + random(10));
    const one = edit(base, 'X');
    const two = edit(base, 'Y');
    const merged = mergedText(base, one.text, two.text);
    assert.equal((merged.match(/X/g) ?? []).length, one.put.length, `${base} ${one.text} ${two.text} ${merged}`);
    assert.equal((merged.match(/Y/g) ?? []).length, two.put.length, `${base} ${one.text} ${two.text} ${merged}`);
  }
});

test('the host merges a guest change of a block it holds otherwise by now, and carries its own over it', () => {
  const start = sharedOfText('# Notes\n\nWe meet on Monday.\n');
  /* the host typed at the start of the paragraph; the guest, from the paragraph as it was, at its end */
  const host = sharedOfText('# Notes\n\nToday: We meet on Monday.\n', start);
  const hostChange = sentChange(changeOf(start, host, TEXT_LINES), start, TEXT_LINES);
  let held = applied(start, mergedChange(start, hostChange, TEXT_LINES), TEXT_LINES);
  const guest = sharedOfText('# Notes\n\nWe meet on Monday at ten.\n', start);
  const sent = sentChange(changeOf(start, guest, TEXT_LINES), start, TEXT_LINES);
  /* it travels as lines, with what it was changed from, and is read back so */
  const read = changeFrom(patchOf(sent, 'Typing', TEXT_LINES), TEXT_LINES);
  assert.ok(!('wrong' in read));
  assert.equal(nth(read.set, 0).was, 'We meet on Monday.\n');
  const merged = mergedChange(held, read, TEXT_LINES);
  assert.equal(nth(merged.set, 0).was, undefined);
  held = applied(held, merged, TEXT_LINES);
  assert.equal(textOfShared(held), '# Notes\n\nToday: We meet on Monday at ten.\n');
  assert.ok(held.objects.every(block => block.was === undefined));
  /* a line that is no block is refused */
  for (const line of ['{}', '{"id":"a b","order":1,"text":""}', '{"id":"a","order":1,"text":"x","more":1}']) {
    assert.ok('wrong' in changeFrom({ set: [line], remove: [], label: '' }, TEXT_LINES), line);
  }
});

test("the host's own change, made from the text its page showed, keeps a guest's change that reached it since", () => {
  const start = sharedOfText('# Notes\n\nWe meet on Monday.\n');
  /* a guest's change of the paragraph reached the host first */
  const guest = sharedOfText('# Notes\n\nWe meet on Monday at ten.\n', start);
  const held = applied(start, sentChange(changeOf(start, guest, TEXT_LINES), start, TEXT_LINES), TEXT_LINES);
  /* the host's page typed in the heading, from the text it showed before the guest's change */
  const from = '# Notes\n\nWe meet on Monday.\n';
  const after = '# Notes for the team\n\nWe meet on Monday.\n';
  /* as the host's hostChanged works it out: from the text its page showed, not from what it holds by now */
  const base = sharedOfText(from, held);
  const change = sentChange(changeOf(base, sharedOfText(after, base), TEXT_LINES), base, TEXT_LINES);
  assert.equal(change.set.length, 1);
  const now = applied(held, mergedChange(held, change, TEXT_LINES), TEXT_LINES);
  assert.equal(textOfShared(now), '# Notes for the team\n\nWe meet on Monday at ten.\n');
  /* worked out from what the host holds, the same change would take the guest's words back */
  const stale = sentChange(changeOf(held, sharedOfText(after, held), TEXT_LINES), held, TEXT_LINES);
  assert.equal(textOfShared(applied(held, mergedChange(held, stale, TEXT_LINES), TEXT_LINES)), after);
});

test("Undo of a participant's typing takes back only those words, where another typed in the same block since", () => {
  const steps = new Steps(() => 'Ana', TEXT_LINES);
  const start = sharedOfText('# Notes\n\nWe meet on Monday.\n');
  /* Ana types at the end of the paragraph */
  const ana = sharedOfText('# Notes\n\nWe meet on Monday at ten.\n', start);
  const change = changeOf(start, ana, TEXT_LINES);
  steps.did('ana', 'Typing', start, change);
  let held = applied(start, change, TEXT_LINES);
  /* the host types at its start */
  const host = sharedOfText('# Notes\n\nToday: We meet on Monday at ten.\n', held);
  held = applied(held, changeOf(held, host, TEXT_LINES), TEXT_LINES);
  const taken = steps.undo('ana', held);
  assert.ok(!('refused' in taken));
  held = applied(held, taken.change as Change<TextBlock>, TEXT_LINES);
  assert.equal(textOfShared(held), '# Notes\n\nToday: We meet on Monday.\n');
});

/* A guest's page writes on the text it last showed. Where the host's typing reached the guest after that, the guest's
   change is made from the text the page wrote on, so that the host merges it with what it typed rather than taking
   that away: the HTML document of the browser test lost the host's words and the break between two paragraphs
   (2026-12-09). */
test("a guest's page that writes on a text from before the host's typing reached it keeps the host's words", async () => {
  const form = textForm('web-page', 'adp/document-html@0.0.1', 'HTML document');
  const identity: DocumentIdentity = { header: [], id: 'html0000', name: 'Release notes', kind: form.fileKind };
  const room = new Room();
  let drawing: Shared = form.sharedOf('<p>Typed by Ana.</p>\n<p>Q4 numbers.</p>\n');
  const host = HostCollaboration.open(
    room.join(),
    {
      form,
      drawing: () => ({ identity, drawing }),
      write: next => {
        drawing = next;
        return Promise.resolve();
      },
      trail: () => [{ name: 'Release notes', kind: 'web-page' }],
      wait: async () => {
        /* not needed here */
      },
    },
    'Peter',
  );
  await host.ready;
  const link = host.addLink();
  const ana = new GuestCollaboration(room.join(), host.hostKey, () => form, {});
  ana.join(link.code, 'Ana');
  await settle();
  /* what Ana's page shows, before the host types */
  const seen = form.docOf(present(ana.shown(), 'ana.shown()')) as string;
  await host.hostChanged('<p>Typed by Ana. Host types.</p>\n<p>Q4 numbers.</p>\n', 'Typing');
  await settle();
  assert.match(form.docOf(present(ana.shown(), 'ana.shown()')) as string, /Host types\./);
  /* Ana types on the text her page showed, which the host's words had not reached yet */
  ana.changed(seen.replace('Ana.</p>', 'Ana. Ana types.</p>'), 'Typing', undefined, seen);
  await settle();
  const text = textOfShared(drawing as TextShared);
  assert.equal(text, '<p>Typed by Ana. Host types. Ana types.</p>\n<p>Q4 numbers.</p>\n');
  assert.equal(form.docOf(present(ana.shown(), 'ana.shown()')), text);
});
