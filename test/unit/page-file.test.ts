/* The files of a web page (project-format.md, section 12; spec 099, contracts/web-page-files.md): the page its tool is
   handed, made of the sections of page.html, the lines of its .adp and the text of page.css; the lines written back
   from it; and page.html written in its one form. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageOf, sectionLinesOf, writePageHtml, type HtmlSection, type StoredPage } from '../../src/storage/disk/page';
import type { SectionLine } from '../../src/storage/disk/settings';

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
const page: StoredPage = {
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
  const moved = made([html[2], html[0], html[1], html[3]], adp);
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
  assert.deepEqual(made([], { sections: [lines[2]] }), {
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
