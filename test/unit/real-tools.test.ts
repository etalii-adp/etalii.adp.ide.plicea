/* The tools that read real files (spec 097; spec 096 FR-012, FR-017, FR-018, FR-025, SC-005), as a page uses them on
   the program: a map view, its GeoJSON data and a mind map of a clone are served with their own tools and read as
   those read them, what a tool writes is the lines that changed in the file, a document that changes while it is read
   again ends as what the file holds, and a file its tool cannot read (empty, not JSON, or JSON that is not what the
   tool reads) is an error that is repaired in its text. */
import assert from 'node:assert/strict';
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  Storage,
  type GeoDocument,
  type Item,
  type MapDocument,
  type MindMapDocument,
  type ProjectStorage,
  type Writable,
} from '../../src/storage';
import type { Backend, BackendState } from '../../src/storage/backend';
import { Content } from '../../src/storage/gen/adp/storage/v1/content_pb';
import { STARTERS } from '../../src/tools/adp/tools-starters';
import { cloneOfExample } from './on-disk';
import { CODE, page, PASSWORD, program, SILENT } from './program';
import { refused, soon } from './support';

const MAP = 'data-analysis/maps/loaded-transformers.gmap';
const DATA = 'data-analysis/map-data/transformers.geojson';
/* of the Smart Charging Strategy example */
const MIND = 'explore/charging-options.mm';
const WARDLEY = 'decide/charging-value-chain.owm';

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

/* a page of somebody who is signed in on a program, with a clone of an example open */
const atlas = () => opened('atlas-platform');
async function opened(example: string) {
  const clone = await cloneOfExample(example);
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
  /* a second window of the same person on the same project */
  const second = async () => {
    const backend = new Held(page(workspace).wire);
    const other = new Storage(backend);
    await other.identity.load();
    await other.identity.signIn(other.identity.workspace, 'dana@example.test', PASSWORD, false);
    await Promise.all([other.catalogue.load(), other.projects.load()]);
    const theirs = await other.open(project.info.id);
    const found = async (path: string): Promise<Item> => {
      const at = await theirs.solution.revealPath(path);
      assert.ok(at, path);
      return at;
    };
    const shown = async <T>(of: Item): Promise<Writable<T>> => {
      await until(`The document of ${of.name} in the second window`, () => theirs.content.doc(of) != null);
      return structuredClone(theirs.content.doc<T>(of)) as Writable<T>;
    };
    return { backend, project: theirs, item: found, doc: shown };
  };
  return { clone, workspace, backend, storage, project, item, doc, onDisk, typed, changed, second };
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

  /* nor does the tool write over the two sides of a conflict, which a person resolves in the text */
  const sides = was.replace('{\n', '{\n<<<<<<< HEAD\n=======\n>>>>>>> theirs\n');
  assert.notEqual(sides, was);
  await typed(MAP, sides);
  await until('The error of a conflict', () =>
    errors().some(problem => problem.message === `${MAP} holds a conflict that is not resolved.`),
  );
  await until('The document that is in conflict', () => project.content.doc(map) === null);
  assert.equal((await refused(project.content.write(map, shown))).code, 'disabled');
  assert.equal(await onDisk(MAP), sides);
  const mine = await project.content.again(map);
  await project.content.save(map, was, mine.version, { owner: level, path: 'loaded-transformers.gmap' });
  await until('The error of a conflict to be gone', () => errors().length === 0);
});

test('a mind map is served with its own tool on a real file, read as that reads it and written as its lines, and a Wardley map stays text', async () => {
  const { storage, project, item, doc, onDisk, changed } = await opened('smart-charging-strategy');
  const mind = await item(MIND);
  assert.equal(storage.catalogue.kind(mind.kind).tool, 'mind');
  /* a kind that was taken out of the feature is the text editor's still */
  assert.equal(storage.catalogue.kind((await item(WARDLEY)).kind).tool, 'code');
  const shown = await doc<MindMapDocument>(mind);
  assert.equal(shown.root.text, 'Smart charging');
  assert.deepEqual(
    shown.root.children?.map(branch => branch.text),
    ['Shift the load', 'Use the cars', 'Add capacity', 'Understand the problem', 'Who has to agree', 'What we decided'],
  );
  assert.equal(project.content.text(mind), await onDisk(MIND));
  /* a branch that is renamed is one line of the file, and a branch that is added is its own lines */
  shown.root.children![0]!.text = 'Move the load';
  await project.content.write(mind, structuredClone(shown));
  assert.deepEqual(changed(MIND), ['-        "text": "Shift the load",', '+        "text": "Move the load",']);
  shown.root.children!.push({ text: 'Ask the drivers' });
  await project.content.write(mind, structuredClone(shown));
  const lines = changed(MIND);
  assert.ok(lines.includes('+        "text": "Ask the drivers"'), lines.join('\n'));
  /* the line of the name, and the lines of the new branch with the comma that now ends the branch before it */
  assert.ok(lines.length <= 7, lines.join('\n'));
  for (let times = 0; times < 2; times++) await project.history.undo();
  assert.deepEqual(changed(MIND), []);
});

