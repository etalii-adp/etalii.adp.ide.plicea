/* The Markdown documents of the examples. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { blocksOf, shownOfBlock } from '../client/blocks';
import { headingsOf } from '../client/properties';
import { examples } from '../../../../../../test/support/for-tools';
import { textOf } from '../client/blocks/writing';

/* the Markdown documents of the examples (etalii.adp spec 107, FR-031): each is Markdown, with no line of the HTML it
   held before, and shows the words it showed then, block by block (test/golden/markdown-text.json) */
test('every Markdown document of the examples is Markdown, and shows the words it showed as HTML', () => {
  const golden = JSON.parse(readFileSync('test/golden/markdown-text.json', 'utf8')) as Record<string, string[]>;
  assert.ok(Object.keys(golden).length >= 7);
  for (const [file, words] of Object.entries(golden)) {
    const text = examples[file.replace(/^examples\//, '')];
    assert.ok(text !== undefined, `${file} is not a file of the examples`);
    assert.doesNotMatch(text, /^\s*<[a-z]/im, `${file} holds a line of HTML`);
    const blocks = blocksOf(text);
    assert.ok(!blocks.some(block => block.type === 'html' || block.type === 'other'), `${file} has a block of HTML`);
    const shown = blocks.flatMap(block =>
      block.type === 'list' ? shownOfBlock(block, text).flatMap(list => list.children) : shownOfBlock(block, text),
    );
    assert.deepEqual(
      shown.map(node => textOf(node)),
      words,
      file,
    );
  }
});

test('a heading is read without the #s it is closed with, and a line of blanks takes no time', () => {
  assert.deepEqual(headingsOf('# One\n##  Two ##  \n### C#\n#### ####\n#none'), [
    { level: 1, words: 'One' },
    { level: 2, words: 'Two' },
    { level: 3, words: 'C' },
    { level: 4, words: '' },
  ]);
  const started = performance.now();
  assert.equal(headingsOf(`# a${' '.repeat(20_000)}b`).length, 1);
  assert.ok(performance.now() - started < 1000);
});
