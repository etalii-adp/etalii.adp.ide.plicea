/* A web page in a real workspace (spec 099, phase 2): a page of a clone opens with the page tool, which is handed
   what its three files hold: the sections of `page.html`, what the page's `.adp` says of them, and the text of
   `page.css`. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Storage, type Item, type PageDocument } from '../../src/storage';
import { PAGE_CSS, PAGE_HTML, pageOf } from '../../src/storage/disk/page';
import { readPageHtml } from '../../src/storage/disk/page-html';
import { readSettings } from '../../src/storage/disk/settings';
import { Content } from '../../src/storage/gen/adp/storage/v1/content_pb';
import { SETTINGS_FILE } from '../../src/storage/rules';
import { cloneOfExamples, EXAMPLES } from './on-disk';
import { CODE, page, PASSWORD, program, SILENT } from './program';
import { refused, soon } from './support';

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
/* why a web page is not changed in a real workspace (spec 099, FR-007) */
const SHOWN = 'A web page is shown here, and not changed.';

async function until(what: string, is: () => boolean | Promise<boolean>): Promise<void> {
  for (let tries = 0; !(await is()); tries++) {
    assert.ok(tries < 600, `${what} did not come about.`);
    await soon();
  }
}

/* a page of somebody who is signed in on a program, with a clone of the Atlas Platform example open */
async function atlas() {
  const clone = await cloneOfExamples('atlas-platform');
  const { workspace } = await program({ watching: { watcher: SILENT } });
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
  /* somebody changes a file in a terminal, and the program hears of it */
  const typed = async (path: string, text: string): Promise<void> => {
    await writeFile(join(clone.folder, path), text);
    await workspace.opened.changed(project.info.id, [path]);
  };
  const version = async (of: Item): Promise<string> =>
    (await wire.call(Content.method.read, { projectId: project.info.id, itemId: of.id })).version;
  return { clone, storage, project, wire, item, doc, onDisk, typed, version };
}

test('a web page of a clone opens with the page tool, which is handed the sections, names, bindings and style sheet of its three files, a page under a link as well', async () => {
  const { storage, project, wire, item, doc, onDisk, typed, version } = await atlas();
  assert.equal(EXAMPLES.split('/').at(-1), 'examples');
  for (const [path, files] of Object.entries(PAGES)) {
    const shown = await item(path);
    assert.deepEqual(
      [shown.kind, storage.catalogue.kind(shown.kind).tool, !!shown.children],
      ['page', 'page', false],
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
      ['header', 'Header', 'nav', 'Static', 'On load'],
      ['heading', 'Heading', 'title', 'Static', 'On load'],
      ['chart', 'Chart', 'chart', 'Data analysis / Outage heatmap', 'On load'],
      ['cards', 'Card grid', 'cards', 'Data analysis / Outage heatmap', 'On load'],
      ['footer', 'Footer', 'footer', 'Static', 'On load'],
    ],
  );
  assert.equal(handed.from, 'Design system @ develop');
  assert.ok(handed.components.includes('Live outage map'));
  assert.match(handed.sections[1]!.html, /^<section id="heading"><h2>My usage<\/h2>/);

  /* the version of a page is of its three files: it is another when any of them is, and the same when they are */
  const first = await version(usage);
  assert.ok(first);
  const seen = new Set([first]);
  for (const [name, old, changed] of [
    [PAGE_CSS, 'margin: 0 0 4px;', 'margin: 0 0 6px;'],
    [PAGE_HTML, '<h2>My usage</h2>', '<h2>My use</h2>'],
    [SETTINGS_FILE, 'name: "Heading"', 'name: "Title"'],
  ]) {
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
  handed.sections[0]!.name = 'Top';
  handed.sections.push({ id: 'more', html: '<section id="more"></section>', name: 'More', binding: '', refresh: '' });
  const tool = await refused(project.content.write(usage, handed));
  assert.deepEqual([tool.code, tool.message], ['read-only', SHOWN]);
  /* and a text somebody would type as its document */
  const typed = await refused(
    wire.call(Content.method.write, {
      projectId: project.info.id,
      itemId: usage.id,
      baseVersion: state!.version,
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
