/* A web page in a real workspace (spec 099, phase 2): a page of a clone opens with the page tool, which is handed
   what its three files hold: the sections of `page.html`, what the page's `.adp` says of them, and the text of
   `page.css`. */
// tag: real git
import assert from 'node:assert/strict';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Storage, type Item } from '../../../../../core/storage';
import type { PageDocument } from '../document';
import { PAGE_CSS, PAGE_HTML, pageOf } from '../disk/disk';
import { readPageHtml } from '../disk/html';
import { readSettings } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { Content } from '../../../../../core/storage/gen/adp/storage/v1/content_pb';
import { SETTINGS_FILE } from '../../../../../core/storage/rules/names-and-paths';
import {
  cloneOfExamples,
  CODE,
  EXAMPLES,
  page,
  PASSWORD,
  program,
  refused,
  SILENT,
  soon,
} from '../../../../../../test/support/for-tools';
import type { Timing } from '../../../../../core/service/workspace/files/watch';
import { present } from '../../../../../core/platform/present';

/* the pages of the Atlas Platform example: where each is in the project, and where its files are from there */
const PAGES: Record<string, string> = {
  'portal/pages/home': 'portal/pages/home',
  'portal/pages/outage-map': 'portal/pages/outage-map',
  'portal/pages/my-usage': 'portal/pages/my-usage',
  'portal/pages/report-an-outage': 'portal/pages/report-an-outage',
  'portal/pages/admin-console': 'portal/pages/admin-console',
  /* under a link, whose files are in the project it leads to */
  'components/identity-and-access/sign-in-page': '../components/identity-access/sign-in-page',
};
const USAGE = 'portal/pages/my-usage';
/* the ids of its sections, ShortGuids as every id (src/core/platform/ids.ts) */
const HEADER = 'e21gnemga42w3x7jslqn7vztz';
const HEADING = 'evq2e5ppa4ij51c38gfanbf02';
const CHART = '0atrgoajgbteory0l0lei9j8a';
const CARDS = '6aouki5u8qtusn82xogk0j0ea';
const FOOTER = '3mfubyar5hl3lgnbqv7jae6kx';
/* why a web page is not changed in a real workspace (spec 099, FR-007) */
const SHOWN = 'A web page is shown here, and not changed.';

async function until(what: string, is: () => boolean | Promise<boolean>): Promise<void> {
  for (let tries = 0; !(await is()); tries++) {
    assert.ok(tries < 600, `${what} did not come about.`);
    await soon();
  }
}

/* a page of somebody who is signed in on a program, with a clone of the Atlas Platform example open */
async function atlas(timing?: Timing) {
  const clone = await cloneOfExamples('atlas-platform');
  const { workspace } = await program({ watching: { watcher: SILENT, timing } });
  const wire = page(workspace).wire;
  const storage = new Storage(wire);
  await storage.identity.load();
  await storage.identity.createAccount('Dana Lee', 'dana@example.test', PASSWORD, CODE.text, false);
  await Promise.all([storage.catalogue.load(), storage.projects.load()]);
  const project = await storage.open((await storage.projects.add(clone.folder)).id);
  const item = async (path: string): Promise<Item> => {
    const found = await project.solution.revealPath(path);
    assert.ok(found, path);
    return found;
  };
  const doc = async (of: Item): Promise<PageDocument> => {
    await until(`The document of ${of.name}`, () => project.content.doc(of) !== undefined);
    return structuredClone(project.content.doc<PageDocument>(of)) as PageDocument;
  };
  const onDisk = (path: string): Promise<string> => readFile(join(clone.folder, path), 'utf8');
  /* Somebody changes a file in a terminal, and the program hears of it. The file is written beside the project and
     put in its place, as git and most editors write one: it is at no moment a file that is half written, which the
     program would rightly read as what it is. */
  const typed = async (path: string, text: string | Uint8Array): Promise<void> => {
    const beside = join(clone.repository, '.git', 'typed');
    await writeFile(beside, text);
    await rename(beside, join(clone.folder, path));
    await workspace.opened.changed(project.info.id, [path]);
  };
  /* somebody deletes a file in a terminal */
  const deleted = async (path: string): Promise<void> => {
    await rm(join(clone.folder, path));
    await workspace.opened.changed(project.info.id, [path]);
  };
  const version = async (of: Item): Promise<string> =>
    (await wire.call(Content.method.read, { projectId: project.info.id, itemId: of.id })).version;
  return { clone, workspace, storage, project, wire, item, doc, onDisk, typed, deleted, version };
}

