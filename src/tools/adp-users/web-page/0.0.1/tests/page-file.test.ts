/* The files of a web page (project-format.md, section 12; spec 099, contracts/web-page-files.md): the page its tool is
   handed, made of the sections of page.html, the lines of its .adp and the text of page.css; the lines written back
   from it; page.html written in its one form; and page.html read, whoever wrote it, into its sections or into what
   is wrong with it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import type { PageDocument } from '../document';
import { PAGE_CSS, PAGE_HTML, pageOf, sectionLinesOf, writePageHtml, type HtmlSection } from '../disk/disk';
import { readPageHtml } from '../disk/html';
import { readSettings, writeSettings, type SectionLine } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { sectionIdOf } from '../document';
import { newExampleFile } from '../disk/starter';
import { leading, nth, present } from '../../../../../core/platform/present';

const A = '0c5f1d3e8a9b47d2a6e0f1b2c';
const HEADER = '<section id="header"><div class="b-nav"><b>Atlas Energy</b><span>Home</span></div></section>';
const HERO = '<section id="hero"><div class="b-hero"><h2>Is the power on in your street?</h2></div></section>';
const MAP = '<div id="map" class="b-map"><svg viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg></div>';
const ASIDE = '<aside><p>Without an id</p></aside>';
const CSS = '.b-nav { display: flex; }\n';

/* the sections as page.html has them, each with the line it starts on */
const html: HtmlSection[] = [
  { id: 'header', tag: 'section', html: HEADER, line: 10 },
  { id: 'hero', tag: 'section', html: HERO, line: 11 },
  { id: 'map', tag: 'div', html: MAP, line: 12 },
  { tag: 'aside', html: ASIDE, line: 13 },
];
const lines: SectionLine[] = [
  { id: 'map', name: 'Live outage map', type: 'map', component: A, binding: 'Outages: live', refresh: 'Every minute' },
  { id: 'header', name: 'Header', type: 'nav', binding: 'Static', refresh: 'On load' },
  { id: 'hero', name: 'Hero', type: 'hero', unbound: true },
];
const adp = { from: 'Design system @ develop', components: ['Header', 'Map'], sections: lines };
const page: PageDocument = {
  sections: [
    { id: 'header', html: HEADER, name: 'Header', type: 'nav', binding: 'Static', refresh: 'On load' },
    { id: 'hero', html: HERO, name: 'Hero', type: 'hero', binding: '', refresh: '', unbound: true },
    {
      id: 'map',
      html: MAP,
      name: 'Live outage map',
      type: 'map',
      component: A,
      binding: 'Outages: live',
      refresh: 'Every minute',
    },
    { html: ASIDE, name: '<aside>', binding: '', refresh: '' },
  ],
  components: ['Header', 'Map'],
  from: 'Design system @ develop',
  css: CSS,
};
const made = (sections: HtmlSection[], settings: Parameters<typeof pageOf>[1], css = CSS): ReturnType<typeof pageOf> =>
  pageOf('portal/pages/home', settings, sections, css);

test('a page is its sections in the order of page.html, each with what its line says, and the style sheet', () => {
  assert.deepEqual(made(html, adp), { page });
  /* the order of the lines says nothing */
  assert.deepEqual(made(html, { ...adp, sections: [...lines].reverse() }), { page });
  /* a section that is moved in page.html keeps its line */
  const moved = made([nth(html, 2), nth(html, 0), nth(html, 1), nth(html, 3)], adp);
  assert.ok('page' in moved);
  assert.deepEqual(
    moved.page.sections.map(section => section.name),
    ['Live outage map', 'Header', 'Hero', '<aside>'],
  );
});

test('a section without a line shows under its id, or else under its element', () => {
  const bare = made(html, {});
  assert.ok('page' in bare);
  assert.deepEqual(
    bare.page.sections.map(section => [section.id, section.name, section.type, section.binding, section.refresh]),
    [
      ['header', 'header', undefined, '', ''],
      ['hero', 'hero', undefined, '', ''],
      ['map', 'map', undefined, '', ''],
      [undefined, '<aside>', undefined, '', ''],
    ],
  );
  assert.deepEqual([bare.page.components, bare.page.from, bare.page.css], [[], '', CSS]);
  /* a page without a section is a page */
  assert.deepEqual(made([], {}, ''), { page: { sections: [], components: [], from: '', css: '' } });
});

