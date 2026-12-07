/* The file of a repository of a data folder (spec 101, the folder contract, section 5; T016): what identifies it, the
   folder of the clone or the whole path of a clone outside the data folder, and when it was added. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDocument, readDocument, writeDocument } from '../../src/service/disk/document';
import { readRepository, writeRepository } from '../../src/service/tools/admin/admin-repository/disk/tools-disk';

const FILE = [
  'id: cj8pkwig2c0z648oyjl1ljawa',
  'name: "atlas-platform"',
  'kind: adp/admin-repository@0.0.1',
  'folder: atlas-platform',
  'added: "2026-12-01T09:12:00Z"',
  '',
].join('\n');
const said = (text: string): string => {
  const read = readRepository(text);
  return 'error' in read ? read.error : '';
};

test('a repository file is read and written back as the same text, in a folder of its workspace or outside', () => {
  const read = readRepository(FILE);
  assert.ok('repository' in read, said(FILE));
  assert.deepEqual(read.repository, { folder: 'atlas-platform', added: '2026-12-01T09:12:00Z' });
  assert.equal(read.identity.name, 'atlas-platform');
  assert.equal(writeRepository(read.identity, read.repository), FILE);
  const outside = FILE.replace('folder: atlas-platform', 'outside: "C:\\\\git\\\\my repository"');
  const other = readRepository(outside);
  assert.ok('repository' in other, said(outside));
  assert.deepEqual(other.repository, { outside: 'C:\\git\\my repository', added: '2026-12-01T09:12:00Z' });
  assert.equal(writeRepository(other.identity, other.repository), outside);
  /* a path of a POSIX system is one line too, and reads back as it was */
  const posix = writeRepository(read.identity, { outside: '/home/priya/git/shop', added: '2026-12-01T09:12:00Z' });
  const back = readRepository(posix);
  assert.ok('repository' in back, said(posix));
  assert.equal(back.repository.outside, '/home/priya/git/shop');
});

test('it is read through the form of documents that are an .adp of their own, by the kind it names', () => {
  const read = readDocument(FILE);
  assert.ok('document' in read);
  assert.deepEqual(read.document, { folder: 'atlas-platform', added: '2026-12-01T09:12:00Z' });
  assert.equal(writeDocument(read.identity, read.document), FILE);
  assert.deepEqual(emptyDocument('adp/admin-repository@0.0.1'), { added: '' });
});

test('what is wrong with a repository file is said in the words of the folder contract', () => {
  const WHERE = 'A repository is in a folder of its workspace, or outside the data folder.';
  assert.equal(said(FILE.replace('added:', 'outside: /somewhere\nadded:')), WHERE);
  assert.equal(said(FILE.replace('folder: atlas-platform\n', '')), WHERE);
  for (const name of ['a/b', 'a\\b', '..', '.'])
    assert.equal(
      said(FILE.replace('folder: atlas-platform', `folder: ${JSON.stringify(name)}`)),
      `folder is "${name}": the name of a folder, never a path.`,
    );
  assert.equal(
    said(FILE.replace('folder: atlas-platform', 'outside: relative/path')),
    'outside is "relative/path", and is the whole path of a folder.',
  );
  assert.equal(said(FILE.replace(/added: .*\n/, '')), 'added is empty.');
  assert.equal(
    said(FILE + 'remote: https://example.org/a.git\n'),
    'The file has the key "remote", which its form does not know.',
  );
  assert.match(said('id: [\n'), /^It is not YAML/);
});
