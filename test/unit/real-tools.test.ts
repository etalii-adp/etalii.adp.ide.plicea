/* The tools that read real files (FR-012, FR-017, FR-018, FR-025; SC-005), as a page uses them on the program: a map
   view and its GeoJSON data of a clone are served with their own tools and read as those read them, what a tool
   writes is the lines that changed in the file, a document that changes while it is read again ends as what the file
   holds, and a file its tool cannot read is an error that is repaired in its text. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  Storage,
  type GeoDocument,
  type Item,
  type MapDocument,
  type ProjectStorage,
  type Writable,
} from '../../src/storage';
import type { Backend, BackendState } from '../../src/storage/backend';
import { Content } from '../../src/storage/gen/adp/storage/v1/content_pb';
import { cloneOfExample } from './on-disk';
import { CODE, page, PASSWORD, program, SILENT } from './program';
import { refused, soon } from './support';

const MAP = 'data-analysis/maps/loaded-transformers.gmap';
const DATA = 'data-analysis/map-data/transformers.geojson';

/* A page's connection whose answers to the reading of a document wait where a test says so: what is read is what the
   file held when the program read it, and it arrives when the test lets it. */
class Held implements Backend {
  readonly name: string;
  private waiting: (() => void)[] | undefined;
  constructor(private readonly inner: Backend) {
    this.name = inner.name;
  }
  hold(): void {
    this.waiting = [];
  }
  held(): number {
    return this.waiting?.length ?? 0;
  }
  release(): void {
    const waiting = this.waiting ?? [];
    this.waiting = undefined;
    for (const go of waiting) go();
  }
  call: Backend['call'] = async (method, request, options) => {
    const answer = await this.inner.call(method, request, options);
    const waiting = this.waiting;
    if (waiting && (method as unknown) === Content.method.read) await new Promise<void>(go => waiting.push(go));
    return answer;
  };
  watch(listener: Parameters<Backend['watch']>[0]): () => void {
    return this.inner.watch(listener);
  }
  get state(): BackendState {
    return this.inner.state;
  }
  onState(listener: (state: BackendState) => void): () => void {
    return this.inner.onState(listener);
  }
  close(): void {
    this.inner.close();
  }
}

async function until(what: string, is: () => boolean | Promise<boolean>): Promise<void> {
  for (let tries = 0; !(await is()); tries++) {
    assert.ok(tries < 600, `${what} did not come about.`);
    await soon();
  }
}

/* a page of somebody who is signed in on a program, with a clone of the Atlas example open */
async function atlas() {
  const clone = await cloneOfExample('atlas-platform');
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const backend = new Held(page(workspace).wire);
  const storage = new Storage(backend);
  await storage.identity.load();
  await storage.identity.createAccount('Dana Lee', 'dana@example.test', PASSWORD, CODE.text, false);
  await Promise.all([storage.catalogue.load(), storage.projects.load()]);
  const project = await storage.open((await storage.projects.add(clone.folder)).id);
  const item = async (path: string): Promise<Item> => {
    const found = await project.solution.revealPath(path);
    assert.ok(found, path);
    return found;
  };
  /* the document of an item once it is there, as one a test may change */
  const doc = async <T>(of: Item): Promise<Writable<T>> => {
    await until(`The document of ${of.name}`, () => project.content.doc(of) !== undefined);
    return structuredClone(project.content.doc<T>(of)) as Writable<T>;
  };
  const onDisk = (path: string): Promise<string> => readFile(join(clone.folder, path), 'utf8');
  /* somebody changes a file in a terminal, and the program hears of it */
  const typed = async (path: string, text: string): Promise<void> => {
    await writeFile(join(clone.folder, path), text);
    await workspace.opened.changed(project.info.id, [path]);
  };
  const changed = (path: string): string[] =>
    clone
      .git('diff', '--', path)
      .split('\n')
      .filter(line => /^[-+]/.test(line) && !/^(---|\+\+\+)/.test(line));
  return { clone, workspace, backend, storage, project, item, doc, onDisk, typed, changed };
}
const colours = (project: ProjectStorage, map: Item): string | undefined =>
  project.content
    .doc<MapDocument>(map)
    ?.layers.map(layer => layer.colour)
    .join();

test('a map view and its GeoJSON data are served with their own tools on real files and read as those read them, and the rest opens as text', async () => {
  const { storage, project, item, doc, onDisk } = await atlas();
  const map = await item(MAP);
  const data = await item(DATA);
  assert.deepEqual(
    [storage.catalogue.kind(map.kind).tool, storage.catalogue.kind(data.kind).tool],
    ['geomap', 'geodata'],
  );
  /* a kind whose tool is not enabled for real files is the text editor's still */
  const schema = await item('schemas/api-schemas/outage-report.schema.json');
  assert.equal(storage.catalogue.kind(schema.kind).tool, 'code');
  const shown = await doc<MapDocument>(map);
  assert.deepEqual(
    shown.layers.map(layer => layer.name),
    ['Transformers at 80 % and more', 'Other transformers', 'Feeders', 'Substations'],
  );
  /* a layer names its data by the id of the item, which is the id the settings file of its level gives it */
  assert.equal(shown.layers[0]?.data, data.id);
  const features = await doc<GeoDocument>(data);
  assert.deepEqual([features.type, features.features.length], ['FeatureCollection', 12]);
  /* the text of the file is there beside what its tool reads of it */
  assert.equal(project.content.text(map), await onDisk(MAP));
});