test('a web page of a clone opens with the page tool, which is handed the sections, names, bindings and style sheet of its three files, a page under a link as well', async () => {
  const { storage, project, wire, item, doc, onDisk, typed, version } = await atlas();
  assert.equal(EXAMPLES.split('/').at(-1), 'examples');
  for (const [path, files] of Object.entries(PAGES)) {
    const shown = await item(path);
    assert.deepEqual(
      [shown.kind, storage.catalogue.kind(shown.kind).tool, !!shown.children],
      ['web-page', 'web-page', false],
      path,
    );
    /* what the tool is handed is what the three files say, read as the form reads them */
    const settings = readSettings(await onDisk(`${files}/${SETTINGS_FILE}`));
    assert.ok('settings' in settings, path);
    const html = readPageHtml(await onDisk(`${files}/${PAGE_HTML}`));
    assert.ok('sections' in html, path);
    const css = await onDisk(`${files}/${PAGE_CSS}`);
    const read = pageOf(path, settings.settings, html.sections, css);
    assert.ok('page' in read, path);
    const handed = await doc(shown);
    assert.deepEqual(handed, read.page, path);
    assert.ok(handed.sections.length >= 2, path);
    assert.equal(handed.css, css, path);
    /* the two files of the page show beside it and open as their text */
    for (const name of [PAGE_HTML, PAGE_CSS]) {
      const file = await wire.call(Content.method.readFile, {
        projectId: project.info.id,
        ownerId: shown.id,
        path: name,
      });
      assert.deepEqual([file.text, file.notText], [await onDisk(`${files}/${name}`), ''], `${path}/${name}`);
    }
  }
  const usage = await item(USAGE);
  const handed = await doc(usage);
  assert.deepEqual(
    handed.sections.map(section => [section.id, section.name, section.type, section.binding, section.refresh]),
    [
      [HEADER, 'Header', 'nav', 'Static', 'On load'],
      [HEADING, 'Heading', 'title', 'Static', 'On load'],
      [CHART, 'Chart', 'chart', 'Data analysis / Outage heatmap', 'On load'],
      [CARDS, 'Card grid', 'cards', 'Data analysis / Outage heatmap', 'On load'],
      [FOOTER, 'Footer', 'footer', 'Static', 'On load'],
    ],
  );
  assert.equal(handed.from, 'Design system @ develop');
  assert.ok(handed.components.includes('Live outage map'));
  assert.match(
    present(handed.sections[1], 'handed.sections[1]').html,
    new RegExp(`^<section id="${HEADING}"><h2>My usage</h2>`),
  );

  /* the version of a page is of its three files: it is another when any of them is, and the same when they are */
  const first = await version(usage);
  assert.ok(first);
  const seen = new Set([first]);
  for (const [name, old, changed] of [
    [PAGE_CSS, 'margin: 0 0 4px;', 'margin: 0 0 6px;'],
    [PAGE_HTML, '<h2>My usage</h2>', '<h2>My use</h2>'],
    [SETTINGS_FILE, 'name: "Heading"', 'name: "Title"'],
  ] as const) {
    const path = `${USAGE}/${name}`;
    const was = await onDisk(path);
    assert.ok(was.includes(old), path);
    await typed(path, was.replace(old, changed));
    const now = await version(usage);
    assert.ok(!seen.has(now), `${name} changed, and the version of the page did not.`);
    seen.add(now);
    await typed(path, was);
    assert.equal(await version(usage), first, `${name} is as it was, and the version of the page is not.`);
  }
});

