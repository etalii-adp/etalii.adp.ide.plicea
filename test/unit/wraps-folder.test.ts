/* An element that wraps the folder of its document (Peter, 2026-12-21): a .NET project is the folder of its project
   file, which is named after the folder, and what else the folder holds is under it; and so is a .NET solution the
   folder of its solution file (Peter, 2026-12-22). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KindOnDisk } from '../../src/core/disk/level';
import { readLevel } from '../../src/core/disk/level-reading';
import type { Settings } from '../../src/core/platform/adp-file';
import { keptName, keptNames, wrapsFolder } from '../../src/core/storage/rules/names-and-paths';

const PROJECT: KindOnDisk = {
  name: 'code-dotnet-project',
  type: 'adp/code-dotnet-project@0.0.1',
  storedSuffix: '',
  storedFiles: ['*.csproj'],
  storedInside: false,
  takes: ['source-csharp', 'msbuild'],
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
  name: 'source-csharp',
  type: 'adp/source-csharp@0.0.1',
  storedSuffix: '.cs',
  storedFiles: [],
  storedInside: false,
};
const SOLUTION: KindOnDisk = {
  name: 'code-dotnet-solution',
  type: 'adp/code-dotnet-solution@0.0.1',
  storedSuffix: '',
  storedFiles: ['*.slnx'],
  storedInside: false,
  takes: ['code-dotnet-project', 'code-dotnet-packages'],
};
const PACKAGES: KindOnDisk = {
  name: 'code-dotnet-packages',
  type: 'adp/code-dotnet-packages@0.0.1',
  storedSuffix: 'Directory.Packages.props',
  storedFiles: [],
  storedInside: false,
};
const AREA: KindOnDisk = {
  name: 'structure-area',
  type: 'adp/structure-area@0.0.1',
  storedSuffix: '',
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

test('the folder of a solution keeps its solution file for itself, and the packages entered in it are its element', () => {
  const kinds = [SOLUTION, PROJECT, PACKAGES, CSHARP];
  const listing = [file('Atlas.Grid.slnx'), file('Directory.Packages.props'), file('README.md'), file('Other.slnx')];
  const solution: Settings = {
    ...settings(SOLUTION.type),
    children: [{ id: 'c'.repeat(25), file: 'Directory.Packages.props', name: 'Packages', kind: PACKAGES.type }],
  };
  const level = readLevel('code/Atlas.Grid', solution, listing, kinds);
  /* the solution file is never an element, and nor is a solution file named after another folder: a solution takes
     projects and the packages, not solutions */
  assert.deepEqual(
    level.items.map(item => [item.disk, item.kind]),
    [['Directory.Packages.props', PACKAGES.type]],
  );
  assert.deepEqual(level.files, ['Atlas.Grid.slnx', 'Other.slnx', 'README.md']);
  assert.deepEqual(level.errors, []);
});

test('a solution entered as a file of its level, as solutions were kept before, is still that file', () => {
  const area: Settings = {
    ...settings(AREA.type),
    children: [{ id: 'b'.repeat(25), file: 'Atlas.Grid.slnx', name: 'Atlas.Grid', kind: SOLUTION.type }],
  };
  const level = readLevel('code', area, [file('Atlas.Grid.slnx')], [AREA, SOLUTION, PROJECT, PACKAGES]);
  assert.deepEqual(
    level.items.map(item => [item.id, item.disk, item.kind, item.folder]),
    [['b'.repeat(25), 'Atlas.Grid.slnx', SOLUTION.type, false]],
  );
  assert.deepEqual(level.errors, []);
});
