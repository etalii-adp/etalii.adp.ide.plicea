/* What a .NET project offers the agent and the Problems: the agent reads the project in words and changes its
   properties, packages and references through the same splices the designer makes, every parameter typed; the checks
   say what is wrong on its line, and a project reference that leads nowhere. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCsproj, newEmptyFile, newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { checks as checksOf } from '../service/checks/checks';
import type { Finding } from '../../../../../core/platform/service/statement';

/* the checks' findings, each as a finding with its severity and message */
const checks = async (...args: Parameters<typeof checksOf>): Promise<Finding[]> =>
  (await checksOf(...args)).map(
    one => (typeof one === 'string' ? { severity: 'error', message: one } : one) as Finding,
  );
import {
  isRunnable,
  isTestProject,
  outputTypeOf,
  propertyOf,
  readCsproj,
} from '../../../../libraries/library-dotnet/0.0.1/public';
import { present } from '../../../../../core/platform/present';

const run = (doc: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};

test('every function says what it does and asks for typed values, never a text of JSON', () => {
  assert.ok(agent.functions.length >= 6);
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties ?? {})) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent sets properties, adds packages and references, and takes them away again', () => {
  const start = newEmptyFile();
  assert.match(agent.describe(start), /built as Library for net10\.0/);
  const exe = present(
    run(start, 'set_property', { name: 'OutputType', value: 'Exe' }).document,
    "run(start, 'set_property', { name: 'OutputType', value: '...",
  );
  assert.equal(propertyOf(readCsproj(exe), 'OutputType'), 'Exe');
  const packed = present(
    run(exe, 'add_package', { package: 'Serilog', version: '4.3.0' }).document,
    "run(exe, 'add_package', { package: 'Serilog', version: '4...",
  );
  assert.equal(readCsproj(packed).packages[0]?.version, '4.3.0');
  const newer = present(
    run(packed, 'set_package_version', { package: 'Serilog', version: '4.3.1' }).document,
    "run(packed, 'set_package_version', { package: 'Serilog', ...",
  );
  assert.equal(readCsproj(newer).packages[0]?.version, '4.3.1');
  const referenced = present(
    run(newer, 'add_project_reference', { project: '../Core/Core.csproj' }).document,
    "run(newer, 'add_project_reference', { project: '../Core/C...",
  );
  assert.deepEqual(
    readCsproj(referenced).projects.map(one => one.path.replaceAll('\\', '/')),
    ['../Core/Core.csproj'],
  );
  const back = present(
    run(
      present(
        run(referenced, 'remove_project_reference', { project: '../Core/Core.csproj' }).document,
        "run(referenced, 'remove_project_reference', { project: '....",
      ),
      'remove_package',
      { package: 'Serilog' },
    ).document,
    "run( present(run(referenced, 'remove_project_reference', ...",
  );
  assert.equal(readCsproj(back).packages.length, 0);
  assert.equal(readCsproj(back).projects.length, 0);
  const gone = present(
    run(back, 'set_property', { name: 'OutputType', value: '' }).document,
    "run(back, 'set_property', { name: 'OutputType', value: ''...",
  );
  assert.equal(propertyOf(readCsproj(gone), 'OutputType'), undefined);
});

test('the checks say what is wrong, where, and a reference to a project that is not there', async () => {
  assert.deepEqual(await checks({ text: newExampleFile() }), []);
  const broken = newEmptyFile().replace(/<TargetFramework>[^<]*<\/TargetFramework>/, '');
  const found = await checks({ text: broken });
  assert.ok(found.some(one => one.severity === 'error' && one.message.includes('TargetFramework')));
  const referencing = present(
    run(newEmptyFile(), 'add_project_reference', { project: '../Gone/Gone.csproj' }).document,
    "run(newEmptyFile(), 'add_project_reference', { project: '...",
  );
  const missing = await checks({ text: referencing, beside: () => Promise.resolve(undefined) });
  assert.ok(missing.some(one => one.message.includes('Gone.csproj, which is not there')));
  const there = await checks({ text: referencing, beside: () => Promise.resolve('<Project />') });
  assert.ok(!there.some(one => one.message.includes('not there')));
});

test('a new project of xUnit tests is a project of tests, and a WinForms one runs', () => {
  assert.equal(isTestProject(readCsproj(newCsproj('xunit'))), true);
  const forms = readCsproj(newCsproj('winforms'));
  assert.equal(outputTypeOf(forms), 'WinExe');
  assert.equal(isRunnable(forms), true);
  assert.deepEqual(readCsproj(newCsproj('console')).findings, []);
});

test('a project below a Directory.Packages.props is held to the versions it says', async () => {
  const props =
    '<Project><PropertyGroup><ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally></PropertyGroup><ItemGroup><PackageVersion Include="Serilog" Version="4.3.0" /></ItemGroup></Project>';
  /* two folders up, as at the top of a solution */
  const beside = (path: string) => Promise.resolve(path === '../../Directory.Packages.props' ? props : undefined);
  const central = present(
    run(newEmptyFile(), 'add_package', { package: 'Serilog' }).document,
    "run(newEmptyFile(), 'add_package', { package: 'Serilog' })",
  );
  assert.deepEqual(await checks({ text: central, beside }), []);
  const own = present(
    run(newEmptyFile(), 'add_package', { package: 'Serilog', version: '4.3.0' }).document,
    "run(newEmptyFile(), 'add_package', { package: 'Serilog', version: ...",
  );
  const found = await checks({ text: own, beside });
  assert.ok(found.some(one => one.severity === 'error' && one.message.startsWith('NU1008')));
});