test('a web page of a clone is shown and not changed: its document says why, a write of it is refused in those words, and its three files are the bytes they were', async () => {
  const { clone, project, wire, item, doc } = await atlas();
  const usage = await item(USAGE);
  const handed = await doc(usage);
  const state = project.content.state(usage);
  assert.deepEqual([state?.readOnly, state?.editable, state?.notWritten], [true, false, SHOWN]);
  const files = [PAGE_HTML, PAGE_CSS, SETTINGS_FILE].map(name => join(clone.folder, USAGE, name));
  const bytes = (): Promise<string[]> =>
    Promise.all(files.map(async file => (await readFile(file)).toString('latin1')));
  const before = await bytes();
  /* what its tool would write: a section with another name, and a section more */
  present(handed.sections[0], 'handed.sections[0]').name = 'Top';
  handed.sections.push({ id: 'more', html: '<section id="more"></section>', name: 'More', binding: '', refresh: '' });
  const tool = await refused(project.content.write(usage, handed));
  assert.deepEqual([tool.code, tool.message], ['read-only', SHOWN]);
  /* and a text somebody would type as its document */
  const typed = await refused(
    wire.call(Content.method.write, {
      projectId: project.info.id,
      itemId: usage.id,
      baseVersion: present(state, 'state').version,
      text: '<!doctype html>',
      typed: true,
    }),
  );
  assert.deepEqual([typed.code, typed.message], ['read-only', SHOWN]);
  assert.deepEqual(await bytes(), before);
  assert.deepEqual(clone.git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean), []);
  /* a file of the page is a text of its own, which says nothing of the kind: it is changed as any text is */
  const html = await wire.call(Content.method.readFile, {
    projectId: project.info.id,
    ownerId: usage.id,
    path: PAGE_HTML,
  });
  assert.deepEqual([html.readOnly, html.editable], [false, true]);
});

