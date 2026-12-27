/* What the PDF reader makes of the pieces of text on a page (text.ts): lines, paragraphs, sentences and columns; a passage
   found again in an edition that changed; and a whole file read (read.ts), the example of the Atlas. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  boxesOf,
  findIn,
  locate,
  pageOf,
  PdfRefused,
  quoteOf,
  rangeAt,
  readPdf,
  sentencesIn,
  type PdfGiven,
  type PdfPage,
  type PdfRange,
} from '../public';
import { leading, nth, present } from '../../../../../core/platform/present';

/* a page of lines of ten-point letters, each five wide, one under the other from the top; an empty line is a gap */
const line = (text: string, x: number, base: number, size = 10): PdfGiven => ({
  text,
  x,
  base,
  size,
  width: text.length * size * 0.5,
});
const lines = (texts: readonly string[], x = 50, top = 100): PdfGiven[] =>
  texts.flatMap((text, at) => (text ? [line(text, x, top + at * 12)] : []));
const page = (given: readonly PdfGiven[], number = 1): PdfPage => pageOf(number, 600, 800, given);
const said = (of: PdfPage, ranges: readonly PdfRange[]): string[] =>
  ranges.map(({ from, to }) => of.text.slice(from, to).trim());

test('lines close to each other are one paragraph, and a gap starts another', () => {
  const one = page(
    lines([
      'The first paragraph runs over two whole lines of',
      'the page, and it ends here. It has two sentences.',
      '',
      'The second one is short.',
    ]),
  );
  assert.deepEqual(said(one, one.paragraphs), [
    'The first paragraph runs over two whole lines of the page, and it ends here. It has two sentences.',
    'The second one is short.',
  ]);
  assert.deepEqual(said(one, one.sentences), [
    'The first paragraph runs over two whole lines of the page, and it ends here.',
    'It has two sentences.',
    'The second one is short.',
  ]);
});

test('a word broken at the end of a line is one word again', () => {
  const one = page(lines(['A policy says how good the informa-', 'tion has to be before it is used.']));
  assert.equal(one.text.trim(), 'A policy says how good the information has to be before it is used.');
});

test('an abbreviation ends no sentence', () => {
  const text = 'It lies between limits, e.g. zero and ten. Dr. Ito checks it.';
  assert.deepEqual(
    sentencesIn(text).map(({ from, to }) => text.slice(from, to).trim()),
    ['It lies between limits, e.g. zero and ten.', 'Dr. Ito checks it.'],
  );
});

test('a passage has a box for each of its lines, and a place in it is in its sentence', () => {
  const one = page(lines(['The first sentence runs over the end of', 'the line. The second does not.']));
  const [first] = leading(one.sentences, 1);
  assert.equal(boxesOf(one, first).length, 2);
  assert.deepEqual(rangeAt(one.sentences, first.from + 3), first);
  assert.equal(rangeAt(one.sentences, 10_000), undefined);
});

test('a passage is found again where the page around it changed, also on another page, and not where it is gone', () => {
  const was = page(lines(['Checks run each hour. A batch that fails is held back.']));
  const quote = quoteOf(was, nth(was.sentences, 1));
  assert.equal(quote.quote, 'A batch that fails is held back.');
  const moved = page(
    lines(['A new line comes first.', '', 'Checks run each day. A batch that', 'fails is held back.']),
    2,
  );
  const found = present(locate([page(lines(['Something else.'])), moved], quote), 'the passage');
  assert.equal(found.page, 2);
  assert.equal(moved.text.slice(found.from, found.to).replace(/\s+/g, ' '), 'A batch that fails is held back.');
  assert.equal(locate([page(lines(['A batch that fails is repaired.']))], quote), undefined);
});

test('of two places that say the same, the one with the same words around it is the passage', () => {
  const two = page(lines(['Red: call the owner. Then wait.', '', 'Blue: call the owner. Then go on.']));
  const at = two.text.lastIndexOf('call the owner');
  const quote = quoteOf(two, { from: at, to: at + 'call the owner'.length });
  assert.equal(present(locate([two], quote), 'the passage').from, at);
});

test('words are found whatever their capitals and wherever a line ends between them', () => {
  const one = page(lines(['Every Shared', 'model has an owner.', 'A shared model is kept.']));
  assert.equal(findIn([one], 'shared model').length, 2);
  assert.equal(findIn([one], 'a.b').length, 0);
  assert.equal(findIn([one], '  ').length, 0);
});

test('a PDF file is read page by page, its two columns one after the other', async () => {
  const { pages } = await readPdf(await readFile('examples/atlas-platform/documentation/data-quality-policy.pdf'));
  assert.equal(pages.length, 3);
  const [first, , last] = leading(pages, 3);
  assert.ok(said(first, first.paragraphs).includes('Data quality policy'));
  assert.ok(
    said(last, last.paragraphs).some(
      one => one.startsWith('The Quality team runs the checks') && one.endsWith('only after asking the owner.'),
    ),
  );
  assert.ok(said(last, last.paragraphs).some(one => /^The owner of a source answers .*\. That is a person/.test(one)));
});

test('what is no PDF file is refused in words', async () => {
  await assert.rejects(
    readPdf(new TextEncoder().encode('just some text')),
    (error: unknown) => error instanceof PdfRefused && error.message.includes('it is no PDF file'),
  );
});