test('a file that is empty, that is not JSON, and that is JSON its tool does not read is each an error in its own words, for every kind whose tool reads real files', async () => {
  for (const [example, path, wrong, fault] of [
    ['atlas-platform', MAP, '{ "layers": [{ "name": "One" }] }', 'layers[0].colour is missing'],
    ['atlas-platform', DATA, '{ "type": "FeatureCollection" }', 'features is missing'],
    ['smart-charging-strategy', MIND, '{ "root": { "children": [] } }', 'root.text is missing'],
  ] as const) {
    const { project, item, doc, onDisk, typed } = await opened(example);
    const of = await item(path);
    const shown = await doc<object>(of);
    const was = await onDisk(path);
    const errors = () => project.status.problems.filter(problem => problem.paths.includes(path));
    for (const [text, says] of [
      ['', 'It is empty.'],
      [' \n', 'It is empty.'],
      [was.slice(0, 40), 'It is not JSON: '],
      [wrong, `It is not what its tool reads: ${fault}.`],
    ] as const) {
      await typed(path, text);
      const told = `${path} cannot be read by its tool. ${says}`;
      await until(
        `The error "${says}" of ${path}`,
        () => errors().length === 1 && errors()[0]!.message.startsWith(told),
      );
      assert.deepEqual([errors()[0]!.disables, errors()[0]!.action], [true, { label: 'Open as Text', path }]);
      /* its tool does not write over it, whatever it holds */
      await until(`The text of ${path}`, () => project.content.text(of) === text);
      assert.equal((await refused(project.content.write(of, shown))).code, 'disabled', `${path}: ${says}`);
      assert.equal(await onDisk(path), text);
      /* and once it is what its tool reads again, the error is gone and the document is there */
      await typed(path, was);
      await until(`The error of ${path} to be gone`, () => errors().length === 0);
      await until(`The document of ${path} again`, () => project.content.text(of) === was);
    }
  }
});