test('a page whose files cannot be read as one page is an error in the words of the form: it has no document, its file opens as text where there is one, and the error is gone when the file is repaired', async () => {
  const { storage, project, wire, item, doc, onDisk, typed, deleted } = await atlas();
  const usage = await item(USAGE);
  const whole = await doc(usage);
  const [HTML, CSS, ADP] = [`${USAGE}/${PAGE_HTML}`, `${USAGE}/${PAGE_CSS}`, `${USAGE}/${SETTINGS_FILE}`];
  const was: Record<string, string> = {
    [HTML]: await onDisk(HTML),
    [CSS]: await onDisk(CSS),
    [ADP]: await onDisk(ADP),
  };
  const errors = () => project.status.problems.filter(problem => problem.paths.some(path => path.startsWith(USAGE)));
  assert.deepEqual(errors(), []);

  /* page.html cut where a person would leave it: inside the tag of a section, and inside a section */
  const chart = present(was[HTML], 'was[HTML]').indexOf(`<section id="${CHART}">`);
  const inTag = present(was[HTML], 'was[HTML]').slice(0, chart + '<section id="ch'.length);
  const inSection = present(was[HTML], 'was[HTML]').slice(
    0,
    chart + `<section id="${CHART}"><div class="pbars">`.length,
  );
  const wordsOf = (html: string): string => {
    const read = readPageHtml(html);
    assert.ok('error' in read);
    return read.error;
  };
  assert.match(wordsOf(inTag), /^It ends inside .+ that starts on line \d+\.$/);
  assert.match(wordsOf(inSection), /^It ends inside .+ that starts on line \d+\.$/);
  const twice = present(was[HTML], 'was[HTML]').replace(`<section id="${HEADING}">`, `<section id="${HEADER}">`);
  assert.match(wordsOf(twice), new RegExp(`^The id "${HEADER}" is on two sections, on lines \\d+ and \\d+\\.$`));
  const without = present(was[HTML], 'was[HTML]')
    .split('\n')
    .filter(line => !line.startsWith(`<section id="${CHART}">`))
    .join('\n');
  const sides = (text: string): string => text.replace('\n', '\n<<<<<<< HEAD\n=======\n>>>>>>> theirs\n');

  /* what is done to which file, what the error says, and the file it opens as text, where there is one */
  const cases: Array<[string, string | Uint8Array | null, string | RegExp, string | undefined]> = [
    [HTML, null, `"My usage" is a web page and its file, ${HTML}, is not there.`, undefined],
    [CSS, null, `"My usage" is a web page and its file, ${CSS}, is not there.`, undefined],
    [HTML, '', `${HTML} cannot be read. It is empty.`, HTML],
    [CSS, ' \n\t\n', `${CSS} cannot be read. It is empty.`, CSS],
    [
      HTML,
      new Uint8Array([0x3c, 0x00, 0xff, 0xfe, 0x3e]),
      /^portal\/pages\/my-usage\/page\.html cannot be read\. /,
      undefined,
    ],
    [
      CSS,
      new Uint8Array([0x3c, 0x00, 0xff, 0xfe, 0x3e]),
      /^portal\/pages\/my-usage\/page\.css cannot be read\. /,
      undefined,
    ],
    [HTML, inTag, `${HTML} cannot be read. ${wordsOf(inTag)}`, HTML],
    [HTML, inSection, `${HTML} cannot be read. ${wordsOf(inSection)}`, HTML],
    [HTML, twice, `${HTML} cannot be read. ${wordsOf(twice)}`, HTML],
    [HTML, without, `${ADP} names the section "${CHART}", which ${HTML} does not hold.`, ADP],
    [ADP, was[ADP] + 'shape: round\n', /^portal\/pages\/my-usage\/\.adp cannot be read\. /, ADP],
    [HTML, sides(present(was[HTML], 'was[HTML]')), `${HTML} holds a conflict that is not resolved.`, HTML],
    [CSS, sides(present(was[CSS], 'was[CSS]')), `${CSS} holds a conflict that is not resolved.`, CSS],
  ];
  for (const [path, left, message, opens] of cases) {
    const what = `${path}, ${typeof message === 'string' ? message : String(message)}`;
    if (left === null) {
      await deleted(path);
    } else {
      await typed(path, left);
    }
    await until(`The error of ${what}`, () => errors().length > 0);
    const found = errors();
    assert.equal(found.length, 1, `${what}: ${found.map(problem => problem.message).join(' | ')}`);
    if (typeof message === 'string') {
      assert.equal(present(found[0], 'found[0]').message, message);
    } else {
      assert.match(present(found[0], 'found[0]').message, message, what);
    }
    assert.equal(present(found[0], 'found[0]').disables, true, what);
    assert.deepEqual(
      present(found[0], 'found[0]').action,
      opens ? { label: 'Open as Text', path: opens } : undefined,
      what,
    );
    /* no page is drawn from a part of it: the page has no document, and says why, whatever it is by now */
    await until(`No document of ${what}`, () => {
      const still = project.solution.byId(usage.id);
      return !!still && project.content.doc(still) === null && !!project.content.state(still)?.notText;
    });
    /* the file is repaired, as text where it is one, and the page is there again */
    if (opens) {
      const at = opens.slice(USAGE.length + 1);
      const file = await wire.call(Content.method.readFile, {
        projectId: project.info.id,
        ownerId: usage.id,
        path: at,
      });
      assert.equal(file.editable, true, `${what}: ${opens} as text`);
    }
    await typed(path, present(was[path], 'was[path]'));
    await until(`The error of ${what} to be gone`, () => errors().length === 0);
    const again = await item(USAGE);
    await until(`The page again after ${what}`, () => project.content.doc(again) != null);
    assert.deepEqual(structuredClone(project.content.doc<PageDocument>(again)), whole, what);
  }

  /* a page.ded in the folder of a page is a file beside it, and text; a loose .html or .css file is text */
  await typed(`${USAGE}/page.ded`, '{ "sections": [] }\n');
  await typed('portal/loose.html', '<!doctype html>\n<p>Loose</p>\n');
  await typed('portal/loose.css', 'p { margin: 0; }\n');
  const ded = await wire.call(Content.method.readFile, {
    projectId: project.info.id,
    ownerId: usage.id,
    path: 'page.ded',
  });
  assert.deepEqual([ded.text, ded.notText], ['{ "sections": [] }\n', '']);
  assert.deepEqual(errors(), []);
  assert.deepEqual(structuredClone(project.content.doc<PageDocument>(await item(USAGE))), whole);
  const portal = await item('portal');
  for (const [name, text] of [
    ['loose.html', '<!doctype html>\n<p>Loose</p>\n'],
    ['loose.css', 'p { margin: 0; }\n'],
  ] as const) {
    const loose = await project.solution.revealPath(`portal/${name}`);
    if (loose) {
      assert.equal(storage.catalogue.kind(loose.kind).tool, 'code', name);
      await until(`The text of ${name}`, () => project.content.text(loose) !== undefined);
      assert.equal(project.content.text(loose), text, name);
    } else {
      const file = await wire.call(Content.method.readFile, {
        projectId: project.info.id,
        ownerId: portal.id,
        path: name,
      });
      assert.deepEqual([file.text, file.notText], [text, ''], name);
    }
  }
});

