/* A PDF document: passages marked and taken away (client/operations.ts), what the service finds wrong in one
   (service/checks/checks.ts), what it offers the agent (service/agent/agent.ts), its passages as items that are linked
   (service/items/items.ts), and the example of the Atlas. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import type { Finding } from '../../../../../core/platform/service/statement';
import { nth, present } from '../../../../../core/platform/present';
import { readPdf } from '../../../../libraries/library-pdf-reader/0.0.1/public';
import { markPassage, nameOf, removePassages } from '../client/operations';
import { reads } from '../client/reads';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import type { PdfDocument } from '../document';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';
import { items } from '../service/items/items';

const FOLDER = 'examples/atlas-platform/documentation';
const bytes = (path: string): Promise<Uint8Array> => readFile(`${FOLDER}/${path}`);
const example = async (): Promise<PdfDocument> =>
  agent.read(await readFile(`${FOLDER}/data-quality-policy.adp`, 'utf8'));
const besideBytes = (path: string): Promise<Uint8Array | undefined> => bytes(path).catch(() => undefined);
const found = async (document: PdfDocument): Promise<readonly Finding[]> =>
  (await checks({ text: '', document, besideBytes })) as readonly Finding[];
const policy = (): PdfDocument => ({ pdf: 'data-quality-policy.pdf', passages: [] });

/* runs a function as the service does: what it needs of the PDF file first */
async function run(doc: PdfDocument, name: string, args: Record<string, unknown> = {}) {
  const one = present(
    agent.functions.find(fn => fn.name === name),
    name,
  );
  const prepared = await one.prepares?.(doc, args, { bytes });
  return one.run(doc, args, { ...(prepared !== undefined ? { prepared } : {}) });
}

test('a new document names no PDF file, reads, and is no fault', async () => {
  for (const made of [newExampleFile(), newEmptyFile()]) {
    assert.equal(reads(made), undefined);
    assert.deepEqual(await found(made), []);
  }
  assert.ok(reads({ pdf: 'a.pdf', passages: [{ id: 'a' }] }));
});

test('every passage of the example is in its PDF file', async () => {
  const doc = await example();
  assert.equal(reads(doc), undefined);
  assert.equal(doc.passages.length, 7);
  assert.deepEqual(await found(doc), []);
});

test('a sentence is marked once, in the order of the pages, and taken away again', async () => {
  const { pages } = await readPdf(await bytes('data-quality-policy.pdf'));
  const doc = policy();
  const last = markPassage(doc, nth(pages, 2), nth(nth(pages, 2).sentences, 1), 'sentence');
  const first = markPassage(doc, nth(pages, 0), nth(nth(pages, 0).paragraphs, 0), 'paragraph', 'The title');
  assert.match(first, /^[0-9a-z]{25}$/);
  assert.deepEqual(
    doc.passages.map(one => one.id),
    [first, last],
  );
  assert.equal(markPassage(doc, nth(pages, 0), nth(nth(pages, 0).paragraphs, 0), 'paragraph'), first);
  assert.equal(doc.passages.length, 2);
  removePassages(doc, [first]);
  assert.deepEqual(
    doc.passages.map(one => one.id),
    [last],
  );
});

test('a passage is called by its first words', () => {
  assert.equal(nameOf('Every batch passes.'), 'Every batch passes');
  const name = nameOf(
    'When more than two percent of the readings of a day are missing, the forecast is no longer reliable.',
  );
  assert.ok(name.length <= 61 && name.endsWith('…') && !name.endsWith(' …'), name);
});

test('the service finds a PDF file that is not there, one that is none, and a passage that is gone', async () => {
  const [missing] = await found({ pdf: 'gone.pdf', passages: [] });
  assert.equal(present(missing, 'missing').severity, 'error');
  assert.match(present(missing, 'missing').message, /"gone.pdf" is not there/);
  const [other] = await found({ pdf: 'release-notes.html', passages: [] });
  assert.match(present(other, 'other').message, /does not end in \.pdf/);
  const [broken] = (await checks({
    text: '',
    document: { pdf: 'broken.pdf', passages: [] },
    besideBytes: () => Promise.resolve(new Uint8Array([1, 2, 3])),
  })) as readonly Finding[];
  assert.match(present(broken, 'broken').message, /is not shown: it is no PDF file/);
  const doc = await example();
  nth(doc.passages, 0).quote = 'These words are in no page of it.';
  nth(doc.passages, 2).id = nth(doc.passages, 1).id;
  const said = await found(doc);
  assert.deepEqual(
    said.map(one => one.severity),
    ['error', 'warning'],
  );
  assert.match(nth(said, 1).message, /"Missing readings" is no longer in the PDF file/);
});

