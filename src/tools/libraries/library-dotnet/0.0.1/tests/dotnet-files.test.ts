/* Solution and project files read and changed as splices: what is read of each, that a change touches only what it is
   about (the rest of the file, its comments and its indentation stay byte for byte), and what is wrong in a file. The
   xUnit tests of C# source, the diagnostics of a build and the results of a .trx are read as the runner says them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addCentralPackage,
  addFolder,
  addPackage,
  addProject,
  addProjectReference,
  centralFindings,
  diagnosticsOf,
  isRunnable,
  moveProject,
  outputTypeOf,
  readCsproj,
  readPackagesProps,
  readSlnx,
  removeCentralPackage,
  removeFolder,
  removePackage,
  removeProject,
  removeProjectReference,
  renameFolder,
  resultsOfTrx,
  setCentralVersion,
  setConfigurations,
  setManaged,
  setPackageVersion,
  setProperty,
  testsInSource,
  withoutPackageVersion,
} from '../public';
import { present } from '../../../../../core/platform/present';

const SOLUTION = `<Solution>
  <!-- the grid of Atlas -->
  <Folder Name="/src/">
    <Project Path="src/Atlas.Grid/Atlas.Grid.csproj" />
    <Project Path="src\\Atlas.Grid.App\\Atlas.Grid.App.csproj" Type="Classic C#" />
  </Folder>
  <Folder Name="/tests/">
    <Project Path="tests/Atlas.Grid.Tests/Atlas.Grid.Tests.csproj" />
  </Folder>
</Solution>
`;

test('a solution file is read: its folders, its projects with / in their paths, and the usual configurations', () => {
  const solution = readSlnx(SOLUTION);
  assert.deepEqual(
    solution.folders.map(one => one.name),
    ['/src/', '/tests/'],
  );
  assert.deepEqual(
    solution.projects.map(one => [one.path, one.folder]),
    [
      ['src/Atlas.Grid/Atlas.Grid.csproj', '/src/'],
      ['src/Atlas.Grid.App/Atlas.Grid.App.csproj', '/src/'],
      ['tests/Atlas.Grid.Tests/Atlas.Grid.Tests.csproj', '/tests/'],
    ],
  );
  assert.equal(present(solution.projects[1], 'solution.projects[1]').type, 'Classic C#');
  assert.deepEqual(solution.findings, []);
});

test('adding and removing a project changes its line alone', () => {
  const added = addProject(SOLUTION, 'src/Atlas.Grid.Cli/Atlas.Grid.Cli.csproj', '/src/');
  assert.equal(
    added,
    SOLUTION.replace(
      '    <Project Path="src\\Atlas.Grid.App\\Atlas.Grid.App.csproj" Type="Classic C#" />\n',
      '    <Project Path="src\\Atlas.Grid.App\\Atlas.Grid.App.csproj" Type="Classic C#" />\n    <Project Path="src/Atlas.Grid.Cli/Atlas.Grid.Cli.csproj" />\n',
    ),
  );
  assert.equal(removeProject(added, 'src/Atlas.Grid.Cli/Atlas.Grid.Cli.csproj'), SOLUTION);
  assert.throws(() => addProject(SOLUTION, 'src/Atlas.Grid/Atlas.Grid.csproj'), /in the solution already/);
  /* a folder that is not there is made with it */
  const tools = readSlnx(addProject(SOLUTION, 'tools/Gen/Gen.csproj', 'tools'));
  assert.deepEqual(tools.projects.at(-1), {
    ...tools.projects.at(-1),
    path: 'tools/Gen/Gen.csproj',
    folder: '/tools/',
  });
});

test('a project moves between folders with what its element said, and a removed folder leaves its projects', () => {
  const moved = readSlnx(moveProject(SOLUTION, 'src/Atlas.Grid.App/Atlas.Grid.App.csproj', ''));
  const app = present(
    moved.projects.find(one => one.path.endsWith('App.csproj')),
    "moved.projects.find(one => one.path.endsWith('App.csproj'))",
  );
  assert.equal(app.folder, '');
  assert.equal(app.type, 'Classic C#');
  const without = readSlnx(removeFolder(SOLUTION, '/tests/'));
  assert.deepEqual(
    without.folders.map(one => one.name),
    ['/src/'],
  );
  assert.equal(without.projects.length, 3);
  const renamed = readSlnx(renameFolder(addFolder(SOLUTION, '/src/libs/'), '/src/', '/source/'));
  assert.deepEqual(
    renamed.folders.map(one => one.name),
    ['/source/', '/tests/', '/source/libs/'],
  );
});