test('a page follows its files: a change of page.html, of page.css and of its .adp on disk is its document a moment later, and the document that was held shows until then', async () => {
  const { project, item, doc, onDisk, typed } = await atlas();
  const usage = await item(USAGE);
  const whole = await doc(usage);
  /* what the tool is handed at every look until something is so: never nothing, and never an empty page */
  const follows = async (what: string, is: (now: PageDocument) => boolean): Promise<void> => {
    await until(what, () => {
      const now = project.content.doc<PageDocument>(usage);
      assert.ok(now, `${what}: the page has no document in between.`);
      assert.equal(now.sections.length, whole.sections.length, `${what}: the page is another in between.`);
      return is(now as PageDocument);
    });
  };
  for (const [name, old, changed, is] of [
    [
      PAGE_HTML,
      '<h2>My usage</h2>',
      '<h2>My use</h2>',
      (now: PageDocument) => present(now.sections[1], 'now.sections[1]').html.includes('<h2>My use</h2>'),
    ],
    [PAGE_CSS, 'margin: 0 0 4px;', 'margin: 0 0 6px;', (now: PageDocument) => now.css.includes('margin: 0 0 6px;')],
    [
      SETTINGS_FILE,
      'name: "Heading"',
      'name: "Title"',
      (now: PageDocument) => present(now.sections[1], 'now.sections[1]').name === 'Title',
    ],
  ] as const) {
    const path = `${USAGE}/${name}`;
    const was = await onDisk(path);
    assert.ok(was.includes(old), path);
    await typed(path, was.replace(old, changed));
    await follows(`The page after ${name} changed`, is);
    await typed(path, was);
    await follows(`The page after ${name} is as it was`, now => JSON.stringify(now) === JSON.stringify(whole));
  }
});

test('a page whose page.html is being written where it is, emptied first and filled a moment later, is no error in that moment: who reads it then is handed the whole page, and nothing is wrong with it', async () => {
  /* a change takes a second to settle here, so that the test does not depend on how fast it is run */
  const { clone, workspace, project, wire, item, doc, onDisk } = await atlas({
    settleMs: 1000,
    longestMs: 3000,
    againMs: 2000,
  });
  const usage = await item(USAGE);
  const whole = await doc(usage);
  const path = `${USAGE}/${PAGE_HTML}`;
  const was = await onDisk(path);
  const errors = () => project.status.problems.filter(problem => problem.paths.some(one => one.startsWith(USAGE)));
  /* A program writes the file where it is: it is empty for a moment. In that moment the page is asked for, and the
     program looks at what is wrong with the files that changed. */
  await writeFile(join(clone.folder, path), '');
  const filledAgain = new Promise<void>(done =>
    setTimeout(() => void writeFile(join(clone.folder, path), was).then(done), 300),
  );
  const [read] = await Promise.all([
    wire.call(Content.method.read, { projectId: project.info.id, itemId: usage.id }),
    workspace.opened.changed(project.info.id, [path]),
  ]);
  await filledAgain;
  assert.equal(read.notText, '', 'The page was read as one that cannot be read while its file was being written.');
  assert.deepEqual(JSON.parse(read.text), whole);
  await soon();
  assert.deepEqual(errors(), []);
  assert.deepEqual(await doc(usage), whole);
});
