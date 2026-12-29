/* A map view and its GeoJSON data on real files (spec 097): served with their own tools and read as those read them,
   what the tool writes is the lines that changed, a document that changes while it is read again ends as what the
   file holds, and a file its tool cannot read is an error that is repaired in its text. */
// tag: real git
import assert from 'node:assert/strict';
import { chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { SHOWN_WORDS } from '../../../../../core/service/workspace/stores/catalogue';
import type { Item, ProjectStorage, Writable } from '../../../../../core/storage';
import type { MapDocument } from '../document';
import type { GeoDocument } from '../../../../libraries/library-geo/0.0.1/public';
import { userTools } from '../../../../../core/loader/set';
import { realOpened as opened, realUntil as until, refused, soon } from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

/* what a new item of each kind of the user portal starts with */
const STARTERS = userTools().starters;

const MAP = 'data-analysis/maps/loaded-transformers.gmap';
const DATA = 'data-analysis/map-data/transformers.geojson';
const atlas = () => opened('atlas-platform');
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
    ['analysis-map', 'data-gis-geojson'],
  );
  /* a kind whose tool is not enabled for real files is the text editor's still, but for the ones shown from their
     text: a schema shows in its own tool, read-only, which says why, and its text can be typed in */
  const notebook = await item('data-analysis/queries/peak-load-by-feeder.sql');
  assert.equal(storage.catalogue.kind(notebook.kind).tool, 'code');
  const schema = await item('schemas/api-schemas/outage-report.schema.json');
  assert.equal(storage.catalogue.kind(schema.kind).tool, 'data-schema');
  await doc(schema);
  const held = present(project.content.held(schema), 'project.content.held(schema)');
  assert.deepEqual([held.editable, held.notWritten], [true, SHOWN_WORDS]);
  await assert.rejects(project.content.write(schema, { fields: [] }), /read-only/);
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
    present(shown.layers[1], 'shown.layers[1]').colour = colour;
    await project.content.write(map, structuredClone(shown));
    assert.equal(colours(project, map), `red,${colour},orange,purple`, 'what is held right after it was written');
  }
  assert.deepEqual(changed(MAP), ['-      "colour": "muted",', '+      "colour": "orange",']);
  assert.deepEqual(clone.git('status', '--porcelain').split('\n').filter(Boolean), [` M ${MAP}`]);
  /* what is held once the file was read again is what the file holds */
  await until('The document as the file has it', async () => project.content.text(map) === (await onDisk(MAP)));
  assert.equal(colours(project, map), 'red,orange,orange,purple');
  /* each was a command of its own: three times Undo is the file as it was */
  for (let times = 0; times < 3; times++) {
    await project.history.undo();
  }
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
    if (project.content.doc(map) === undefined) {
      gone.push(Date.now());
    }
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
    present(error, 'error').message,
    /^data-analysis\/maps\/loaded-transformers\.gmap cannot be read by its tool\. It is not JSON: /,
  );
  assert.deepEqual(
    [present(error, 'error').disables, present(error, 'error').action],
    [true, { label: 'Open as Text', path: MAP }],
  );
  /* the tool has no document to show, and the text is there for whoever repairs it */
  await until('The document that cannot be read', () => project.content.doc(map) === null);
  assert.equal(project.content.text(map), was.slice(0, 120));
  /* the tool does not write over it */
  assert.equal((await refused(project.content.write(map, shown))).code, 'disabled');
  assert.equal(await onDisk(MAP), was.slice(0, 120));
  /* it is repaired in the file itself, as text, under the level that holds it */
  const level = await item('data-analysis/maps');
  await until('The file as text', () => project.content.file(level, 'loaded-transformers.gmap') !== undefined);
  const file = present(
    project.content.file(level, 'loaded-transformers.gmap'),
    "project.content.file(level, 'loaded-transformers.gmap')",
  );
  assert.deepEqual([file.text, file.editable], [was.slice(0, 120), true]);
  await project.content.save(map, was, file.version, { owner: level, path: 'loaded-transformers.gmap' });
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