test('a line that names a section page.html does not hold is an error that names both files', () => {
  assert.deepEqual(made(html.slice(0, 2), adp), {
    error: 'portal/pages/home/.adp names the section "map", which portal/pages/home/page.html does not hold.',
  });
  assert.deepEqual(made([], { sections: [nth(lines, 2)] }), {
    error: 'portal/pages/home/.adp names the section "hero", which portal/pages/home/page.html does not hold.',
  });
});

test('the lines of a page are written from it in the order of the page, and say no more than there is to say', () => {
  assert.deepEqual(sectionLinesOf(page), [lines[1], lines[2], lines[0]]);
  /* what was read is written as it was read */
  const read = made(html, adp);
  assert.ok('page' in read);
  assert.deepEqual(sectionLinesOf(read.page), [lines[1], lines[2], lines[0]]);
  /* a section nothing is known of beside its HTML has no line, and neither has one without an id */
  const bare = made(html, {});
  assert.ok('page' in bare);
  assert.deepEqual(sectionLinesOf(bare.page), []);
  /* a name of its own is something to say */
  assert.deepEqual(
    sectionLinesOf({ ...page, sections: [{ id: 'map', html: MAP, name: 'Map', binding: '', refresh: '' }] }),
    [{ id: 'map', name: 'Map' }],
  );
  assert.deepEqual(
    sectionLinesOf({ ...page, sections: [{ id: 'map', html: MAP, name: 'map', binding: 'Static', refresh: '' }] }),
    [{ id: 'map', name: 'map', binding: 'Static' }],
  );
});

test('page.html is written in one form: the head with the name of the page, and every section whole on one line', () => {
  assert.equal(
    writePageHtml('Home', page),
    [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<title>Home</title>',
      '<link rel="stylesheet" href="page.css">',
      '</head>',
      '<body>',
      HEADER,
      HERO,
      MAP,
      ASIDE,
      '</body>',
      '</html>',
      '',
    ].join('\n'),
  );
  /* a page without a section */
  assert.equal(
    writePageHtml('New page', { ...page, sections: [] })
      .split('\n')
      .slice(8)
      .join('\n'),
    '<body>\n</body>\n</html>\n',
  );
  /* a name is text and not HTML */
  assert.equal(writePageHtml('Usage <& "more">', page).split('\n')[5], '<title>Usage &lt;&amp; "more"&gt;</title>');
  /* a section that has line ends in it is on one line all the same, and the file has LF line endings alone */
  const spread = '<section id="s">\r\n  <p>One\n     two</p>\n</section>';
  const text = writePageHtml('Home', {
    ...page,
    sections: [{ id: 's', html: spread, name: 's', binding: '', refresh: '' }],
  });
  assert.equal(text.split('\n')[9], '<section id="s"> <p>One two</p> </section>');
  assert.ok(!text.includes('\r') && text.endsWith('</html>\n') && !text.endsWith('\n\n'));
});

/* ---- page.html read ---------------------------------------------------------------------------------------------- */

const sectionsOf = (source: string): HtmlSection[] => {
  const read = readPageHtml(source);
  assert.ok('sections' in read, 'error' in read ? read.error : '');
  return read.sections;
};
const wrongWith = (source: string): string => {
  const read = readPageHtml(source);
  assert.ok('error' in read, 'the file was read');
  return read.error;
};
const HEAD =
  '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Home</title>\n<link rel="stylesheet" href="page.css">\n</head>\n<body>\n';

test('what is written in the one form is read as the sections it was written of, and written again it is the same bytes', () => {
  const text = writePageHtml('Home', page);
  assert.deepEqual(sectionsOf(text), html);
  const read = pageOf('home', adp, sectionsOf(text), CSS);
  assert.ok('page' in read);
  assert.equal(writePageHtml('Home', read.page), text);
  /* a page without a section */
  assert.deepEqual(sectionsOf(writePageHtml('New page', { sections: [] })), []);
});

