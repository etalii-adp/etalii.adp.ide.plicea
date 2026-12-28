/* The blocks of a Markdown document and a block written back (etalii.adp spec 107, contract section 3): the blocks
   cover the text byte for byte, a block that shows as it was is written as it was, and a change of one block changes
   only the text of that block; and a large text read in parts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocksOf, blocksWithin, shownOfBlock } from '../client/blocks';
import { nth, present } from '../../../../../core/platform/present';
import type { Shown } from '../client/blocks/shapes';
import { treeOf } from '../client/blocks/tree';
import { textOf, writeBlock } from '../client/blocks/writing';

const CORPUS = [
  '---',
  'title: kept as it is',
  '---',
  '',
  '# Portal outage',
  '',
  'A __first__ paragraph with *emphasis*, `code`, ~~struck~~ and a [link](https://example.org) and a_snake_name.',
  'It goes on over a second line.',
  '',
  '1. Check the monitor.',
  '2. Open the pipeline.',
  '',
  '* [ ] not done',
  '* [x] done',
  '',
  '> A quote',
  '> over two lines.',
  '',
  '```ts',
  'const a = 1;',
  '```',
  '',
  '| Who | When |',
  '|:----|-----:|',
  '| Grid team | office hours |',
  '',
  'A footnote[^1] and <b>inline HTML</b>.',
  '',
  '<div class="note">HTML block</div>',
  '',
  '[^1]: The note.',
  '',
  '---',
  '',
  'Last line without an end',
].join('\n');

/* every node of a shown tree, depth first */
const all = (nodes: readonly Shown[]): Shown[] => nodes.flatMap(node => [node, ...all(node.children)]);
/* the text after the shown form of block `at` was changed by `change` */
function changed(text: string, at: number, change: (shown: Shown[]) => void): string {
  const block = nth(blocksOf(text), at);
  const shown = structuredClone(shownOfBlock(block, text));
  change(shown);
  return writeBlock(text, block, shown);
}
/* the lines of two texts that differ, by number */
function differing(before: string, after: string): number[] {
  const a = before.split('\n');
  const b = after.split('\n');
  const lines: number[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      lines.push(i);
    }
  }
  return lines;
}
const indexOf = (text: string, type: string, place = 0) => {
  const blocks = blocksOf(text);
  return blocks.indexOf(
    nth(
      blocks.filter(block => block.type === type),
      place,
    ),
  );
};

test('the blocks of a text cover it byte for byte, also with CRLF and without a last line end', () => {
  for (const text of [CORPUS, CORPUS.replace(/\n/g, '\r\n'), CORPUS + '\n', '', '\n\n# Only\n']) {
    const blocks = blocksOf(text);
    assert.equal(blocks.map(block => text.slice(block.from, block.to)).join(''), text);
    for (const [at, block] of blocks.entries()) {
      if (at) {
        assert.equal(block.from, nth(blocks, at - 1).to);
      }
    }
  }
});

test('the blocks have their types, and only the ones the rich view writes back are editable', () => {
  const types = blocksOf(CORPUS).map(block => `${block.type}${block.editable ? '' : '!'}`);
  assert.deepEqual(types, [
    'other!',
    'heading',
    'paragraph',
    'list',
    'list',
    'quote',
    'code',
    'table',
    'paragraph',
    'html!',
    'other!',
    'rule!',
    'paragraph',
  ]);
});

test('a block that shows as it was is written as it was', () => {
  for (const text of [CORPUS, CORPUS.replace(/\n/g, '\r\n')]) {
    for (const [at, block] of blocksOf(text).entries()) {
      if (block.editable) {
        assert.equal(
          changed(text, at, () => {
            /* not needed here */
          }),
          text,
          `block ${at}, ${block.type}`,
        );
      }
    }
  }
});

test('typing in a paragraph changes the lines of that paragraph alone, and keeps what was not touched', () => {
  const at = indexOf(CORPUS, 'paragraph');
  const after = changed(CORPUS, at, shown => {
    const span = present(
      all(shown).find(node => node.tag === 'span' && textOf(node).startsWith('A ')),
      "all(shown).find(node => node.tag === 'span' && textOf(nod...",
    );
    nth(span.children, 0).text = 'One ';
  });
  assert.match(
    after,
    /^One __first__ paragraph with \*emphasis\*, `code`, ~~struck~~ and a \[link\]\(https:\/\/example.org\) and a_snake_name\.$/m,
  );
  assert.deepEqual(differing(CORPUS, after), [6]);
});

