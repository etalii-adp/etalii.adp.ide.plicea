/* What of a file is text, and what the program answers of a file (FR-010, FR-011; research R8, R9): text with its
   version, any other file with why it is not opened and nothing of it, and nothing on disk changed by any of it. */
// tag: real git
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';
import { clone } from '@bufbuild/protobuf';
import { catalogue } from '../../src/core/service/catalogue';
import { CatalogueSnapshotSchema } from '../../src/core/storage/gen/adp/storage/v1/catalogue_pb';
import { Content } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import {
  realCatalogue,
  shownFromText as shownFromTextOf,
  SHOWN_WORDS,
} from '../../src/core/service/workspace/stores/catalogue';
import * as text from '../../src/core/service/workspace/files/text';
import { adp, cloneOfExample, commit, moments, tempFolder, write } from './on-disk';
import { account, program, SILENT } from './program';
import { hierarchy, refused } from './support';

const SHOWN_FROM_TEXT = shownFromTextOf();

const bytesOf = (...parts: Array<string | number[]>): Uint8Array =>
  Buffer.concat(parts.map(part => (typeof part === 'string' ? Buffer.from(part, 'utf8') : Buffer.from(part))));
const utf16 = (written: string, highFirst = false): Uint8Array => {
  const low = Buffer.from(written, 'utf16le');
  return highFirst ? Buffer.from(low).swap16() : low;
};
const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

test('a file is text when it reads as UTF-8, or as UTF-16 with a byte order mark, holds no NUL and is at most 2 MB', () => {
  assert.deepEqual(text.read(bytesOf('# Übersicht\n')), { text: '# Übersicht\n', encoding: 'utf-8', mark: false });
  assert.deepEqual(text.read(bytesOf('')), { text: '', encoding: 'utf-8', mark: false });
  assert.deepEqual(text.read(bytesOf([0xef, 0xbb, 0xbf], 'één\n')), { text: 'één\n', encoding: 'utf-8', mark: true });
  assert.deepEqual(text.read(bytesOf([0xff, 0xfe], [...utf16('wide ✓\n')])), {
    text: 'wide ✓\n',
    encoding: 'utf-16le',
    mark: true,
  });
  assert.deepEqual(text.read(bytesOf([0xfe, 0xff], [...utf16('wide ✓\n', true)])), {
    text: 'wide ✓\n',
    encoding: 'utf-16be',
    mark: true,
  });
  /* the end of a line is \n in what is shown, however the file writes it */
  assert.deepEqual(text.read(bytesOf('one\r\ntwo\rthree\n')), {
    text: 'one\ntwo\nthree\n',
    encoding: 'utf-8',
    mark: false,
  });

  const notText = (bytes: Uint8Array, path?: string): string => {
    const read = text.read(bytes, path);
    return 'notText' in read ? read.notText : 'It read as text: ' + JSON.stringify(read.text.slice(0, 20));
  };
  /* UTF-16 without a mark holds a NUL for every letter of English */
  assert.equal(notText(utf16('wide\n')), text.NOT_TEXT);
  assert.equal(notText(bytesOf('a\0b')), text.NOT_TEXT);
  /* bytes that are no UTF-8, half a letter of UTF-16, and the start of a picture */
  assert.equal(notText(bytesOf([0x61, 0xc3, 0x28])), text.NOT_TEXT);
  assert.equal(notText(bytesOf([0xff, 0xfe, 0x61])), text.NOT_TEXT);
  assert.equal(notText(bytesOf([0xfe, 0xff, 0xd8, 0x00])), text.NOT_TEXT);
  assert.equal(notText(bytesOf([0xfe, 0xff, 0x00, 0x61, 0x00])), text.NOT_TEXT);
  assert.equal(notText(bytesOf([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])), text.NOT_TEXT);
  /* 2 MB is opened, and a byte more is not */
  const largest = new Uint8Array(text.LARGEST).fill(0x61);
  assert.equal('text' in text.read(largest), true);
  assert.equal(notText(new Uint8Array(text.LARGEST + 1).fill(0x61)), text.TOO_LARGE);
  assert.equal(text.tooLarge(text.LARGEST), false);
  assert.equal(text.tooLarge(text.LARGEST + 1), true);
  /* a document that is an .adp of its own is read by its tool and not as a text a person reads: it is read up to
     16 MB, and the settings of a folder and what a person set for themselves are text as every text is */
  const drawing = new Uint8Array(text.LARGEST + 1).fill(0x61);
  assert.equal('text' in text.read(drawing, 'notes/sketch.adp'), true);
  assert.equal(text.tooLarge(text.LARGEST_DOCUMENT, 'notes/sketch.adp'), false);
  assert.equal(text.tooLarge(text.LARGEST_DOCUMENT + 1, 'sketch.adp'), true);
  assert.equal(
    notText(new Uint8Array(text.LARGEST_DOCUMENT + 1).fill(0x61), 'notes/sketch.adp'),
    'It is larger than 16 MB, which is the most that is read as a document.',
  );
  for (const path of ['notes/.adp', '.user.adp', 'notes/sketch.md']) {
    assert.equal(notText(drawing, path), text.TOO_LARGE, path);
    assert.equal(text.tooLarge(text.LARGEST + 1, path), true, path);
  }

  /* a version is of the bytes: the same for the same, another for a byte order mark */
  assert.equal(text.versionOf(bytesOf('a\n')), sha(bytesOf('a\n')));
  assert.notEqual(text.versionOf(bytesOf('a\n')), text.versionOf(bytesOf([0xef, 0xbb, 0xbf], 'a\n')));
});