test('the sections of a page are the elements directly in body, in their order, whichever element each is', () => {
  const body =
    'Loose text\n' +
    '<header id="top" class="b-nav"><b>Atlas</b></header>\n' +
    '<script>document.write("<section id=\\"no\\">no</section>");</script>\n' +
    '<style>section > p { color: red }</style><template><section id="t">t</section></template>\n' +
    '<noscript><p>none</p></noscript><link rel="x"><meta name="x"><base href="/"><title>Again</title>\n' +
    '<!-- <section id="commented">no</section> -->\n' +
    '<main><section id="inner">Not directly in body</section></main>\n' +
    '<img alt="A picture" src="a.png">\n' +
    '<p title="a > b">One<p>Two\n' +
    '<div id="">An id that says nothing</div>';
  assert.deepEqual(sectionsOf(HEAD + body + '\n</body>\n</html>\n'), [
    { id: 'top', tag: 'header', html: '<header id="top" class="b-nav"><b>Atlas</b></header>', line: 10 },
    { tag: 'main', html: '<main><section id="inner">Not directly in body</section></main>', line: 15 },
    { tag: 'img', html: '<img alt="A picture" src="a.png">', line: 16 },
    { tag: 'p', html: '<p title="a > b">One', line: 17 },
    { tag: 'p', html: '<p>Two\n', line: 17 },
    { tag: 'div', html: '<div id="">An id that says nothing</div>', line: 18 },
  ]);
  /* what is in head is not read; what a browser takes for the start of body, as a section before the end of head, is
     in body; and a file without a head and a body is read as a browser reads it */
  assert.deepEqual(
    sectionsOf(
      '<head><title>T</title><style>p{}</style><script>var a;</script><link rel="stylesheet" href="other.css"></head><body><section id="a">A</section></body>',
    ).map(section => section.id),
    ['a'],
  );
  assert.deepEqual(
    sectionsOf('<head><section id="h">Ends the head</section></head><body><section id="a">A</section></body>').map(
      section => section.id,
    ),
    ['h', 'a'],
  );
  assert.deepEqual(sectionsOf('<section id="a"><p>One</p></section><div>two</div>'), [
    { id: 'a', tag: 'section', html: '<section id="a"><p>One</p></section>', line: 1 },
    { tag: 'div', html: '<div>two</div>', line: 1 },
  ]);
});

test('a file that ends after its last section without the end of body is a whole page', () => {
  const body = '<section id="a"><p>One</p></section>\n<section id="b"><p>Two</p></section>';
  for (const end of ['', '\n', '\n</body>', '\n</body>\n</html>', '\n</body>\n</html>\n']) {
    assert.deepEqual(
      sectionsOf(HEAD + body + end).map(section => [section.id, section.html.length, section.line]),
      [
        ['a', 36, 9],
        ['b', 36, 10],
      ],
      JSON.stringify(end),
    );
  }
  /* an element whose end a browser needs no tag for is whole where the file ends */
  assert.deepEqual(
    sectionsOf(HEAD + '<p id="a">One\n<p id="b">Two').map(section => section.id),
    ['a', 'b'],
  );
});

test('an empty file, a file that is cut short and one id on two sections are what is wrong with a page.html', () => {
  assert.equal(wrongWith(''), 'It is empty.');
  assert.equal(wrongWith(' \n\t\r\n'), 'It is empty.');
  const first = HEAD + '<section id="a"><p>One</p></section>\n';
  assert.equal(wrongWith(first + '<section id="b"><p cla'), 'It ends inside a tag that starts on line 10.');
  assert.equal(wrongWith(first + '<section id="b" class="x'), 'It ends inside a tag that starts on line 10.');
  assert.equal(wrongWith(first + '<section title="a\n< b"\n  id="b'), 'It ends inside a tag that starts on line 10.');
  assert.equal(wrongWith(first + '\n\n<'), 'It ends inside a tag that starts on line 12.');
  assert.equal(wrongWith(first + '<!-- a comm'), 'It ends inside a comment that starts on line 10.');
  assert.equal(
    wrongWith(first + '<section id="b">\n<!-- one -->\n<!-- <!-- two'),
    'It ends inside a comment that starts on line 12.',
  );
  assert.equal(wrongWith(first + '<section id="b"><p>Tw'), 'It ends inside a section that starts on line 10.');
  assert.equal(
    wrongWith(first + '<section id="b">\n<div><p>Two</p>\n'),
    'It ends inside a section that starts on line 10.',
  );
  assert.equal(wrongWith(first + '\n<table><tr><td>x'), 'It ends inside a section that starts on line 11.');
  assert.equal(wrongWith(first + '<script>var a = 1;'), 'It ends inside the element <script> that starts on line 10.');
  assert.equal(
    wrongWith('<!doctype html>\n<html>\n<head>\n<title>Ho'),
    'It ends inside the element <title> that starts on line 4.',
  );
  /* a section that is open where the source says that body ends, or the document, ends there */
  assert.deepEqual(
    sectionsOf(first + '<section id="b"><p>Two\n</body>\n</html>\n').map(section => section.html),
    ['<section id="a"><p>One</p></section>', '<section id="b"><p>Two\n'],
  );
  assert.deepEqual(
    sectionsOf(HEAD + '<p id="a">One\n<p id="b">Two\n</body>\n</html>\n').map(section => section.html),
    ['<p id="a">One\n', '<p id="b">Two\n'],
  );
  assert.deepEqual(
    sectionsOf(first + '<section id="b">Two</html>\n').map(section => section.html),
    ['<section id="a"><p>One</p></section>', '<section id="b">Two'],
  );
  /* one id on two sections, each named by its line; an id that is on one section and inside another is on one */
  assert.equal(
    wrongWith(first + '<div id="b">B</div>\n<section id="a">Again</section>\n</body>\n</html>\n'),
    'The id "a" is on two sections, on lines 9 and 11.',
  );
  assert.deepEqual(
    sectionsOf(first + '<section id="b"><p id="a">Inside</p></section>\n</body>\n').map(section => section.id),
    ['a', 'b'],
  );
});

