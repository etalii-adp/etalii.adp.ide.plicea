/* An element that wraps the folder of its document (Peter, 2026-12-21): a .NET project is the folder of its project
   file, which is named after the folder, and what else the folder holds is under it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readLevel, type KindOnDisk } from '../../src/core/disk/level';
import type { Settings } from '../../src/core/disk/settings';
import { keptName, keptNames, wrapsFolder } from '../../src/core/storage/rules';

const PROJECT: KindOnDisk = {
  name: 'netproj',
  type: 'adp/code-net-project@0.0.1',
  storedSuffix: '',
  storedFiles: ['*.csproj'],
  storedInside: false,
  takes: ['csharp', 'msbuild'],
};
/* a kind of any file of MSBuild, which the project takes: its own project file is still never one */
const MSBUILD: KindOnDisk = {
  name: 'msbuild',
  type: 'adp/source-msbuild@0.0.1',
  storedSuffix: '.csproj',
  storedFiles: [],
  storedInside: false,
};
const CSHARP: KindOnDisk = {
  name: 'csharp',
  type: 'adp/source-csharp@0.0.1',
  storedSuffix: '.cs',
  storedFiles: [],
  storedInside: false,
};
const SOLUTION: KindOnDisk = {
  name: 'netsln',
  type: 'adp/code-net-solution@0.0.1',
  storedSuffix: '.slnx',
  storedFiles: [],
  storedInside: false,
};
const settings = (kind: string): Settings => ({
  header: [],
  id: 'a'.repeat(25),
  name: 'Atlas.Grid',
  kind,
  children: [],
  canvas: [],
});
const file = (name: string) => ({ name, folder: false });

test('a file a kind is kept as is named after the folder where its name starts with *', () => {
  assert.equal(keptName('*.csproj', 'Atlas.Grid'), 'Atlas.Grid.csproj');
  assert.equal(keptName('pipeline.did', 'Atlas.Grid'), 'pipeline.did');
  assert.deepEqual(keptNames(['*.csproj', 'notes.md'], 'Viewer'), ['Viewer.csproj', 'notes.md']);
  assert.equal(wrapsFolder(['*.csproj']), true);
  assert.equal(wrapsFolder(['pipeline.did', 'mapping.yaml']), false);
  assert.equal(wrapsFolder([]), false);
});

test('the folder of a project keeps its project file for itself, and its C# files are its elements', () => {
  const kinds = [PROJECT, CSHARP, SOLUTION, MSBUILD];
  const listing = [file('Atlas.Grid.csproj'), file('Feeder.cs'), file('App.xaml'), file('Other.slnx')];
  const level = readLevel('src/Atlas.Grid', settings(PROJECT.type), listing, kinds);
  /* the project file is never an element, whatever its ending, and is a file beside them as every file a kind kept as
     the files of a folder is; a C# file nobody entered is one of the kind it takes, and the rest are files beside them */
  assert.deepEqual(
    level.items.map(item => [item.disk, item.kind]),
    [['Feeder.cs', CSHARP.type]],
  );
  assert.deepEqual(level.files, ['App.xaml', 'Atlas.Grid.csproj', 'Other.slnx']);
  /* a project file named after another folder is not this project's */
  const elsewhere = readLevel('src/Atlas.Grid.Viewer', settings(PROJECT.type), listing, kinds);
  assert.ok(elsewhere.items.some(item => item.disk === 'Atlas.Grid.csproj'));
});