const MD = 'kind: adp/document-markdown@0.0.1';
const PICTURE = bytesOf([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0xff]);
const FILES: Record<string, string | Uint8Array> = {
  '.adp': adp('root0000', 'Shop', 'structure-solution', [
    'id: docs0000, folder: docs',
    `id: note0000, file: notes.md, name: "Notes", ${MD}`,
    `id: mark0000, file: marked.md, name: "Marked", ${MD}`,
    `id: wide0000, file: wide.md, name: "Wide", ${MD}`,
    `id: brok0000, file: broken.md, name: "Broken", ${MD}`,
    `id: big00000, file: big.md, name: "Big", ${MD}`,
    `id: away0000, file: away.md, name: "Away", ${MD}`,
  ]),
  '.gitignore': '.user.adp\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'notes.md': '# Notes\n',
  'marked.md': bytesOf([0xef, 0xbb, 0xbf], '# Marked\r\nwith a second line\r\n'),
  'wide.md': bytesOf([0xff, 0xfe], [...utf16('# Wide\n')]),
  'broken.md': PICTURE,
  'big.md': new Uint8Array(text.LARGEST + 1).fill(0x61),
  'readme.txt': 'beside\n',
  'assets/logo.png': PICTURE,
  'docs/.adp': adp('docs0000', 'Docs', 'structure-area', [`id: guid0000, file: guide.md, name: "Guide", ${MD}`]),
  'docs/guide.md': '# Guide\n',
};
const SECRET = 'what is outside the project\n';