test('a word made bold is written as **word**, and the rest of the block as it was', () => {
  const at = indexOf(CORPUS, 'paragraph');
  const after = changed(CORPUS, at, shown => {
    const paragraph = nth(shown, 0);
    const span = present(
      paragraph.children.find(node => node.tag === 'span' && textOf(node).includes('paragraph with')),
      "paragraph.children.find(node => node.tag === 'span' && te...",
    );
    const place = paragraph.children.indexOf(span);
    paragraph.children.splice(
      place,
      1,
      { tag: 'span', attrs: {}, children: [{ tag: '#text', text: ' ', attrs: {}, children: [] }] },
      { tag: 'b', attrs: {}, children: [{ tag: '#text', text: 'paragraph', attrs: {}, children: [] }] },
      { tag: 'span', attrs: {}, children: [{ tag: '#text', text: ' with ', attrs: {}, children: [] }] },
    );
  });
  assert.match(after, /^A __first__ \*\*paragraph\*\* with \*emphasis\*/m);
  assert.deepEqual(differing(CORPUS, after), [6]);
});

test('a new item of a list is numbered, and a check box ticked is [x]', () => {
  const ordered = indexOf(CORPUS, 'list');
  const added = changed(CORPUS, ordered, shown => {
    const list = nth(shown, 0);
    list.children.push({
      tag: 'li',
      attrs: {},
      children: [{ tag: '#text', text: 'Re-run on Staging.', attrs: {}, children: [] }],
    });
  });
  assert.match(added, /^1\. Check the monitor\.\n2\. Open the pipeline\.\n3\. Re-run on Staging\.\n\n\* \[ \]/m);
  const tasks = indexOf(CORPUS, 'list', 1);
  const ticked = changed(CORPUS, tasks, shown => {
    nth(nth(shown, 0).children, 0).attrs['data-c'] = 'x';
  });
  assert.match(ticked, /^\* \[x\] not done\n\* \[x\] done$/m);
  assert.deepEqual(differing(CORPUS, ticked), [12]);
});