test('a new mind map, map view and GeoJSON data each get a file with what the showcase gives a new one, which their tool reads, and a map keeps its data when both are renamed and moved, and is deleted with its file', async () => {
  /* a document as a tool writes it to a real file */
  const laidOut = (document: unknown): string => JSON.stringify(document, null, 2) + '\n';
  for (const [example, level, kind, ending] of [
    ['smart-charging-strategy', 'explore', 'mindmap', '.mm'],
    ['atlas-platform', 'data-analysis/maps', 'geomap', '.gmap'],
    ['atlas-platform', 'data-analysis/map-data', 'geodata', '.geojson'],
  ] as const) {
    const { clone, project, item, doc, onDisk } = await opened(example);
    const into = await item(level);
    const { item: added } = await project.solution.add(into, kind);
    const file = clone
      .git('status', '--porcelain', '--untracked-files=all')
      .split('\n')
      .filter(line => line.startsWith('?? '))
      .map(line => line.slice(3));
    assert.equal(file.length, 1, `${kind}: ${file.join()}`);
    assert.ok(file[0]!.startsWith(`${level}/`) && file[0]!.endsWith(ending), file[0]);
    /* the file holds the starter of its kind, laid out as a tool writes it, and the level names it in one line */
    assert.equal(await onDisk(file[0]!), laidOut(STARTERS[kind]!(added.name)));
    const entry = (await onDisk(`${level}/.adp`)).split('\n').filter(line => line.includes(`id: ${added.id},`));
    assert.equal(entry.length, 1);
    assert.match(
      entry[0]!,
      new RegExp(`file: ${file[0]!.slice(level.length + 1).replace('.', '\\.')}, name: "${added.name}"`),
    );
    /* its tool reads it, and it is no error */
    assert.deepEqual(await doc<object>(added), STARTERS[kind]!(added.name));
    assert.deepEqual(
      project.status.problems.filter(problem => problem.paths.includes(file[0]!)),
      [],
    );
  }

  const { clone, project, item, doc, onDisk } = await atlas();
  const map = await item(MAP);
  const data = await item(DATA);
  const was = await onDisk(MAP);
  /* whoever renames an element has its level open */
  for (const level of ['data-analysis/maps', 'data-analysis/map-data'])
    await project.solution.expand(await item(level), project);
  await project.solution.rename(data, 'Every transformer');
  await project.solution.rename(map, 'Loaded');
  const names = clone.git('status', '--porcelain', '--untracked-files=all');
  assert.match(names, /data-analysis\/maps\/loaded\.gmap/);
  assert.match(names, /data-analysis\/map-data\/every-transformer\.geojson/);
  /* the map is what it was, in its file of another name, and its layer names its data as before: by its id */
  assert.equal(await onDisk('data-analysis/maps/loaded.gmap'), was);
  await until('The map under its new name', () => project.content.doc(map) !== undefined);
  assert.equal((await doc<MapDocument>(map)).layers[0]?.data, data.id);
  await until('The data under its new name', () => project.solution.seek(data.id)?.name === 'Every transformer');
  /* both are moved to a level of their own: each file goes with its line, and the layer still finds its data */
  const { item: sets } = await project.solution.add(await item('data-analysis/map-data'), 'group');
  const { item: views } = await project.solution.add(await item('data-analysis/maps'), 'group');
  await project.solution.move(data, sets);
  await project.solution.move(map, views);
  const moved = clone
    .git('status', '--porcelain', '--untracked-files=all')
    .split('\n')
    .map(line => line.slice(3))
    .filter(path => /\.(gmap|geojson)$/.test(path) && !path.includes(' -> '));
  const [mapAt, dataAt] = [
    moved.find(path => path.endsWith('/loaded.gmap')),
    moved.find(path => path.endsWith('/every-transformer.geojson')),
  ];
  assert.ok(mapAt && mapAt.split('/').length === 4 && dataAt && dataAt.split('/').length === 4, moved.join());
  await assert.rejects(onDisk('data-analysis/maps/loaded.gmap'), /ENOENT/);
  assert.equal(await onDisk(mapAt), was);
  assert.ok(!(await onDisk('data-analysis/maps/.adp')).includes(`id: ${map.id},`));
  await until('The map where it was moved to', () => project.content.doc(map) != null);
  assert.equal((await doc<MapDocument>(map)).layers[0]?.data, data.id);
  /* the data is the same item at its new place, and reads as before */
  const there = await item(dataAt);
  assert.equal(there.id, data.id);
  assert.equal((await doc<GeoDocument>(there)).features.length, 12);
  /* and a map that is deleted is gone with its file and its line in the level */
  await project.solution.remove(map);
  await assert.rejects(onDisk(mapAt), /ENOENT/);
  assert.ok(!(await onDisk(mapAt.replace(/[^/]+$/, '.adp'))).includes(map.id));
});

test('two windows hold one map open: what one changes shows in the other, and a change on the map as it was before is refused with a reason, read again, and made on what is there', async () => {
  const { project, item, doc, onDisk, changed, second } = await atlas();
  const other = await second();
  const map = await item(MAP);
  const theirs = await other.item(MAP);
  const mine = await doc<MapDocument>(map);
  await other.doc<MapDocument>(theirs);
  /* what the first window changes shows in the second, which did nothing for it */
  mine.layers[1]!.colour = 'green';
  await project.content.write(map, structuredClone(mine));
  await until('The change in the second window', () => colours(other.project, theirs) === 'red,green,orange,purple');
  assert.equal(other.project.content.text(theirs), await onDisk(MAP));
  /* The second window has not read the next change of the first yet when it changes the map itself: its change is
     made on the map as it was before. */
  other.backend.hold();
  mine.layers[1]!.colour = 'blue';
  await project.content.write(map, structuredClone(mine));
  await until('The reading in the second window', () => other.backend.held() === 1);
  const stale = structuredClone(other.project.content.doc<MapDocument>(theirs)) as Writable<MapDocument>;
  assert.equal(stale.layers[1]!.colour, 'green');
  stale.layers[2]!.name = 'Cables';
  const no = await refused(other.project.content.write(theirs, stale));
  assert.deepEqual(
    [no.code, no.message],
    ['conflict', `${MAP} changed on disk since it was opened here. Nothing was written.`],
  );
  /* nothing of the first window's change is written over, and the second window reads the map again */
  assert.deepEqual(changed(MAP), ['-      "colour": "muted",', '+      "colour": "blue",']);
  other.backend.release();
  await until(
    'The map as it is, in the second window',
    () => colours(other.project, theirs) === 'red,blue,orange,purple',
  );
  /* the change that was refused is made on the map as it is, and both are in the file */
  const now = await other.doc<MapDocument>(theirs);
  now.layers[2]!.name = 'Cables';
  await other.project.content.write(theirs, now);
  assert.deepEqual(changed(MAP), [
    '-      "colour": "muted",',
    '+      "colour": "blue",',
    '-      "name": "Feeders",',
    '+      "name": "Cables",',
  ]);
  await until(
    'The name in the first window',
    () => project.content.doc<MapDocument>(map)?.layers[2]?.name === 'Cables',
  );
  assert.equal(colours(project, map), 'red,blue,orange,purple');
});