test('a file is answered with its text and its version, or with why it is not opened and nothing of it', async () => {
  const outside = await tempFolder('outside');
  await write(outside, { 'secret.md': SECRET });
  const folder = join(await tempFolder('files'), 'shop');
  await write(folder, FILES);
  await symlink(join(outside, 'secret.md'), join(folder, 'away.md'));
  const git = commit(folder);
  const before = await moments(folder);

  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
  await page.wire.call(Projects.method.open, { projectId });
  const read = (itemId: string) => page.wire.call(Content.method.read, { projectId, itemId });
  const file = (ownerId: string, path: string) => page.wire.call(Content.method.readFile, { projectId, ownerId, path });
  const answered = (one: { text: string; version: string; notText: string; readOnly: boolean }) => [
    one.text,
    one.version,
    one.notText,
    one.readOnly,
  ];
  const onDisk = async (path: string): Promise<string> => sha(await readFile(join(folder, path)));

  /* text, as it is, with the version of the bytes it was read from */
  assert.deepEqual(answered(await read('note0000')), ['# Notes\n', await onDisk('notes.md'), '', false]);
  assert.deepEqual(answered(await read('mark0000')), [
    '# Marked\nwith a second line\n',
    await onDisk('marked.md'),
    '',
    false,
  ]);
  assert.deepEqual(answered(await read('wide0000')), ['# Wide\n', await onDisk('wide.md'), '', false]);
  assert.deepEqual(answered(await read('guid0000')), ['# Guide\n', await onDisk('docs/guide.md'), '', false]);
  /* a level has its settings and no document */
  assert.deepEqual(answered(await read('docs0000')), ['', '', '', false]);

  /* what is not text is said to be, is an error of its file, and nothing of it is sent */
  assert.deepEqual(answered(await read('brok0000')), ['', await onDisk('broken.md'), text.NOT_TEXT, true]);
  /* a file that is too large is not read to say so */
  assert.deepEqual(answered(await read('big00000')), ['', '', text.TOO_LARGE, false]);
  /* a link in the file system that leads out of the project is listed, and what it leads to is not read */
  const away = await read('away0000');
  assert.deepEqual([away.text, away.version, away.readOnly], ['', '', true]);
  assert.match(away.notText, /leads out of the project/);
  const all = (await hierarchy(page.wire, projectId)).items;
  assert.ok(
    all.some(item => item.id === 'away0000' && item.name === 'Away'),
    'A link that leads out is not listed.',
  );
  assert.ok(!JSON.stringify(page.events).includes('outside the project'));

  /* the files beside the items, by their path from the item whose folder they are in */
  assert.deepEqual(answered(await file('root0000', 'readme.txt')), ['beside\n', await onDisk('readme.txt'), '', false]);
  assert.deepEqual(answered(await file('root0000', 'assets/logo.png')), [
    '',
    await onDisk('assets/logo.png'),
    text.NOT_TEXT,
    false,
  ]);
  const settings = await file('docs0000', '.adp');
  assert.deepEqual([settings.text, settings.syntax], [FILES['docs/.adp'], 'settings']);
  assert.equal((await file('root0000', 'readme.txt')).syntax, '');
  assert.equal((await refused(file('root0000', '../outside/secret.md'))).code, 'outside');
  assert.equal((await refused(file('root0000', join(outside, 'secret.md')))).code, 'outside');
  assert.equal((await refused(file('root0000', 'nothing.txt'))).code, 'gone');
  assert.equal((await refused(file('root0000', 'docs'))).code, 'invalid');
  assert.equal((await refused(file('note0000', 'readme.txt'))).code, 'invalid');
  assert.equal((await refused(read('nobody00'))).code, 'gone');

  /* a writer that does not name the version it read is refused, and a file an error disables says so in the
     error's words */
  const writes = (itemId: string) => page.wire.call(Content.method.write, { projectId, itemId, text: 'another\n' });
  assert.equal((await refused(writes('note0000'))).code, 'conflict');
  const disabled = await refused(writes('brok0000'));
  assert.equal(disabled.code, 'disabled');
  assert.match(disabled.message, /broken\.md cannot be read/);

  /* somebody whose list the project is not in is answered nothing of it */
  const other = await account(workspace, 'Lee Park', 'lee@example.test');
  assert.equal(
    (await refused(other.wire.call(Content.method.read, { projectId, itemId: 'note0000' }))).code,
    'unknown',
  );

  /* and nothing in the folder is another for having been read */
  assert.deepEqual(await moments(folder), before);
  assert.equal(git('status', '--porcelain', '--ignored'), '');
  assert.equal(await readFile(join(outside, 'secret.md'), 'utf8'), SECRET);
  page.wire.close();
  other.wire.close();
  workspace.opened.close();
});

