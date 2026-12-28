/* The blocks of an HTML document and a block written back (etalii.adp spec 107, T011). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as html from '../client/blocks';
import { nth, present } from '../../../../../core/platform/present';

type Shown = html.Shown;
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
  const block = nth(html.blocksOf(text), at);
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
  for (const text of [PAGE, PAGE.replace(/\n/g, '\r\n')]) {
    for (const [at] of html.blocksOf(text).entries()) {
      assert.equal(
        htmlChanged(text, at, () => {
          /* not needed here */
        }),
        text,
        `block ${at}`,
      );
    }
  }
});

test('typing in an HTML paragraph changes only its line, and keeps its tags, its marks and its entities', () => {
  const after = htmlChanged(PAGE, 1, shown => {
    const paragraph = nth(shown, 0);
    paragraph.children.push({ tag: '#text', text: ' More <soon>.', attrs: {}, children: [] });
  });
  assert.deepEqual(differing(PAGE, after), [12]);
  assert.equal(
    after.split('\n')[12],
    '    <p class="lead">What changed in <b>0.9</b> &amp; why, see <a href="https://example.org" target="_blank">the site</a>. More &lt;soon&gt;.</p>',
  );
  /* a word made bold is a strong of its own; the rest stays */
  const bold = htmlChanged(PAGE, 0, shown => {
    nth(shown, 0).children = [
      { tag: 'strong', attrs: {}, children: [{ tag: '#text', text: 'Release notes', attrs: {}, children: [] }] },
    ];
  });
  assert.deepEqual(differing(PAGE, bold), [10]);
  assert.equal(bold.split('\n')[10], '    <h1 id="top"><strong>Release notes</strong></h1>');
});

test('an item added to an HTML list is a line of its own, and the head, the scripts and the comment stay', () => {
  const after = htmlChanged(PAGE, 2, shown => {
    nth(shown, 0).children.push({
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
  assert.equal(
    present(html.formOf(PAGE, nth(blocks, 0), 'h2'), "html.formOf(PAGE, blocks[0], 'h2')").split('\n')[10],
    '    <h2 id="top">Release notes</h2>',
  );
  assert.equal(
    present(html.formOf(PAGE, nth(blocks, 2), 'ol'), "html.formOf(PAGE, blocks[2], 'ol')").split('\n')[13],
    '    <ol>',
  );
  assert.equal(html.formOf(PAGE, nth(blocks, 3), 'h2'), undefined, 'a table is not typed in');
  const without = htmlChanged(PAGE, 0, shown => void shown.splice(0));
  assert.equal(without, PAGE.replace('    <h1 id="top">Release notes</h1>\n', ''));
});