test('a layer whose data cannot be read, and one whose data is deleted, leave the map as it is and no error: the error is the file of the data', async () => {
  const { project, item, doc, onDisk, typed } = await atlas();
  const map = await item(MAP);
  const data = await item(DATA);
  const was = await onDisk(MAP);
  const shown = await doc<MapDocument>(map);
  await doc<GeoDocument>(data);
  const features = await onDisk(DATA);
  const errors = (path: string) => project.status.problems.filter(problem => problem.paths.includes(path));
  /* somebody leaves the data as a list, which is JSON and no GeoJSON */
  await typed(DATA, '[]\n');
  await until('The error of the data', () => errors(DATA).length === 1);
  assert.equal(
    errors(DATA)[0]!.message,
    `${DATA} cannot be read by its tool. It is not what its tool reads: the document is not an object.`,
  );
  /* its own tool does not write it; what it holds is for whoever repairs it as text */
  assert.equal(
    (await refused(project.content.write(data, { type: 'FeatureCollection', features: [] }))).code,
    'disabled',
  );
  assert.equal(await onDisk(DATA), '[]\n');
  /* the map is read as before, is no error, and can be changed: it names data that has nothing to draw */
  assert.deepEqual(errors(MAP), []);
  assert.deepEqual(await doc<MapDocument>(map), shown);
  shown.layers[1]!.colour = 'green';
  await project.content.write(map, structuredClone(shown));
  assert.equal(colours(project, map), 'red,green,orange,purple');
  await project.history.undo();
  assert.equal(await onDisk(MAP), was);
  /* a file an error touches is not deleted here, as spec 096 holds for every file: it is repaired first */
  await project.solution.expand(await item('data-analysis/map-data'), project);
  assert.equal((await refused(project.solution.remove(data))).code, 'disabled');
  await typed(DATA, features);
  await until('The error of the data to be repaired', () => errors(DATA).length === 0);
  /* the data is deleted: the map still names it, by an id no item has, and is no error */
  await project.solution.remove(data);
  await assert.rejects(onDisk(DATA), /ENOENT/);
  await until('The data to be gone', () => project.solution.seek(data.id) === undefined);
  await until('The error of the data to be gone', () => errors(DATA).length === 0);
  assert.deepEqual(errors(MAP), []);
  assert.equal(await onDisk(MAP), was);
  assert.equal((await doc<MapDocument>(map)).layers[0]?.data, data.id);
});

test('a map whose file is read-only on disk is read and shows, is no error, and is not written by its tool, with the reason', async () => {
  const { clone, project, item, doc, onDisk } = await atlas();
  const map = await item(MAP);
  const was = await onDisk(MAP);
  /* the file is read-only before the map is opened: marking it changes nothing of what it holds, so a program that
     has read it hears nothing of it, and nothing is written to it here, which whoever runs the test may not be
     allowed to */
  await chmod(join(clone.folder, MAP), 0o444);
  /* it is read as any map, says that it is read-only, and is no error */
  const shown = await doc<MapDocument>(map);
  assert.deepEqual(shown, JSON.parse(was));
  assert.equal(project.content.held(map)?.readOnly, true);
  assert.deepEqual(
    project.status.problems.filter(problem => problem.paths.includes(MAP)),
    [],
  );
  /* what its tool writes is refused, with the reason, and nothing is written */
  shown.layers[1]!.colour = 'green';
  const no = await refused(project.content.write(map, structuredClone(shown)));
  assert.deepEqual([no.code, no.message], ['read-only', `${MAP} is read-only on disk. Nothing was written.`]);
  assert.equal(await onDisk(MAP), was);
  assert.equal(clone.git('status', '--porcelain'), '');
});
