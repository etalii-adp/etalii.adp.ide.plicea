/* What the build writes once for every page: a page in its frame, and the light theme where a browser asks for it. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
// @ts-expect-error the frame is a script of the build, without types of its own
import { framed, themed, workspacePage } from '../../scripts/frame.mjs';

const put = (frame: string, page: string, root: string): string => framed(frame, page, root) as string;
const light = (css: string): string => themed(css) as string;

const FRAME =
  '<html data-page="{page}" data-root="{root}">\n<title>{title}</title>\n<script src="{root}boot.js"></script>\n' +
  '{styles}\n<script src="{script}"></script>\n<style>body{opacity:1}</style>\n<div>\n{shows}\n</div>\n';

test('a page is put in the frame with what is its own, and what it shows is left as it is', () => {
  const page =
    '<!--\npage: one\ntitle: One · ADP\nstyles: ../a.css one.css\nscript: one.js\n-->\n  <p>{title} {x}</p>\n';
  assert.equal(
    put(FRAME, page, '../'),
    '<html data-page="one" data-root="../">\n<title>One · ADP</title>\n<script src="../boot.js"></script>\n' +
      '<link rel="stylesheet" href="../a.css">\n<link rel="stylesheet" href="one.css">\n<script src="one.js"></script>\n' +
      '<style>body{opacity:1}</style>\n<div>\n  <p>{title} {x}</p>\n</div>\n',
  );
  assert.throws(() => put(FRAME, '  <p>no comment</p>\n', ''), /starts with a comment/);
  assert.throws(() => put(FRAME, '<!--\npage: one\ntitle: One\n-->\n', ''), /its script/);
});

test('a page that says its description tells search engines and shared links of it, and a page that does not says nothing', async () => {
  const frame = await readFile('src/core/client/common/page.html', 'utf8');
  const start = put(frame, await readFile('src/core/client/index.html', 'utf8'), '');
  assert.equal(start.match(/<meta name="description" content="[^"]+">/g)?.length, 1);
  assert.match(start, /<meta property="og:title" content="Plicea: where every context unfolds">/);
  assert.match(start, /<meta property="og:description" content="[^"]+">/);
  const quoted = put(
    '<title>{title}</title>{meta}\n',
    '<!--\npage: one\ntitle: One & "two"\ndescription: A <b> & "c"\nscript: one.js\n-->\n',
    '',
  );
  assert.match(quoted, /<meta name="description" content="A &lt;b> &amp; &quot;c&quot;">/);
  assert.match(quoted, /<meta property="og:title" content="One &amp; &quot;two&quot;">/);
  const login = put(frame, await readFile('src/core/client/login/index.html', 'utf8'), '../');
  assert.doesNotMatch(login, /<meta name="description"|og:/);
  assert.match(login, /<\/title>\n<!--/);
});

test('a clone whose lines end as Windows ends them builds the pages a clone on another system builds', () => {
  /* git checks a text file out with the line endings of the system: \r\n on Windows */
  const windows = (text: string): string => text.replaceAll('\n', '\r\n');
  const page =
    '<!--\npage: one\ntitle: One · ADP\nstyles: ../a.css one.css\nscript: one.js\n-->\n  <p>{title} {x}</p>\n';
  assert.equal(put(windows(FRAME), windows(page), '../'), put(FRAME, page, '../'));
  const css =
    ":root {\n  --bg: #000;\n}\n/* light-theme-again: here */\n:root[data-theme='light'] {\n  --bg: #fff;\n}\n";
  assert.equal(light(windows(css)), light(css));
});

test('a page the program serves says that its storage is the program, and is the same page otherwise', async () => {
  const frame = await readFile('src/core/client/common/page.html', 'utf8');
  const page = put(frame, await readFile('src/core/client/login/index.html', 'utf8'), '../');
  const served = workspacePage(page) as string;
  assert.match(served, /<html lang="en" data-storage="workspace" /);
  assert.equal(served.replace(' data-storage="workspace"', ''), page);
  /* a page that is not in the frame is not served as if it were */
  assert.throws(() => workspacePage('<html><body></body></html>'), /html element of the frame/);
});

test('every page of the experiment says what the frame asks of it', async () => {
  const frame = await readFile('src/core/client/common/page.html', 'utf8');
  for (const [file, root] of [
    ['index.html', ''],
    ['login/index.html', '../'],
    ['projects/index.html', '../'],
    ['wizard/index.html', '../'],
    ['ide/index.html', '../'],
  ]) {
    const page = put(frame, await readFile('src/core/client/' + file, 'utf8'), root);
    assert.doesNotMatch(page, /\{(page|root|title|meta|styles|script|shows)\}/, file);
    assert.match(page, new RegExp(`<script src="${root.replace(/\./g, '\\.')}common/boot\\.js">`), file);
    assert.equal(page.match(/<title>/g)?.length, 1, file);
  }
});

test('the light theme is written once, and repeated for a browser that prefers light', async () => {
  const css =
    ":root {\n  --bg: #000;\n}\n/* light-theme-again: here */\n:root[data-theme='light'] {\n  --bg: #fff;\n  color-scheme: light;\n}\n";
  assert.equal(
    light(css),
    ":root {\n  --bg: #000;\n}\n@media (prefers-color-scheme: light) {\n  :root:not([data-theme='dark']) {\n    --bg: #fff;\n" +
      "    color-scheme: light;\n  }\n}\n:root[data-theme='light'] {\n  --bg: #fff;\n  color-scheme: light;\n}\n",
  );
  assert.throws(() => light(":root[data-theme='light'] {\n  --bg: #fff;\n}\n"), /where it is repeated/);
  const colours = await readFile('src/core/client/common/css/tokens.css', 'utf8');
  assert.equal(colours.match(/--bg:/g)?.length, 2, 'the colours are written for dark and for light, once each');
  assert.equal(light(colours).match(/--bg:/g)?.length, 3);
});
