/* What of an SVG is drawn on the page (format/safe.ts): nothing that runs, nothing that loads from elsewhere, and
   nothing that reaches out of the drawing, whichever way a file writes it; and what is wrong in a file, in words
   (format/findings.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findingsOf } from '../format/findings';
import { readSvg } from '../format/read';
import { safeRules, safeTree, type SafeNode } from '../format/safe';

const svg = (inside: string, more = ''): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"${more}>${inside}</svg>`;
const drawn = (inside: string, more = ''): string => JSON.stringify(safeTree(readSvg(svg(inside, more))));

const HOSTILE: Readonly<Record<string, string>> = {
  'a script': '<script>alert(1)</script>',
  'a script by address': '<script href="https://evil.example/x.js"/>',
  'a script in a group': '<g><script>alert(1)</script></g>',
  'a handler': '<rect onclick="alert(1)" onLoad="alert(1)"/>',
  'foreign content':
    '<foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" src="https://evil.example"/></foreignObject>',
  'a page of another namespace': '<h:iframe xmlns:h="http://www.w3.org/1999/xhtml" src="https://evil.example"/>',
  'an animated address':
    '<a><animate attributeName="href" values="javascript:alert(1)"/><set attributeName="onclick" to="alert(1)"/></a>',
  'a link': '<a href="javascript:alert(1)" xlink:href="https://evil.example"><rect/></a>',
  'a copy of another file': '<use href="https://evil.example/x.svg#a"/>',
  'a copy in a data address': '<use href="data:image/svg+xml,evil.example"/>',
  'a picture from elsewhere': '<image href="https://evil.example/x.png"/>',
  'a page as a picture': '<image href="data:text/html,evil.example"/>',
  'a paint from elsewhere': '<rect fill="url(https://evil.example/x.svg#a)" style="fill:url(//evil.example#a)"/>',
  'an escaped address': '<rect style="fill:u\\72l(https://evil.example/#a)"/>',
  'an image set': '<rect style="mask:image-set(&quot;https://evil.example/x.png&quot; 1x)"/>',
  'an imported sheet':
    '<style>@import "https://evil.example/x.css"; rect { fill: url("https://evil.example") }</style>',
  'a font from elsewhere': '<style>@font-face { font-family: x; src: url(https://evil.example/x.woff) }</style>',
};
for (const [name, markup] of Object.entries(HOSTILE)) {
  test(`${name} is not drawn`, () => {
    const now = drawn(markup);
    assert.doesNotMatch(now, /evil|alert|script|onclick|onload|iframe|foreignObject|animate/i);
    assert.ok(readSvg(svg(markup)).text.includes(markup), 'and the file keeps it');
  });
}

test('a sheet cannot reach the page around the drawing, nor cover it', () => {
  assert.equal(safeRules(':host { display: none } :root { fill: red }'), '');
  assert.equal(
    safeRules('svg { position: fixed; inset: 0; z-index: 99; animation: x 1s; fill: red }'),
    'svg{fill:red}',
  );
  assert.equal(
    safeRules('.a, #b > path:hover { fill: url(#sky); stroke: var(--ink) }'),
    '.a,#b > path:hover{fill:url(#sky);stroke:var(--ink)}',
  );
  assert.equal(safeRules('a{}</style><script>alert(1)</script>{fill:red}'), '');
});

test('what draws is drawn, with the keys of what can be selected', () => {
  const tree = safeTree(
    readSvg(
      svg(
        '<defs><linearGradient id="sky"/></defs><g id="g"><rect width="5" fill="url(#sky)"/></g><use xlink:href="#g"/>' +
          '<image href="data:image/png;base64,AAAA"/><text>Hello</text>',
      ),
    ),
  ) as SafeNode;
  const names = tree.children.map(one => (typeof one === 'string' ? one : `${one.name} ${one.key ?? '-'}`));
  assert.deepEqual(names, ['defs -', 'g g', 'use @2', 'image @3', 'text @4']);
  assert.match(JSON.stringify(tree), /"fill":"url\(#sky\)"/);
  assert.match(JSON.stringify(tree), /"href":"data:image\/png;base64,AAAA"/);
  assert.match(JSON.stringify(tree), /"href":"#g"/);
});

const said = (text: string): string[] =>
  findingsOf(readSvg(text)).map(one => `${one.severity} ${one.line}: ${one.message}`);
test('what is wrong is said, on its line', () => {
  assert.deepEqual(said(svg('<rect id="a" width="1"/>')), []);
  assert.match(said('<svg><rect></svg>')[0] ?? '', /^error 1: The file is no well-formed XML/);
  assert.match(said('<html/>')[0] ?? '', /starts with a html/);
  assert.match(said('<svg viewBox="0 0 1"/>').join('\n'), /does not say that it is one[\s\S]*viewBox is four numbers/);
  const many = said(
    svg(
      [
        '',
        '<rect id="a" width="-1" transform="spin(2)"/>',
        '<path id="a" d="M0 0 L5 5 X"/>',
        '<path d="M0 0 L5"/>',
        '<polygon points="1 2 3"/>',
        '<use href="#gone"/><rect fill="url(#nothing)" onclick="x()"/>',
        '<script/><foreignObject/><image href="https://example.org/a.png"/>',
        '<style>@import url(https://example.org/a.css);</style>',
      ].join('\n'),
    ),
  );
  assert.deepEqual(
    many.map(one => one.replace(/:.*/, '')),
    [
      'error 2',
      'error 2',
      'warning 3',
      'error 3',
      'error 4',
      'error 5',
      'warning 6',
      'warning 6',
      'warning 6',
      'warning 7',
      'warning 7',
      'warning 7',
      'warning 8',
    ],
    many.join('\n'),
  );
  assert.match(many.join('\n'), /cannot be read from "X" on/);
});
