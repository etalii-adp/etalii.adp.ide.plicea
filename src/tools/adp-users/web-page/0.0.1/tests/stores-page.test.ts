/* A web page through the stores of a page: its three files, and the sections that are components of the project. */
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { test } from 'node:test';
import type { Item, ProjectStorage } from '../../../../../core/storage';
import type { PageDocument } from '../document';
import { sectionIdOf } from '../document';
import { named, storesPage, storesUntil } from '../../../../../../test/support/for-tools';
import { nth, present } from '../../../../../core/platform/present';

test('a component of the project is made of TypeScript files that each have their text, and a page says which of its sections is that component', async () => {
  const { storage, project } = await storesPage();
  const component = named(project, 'Live outage map');
  assert.equal(storage.catalogue.kind(component.kind).label, 'TypeScript component');
  /* it is a project of its own in a folder of the repository the project is in, linked in without a branch, so what it holds is edited where it is */
  assert.ok(
    present(component.link, 'component.link').repo === '.' &&
      present(component.link, 'component.link').root === 'examples/components/outage-map' &&
      present(component.link, 'component.link').ref === '' &&
      present(component.link, 'component.link').refs.includes('develop') &&
      present(component.link, 'component.link').refs.includes('v0.8.0'),
  );
  assert.ok(
    present(named(project, 'Components').accepts, "named(project, 'Components').accepts").includes(component.kind) &&
      present(component.accepts, 'component.accepts').includes('source-typescript'),
    'a TypeScript component cannot be added where this one is, or takes no TypeScript files',
  );
  /* what it is made of: items for its source files, with the files beside them that a package has */
  const below = (x: Item): Item[] => [x, ...(x.children ?? []).flatMap(below)];
  const parts = below(component);
  const sources = parts.filter(x => x.kind === 'source-typescript');
  assert.ok(
    sources.some(x => present(x.file, 'x.file').endsWith('.ts')) &&
      sources.some(x => present(x.file, 'x.file').endsWith('.tsx')) &&
      sources.some(x => present(x.file, 'x.file').endsWith('.test.tsx')),
    'the component has no .ts, .tsx or test file',
  );
  assert.ok(
    ['package.json', 'tsconfig.json', 'README.md'].every(f =>
      present(component.files, 'component.files').includes(f),
    ) && parts.some(x => x.files?.some(f => f.endsWith('.css'))),
    'the component has no package, TypeScript settings, readme or style sheet',
  );
  for (const x of sources) {
    project.content.text(x);
  }
  const files = parts.flatMap(x => [...(x.files ?? []), ...(x.ignoredFiles ?? [])].map((f): [Item, string] => [x, f]));
  for (const [x, f] of files) {
    project.content.file(x, f);
  }
  await storesUntil(
    () =>
      sources.every(x => project.content.text(x) !== undefined) &&
      files.every(([x, f]) => project.content.file(x, f) !== undefined),
    'the texts of the component did not arrive',
  );
  for (const x of sources) {
    assert.ok(
      present(project.content.text(x), 'project.content.text(x)').length > 100 &&
        /\b(import|export|reference types)\b/.test(present(project.content.text(x), 'project.content.text(x)')),
      `${x.file} has no TypeScript in it`,
    );
  }
  for (const [x, f] of files) {
    assert.ok(
      !present(
        present(project.content.file(x, f), 'project.content.file(x, f)').text,
        "present(project.content.file(x, f), 'project.content.file...",
      ).includes('Stored form of'),
      `${f} has no text of its own`,
    );
  }
  /* the page that shows it: its section is the component, by its id, and the components a page can use have it */
  const shows = named(project, 'Outage map');
  const home = named(project, 'Home');
  project.content.doc(shows);
  project.content.doc(home);
  await storesUntil(() => Boolean(project.content.doc(shows) && project.content.doc(home)), 'the pages did not arrive');
  const doc = present(project.content.doc<PageDocument>(shows), 'project.content.doc<PageDocument>(shows)');
  const own = doc.sections.filter(s => s.component);
  assert.deepEqual(
    own.map(s => [s.name, s.component, s.type]),
    [['Live outage map', component.id, 'map']],
  );
  assert.ok(doc.components.includes('Live outage map') && doc.components.includes('Header'));
  assert.ok(
    present(project.content.doc<PageDocument>(home), 'project.content.doc<PageDocument>(home)').sections.every(
      s => !s.component,
    ),
    'a page that does not show the component says it does',
  );
});

