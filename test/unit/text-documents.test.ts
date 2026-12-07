/* The blocks of a Markdown document and a block written back (etalii.adp spec 107, contract section 3): the blocks
   cover the text byte for byte, a block that shows as it was is written as it was, and a change of one block changes
   only the text of that block. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as html from '../../src/client/tools/adp/document-html/tools-blocks';
import {
  blocksOf,
  shownOfBlock,
  textOf,
  writeBlock,
  type Shown,
} from '../../src/client/tools/adp/document-markdown/tools-blocks';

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
  const block = blocksOf(text)[at];
  const shown = structuredClone(shownOfBlock(block, text));
  change(shown);
  return writeBlock(text, block, shown);
}
/* the lines of two texts that differ, by number */
function differing(before: string, after: string): number[] {
  const a = before.split('\n');
  const b = after.split('\n');
  const lines: number[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) lines.push(i);
  return lines;
}
const indexOf = (text: string, type: string, nth = 0) => {
  const blocks = blocksOf(text);
  return blocks.indexOf(blocks.filter(block => block.type === type)[nth]);
};

test('the blocks of a text cover it byte for byte, also with CRLF and without a last line end', () => {
  for (const text of [CORPUS, CORPUS.replace(/\n/g, '\r\n'), CORPUS + '\n', '', '\n\n# Only\n']) {
    const blocks = blocksOf(text);
    assert.equal(blocks.map(block => text.slice(block.from, block.to)).join(''), text);
    for (const [at, block] of blocks.entries()) if (at) assert.equal(block.from, blocks[at - 1].to);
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
  for (const text of [CORPUS, CORPUS.replace(/\n/g, '\r\n')])
    for (const [at, block] of blocksOf(text).entries())
      if (block.editable)
        assert.equal(
          changed(text, at, () => {}),
          text,
          `block ${at}, ${block.type}`,
        );
});

test('typing in a paragraph changes the lines of that paragraph alone, and keeps what was not touched', () => {
  const at = indexOf(CORPUS, 'paragraph');
  const after = changed(CORPUS, at, shown => {
    const span = all(shown).find(node => node.tag === 'span' && textOf(node).startsWith('A '))!;
    span.children[0].text = 'One ';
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
    const paragraph = shown[0];
    const span = paragraph.children.find(node => node.tag === 'span' && textOf(node).includes('paragraph with'))!;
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
    const list = shown[0];
    list.children.push({
      tag: 'li',
      attrs: {},
      children: [{ tag: '#text', text: 'Re-run on Staging.', attrs: {}, children: [] }],
    });
  });
  assert.match(added, /^1\. Check the monitor\.\n2\. Open the pipeline\.\n3\. Re-run on Staging\.\n\n\* \[ \]/m);
  const tasks = indexOf(CORPUS, 'list', 1);
  const ticked = changed(CORPUS, tasks, shown => {
    shown[0].children[0].attrs['data-c'] = 'x';
  });
  assert.match(ticked, /^\* \[x\] not done\n\* \[x\] done$/m);
  assert.deepEqual(differing(CORPUS, ticked), [12]);
});

test('a heading, a code block and a table cell are written in their own form', () => {
  const heading = changed(CORPUS, indexOf(CORPUS, 'heading'), shown => {
    all(shown).find(node => node.tag === '#text')!.text = 'Portal outage, again';
  });
  assert.deepEqual(differing(CORPUS, heading), [4]);
  assert.match(heading, /^# Portal outage, again$/m);
  const code = changed(CORPUS, indexOf(CORPUS, 'code'), shown => {
    shown[0].children[0].text = 'const a = 2;\nconst b = 3;';
  });
  assert.match(code, /^```ts\nconst a = 2;\nconst b = 3;\n```$/m);
  const table = changed(CORPUS, indexOf(CORPUS, 'table'), shown => {
    const cell = all(shown).filter(node => node.tag === 'td')[1];
    cell.children = [{ tag: '#text', text: 'all day | night', attrs: {}, children: [] }];
  });
  assert.match(table, /^\| Who \| When \|\n\|:----\|-----:\|\n\| Grid team \| all day \\\| night \|$/m);
});

test('HTML within a paragraph and a footnote reference are kept as they are written when the text around them changes', () => {
  const at = blocksOf(CORPUS).findIndex(
    block => block.type === 'paragraph' && CORPUS.slice(block.start, block.end).includes('footnote'),
  );
  const after = changed(CORPUS, at, shown => {
    all(shown).find(node => node.tag === '#text' && node.text?.startsWith('A footnote'))!.text = 'One footnote';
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
    shown[0].children.push({
      tag: 'li',
      attrs: {},
      children: [{ tag: '#text', text: 'Third', attrs: {}, children: [] }],
    });
  });
  assert.ok(!/[^\r]\n/.test(after));
  assert.match(after, /2\. Open the pipeline\.\r\n3\. Third\r\n/);
});

/* ---- the HTML document (spec 107, T011) ------------------------------------------------------------------------- */

const PAGE = [
  '<!doctype html>',
  '<html lang="en">',
  '<head>',
  '  <meta charset="utf-8">',
  '  <title>Release notes</title>',
  '  <style>h1 { color: teal; }</style>',
  '  <script>window.ran = true;</script>',
  '</head>',
  '<body>',
  '  <main class="notes">',
  '    <h1 id="top">Release notes</h1>',
  '    <!-- a comment of the author -->',
  '    <p class="lead">What changed in <b>0.9</b> &amp; why, see <a href="https://example.org" target="_blank">the site</a>.</p>',
  '    <ul>',
  '      <li>Faster maps</li>',
  '      <li>Fewer <em>surprises</em></li>',
  '    </ul>',
  '    <table><tr><td>a</td></tr></table>',
  '    <unknown-element>kept</unknown-element>',
  '    <form><input name="q"></form>',
  '  </main>',
  '  <script>alert(1)</script>',
  '</body>',
  '</html>',
  '',
].join('\n');

function htmlChanged(text: string, at: number, change: (shown: Shown[]) => void): string {
  const block = html.blocksOf(text)[at];
  const shown = structuredClone(html.shownOfBlock(block, text));
  change(shown);
  return html.writeBlock(text, block, shown);
}

test('the blocks of an HTML document are the elements of its body that hold text, and what only shows', () => {
  const blocks = html.blocksOf(PAGE);
  assert.deepEqual(
    blocks.map(block => [block.type, block.editable, PAGE.slice(block.start, block.end).slice(0, 12)]),
    [
      ['heading', true, '<h1 id="top"'],
      ['paragraph', true, '<p class="le'],
      ['list', true, '<ul>\n      <'],
      ['other', false, '<table><tr><'],
      ['other', false, '<unknown-ele'],
      ['other', false, '<form><input'],
    ],
  );
  assert.equal(html.titleOf(PAGE), 'Release notes');
  assert.equal(html.stylesOf(PAGE), 'h1 { color: teal; }');
});

test('an HTML block that shows as it was read is written as it was, and every block so leaves the text as it is', () => {
  for (const text of [PAGE, PAGE.replace(/\n/g, '\r\n')])
    for (const [at] of html.blocksOf(text).entries())
      assert.equal(
        htmlChanged(text, at, () => {}),
        text,
        `block ${at}`,
      );
});

test('typing in an HTML paragraph changes only its line, and keeps its tags, its marks and its entities', () => {
  const after = htmlChanged(PAGE, 1, shown => {
    const paragraph = shown[0];
    paragraph.children.push({ tag: '#text', text: ' More <soon>.', attrs: {}, children: [] });
  });
  assert.deepEqual(differing(PAGE, after), [12]);
  assert.equal(
    after.split('\n')[12],
    '    <p class="lead">What changed in <b>0.9</b> &amp; why, see <a href="https://example.org" target="_blank">the site</a>. More &lt;soon&gt;.</p>',
  );
  /* a word made bold is a strong of its own; the rest stays */
  const bold = htmlChanged(PAGE, 0, shown => {
    shown[0].children = [
      { tag: 'strong', attrs: {}, children: [{ tag: '#text', text: 'Release notes', attrs: {}, children: [] }] },
    ];
  });
  assert.deepEqual(differing(PAGE, bold), [10]);
  assert.equal(bold.split('\n')[10], '    <h1 id="top"><strong>Release notes</strong></h1>');
});

test('an item added to an HTML list is a line of its own, and the head, the scripts and the comment stay', () => {
  const after = htmlChanged(PAGE, 2, shown => {
    shown[0].children.push({
      tag: 'li',
      attrs: {},
      children: [{ tag: '#text', text: 'A third', attrs: {}, children: [] }],
    });
  });
  const lines = after.split('\n');
  assert.deepEqual(lines.slice(13, 18), [
    '    <ul>',
    '      <li>Faster maps</li>',
    '      <li>Fewer <em>surprises</em></li>',
    '      <li>A third</li>',
    '    </ul>',
  ]);
  assert.equal(lines.slice(0, 13).join('\n'), PAGE.split('\n').slice(0, 13).join('\n'));
  assert.ok(after.includes('<script>alert(1)</script>') && after.includes('<!-- a comment of the author -->'));
});

test('an HTML block takes another form with its attributes, and one emptied is taken out with its line', () => {
  const blocks = html.blocksOf(PAGE);
  assert.equal(html.formOf(PAGE, blocks[0], 'h2')!.split('\n')[10], '    <h2 id="top">Release notes</h2>');
  assert.equal(html.formOf(PAGE, blocks[2], 'ol')!.split('\n')[13], '    <ol>');
  assert.equal(html.formOf(PAGE, blocks[3], 'h2'), undefined, 'a table is not typed in');
  const without = htmlChanged(PAGE, 0, shown => void shown.splice(0));
  assert.equal(without, PAGE.replace('    <h1 id="top">Release notes</h1>\n', ''));
});