/* A picture a document shows that is a file of the project (etalii.adp spec 107, research R8): its bytes and what it
   is, by its first bytes; refused for a path out of the root, an SVG, a file that only ends in .png, and one over 5 MB */
test('a picture a document shows is read where it is a picture of the project, and refused otherwise', async () => {
  const outside = await tempFolder('outside-picture');
  await write(outside, { 'secret.png': PICTURE });
  const folder = join(await tempFolder('pictures'), 'shop');
  await write(folder, {
    ...FILES,
    'docs/drawing.svg': '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    'docs/fake.png': 'not a picture\n',
    'docs/huge.png': Buffer.concat([Buffer.from(PICTURE), Buffer.alloc(5 * 1024 * 1024)]),
    'docs/shot.png': PICTURE,
  });
  await symlink(join(outside, 'secret.png'), join(folder, 'docs', 'away.png'));
  commit(folder);
  const before = await moments(folder);
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
  await page.wire.call(Projects.method.open, { projectId });
  const picture = (itemId: string, path: string) =>
    page.wire.call(Content.method.readPicture, { projectId, itemId, path });

  /* from the folder of the document: beside it, and up and down from there */
  const shot = await picture('guid0000', 'shot.png');
  assert.equal(shot.type, 'image/png');
  assert.deepEqual([...shot.bytes], [...PICTURE]);
  assert.equal((await picture('guid0000', '../assets/logo.png')).type, 'image/png');
  assert.equal((await picture('note0000', 'assets/logo.png')).type, 'image/png');
  assert.equal((await picture('note0000', './docs/shot.png?size=2#top')).type, 'image/png');
  /* what is refused, and why */
  const why = async (itemId: string, path: string): Promise<string> => (await refused(picture(itemId, path))).code;
  assert.equal(
    await why('guid0000', '../../outside-picture/secret.png'),
    'outside',
    '../../outside-picture/secret.png',
  );
  assert.equal(await why('note0000', '/etc/passwd'), 'outside', '/etc/passwd');
  assert.equal(await why('note0000', 'https://example.com/a.png'), 'outside', 'https://example.com/a.png');
  assert.equal(await why('guid0000', 'away.png'), 'outside', 'away.png');
  assert.equal(await why('guid0000', 'drawing.svg'), 'invalid', 'drawing.svg');
  assert.equal(await why('guid0000', 'fake.png'), 'invalid', 'fake.png');
  assert.equal(await why('guid0000', 'huge.png'), 'invalid', 'huge.png');
  assert.equal(await why('guid0000', 'missing.png'), 'gone', 'missing.png');
  assert.equal(await why('docs0000', 'shot.png'), 'invalid', 'shot.png');

  assert.deepEqual(await moments(folder), before);
  page.wire.close();
  workspace.opened.close();
});