test('the configurations are written before what else the solution holds, and taken out where they are the usual', () => {
  const set = setConfigurations(SOLUTION, ['Debug', 'Release', 'Profile'], ['Any CPU', 'x64']);
  const read = readSlnx(set);
  assert.deepEqual(read.buildTypes, ['Debug', 'Release', 'Profile']);
  assert.deepEqual(read.platforms, ['Any CPU', 'x64']);
  assert.ok(
    set.includes(
      '<!-- the grid of Atlas -->\n  <Configurations>\n    <BuildType Name="Debug" />\n    <BuildType Name="Release" />\n    <BuildType Name="Profile" />\n    <Platform Name="Any CPU" />\n    <Platform Name="x64" />\n  </Configurations>\n  <Folder Name="/src/">',
    ),
  );
  assert.equal(setConfigurations(SOLUTION, ['Debug', 'Release'], ['Any CPU']), SOLUTION);
});

test('what is wrong in a solution file is said where it is written', () => {
  const twice = readSlnx('<Solution>\n  <Project Path="a/a.csproj" />\n  <Project Path="a\\a.csproj" />\n</Solution>');
  assert.match(present(twice.findings[0], 'twice.findings[0]').message, /twice, also on line 2/);
  assert.equal(present(twice.findings[0], 'twice.findings[0]').line, 3);
  assert.match(
    present(readSlnx('<Project />').findings[0], "readSlnx('<Project />').findings[0]").message,
    /root is <Project>/,
  );
  assert.match(
    present(readSlnx('<Solution>').findings[0], "readSlnx('<Solution>').findings[0]").message,
    /no well-formed XML/,
  );
});

const PROJECT = `<Project Sdk="Microsoft.NET.Sdk">

  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
  </PropertyGroup>

  <PropertyGroup Condition="'$(Configuration)' == 'Release'">
    <Optimize>true</Optimize>
  </PropertyGroup>

  <ItemGroup>
    <PackageReference Include="Serilog" Version="4.2.0" />
  </ItemGroup>

</Project>
`;

test('a project file is read: its Sdk, the properties that hold, those under a condition, and its references', () => {
  const project = readCsproj(PROJECT);
  assert.equal(project.sdk, 'Microsoft.NET.Sdk');
  assert.equal(project.properties.get('TargetFramework')?.value, 'net10.0');
  assert.equal(present(project.conditional[0], 'project.conditional[0]').name, 'Optimize');
  assert.deepEqual(
    project.packages.map(one => [one.name, one.version]),
    [['Serilog', '4.2.0']],
  );
  assert.equal(outputTypeOf(project), 'Library');
  assert.equal(isRunnable(project), false);
  assert.deepEqual(project.findings, []);
});

test('a property is set in its place, added to the first group without a condition, and taken away when emptied', () => {
  const changed = setProperty(PROJECT, 'Nullable', 'disable');
  assert.equal(changed, PROJECT.replace('<Nullable>enable</Nullable>', '<Nullable>disable</Nullable>'));
  const added = setProperty(PROJECT, 'OutputType', 'WinExe');
  assert.ok(added.includes('    <Nullable>enable</Nullable>\n    <OutputType>WinExe</OutputType>\n  </PropertyGroup>'));
  assert.equal(outputTypeOf(readCsproj(added)), 'WinExe');
  assert.equal(setProperty(added, 'OutputType', ''), PROJECT);
});

test('packages and project references are added to their groups and taken away with an empty group', () => {
  const added = addPackage(PROJECT, 'Polly', '8.5.0');
  assert.ok(
    added.includes(
      '    <PackageReference Include="Serilog" Version="4.2.0" />\n    <PackageReference Include="Polly" Version="8.5.0" />',
    ),
  );
  assert.equal(
    present(
      readCsproj(setPackageVersion(added, 'polly', '8.6.0')).packages[1],
      "readCsproj(setPackageVersion(added, 'polly', '8.6.0')).pa...",
    ).version,
    '8.6.0',
  );
  assert.equal(removePackage(added, 'Polly'), PROJECT);
  const referenced = addProjectReference(PROJECT, '../Atlas.Grid/Atlas.Grid.csproj');
  assert.ok(referenced.includes('<ProjectReference Include="..\\Atlas.Grid\\Atlas.Grid.csproj" />'));
  assert.equal(
    present(readCsproj(referenced).projects[0], 'readCsproj(referenced).projects[0]').path,
    '../Atlas.Grid/Atlas.Grid.csproj',
  );
  assert.equal(removeProjectReference(referenced, '../Atlas.Grid/Atlas.Grid.csproj'), PROJECT);
  assert.throws(() => addPackage(PROJECT, 'serilog'), /already/);
});