test('the agent sets the PDF file, reads its pages and finds words in it', async () => {
  const set = await run(newEmptyFile(), 'set_pdf', { path: 'data-quality-policy.pdf' });
  assert.equal(present(set.document, 'the document').pdf, 'data-quality-policy.pdf');
  assert.match(set.said, /of 3 pages/);
  await assert.rejects(run(newEmptyFile(), 'set_pdf', { path: 'release-notes.html' }), /it is no PDF file/);
  await assert.rejects(run(newEmptyFile(), 'read_pages'), /shows no PDF file yet/);
  const read = await run(policy(), 'read_pages', { from: 2, to: 2 });
  assert.match(read.said, /^Page 2 of 3:/);
  assert.match(read.said, /Every batch passes the same checks/);
  await assert.rejects(run(policy(), 'read_pages', { from: 9 }), /a page from 1 to 3/);
  const { said, file } = await run(policy(), 'view_pdf');
  assert.equal(said, '"data-quality-policy.pdf", of 3 pages.');
  assert.equal(file?.mediaType, 'application/pdf');
  assert.equal(Buffer.from(file.bytes.subarray(0, 5)).toString(), '%PDF-');
  assert.match((await run(policy(), 'find_text', { words: 'TWO PERCENT' })).said, /page 1: When more than two percent/);
  assert.match((await run(policy(), 'find_text', { words: 'unicorn' })).said, /No page says/);
});

test('the agent marks passages by what they say, each refused alone, and renames and removes them', async () => {
  const marked = await run(policy(), 'mark_passages', {
    passages: [
      { quote: 'The forecast error then grows', extend: 'sentence', name: 'Forecast error' },
      { quote: 'A workaround by hand is a loan', extend: 'paragraph' },
      { quote: 'two percent', page: 1 },
      { quote: 'words that are nowhere' },
    ],
  });
  const doc = present(marked.document, 'the document');
  assert.deepEqual(
    doc.passages.map(one => [one.kind, one.page]),
    [
      ['sentence', 1],
      ['text', 1],
      ['paragraph', 2],
    ].sort((a, b) => Number(a[1]) - Number(b[1])),
  );
  assert.match(marked.said, /Marked 3/);
  assert.match(marked.said, /no page says "words that are nowhere"/);
  const renamed = present(
    (await run(doc, 'rename_passage', { passage: 'Forecast error', name: 'Error' })).document,
    'the document',
  );
  assert.ok(renamed.passages.some(one => one.name === 'Error'));
  const left = present((await run(renamed, 'remove_passage', { passage: 'Error' })).document, 'the document');
  assert.equal(left.passages.length, 2);
  assert.match(agent.describe(left), /Marked passages \(2\)/);
});

test('its passages are items that can be linked, and one takes the id and the name it is linked under', async () => {
  const doc = await example();
  const listed = items.items(doc);
  assert.equal(listed.length, 7);
  assert.deepEqual(listed[0], {
    key: nth(doc.passages, 0).id,
    id: nth(doc.passages, 0).id,
    name: 'Missing readings',
    path: ['Page 1'],
    what: 'Sentence',
  });
  const updated = present(
    items.update(doc, { key: nth(doc.passages, 0).id, newId: '0000000000000000000000abc', name: 'Gaps' }),
    'the document',
  );
  assert.deepEqual([nth(updated.passages, 0).id, nth(updated.passages, 0).name], ['0000000000000000000000abc', 'Gaps']);
  assert.equal(nth(updated.passages, 0).quote, nth(doc.passages, 0).quote);
  assert.equal(items.update(doc, { key: 'nobody', name: 'x' }), undefined);
});