test('Save As lists the files under a folder and reads each as its bytes, and nothing outside the project', async () => {
  const outside = await tempFolder('outside-save-as');
  await write(outside, { 'secret.md': SECRET });
  const folder = join(await tempFolder('save-as'), 'shop');
  await write(folder, FILES);
  await symlink(join(outside, 'secret.md'), join(folder, 'docs', 'away.md'));
  commit(folder);
  const before = await moments(folder);
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
  await page.wire.call(Projects.method.open, { projectId });
  const list = (ownerId: string, path: string) =>
    page.wire.call(Content.method.listFiles, { projectId, ownerId, path });
  const bytes = async (ownerId: string, path: string) =>
    (await page.wire.call(Content.method.readBytes, { projectId, ownerId, path })).bytes;

  /* a level is a folder with every file under it, and not git's own or what leads out of the project */
  const docs = await list('docs0000', '');
  assert.equal(docs.folder, true);
  assert.deepEqual(
    docs.files.map(file => [file.path, Number(file.size)]),
    [
      ['.adp', Buffer.byteLength(FILES['docs/.adp'] as string)],
      ['guide.md', 8],
    ],
  );
  const root = await list('root0000', '');
  assert.ok(root.files.some(file => file.path === 'assets/logo.png'));
  assert.ok(root.files.some(file => file.path === 'docs/guide.md'));
  assert.ok(!root.files.some(file => file.path.startsWith('.git/') || file.path === 'docs/away.md'));
  /* a folder of files under an item, an element that is a file, and a file of the File System view */
  assert.deepEqual(
    (await list('root0000', 'assets')).files.map(file => file.path),
    ['logo.png'],
  );
  const note = await list('note0000', '');
  assert.equal(note.folder, false);
  assert.equal(note.files.length, 0);
  assert.equal((await list('root0000', 'readme.txt')).folder, false);
  /* the bytes as they are on disk, of text and of what is not text alike */
  assert.deepEqual([...(await bytes('note0000', ''))], [...Buffer.from('# Notes\n')]);
  assert.deepEqual([...(await bytes('root0000', 'assets/logo.png'))], [...PICTURE]);
  assert.deepEqual([...(await bytes('root0000', 'marked.md'))], [...(FILES['marked.md'] as Uint8Array)]);
  assert.equal((await bytes('root0000', 'big.md')).length, text.LARGEST + 1);
  /* what is refused, and why */
  const why = async (run: Promise<unknown>): Promise<string> => (await refused(run)).code;
  assert.equal(await why(bytes('root0000', '../../outside-save-as/secret.md')), 'outside');
  assert.equal(await why(bytes('root0000', 'docs/away.md')), 'outside');
  assert.equal(await why(list('root0000', '../..')), 'outside');
  assert.equal(await why(bytes('root0000', 'docs')), 'invalid');
  assert.equal(await why(bytes('note0000', 'more.md')), 'invalid');
  assert.equal(await why(bytes('root0000', 'missing.md')), 'gone');

  assert.deepEqual(await moments(folder), before);
  page.wire.close();
  workspace.opened.close();
});

test('a kind that is kept as the files of a folder answers the first of them, and each of them as a file', async () => {
  const { folder } = await cloneOfExample('atlas-platform');
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
  await page.wire.call(Projects.method.open, { projectId });
  const all = (await hierarchy(page.wire, projectId)).items;
  const sync = present(
    all.find(item => item.name === 'Customer sync'),
    'the one asked of all',
  );
  const at = join(folder, 'ingestion', 'pipelines', 'customer-sync');
  const document = await page.wire.call(Content.method.read, { projectId, itemId: sync.id });
  assert.equal(document.text, await readFile(join(at, 'pipeline.did'), 'utf8'));
  for (const name of ['pipeline.did', 'mapping.yaml', 'transform.sql']) {
    assert.equal(
      (await page.wire.call(Content.method.readFile, { projectId, ownerId: sync.id, path: name })).text,
      await readFile(join(at, name), 'utf8'),
      name,
    );
  }
  /* a release pipeline and a test suite are drawn by their tools from their first file, which their text changes */
  for (const name of ['Build and verify', 'Pipeline regression']) {
    const item = present(
      all.find(one => one.name === name),
      'all.find(one => one.name === name)',
    );
    const read = await page.wire.call(Content.method.read, { projectId, itemId: item.id });
    assert.equal(read.notWritten, SHOWN_WORDS, name);
    assert.ok(parse(read.text), name);
  }
  /* A web page is the files of its folder too. Its document is what its tool reads of the three of them, which is no
     file (real-page.test.ts), shown and not written; each of its two files is answered as its text. */
  const pages = all.filter(item => item.kind === 'page' && !item.link);
  assert.equal(pages.length, 5);
  for (const item of pages) {
    const files = join(folder, ...item.path.split('/'));
    const read = await page.wire.call(Content.method.read, { projectId, itemId: item.id });
    assert.deepEqual(Object.keys(JSON.parse(read.text) as object).sort(), ['components', 'css', 'from', 'sections']);
    assert.deepEqual(
      [read.notText, read.readOnly, read.notWritten],
      ['', true, 'A web page is shown here, and not changed.'],
      item.name,
    );
    for (const name of ['page.html', 'page.css']) {
      assert.equal(
        (await page.wire.call(Content.method.readFile, { projectId, ownerId: item.id, path: name })).text,
        await readFile(join(files, name), 'utf8'),
        `${item.name}, ${name}`,
      );
    }
  }
  /* every item of the example answers: text, or the words for why not */
  for (const item of all) {
    if (item.link) {
      continue;
    }
    const read = await page.wire.call(Content.method.read, { projectId, itemId: item.id });
    assert.equal(read.notText, '', `${item.name} (${item.path}): ${read.notText}`);
    assert.equal(read.readOnly, item.kind === 'page', item.name);
  }
  page.wire.close();
  workspace.opened.close();
});