test('what is wrong in a project file is said: no target framework, an output type .NET does not know', () => {
  const wrong = readCsproj(
    '<Project Sdk="Microsoft.NET.Sdk">\n  <PropertyGroup>\n    <OutputType>App</OutputType>\n  </PropertyGroup>\n</Project>',
  );
  assert.deepEqual(
    wrong.findings.map(one => one.message.replace(/[:,].*$/, '')),
    ['It names no TargetFramework', 'App is no OutputType of .NET'],
  );
});

test('the xUnit tests of C# source are found with their full names, theories with their cases', () => {
  const tests = testsInSource(`using Xunit;

namespace Atlas.Grid.Tests;

public class MeterTests
{
    // [Fact] in a comment is no test
    [Fact]
    public void Reads_a_meter() { }

    [Theory]
    [InlineData(1, 2)]
    [InlineData(3, 4)]
    public async Task Adds(int a, int b) { await Task.Yield(); }

    [Fact(Skip = "Waits on the 2025 data")]
    public void Backtests() { }

    public class Nested
    {
        [Fact] public void Inner() { }
    }
}
`);
  assert.deepEqual(
    tests.map(one => [one.fullName, one.kind, one.cases.length, one.skip, one.line]),
    [
      ['Atlas.Grid.Tests.MeterTests.Reads_a_meter', 'fact', 0, undefined, 9],
      ['Atlas.Grid.Tests.MeterTests.Adds', 'theory', 2, undefined, 14],
      ['Atlas.Grid.Tests.MeterTests.Backtests', 'fact', 0, 'Waits on the 2025 data', 17],
      ['Atlas.Grid.Tests.MeterTests+Nested.Inner', 'fact', 0, undefined, 21],
    ],
  );
});

test('a build says its errors and warnings once each, and a .trx its results', () => {
  const said = diagnosticsOf(`  Atlas.Grid -> /x/bin/Atlas.Grid.dll
/x/src/Meter.cs(12,5): error CS0103: The name 'y' does not exist in the current context [/x/src/Atlas.Grid.csproj]
/x/src/Meter.cs(12,5): error CS0103: The name 'y' does not exist in the current context [/x/src/Atlas.Grid.csproj]
/x/src/Meter.cs(3,1): warning CS8618: Non-nullable property 'Id' must contain a non-null value. [/x/src/Atlas.Grid.csproj]
MSBUILD : error MSB1009: Project file does not exist.`);
  assert.deepEqual(
    said.map(one => [one.severity, one.code, one.file, one.line]),
    [
      ['error', 'CS0103', '/x/src/Meter.cs', 12],
      ['warning', 'CS8618', '/x/src/Meter.cs', 3],
      ['error', 'MSB1009', undefined, undefined],
    ],
  );
  const run = resultsOfTrx(`<?xml version="1.0" encoding="utf-8"?>
<TestRun xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010">
  <Results>
    <UnitTestResult testName="Atlas.Grid.Tests.MeterTests.Reads_a_meter" duration="00:00:00.0123000" outcome="Passed" />
    <UnitTestResult testName="Atlas.Grid.Tests.MeterTests.Adds(a: 1, b: 2)" duration="00:00:01.5000000" outcome="Failed">
      <Output><ErrorInfo><Message>Assert.Equal() Failure</Message><StackTrace>at MeterTests.Adds()</StackTrace></ErrorInfo></Output>
    </UnitTestResult>
    <UnitTestResult testName="Atlas.Grid.Tests.MeterTests.Backtests" outcome="NotExecuted" />
  </Results>
</TestRun>`);
  assert.deepEqual([run.passed, run.failed, run.skipped], [1, 1, 1]);
  assert.equal(present(run.results[1], 'run.results[1]').ms, 1500);
  assert.equal(present(run.results[1], 'run.results[1]').message, 'Assert.Equal() Failure');
});