test('a heading, a code block and a table cell are written in their own form', () => {
  const heading = changed(CORPUS, indexOf(CORPUS, 'heading'), shown => {
    present(
      all(shown).find(node => node.tag === '#text'),
      "all(shown).find(node => node.tag === '#text')",
    ).text = 'Portal outage, again';
  });
  assert.deepEqual(differing(CORPUS, heading), [4]);
  assert.match(heading, /^# Portal outage, again$/m);
  const code = changed(CORPUS, indexOf(CORPUS, 'code'), shown => {
    nth(nth(shown, 0).children, 0).text = 'const a = 2;\nconst b = 3;';
  });
  assert.match(code, /^```ts\nconst a = 2;\nconst b = 3;\n```$/m);
  const table = changed(CORPUS, indexOf(CORPUS, 'table'), shown => {
    const cell = nth(
      all(shown).filter(node => node.tag === 'td'),
      1,
    );
    cell.children = [{ tag: '#text', text: 'all day | night', attrs: {}, children: [] }];
  });
  assert.match(table, /^\| Who \| When \|\n\|:----\|-----:\|\n\| Grid team \| all day \\\| night \|$/m);
});

test('HTML within a paragraph and a footnote reference are kept as they are written when the text around them changes', () => {
  const at = blocksOf(CORPUS).findIndex(
    block => block.type === 'paragraph' && CORPUS.slice(block.start, block.end).includes('footnote'),
  );
  const after = changed(CORPUS, at, shown => {
    present(
      all(shown).find(node => node.tag === '#text' && node.text?.startsWith('A footnote')),
      "all(shown).find(node => node.tag === '#text' && node.text...",
    ).text = 'One footnote';
  });
  assert.match(after, /^One footnote\[\^1\] and <b>inline HTML<\/b>\.$/m);
});

test('a block whose element holds nothing is taken away with its blank lines', () => {
  const at = indexOf(CORPUS, 'quote');
  const after = changed(CORPUS, at, shown => {
    shown.splice(0, shown.length);
  });
  assert.ok(!after.includes('> A quote'));
  assert.ok(after.includes('* [x] done\n\n```ts'));
});

test('text that would read as Markdown is escaped where a person typed it', () => {
  const at = indexOf(CORPUS, 'heading');
  const after = changed(CORPUS, at, shown => {
    shown[0] = {
      tag: 'p',
      attrs: {},
      children: [{ tag: '#text', text: '# not a heading, *not* emphasis', attrs: {}, children: [] }],
    };
  });
  assert.match(after, /^\\# not a heading, \\\*not\\\* emphasis$/m);
});

test('a CRLF text keeps CRLF in a block that changed', () => {
  const text = CORPUS.replace(/\n/g, '\r\n');
  const after = changed(text, indexOf(text, 'list'), shown => {
    nth(shown, 0).children.push({
      tag: 'li',
      attrs: {},
      children: [{ tag: '#text', text: 'Third', attrs: {}, children: [] }],
    });
  });
  assert.ok(!/[^\r]\n/.test(after));
  assert.match(after, /2\. Open the pipeline\.\r\n3\. Third\r\n/);
});

/* a large text of every kind of block, which a cut into parts must not change: fences and comments with blank lines,
   loose lists, indented code, a definition used before it is made, a footnote, HTML, a table */
function largeText(size: number): string {
  let text = '---\ntitle: Large\n---\n# Large\n\nSee [the reference][ref] and the note[^n].\n\n';
  for (let at = 1; text.length < size; at++) {
    text +=
      `## Part ${at}\n\nA paragraph of part ${at} with *marks*, \`code\` and [a link](https://example.org/${at}).\n\n` +
      `- one of ${at}\n\n- two of ${at}\n\n1. first\n2. second\n\n` +
      '```js\nconst a = 1;\n\nconst b = 2;\n```\n\n<!-- a comment\n\nover lines -->\n\n' +
      `    indented code ${at}\n\n    more of it\n\n> a quote of ${at}\n\n| a | b |\n| - | - |\n| ${at} | x |\n\n` +
      `<div>\n\n<p>HTML ${at}</p>\n\n</div>\n\n`;
  }
  return text + '[ref]: https://example.org/ref\n\n[^n]: The note.\n';
}
const shape = (blocks: ReadonlyArray<{ from: number; to: number; start: number; end: number; type: string }>) =>
  blocks.map(block => `${block.from}:${block.to}:${block.start}:${block.end}:${block.type}`);

test('a large text read in parts has the blocks it has read whole, also after a change, and shows the same', () => {
  let text = largeText(200 * 1024);
  for (let change = 0; change < 3; change++) {
    const parts = blocksOf(text);
    const whole = blocksOf(text, treeOf(text));
    assert.deepEqual(shape(parts), shape(whole));
    for (const at of [0, 7, Math.floor(parts.length / 2), parts.length - 1]) {
      assert.deepEqual(shownOfBlock(nth(parts, at), text), shownOfBlock(nth(whole, at), text), `block ${at}`);
    }
    /* a change in the middle, and one at the start, as typing makes them */
    const middle = Math.floor(text.length / 2);
    text = change % 2 ? 'Typed. ' + text : text.slice(0, middle) + ' typed ' + text.slice(middle);
  }
});

test('a large text is read a part at a time within the time given, and the rest is one block still to be read', () => {
  const text = largeText(300 * 1024) + '\nThe very end.\n';
  let blocks = blocksWithin(text, 0);
  assert.ok(blocks.more, 'the first reading reads it all at once');
  assert.equal(present(blocks.at(-1), 'blocks.at(-1)').to, text.length);
  assert.deepEqual(shownOfBlock(present(blocks.at(-1), 'blocks.at(-1)'), text), []);
  for (let times = 0; blocks.more && times < 1000; times++) {
    blocks = blocksWithin(text, 0);
  }
  assert.ok(!blocks.more);
  assert.deepEqual(shape(blocks), shape(blocksOf(text, treeOf(text))));
});