test('the kinds of a real workspace open as text, but for the kinds whose tool reads and writes real files', () => {
  const all = catalogue();
  const real = realCatalogue();
  assert.notEqual(
    real.version,
    all.version,
    'A page that kept the catalogue of the online version would keep it here.',
  );
  const shown = new Map(real.kinds.map(kind => [kind.name, kind]));
  const inside = all.kinds.filter(kind => kind.storedInside).map(kind => kind.name);
  assert.ok(inside.length > 0);
  for (const kind of all.kinds) {
    const made = shown.get(kind.name);
    /* what is kept inside another's file does not show, and nothing takes it */
    if (kind.storedInside) {
      assert.equal(made, undefined, kind.name);
      continue;
    }
    assert.ok(made, kind.name);
    assert.ok(!made.takes.some(name => inside.includes(name)), `${kind.name} takes a kind that does not show`);
    const expected =
      kind.files || SHOWN_FROM_TEXT.has(kind.name)
        ? kind.tool
        : kind.storedFiles.length
          ? ''
          : kind.tool || kind.name === 'file'
            ? 'code'
            : '';
    assert.equal(made.tool, expected, kind.name);
    assert.deepEqual(
      [made.type, made.storedSuffix, made.storedFiles],
      [kind.type, kind.storedSuffix, kind.storedFiles],
    );
  }
  /* the kinds that say so are the code editor's own, which stay as they are, the map view with its GeoJSON data,
     the mind map, the causal loop diagram, the dependency graph, the cascading dependency graph, the organization structure, the Sankey diagram, the Agent Behavior Modelling diagram, the Hierarchical Requirement Designer, the knowledge table, NATO Vector Graphics data, Scribbles, the web
     page, the Spec Kit designer, the timeline, the Wardley map, the technology radar, the hype cycle graph, the graphs of knowledge and their queries, the music engraving designer, the chemistry structural formula designer, the MathML math notation designer, the Jupyter Notebook Editor, the GitHub Actions canvas, the network clients, the reports, and the .NET solution, project and project structure designers */
  assert.deepEqual(
    all.kinds
      .filter(kind => kind.files && kind.tool !== 'code')
      .map(kind => `${kind.name} in ${kind.tool}`)
      .sort(),
    [
      'abm in abm',
      'bim-model in bim-model',
      'bookmark in bookmark',
      'cascade in cascade',
      'causalloop in loops',
      'claudeproject in claudeproject',
      'depgraph in deps',
      'doc in markdown',
      'geodata in geodata',
      'geomap in geomap',
      'ghactions in ghactions',
      'glb-model in glb-model',
      'gltf-model in gltf-model',
      'graphquery in graphquery',
      'graphview in graphview',
      'htmldoc in html',
      'hypecycle in hype',
      'hypegraph in hypegraph',
      'image-document in image-document',
      'jrxml-report in jrxml-report',
      'jupyter-notebook in jupyter-notebook',
      'kgraph in kgraph',
      'knowledgetable in table',
      'mathml in mathml',
      'mindmap in mind',
      'music-engraving in music-engraving',
      'netgrpc in netgrpc',
      'netpkgs in netpkgs',
      'netproj in netproj',
      'netrest in netrest',
      'netsln in netsln',
      'netstructure in netstructure',
      'nettcp in nettcp',
      'netudp in netudp',
      'netws in netws',
      'nodeproj in nodeproj',
      'nodesln in nodesln',
      'nodestructure in nodestructure',
      'nvg in nvg',
      'openmath-sheet in openmath-sheet',
      'orgchart in orgchart',
      'owl-ontology in owl-ontology',
      'page in page',
      'pdf in pdf',
      'promptqueue in queue',
      'pyproj in pyproj',
      'pysln in pysln',
      'rdl-report in rdl-report',
      'requirements in reqs',
      'rustproj in rustproj',
      'rustsln in rustsln',
      'ruststructure in ruststructure',
      'sankey in sankey',
      'scene-story in scene-story',
      'scribbles in scribbles',
      'snmp in snmp',
      'speckit in speckit',
      'structural-formula in structural-formula',
      'svg in svg',
      'tension in tension',
      'timeline in timeline',
      'toolbuilder in toolbuilder',
      'usd-binary in usd-binary',
      'usd-scene in usd-scene',
      'wardley in wardley',
    ],
  );
  /* seven since the Jupyter notebook has a tool of its own (etalii.adp spec 123) */
  assert.ok(all.kinds.filter(kind => kind.files && kind.tool === 'code').length >= 7);
  assert.ok(all.kinds.filter(kind => kind.tool === 'code').every(kind => kind.files));
  /* and a kind that says so keeps its tool whatever that is */
  const other = clone(CatalogueSnapshotSchema, all);
  const flow = present(
    other.kinds.find(kind => kind.storedFiles.length && kind.tool),
    'the one asked of other.kinds',
  );
  flow.files = true;
  assert.equal(
    present(
      realCatalogue(other).kinds.find(kind => kind.name === flow.name),
      'the one asked of realCatalogue',
    ).tool,
    flow.tool,
  );
  /* a tool nothing opens with has no words here */
  assert.deepEqual(
    Object.keys(real.words).filter(tool => !real.kinds.some(kind => kind.tool === tool)),
    [],
  );
});