const CENTRAL = `<Project>
  <PropertyGroup>
    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>
    <XunitVersion>2.9.2</XunitVersion>
  </PropertyGroup>
  <!-- what the tests need -->
  <ItemGroup>
    <PackageVersion Include="xunit" Version="$(XunitVersion)" />
    <PackageVersion Include="Moq"><Version>4.20.0</Version></PackageVersion>
    <GlobalPackageReference Include="Nerdbank.GitVersioning" Version="3.7.115" />
    <PackageVersion Include="System.Text.Json" Version="8.0.5" Condition="'$(TargetFramework)' == 'net8.0'" />
  </ItemGroup>
</Project>
`;

test('a file of central versions says the version of each package as it holds', () => {
  const props = readPackagesProps(CENTRAL);
  assert.equal(props.managed, true);
  assert.deepEqual(props.findings, []);
  assert.deepEqual(
    props.packages.map(one => [one.name, one.version, one.property, one.global, !!one.condition]),
    [
      ['xunit', '2.9.2', 'XunitVersion', false, false],
      ['Moq', '4.20.0', undefined, false, false],
      ['Nerdbank.GitVersioning', '3.7.115', undefined, true, false],
      ['System.Text.Json', '8.0.5', undefined, false, true],
    ],
  );
});

test('a change of a file of central versions touches only what it is about', () => {
  assert.equal(setCentralVersion(CENTRAL, 'XUNIT', '2.9.3'), CENTRAL.replace('2.9.2', '2.9.3'));
  assert.equal(setCentralVersion(CENTRAL, 'Moq', '4.20.72'), CENTRAL.replace('4.20.0', '4.20.72'));
  const added = addCentralPackage(CENTRAL, 'Serilog', '4.3.0');
  assert.match(added, /\n {4}<PackageVersion Include="Serilog" Version="4\.3\.0" \/>\n/);
  assert.equal(removeCentralPackage(added, 'Serilog'), CENTRAL);
  assert.equal(readPackagesProps(setManaged(CENTRAL, false)).managed, false);
  assert.throws(() => addCentralPackage(CENTRAL, 'xunit', '2.9.3'), /already/);
  assert.throws(() => setCentralVersion(CENTRAL, 'System.Text.Json', '9.0.0'), /under the condition/);
  assert.throws(() => setCentralVersion(CENTRAL, 'Moq', 'newest'), /no version of a NuGet package/);
});

test('a project beside a file of central versions says no version of its own', () => {
  const project = (packages: string) => readCsproj(`<Project><ItemGroup>${packages}</ItemGroup></Project>`);
  const props = readPackagesProps(CENTRAL);
  const said = (packages: string) => centralFindings(project(packages), props).map(one => one.message.slice(0, 6));
  assert.deepEqual(said('<PackageReference Include="xunit" />'), []);
  assert.deepEqual(said('<PackageReference Include="xunit" Version="2.9.3" />'), ['NU1008']);
  assert.deepEqual(said('<PackageReference Include="Serilog" />'), ['NU1010']);
  assert.deepEqual(said('<PackageReference Include="xunit" VersionOverride="2.9.3" />'), []);
  const text = '<Project><ItemGroup><PackageReference Include="xunit" Version="2.9.3" /></ItemGroup></Project>';
  assert.equal(
    withoutPackageVersion(text, 'xunit'),
    '<Project><ItemGroup><PackageReference Include="xunit" /></ItemGroup></Project>',
  );
});

test('a build that writes a very long line is read at once', () => {
  const started = performance.now();
  assert.deepEqual(diagnosticsOf(`a: ${' '.repeat(200_000)}x`), []);
  assert.ok(performance.now() - started < 1000);
});

test('a solution folder that is made for a project takes any name', () => {
  for (const name of ['R&D "new" <x>', 'Ünïcode']) {
    const added = addProject(SOLUTION, 'src/Lab/Lab.csproj', name);
    const read = readSlnx(added);
    assert.equal(read.document.fault, undefined, added);
    assert.ok(
      read.folders.some(folder => folder.name === `/${name}/`),
      added,
    );
    const moved = readSlnx(moveProject(SOLUTION, 'src/Atlas.Grid/Atlas.Grid.csproj', name));
    assert.ok(moved.folders.some(folder => folder.name === `/${name}/`));
  }
});
