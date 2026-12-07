/* The blocks of a Markdown document and a block written back (etalii.adp spec 107, contract section 3): the blocks
   cover the text byte for byte, a block that shows as it was is written as it was, and a change of one block changes
   only the text of that block. */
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
  type Lines,
} from '../../src/storage/collaborate/patch';
import {
  blocksIn,
  mergedText,
  sharedOfText,
  TEXT_LINES,
  textOfShared,
  type TextBlock,
} from '../../src/storage/collaborate/text';
import * as html from '../../src/client/tools/adp/document-html/tools-blocks';
import {
  blocksOf,
  blocksWithin,
  shownOfBlock,
  treeOf,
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

/* ---- Collaborate on a text document (spec 107, FR-036, research R6) ------------------------------------------- */

test('a text is its blocks, which put together are the text to the character, and keep their ids as it changes', () => {
  for (const text of ['', 'one', '# A\n\nB\n', '# A\r\n\r\nB', '\n\n\nx\n\n\n', 'a\n  \nb\n\n\nc'])
    assert.equal(blocksIn(text).join(''), text, JSON.stringify(text));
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
  assert.deepEqual([less.set.length, less.remove], [0, [shared.objects[1].id]]);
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
  assert.equal(read.set[0].was, 'We meet on Monday.\n');
  const merged = mergedChange(held, read, TEXT_LINES);
  assert.equal(merged.set[0].was, undefined);
  held = applied(held, merged, TEXT_LINES);
  assert.equal(textOfShared(held), '# Notes\n\nToday: We meet on Monday at ten.\n');
  assert.ok(held.objects.every(block => block.was === undefined));
  /* a line that is no block is refused */
  for (const line of ['{}', '{"id":"a b","order":1,"text":""}', '{"id":"a","order":1,"text":"x","more":1}'])
    assert.ok('wrong' in changeFrom({ set: [line], remove: [], label: '' }, TEXT_LINES), line);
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
  const steps = new Steps(() => 'Ana', TEXT_LINES as Lines);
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

/* a large text of every kind of block, which a cut into parts must not change: fences and comments with blank lines,
   loose lists, indented code, a definition used before it is made, a footnote, HTML, a table */
function largeText(size: number): string {
  let text = '---\ntitle: Large\n---\n# Large\n\nSee [the reference][ref] and the note[^n].\n\n';
  for (let at = 1; text.length < size; at++)
    text +=
      `## Part ${at}\n\nA paragraph of part ${at} with *marks*, \`code\` and [a link](https://example.org/${at}).\n\n` +
      `- one of ${at}\n\n- two of ${at}\n\n1. first\n2. second\n\n` +
      '```js\nconst a = 1;\n\nconst b = 2;\n```\n\n<!-- a comment\n\nover lines -->\n\n' +
      `    indented code ${at}\n\n    more of it\n\n> a quote of ${at}\n\n| a | b |\n| - | - |\n| ${at} | x |\n\n` +
      `<div>\n\n<p>HTML ${at}</p>\n\n</div>\n\n`;
  return text + '[ref]: https://example.org/ref\n\n[^n]: The note.\n';
}
const shape = (blocks: readonly { from: number; to: number; start: number; end: number; type: string }[]) =>
  blocks.map(block => `${block.from}:${block.to}:${block.start}:${block.end}:${block.type}`);

test('a large text read in parts has the blocks it has read whole, also after a change, and shows the same', () => {
  let text = largeText(200 * 1024);
  for (let change = 0; change < 3; change++) {
    const parts = blocksOf(text);
    const whole = blocksOf(text, treeOf(text));
    assert.deepEqual(shape(parts), shape(whole));
    for (const at of [0, 7, Math.floor(parts.length / 2), parts.length - 1])
      assert.deepEqual(shownOfBlock(parts[at], text), shownOfBlock(whole[at], text), `block ${at}`);
    /* a change in the middle, and one at the start, as typing makes them */
    const middle = Math.floor(text.length / 2);
    text = change % 2 ? 'Typed. ' + text : text.slice(0, middle) + ' typed ' + text.slice(middle);
  }
});

test('a large text is read a part at a time within the time given, and the rest is one block still to be read', () => {
  const text = largeText(300 * 1024) + '\nThe very end.\n';
  let blocks = blocksWithin(text, 0);
  assert.ok(blocks.more, 'the first reading reads it all at once');
  assert.equal(blocks.at(-1)!.to, text.length);
  assert.deepEqual(shownOfBlock(blocks.at(-1)!, text), []);
  for (let times = 0; blocks.more && times < 1000; times++) blocks = blocksWithin(text, 0);
  assert.ok(!blocks.more);
  assert.deepEqual(shape(blocks), shape(blocksOf(text, treeOf(text))));
});