/* the three files of a web page as the storage shows them, each to the line end a file ends in */
const PAGE_FILES = ['.adp', 'page.html', 'page.css'];
async function filesOfPage(project: ProjectStorage, item: Item): Promise<Record<string, string>> {
  await storesUntil(
    () => PAGE_FILES.every(file => project.content.file(item, file) !== undefined),
    'a file of the page did not arrive',
  );
  /* the settings of a folder are given with their line end, and any other file without */
  const whole = (text: string): string => (text.endsWith('\n') ? text : text + '\n');
  return Object.fromEntries(
    PAGE_FILES.map(file => [
      file,
      whole(present(project.content.file(item, file), 'project.content.file(item, file)').text),
    ]),
  );
}
const changedOf = (project: ProjectStorage, item: Item): string[] =>
  project.git.changes.filter(change => change.item === item).flatMap(change => change.files.map(file => file.file));

test('a web page shows as its three files, written from its document, and a change of it is one write, one step of Undo and the lines that changed', async () => {
  const { project } = await storesPage();
  const home = named(project, 'Home');
  const kept = (file: string): string => fs.readFileSync(`examples/atlas-platform/portal/pages/home/${file}`, 'utf8');
  const start = await filesOfPage(project, home);
  for (const file of PAGE_FILES) {
    assert.equal(start[file], kept(file), file);
  }
  assert.deepEqual(changedOf(project, home), []);

  /* a section is added, as the Toolbox adds one: second, with an id of its own */
  project.content.doc(home);
  await storesUntil(() => Boolean(project.content.doc(home)), 'the page did not arrive');
  const doc = structuredClone(
    present(project.content.doc<PageDocument>(home), 'project.content.doc<PageDocument>(home)'),
  ) as PageDocument;
  const id = sectionIdOf(doc);
  assert.match(id, /^[0-9a-z]{25}$/);
  const element = `<section id="${id}"><div>Card grid</div></section>`;
  doc.sections.splice(1, 0, {
    id,
    type: 'drop',
    name: 'Card grid',
    html: element,
    binding: 'Static',
    refresh: 'On load',
  });
  await project.content.write(home, doc);
  assert.equal(project.history.undoLabel, 'Edit Home');

  const lines = (text: string): string[] => text.split('\n');
  const now = await filesOfPage(project, home);
  /* page.html has one line more, the element of the section, after the first section */
  const at =
    lines(present(start['page.html'], "start['page.html']")).findIndex(line => line.startsWith('<section ')) + 1;
  assert.deepEqual(
    lines(present(now['page.html'], "now['page.html']")),
    lines(present(start['page.html'], "start['page.html']")).flatMap((line, i) =>
      i === at ? [element, line] : [line],
    ),
  );
  /* its .adp has one line more, the line of the section, at the same place among the lines */
  const first = lines(present(start['.adp'], "start['.adp']")).indexOf('sections:') + 2;
  assert.deepEqual(
    lines(present(now['.adp'], "now['.adp']")),
    lines(present(start['.adp'], "start['.adp']")).flatMap((line, i) =>
      i === first
        ? [`  - { id: ${id}, name: "Card grid", type: drop, binding: "Static", refresh: "On load" }`, line]
        : [line],
    ),
  );
  assert.equal(now['page.css'], start['page.css']);
  /* and those two files are what git shows as changed, each with the line that was added */
  await storesUntil(() => changedOf(project, home).length === 2, 'two files of the page do not show as changed');
  assert.deepEqual(changedOf(project, home).sort(), ['.adp', 'page.html']);
  const shown = await project.git.diff({ item: home, file: 'page.html' });
  assert.equal(shown.before, start['page.html']);
  assert.equal(shown.after, now['page.html']);

  /* a second section has another id, and a change of what a section is bound to is a change of the .adp
     alone */
  const again = structuredClone(
    present(project.content.doc<PageDocument>(home), 'project.content.doc<PageDocument>(home)'),
  ) as PageDocument;
  assert.notEqual(sectionIdOf(again), id);
  await project.history.undo();
  await storesUntil(() => changedOf(project, home).length === 0, 'the page still shows as changed');
  assert.deepEqual(await filesOfPage(project, home), start);
  await storesUntil(
    () => project.content.doc<PageDocument>(home)?.sections.length === doc.sections.length - 1,
    'the document of the page was not read again',
  );
  const bound = structuredClone(
    present(project.content.doc<PageDocument>(home), 'project.content.doc<PageDocument>(home)'),
  ) as PageDocument;
  nth(bound.sections, 0).refresh = 'Every 60 s';
  await project.content.write(home, bound);
  await storesUntil(() => changedOf(project, home).length === 1, 'one file of the page does not show as changed');
  assert.deepEqual(changedOf(project, home), ['.adp']);
  const after = await filesOfPage(project, home);
  assert.equal(after['page.html'], start['page.html']);
  assert.notEqual(after['.adp'], start['.adp']);
});