/* A file a document names beside its text, as the PDF file of a PDF document: its bytes, which files of the project it
   could name, and one added to its folder, which one Undo takes back; refused out of the root and where it is gone */
test('a document reads a file of the project it names, finds those with an ending, and adds one to its folder', async () => {
  const outside = await tempFolder('outside-beside');
  await write(outside, { 'secret.pdf': 'secret' });
  const folder = join(await tempFolder('beside'), 'shop');
  await write(folder, {
    ...FILES,
    'docs/Plan 100%.pdf': '%PDF-1',
    'assets/logo.PDF': '%PDF-2',
    'node_modules/a/b.pdf': 'x',
  });
  await symlink(join(outside, 'secret.pdf'), join(folder, 'docs', 'away.pdf'));
  commit(folder);
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
  await page.wire.call(Projects.method.open, { projectId });
  const read = async (itemId: string, path: string): Promise<string> =>
    Buffer.from((await page.wire.call(Content.method.readBeside, { projectId, itemId, path })).bytes).toString('utf8');

  assert.equal(await read('guid0000', 'Plan 100%.pdf'), '%PDF-1');
  assert.equal(await read('guid0000', '../assets/logo.PDF'), '%PDF-2');
  assert.equal(await read('note0000', 'docs/Plan 100%.pdf'), '%PDF-1');
  const why = async (itemId: string, path: string): Promise<string> => (await refused(read(itemId, path))).code;
  assert.equal(await why('guid0000', '../../outside-beside/secret.pdf'), 'outside');
  assert.equal(await why('guid0000', '/etc/passwd'), 'outside');
  assert.equal(await why('guid0000', 'away.pdf'), 'outside');
  assert.equal(await why('guid0000', 'gone.pdf'), 'gone');
  assert.equal(await why('docs0000', 'Plan 100%.pdf'), 'invalid');

  const find = async (itemId: string): Promise<string[]> => [
    ...(await page.wire.call(Content.method.findBeside, { projectId, itemId, ending: '.pdf' })).paths,
  ];
  assert.deepEqual(await find('guid0000'), ['../assets/logo.PDF', 'Plan 100%.pdf']);
  assert.deepEqual(await find('note0000'), ['assets/logo.PDF', 'docs/Plan 100%.pdf']);

  const add = (name: string) =>
    page.wire.call(Content.method.addBeside, { projectId, itemId: 'guid0000', name, bytes: bytesOf('%PDF-3') });
  assert.equal((await add('plan 100%.pdf')).path, 'plan 100% 2.pdf');
  assert.equal(await read('guid0000', 'plan 100% 2.pdf'), '%PDF-3');
  assert.equal((await refused(add('../up.pdf'))).code, 'invalid');
  assert.equal(await readFile(join(folder, 'docs', 'Plan 100%.pdf'), 'utf8'), '%PDF-1');
  page.wire.close();
  workspace.opened.close();
});

