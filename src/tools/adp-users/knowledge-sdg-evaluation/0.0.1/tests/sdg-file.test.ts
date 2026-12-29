/* An SDG evaluation as its file keeps it (disk/disk.ts), the goals it weighs against (format/goals.ts), the document it
   reads in Markdown and HTML (format/reading/), and the example of the Atlas Platform: every passage of it is found in
   the resolution it evaluates, and nothing in it is a finding. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { form } from '../disk/disk';
import { newEmptyFile } from '../disk/starter';
import { isReadable } from '../disk/values';
import { findingsOf, lostIn } from '../format/findings';
import { GOALS, TARGETS, goalOf, targetOf, targetSaid } from '../format/goals';
import { placeOf } from '../format/locate';
import { markPassage, setVerdict } from '../format/operations';
import { readText } from '../format/reading/text';
import { typeOfPath } from '../format/reading/source';
import { sectionsOf } from '../format/sections';
import { isSdgDocument } from '../service/collaborate/objects';
import { nth, present } from '../../../../../core/platform/present';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const PLAN = [
  '# Plan for 2030',
  '',
  'We are a grocer with forty stores.',
  '',
  '## Waste',
  '',
  'We halve food waste in our stores by 2028. Growers are not part of this plan.',
  '',
  '## Energy',
  '',
  '- Every store runs on renewable power by 2029.',
  '- We keep the gas ovens of our bakeries.',
].join('\n');

test('the goals are the 17 of the 2030 Agenda with their 169 targets, each found by its number', () => {
  assert.equal(GOALS.length, 17);
  assert.equal(TARGETS.length, 169);
  assert.equal(new Set(TARGETS.map(target => target.number)).size, 169);
  assert.equal(present(targetOf('7.2'), 'target 7.2').goal, 7);
  assert.equal(present(targetOf(' 17.18 '), 'target 17.18').goal, 17);
  assert.equal(present(targetOf('13.A'), 'target 13.a').number, '13.a');
  assert.equal(targetOf('7.9'), undefined);
  assert.equal(present(goalOf(7), 'goal 7').targets.length, 5);
  assert.match(targetSaid('7.2'), /^7\.2 /);
});

test('an evaluation is kept as YAML and read back as it was, and a new one names no document', () => {
  const doc = newEmptyFile();
  assert.ok(isSdgDocument(doc));
  assert.equal(doc.document, '');
  const source = readText('md', bytes(PLAN));
  doc.document = 'plan.md';
  const from = PLAN.indexOf('We halve');
  assert.equal(from > 0, true);
  const page = nth(source.pages, 0);
  const at = page.text.indexOf('We halve food waste');
  const passage = markPassage(doc, source, {
    page: 1,
    from: at,
    to: at + 'We halve food waste in our stores by 2028.'.length,
  });
  assert.match(passage, /^p:\w{25}$/);
  setVerdict(doc, passage.slice(2), '12.3', 'for', { by: 'Ann' }, { reason: 'It halves waste in stores.' });
  assert.deepEqual(form.text.read(form.text.write(doc)), doc);
  /* on disk it is YAML that says what it is itself, and is written back as it was read */
  const fresh = form.read(
    'id: "0000000000000000000000001"\nname: "Plan and the goals"\nkind: adp/knowledge-sdg-evaluation@0.0.1\ndocument: ""\n',
  );
  assert.ok('identity' in fresh);
  const file = form.write(fresh.identity, doc);
  assert.match(file, /^name: "Plan and the goals"$/m);
  assert.match(file, /^document: "?plan\.md"?$/m);
  const held = form.read(file);
  assert.ok('identity' in held);
  assert.deepEqual(held.document, doc);
  assert.equal(form.write(held.identity, held.document), file);
  assert.deepEqual(findingsOf(doc), []);
  assert.deepEqual(lostIn(doc, source), []);
});

test('a document is read in Markdown and in HTML, and its headings are the sections its passages are in', () => {
  assert.equal(typeOfPath('Plan.MD'), 'md');
  assert.equal(typeOfPath('plan.htm'), 'html');
  assert.equal(typeOfPath('plan.pdf'), 'pdf');
  assert.equal(isReadable('plan.docx'), false);
  const md = readText('md', bytes(PLAN));
  assert.deepEqual(
    md.blocks.map(block => block.kind),
    ['h1', 'p', 'h2', 'p', 'h2', 'li', 'li'],
  );
  const html = readText(
    'html',
    bytes(
      '<html><head><style>p{}</style><title>x</title></head><body><h1>Plan for 2030</h1><p>We are a <b>grocer</b> with forty stores.</p><h2>Waste</h2><p>We halve food waste.</p><script>no()</script></body></html>',
    ),
  );
  assert.deepEqual(
    html.blocks.map(block => [block.kind, block.text]),
    [
      ['h1', 'Plan for 2030'],
      ['p', 'We are a grocer with forty stores.'],
      ['h2', 'Waste'],
      ['p', 'We halve food waste.'],
    ],
  );
  const doc = newEmptyFile();
  const page = nth(md.pages, 0);
  const at = page.text.indexOf('Every store runs');
  const id = markPassage(doc, md, { page: 1, from: at, to: at + 16 }, 'Renewable stores').slice(2);
  /* the one heading above all others is the title of the document, and no section of it */
  const { root } = sectionsOf(md, doc);
  const under = (section: typeof root): Array<typeof root> => [section, ...section.kids.flatMap(under)];
  assert.deepEqual(
    under(root)
      .filter(section => section.level > 0)
      .map(section => [section.name, section.own.map(one => one.id)]),
    [
      ['Waste', []],
      ['Energy', [id]],
    ],
  );
  /* words that went from the document are a finding, and the passage is found no more */
  const gone = readText('md', bytes(PLAN.replace('Every store runs', 'Some stores run')));
  assert.equal(placeOf(gone, nth(doc.passages, 0)), undefined);
  assert.equal(lostIn(doc, gone).length, 1);
});

test('the evaluation of the Atlas Platform finds every passage in its resolution, and nothing in it is a finding', async () => {
  const folder = 'examples/atlas-platform/documentation/';
  const read: unknown = form.text.read(await readFile(`${folder}a-res-80-142.sdge.adp`, 'utf8'));
  assert.ok(isSdgDocument(read));
  const source = readText('md', await readFile(folder + read.document));
  assert.equal(read.passages.length > 20, true);
  assert.deepEqual(findingsOf(read), []);
  assert.deepEqual(lostIn(read, source), []);
  for (const { target } of read.verdicts) {
    assert.ok(targetOf(target), target);
  }
  /* what the agent weighed there is all proposed, for a person to accept */
  assert.equal(
    read.verdicts.every(verdict => verdict.proposed),
    true,
  );
});