test('what a tool writes one right after the other lands each on the one before, as the lines that changed, and Undo takes it back', async () => {
  const { clone, project, item, doc, onDisk, changed } = await atlas();
  const map = await item(MAP);
  const was = await onDisk(MAP);
  const shown = await doc<MapDocument>(map);
  /* three changes, none of which waits for the file to be read again */
  for (const colour of ['green', 'blue', 'orange']) {
    shown.layers[1]!.colour = colour;
    await project.content.write(map, structuredClone(shown));
    assert.equal(colours(project, map), `red,${colour},orange,purple`, 'what is held right after it was written');
  }
  assert.deepEqual(changed(MAP), ['-      "colour": "muted",', '+      "colour": "orange",']);
  assert.deepEqual(clone.git('status', '--porcelain').split('\n').filter(Boolean), [` M ${MAP}`]);
  /* what is held once the file was read again is what the file holds */
  await until('The document as the file has it', async () => project.content.text(map) === (await onDisk(MAP)));
  assert.equal(colours(project, map), 'red,orange,orange,purple');
  /* each was a command of its own: three times Undo is the file as it was */
  for (let times = 0; times < 3; times++) await project.history.undo();
  assert.equal(await onDisk(MAP), was);
  await until('The document as it was', () => colours(project, map) === 'red,muted,orange,purple');
});

test('a document that changes again while it is read again goes on showing, and ends as what the file holds', async () => {
  const { backend, project, item, doc, onDisk, typed } = await atlas();
  const map = await item(MAP);
  await doc<MapDocument>(map);
  const was = await onDisk(MAP);
  const gone: number[] = [];
  project.content.onArrive(() => {
    if (project.content.doc(map) === undefined) gone.push(Date.now());
  });
  /* the first change is read by the program, and its answer is on its way when the second change is told */
  backend.hold();
  await typed(MAP, was.replace('"colour": "muted"', '"colour": "green"'));
  await until('The reading of the first change', () => backend.held() === 1);
  await typed(MAP, was.replace('"colour": "muted"', '"colour": "blue"'));
  assert.equal(colours(project, map), 'red,muted,orange,purple', 'what shows while the file is read again');
  backend.release();
  await until('The second change', () => colours(project, map) === 'red,blue,orange,purple');
  await soon(50);
  assert.equal(colours(project, map), 'red,blue,orange,purple');
  assert.equal(project.content.text(map), await onDisk(MAP));
  assert.deepEqual(gone, [], 'when the document was gone');
});

test('a file its tool cannot read is an error that names it, shows as no document, is not written by its tool and is repaired as text', async () => {
  const { project, item, doc, onDisk, typed } = await atlas();
  const map = await item(MAP);
  const shown = await doc<MapDocument>(map);
  const was = await onDisk(MAP);
  const errors = () => project.status.problems.filter(problem => problem.paths.includes(MAP));
  assert.deepEqual(errors(), []);
  /* somebody leaves half a file behind */
  await typed(MAP, was.slice(0, 120));
  await until('The error', () => errors().length === 1);
  const [error] = errors();
  assert.match(
    error!.message,
    /^data-analysis\/maps\/loaded-transformers\.gmap cannot be read by its tool\. It is not JSON: /,
  );
  assert.deepEqual([error!.disables, error!.action], [true, { label: 'Open as Text', path: MAP }]);
  /* the tool has no document to show, and the text is there for whoever repairs it */
  await until('The document that cannot be read', () => project.content.doc(map) === null);
  assert.equal(project.content.text(map), was.slice(0, 120));
  /* the tool does not write over it */
  assert.equal((await refused(project.content.write(map, shown))).code, 'disabled');
  assert.equal(await onDisk(MAP), was.slice(0, 120));
  /* it is repaired in the file itself, as text, under the level that holds it */
  const level = await item('data-analysis/maps');
  await until('The file as text', () => project.content.file(level, 'loaded-transformers.gmap') !== undefined);
  const file = project.content.file(level, 'loaded-transformers.gmap')!;
  assert.deepEqual([file.text, file.editable], [was.slice(0, 120), true]);
  await project.content.save(map, was, file.version ?? '', { owner: level, path: 'loaded-transformers.gmap' });
  assert.equal(await onDisk(MAP), was);
  await until('The error to be gone', () => errors().length === 0);
  await until('The document again', () => colours(project, map) === 'red,muted,orange,purple');
  /* a file that holds nothing is a document nothing was written of, and no error */
  await typed(MAP, '');
  await until('The empty document', () => project.content.doc(map) === null && project.content.text(map) === '');
  assert.deepEqual(errors(), []);
});