test('each web page of the examples is its three files: written again from what was read they are the same bytes, every section has its line, and its page.css is what a new page starts with', () => {
  /* the text of every file of the examples by its path from their folder */
  const examples: Record<string, string> = {};
  for (const entry of readdirSync('examples', { recursive: true, withFileTypes: true })) {
    if (entry.isFile() && /\.(adp|html|css|ded)$/.test(entry.name)) {
      const path = `${entry.parentPath}/${entry.name}`.replaceAll('\\', '/');
      examples[path.slice('examples/'.length)] = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
    }
  }
  const pages = Object.keys(examples).filter(
    path => path.endsWith('/.adp') && /^kind: adp\/web-page@/m.test(present(examples[path], 'examples[path]')),
  );
  assert.deepEqual(pages.map(path => path.split('/').at(-2)).sort(), [
    'admin-console',
    'home',
    'my-usage',
    'outage-map',
    'planning',
    'report-an-outage',
    'sign-in-page',
    'steps',
    'visit',
  ]);
  let lines = 0;
  for (const path of pages) {
    const folder = path.slice(0, -'/.adp'.length);
    const [kept, css] = [
      present(examples[`${folder}/${PAGE_HTML}`], 'examples[`${folder}/${PAGE_HTML}`]'),
      present(examples[`${folder}/${PAGE_CSS}`], 'examples[`${folder}/${PAGE_CSS}`]'),
    ];
    const settings = readSettings(present(examples[path], 'examples[path]'));
    assert.ok('settings' in settings, folder);
    const html = readPageHtml(kept);
    assert.ok('sections' in html, folder);
    const read = pageOf(folder, settings.settings, html.sections, css);
    assert.ok('page' in read, folder);
    /* written again, each of the three is the bytes it was */
    assert.equal(writePageHtml(settings.settings.name, read.page), kept, `${folder}/${PAGE_HTML}`);
    assert.equal(
      writeSettings({
        ...settings.settings,
        from: read.page.from,
        components: read.page.components,
        sections: sectionLinesOf(read.page),
      }),
      examples[path],
      path,
    );
    assert.equal(read.page.css, css, `${folder}/${PAGE_CSS}`);
    /* every section has an id and its line, with its name, its kind, its binding and how often it is refreshed */
    assert.deepEqual(
      (settings.settings.sections ?? []).map(line => line.id),
      html.sections.map(section => section.id),
      folder,
    );
    for (const section of read.page.sections) {
      assert.ok(section.id && section.name && section.type && section.binding && section.refresh, folder);
    }
    lines += read.page.sections.length;
    /* the style sheet is the one a new page starts with, and the files hold the page and no word on a stored form */
    assert.equal(css, newExampleFile().css, `${folder}/${PAGE_CSS}`);
    for (const text of [kept, css]) {
      assert.ok(!/stored form/i.test(text), folder);
    }
    assert.equal(examples[`${folder}/page.ded`], undefined, `${folder} still has a page.ded`);
    /* an inline style is there only where it is what the section shows: how high a bar is */
    for (const found of kept.matchAll(/ style="([^"]*)"/g)) {
      const [, style] = leading(found, 2);
      assert.match(style, /^height:\d+%$/, folder);
    }
  }
  assert.equal(lines, 38);
});

test('a new section gets a ShortGuid that no other section of the page has', () => {
  const has = (...ids: Array<string | undefined>): Pick<PageDocument, 'sections'> => ({
    sections: ids.map(id => ({ id, html: '', name: '', binding: '', refresh: '' })),
  });
  const id = sectionIdOf(has('header', 'cards', undefined));
  assert.match(id, /^[0-9a-z]{25}$/);
  assert.notEqual(sectionIdOf(has(id)), id);
});
