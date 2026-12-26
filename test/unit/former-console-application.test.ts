/* A C# console application was a kind of its own, a folder of C# files and groups on a canvas, until 22 December 2026.
   A project that has one opens it as a group, which holds the same, and loses nothing of it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSettings, writeSettings } from '../../src/core/disk/write-settings';
import { kinds } from '../../src/core/service/common/catalogue/kinds';

const OLD = [
  '# Shared settings of this folder. Committed with the project.',
  'id: 3xrjzb951qy03w5ptgmyl0kps',
  'name: "Ledger tool"',
  'kind: adp/application-console-csharp@0.0.1',
  'accepts: [adp/source-csharp, adp/structure-group]',
  'children:',
  '  - { id: dkc8bpudxx4vwh9h9qbbo91ws, file: Program.cs, name: "Program", kind: adp/source-csharp@0.0.1 }',
  '  - { id: bujak1ummwt4y3g6fmrmakilg, folder: Commands }',
  'canvas:',
  '  - { from: dkc8bpudxx4vwh9h9qbbo91ws, to: bujak1ummwt4y3g6fmrmakilg }',
  '',
].join('\n');

test('a C# console application of before is a group with what it holds and what is on its canvas', () => {
  assert.ok(!kinds().some(kind => kind.type?.startsWith('adp/application-console-csharp')));
  const read = readSettings(OLD);
  if ('error' in read) {
    assert.fail(read.error);
  }
  assert.equal(read.settings.kind, 'adp/structure-group@0.0.1');
  assert.equal(read.settings.children.length, 2);
  assert.equal(
    writeSettings(read.settings),
    OLD.replace('kind: adp/application-console-csharp', 'kind: adp/structure-group'),
  );
});

/* a Python project was one too: the same folder of Python files, which has a tool of its own now for those that are built */
test('a Python project of before is a group with what it holds', () => {
  assert.ok(!kinds().some(kind => kind.type?.startsWith('adp/application-project-python')));
  const old = OLD.replace('application-console-csharp', 'application-project-python').replace(
    'accepts: [adp/source-csharp',
    'accepts: [adp/source-python',
  );
  const read = readSettings(old);
  if ('error' in read) {
    assert.fail(read.error);
  }
  assert.equal(read.settings.kind, 'adp/structure-group@0.0.1');
  assert.equal(read.settings.children.length, 2);
});