test('a file that is empty, that is not JSON, and that is JSON its tool does not read is each an error in its own words, for a map view and its GeoJSON data', async () => {
  for (const [example, path, wrong, fault] of [
    ['atlas-platform', MAP, '{ "layers": [{ "name": "One" }] }', 'layers[0].colour is missing'],
    ['atlas-platform', DATA, '{ "type": "FeatureCollection" }', 'features is missing'],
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
        () => errors().length === 1 && present(errors()[0], 'errors()[0]').message.startsWith(told),
      );
      assert.deepEqual(
        [present(errors()[0], 'errors()[0]').disables, present(errors()[0], 'errors()[0]').action],
        [true, { label: 'Open as Text', path }],
      );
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

/* a file as it is laid out, without the ids of the nodes of a mind map, which each new one gets anew at random */
const idless = (text: string): string => text.replace(/^ *"id": "[0-9a-z]{25}",\n/gm, '');

test('a new map view and GeoJSON data each get a file with what the online version gives a new one, which their tool reads, and a map keeps its data when both are renamed and moved, and is deleted with its file', async () => {
  /* a document as a tool writes it to a real file */
  const laidOut = (document: unknown): string => JSON.stringify(document, null, 2) + '\n';
  for (const [example, level, kind, ending] of [
    ['atlas-platform', 'data-analysis/maps', 'analysis-map', '.gmap'],
    ['atlas-platform', 'data-analysis/map-data', 'data-gis-geojson', '.geojson'],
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
    assert.ok(
      present(file[0], 'file[0]').startsWith(`${level}/`) && present(file[0], 'file[0]').endsWith(ending),
      file[0],
    );
    /* the file holds the starter of its kind, laid out as a tool writes it, and the level names it in one line */
    assert.equal(
      idless(await onDisk(present(file[0], 'file[0]'))),
      idless(laidOut(present(STARTERS[kind], 'STARTERS[kind]').newExampleFile(added.name))),
    );
    const entry = (await onDisk(`${level}/.adp`)).split('\n').filter(line => line.includes(`id: ${added.id},`));
    assert.equal(entry.length, 1);
    assert.match(
      present(entry[0], 'entry[0]'),
      new RegExp(
        `file: ${present(file[0], 'file[0]')
          .slice(level.length + 1)
          .replace('.', '\\.')}, name: "${added.name}"`,
      ),
    );
    /* its tool reads it, and it is no error */
    assert.deepEqual(
      JSON.parse(idless(JSON.stringify(await doc<object>(added), null, 2))),
      JSON.parse(idless(JSON.stringify(present(STARTERS[kind], 'STARTERS[kind]').newExampleFile(added.name), null, 2))),
    );
    assert.deepEqual(
      project.status.problems.filter(problem => problem.paths.includes(present(file[0], 'file[0]'))),
      [],
    );
  }

  const { clone, project, item, doc, onDisk } = await atlas();
  const map = await item(MAP);
  const data = await item(DATA);
  const was = await onDisk(MAP);
  /* whoever renames an element has its level open */
  for (const level of ['data-analysis/maps', 'data-analysis/map-data']) {
    await project.solution.expand(await item(level), project);
  }
  await project.solution.rename(data, 'Every transformer');
  await project.solution.rename(map, 'Loaded');
  /* a rename keeps the files' names; Rename File gives them others */
  await project.solution.renameFile(data, 'every-transformer.geojson');
  await project.solution.renameFile(map, 'loaded.gmap');
  const names = clone.git('status', '--porcelain', '--untracked-files=all');
  assert.match(names, /data-analysis\/maps\/loaded\.gmap/);
  assert.match(names, /data-analysis\/map-data\/every-transformer\.geojson/);
  /* the map is what it was, in its file of another name, and its layer names its data as before: by its id */
  assert.equal(await onDisk('data-analysis/maps/loaded.gmap'), was);
  await until('The map under its new name', () => project.content.doc(map) !== undefined);
  assert.equal((await doc<MapDocument>(map)).layers[0]?.data, data.id);
  await until('The data under its new name', () => project.solution.seek(data.id)?.name === 'Every transformer');
  /* both are moved to a level of their own: each file goes with its line, and the layer still finds its data */
  const { item: sets } = await project.solution.add(await item('data-analysis/map-data'), 'structure-group');
  const { item: views } = await project.solution.add(await item('data-analysis/maps'), 'structure-group');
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
  assert.ok(mapAt?.split('/').length === 4 && dataAt?.split('/').length === 4, moved.join());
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
  present(mine.layers[1], 'mine.layers[1]').colour = 'green';
  await project.content.write(map, structuredClone(mine));
  await until('The change in the second window', () => colours(other.project, theirs) === 'red,green,orange,purple');
  assert.equal(other.project.content.text(theirs), await onDisk(MAP));
  /* The second window has not read the next change of the first yet when it changes the map itself: its change is
     made on the map as it was before. */
  other.backend.hold();
  present(mine.layers[1], 'mine.layers[1]').colour = 'blue';
  await project.content.write(map, structuredClone(mine));
  await until('The reading in the second window', () => other.backend.held() === 1);
  const stale = structuredClone(other.project.content.doc<MapDocument>(theirs)) as Writable<MapDocument>;
  assert.equal(present(stale.layers[1], 'stale.layers[1]').colour, 'green');
  present(stale.layers[2], 'stale.layers[2]').name = 'Cables';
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
  present(now.layers[2], 'now.layers[2]').name = 'Cables';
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
    present(errors(DATA)[0], 'errors(DATA)[0]').message,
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
  present(shown.layers[1], 'shown.layers[1]').colour = 'green';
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
  present(shown.layers[1], 'shown.layers[1]').colour = 'green';
  const no = await refused(project.content.write(map, structuredClone(shown)));
  assert.deepEqual([no.code, no.message], ['read-only', `${MAP} is read-only on disk. Nothing was written.`]);
  assert.equal(await onDisk(MAP), was);
  assert.equal(clone.git('status', '--porcelain'), '');
});