/* a picture is the document of an image itself: the file stays as it is, and is written as bytes */
test('a picture of a level is added as an image, changed, and is byte for byte what it was after Undo', async () => {
  const folder = join(await tempFolder('shows'), 'shop');
  await write(folder, { ...FILES, 'docs/Site.JPG': PICTURE, 'docs/plan.svg': '<svg/>' });
  commit(folder);
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
  await page.wire.call(Projects.method.open, { projectId });
  const add = (file: string) =>
    page.wire.call(Solution.method.add, { projectId, parentId: 'docs0000', kind: 'image-document', file });
  const { itemId } = await add('Site.JPG');
  assert.match(itemId, /^[0-9a-z]{25}$/);
  const onDisk = async (): Promise<Buffer> => readFile(join(folder, 'docs', 'Site.JPG'));
  assert.match(
    await readFile(join(folder, 'docs', '.adp'), 'utf8'),
    /file: Site\.JPG, name: "Site", kind: adp\/document-image@/,
  );
  assert.ok((await onDisk()).equals(Buffer.from(PICTURE)));
  assert.equal((await refused(add('plan.svg'))).code, 'invalid');
  assert.equal((await refused(add('../notes.png'))).code, 'invalid');

  const read = await page.wire.call(Content.method.read, { projectId, itemId });
  assert.equal(read.text, Buffer.from(PICTURE).toString('base64'));
  /* bytes that are no text whatever they are read as */
  const next = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 255, 254, 0x0d, 0x0a, 0x80]);
  const { version } = await page.wire.call(Content.method.write, {
    projectId,
    itemId,
    text: next.toString('base64'),
    baseVersion: read.version,
  });
  assert.ok((await onDisk()).equals(next));
  assert.equal((await page.wire.call(Content.method.read, { projectId, itemId })).version, version);
  const write64 = (text: string, baseVersion: string) =>
    page.wire.call(Content.method.write, { projectId, itemId, text, baseVersion });
  assert.equal((await refused(write64('no base64!', version))).code, 'invalid');
  assert.equal((await refused(write64(read.text, read.version))).code, 'conflict');
  await page.wire.call(History.method.undo, { projectId });
  assert.ok((await onDisk()).equals(Buffer.from(PICTURE)));
  await page.wire.call(History.method.redo, { projectId });
  assert.ok((await onDisk()).equals(next));

  /* a new one is a picture too */
  const made = await page.wire.call(Solution.method.add, { projectId, parentId: 'docs0000', kind: 'image-document' });
  assert.ok(made.itemId);
  assert.deepEqual(
    [...(await readFile(join(folder, 'docs', 'new-image.png'))).subarray(0, 4)],
    [0x89, 0x50, 0x4e, 0x47],
  );
  page.wire.close();
  workspace.opened.close();
});
