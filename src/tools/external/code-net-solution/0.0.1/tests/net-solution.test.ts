/* What a .NET solution offers the agent and the Problems: the agent reads the solution in words and changes its
   projects, folders and configurations through the same splices the designer makes, every parameter typed; the checks
   say what is wrong on its line, and a project that is not there. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { checks as checksOf } from '../service/checks/checks';
import type { Finding } from '../../../../../core/platform/service/statement';

/* the checks' findings, each as a finding with its severity and message */
const checks = async (...args: Parameters<typeof checksOf>): Promise<Finding[]> =>
  (await checksOf(...args)).map(
    one => (typeof one === 'string' ? { severity: 'error', message: one } : one) as Finding,
  );
import { readSlnx } from '../../../../libraries/library-dotnet/0.0.1/public';
import { present } from '../../../../../core/platform/present';

const run = (doc: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};

test('every function says what it does and asks for typed values, never a text of JSON', () => {
  assert.equal(agent.functions.length, 8);
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties ?? {})) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent adds projects into folders, moves, names and takes them away, and sets the configurations', () => {
  assert.match(agent.describe(newExampleFile()), /0 projects[\s\S]*Solution folders: \/src\/\./);
  const one = present(
    run(newEmptyFile(), 'add_project', { project: 'src/Grid/Grid.csproj', folder: 'src' }).document,
    "run(newEmptyFile(), 'add_project', { project: 'src/Grid/G...",
  );
  assert.deepEqual(
    readSlnx(one).projects.map(project => [project.path, project.folder]),
    [['src/Grid/Grid.csproj', '/src/']],
  );
  const two = present(
    run(one, 'add_project', { project: 'tests/Grid.Tests/Grid.Tests.csproj' }).document,
    "run(one, 'add_project', { project: 'tests/Grid.Tests/Grid...",
  );
  const moved = present(
    run(two, 'move_project', {
      project: 'tests/Grid.Tests/Grid.Tests.csproj',
      folder: '/tests/',
    }).document,
    "run(two, 'move_project', { project: 'tests/Grid.Tests/Gri...",
  );
  assert.equal(readSlnx(moved).projects.find(project => project.path.startsWith('tests'))?.folder, '/tests/');
  const named = present(
    run(moved, 'set_display_name', { project: 'src/Grid/Grid.csproj', name: 'Grid' }).document,
    "run(moved, 'set_display_name', { project: 'src/Grid/Grid....",
  );
  assert.equal(readSlnx(named).projects[0]?.displayName, 'Grid');
  const renamed = present(
    run(named, 'rename_folder', { folder: '/tests/', to: '/test/' }).document,
    "run(named, 'rename_folder', { folder: '/tests/', to: '/te...",
  );
  assert.ok(readSlnx(renamed).folders.some(folder => folder.name === '/test/'));
  const flat = present(
    run(renamed, 'remove_folder', { folder: '/test/' }).document,
    "run(renamed, 'remove_folder', { folder: '/test/' }).document",
  );
  assert.equal(readSlnx(flat).projects.find(project => project.path.startsWith('tests'))?.folder, '');
  const configured = present(
    run(flat, 'set_configurations', {
      build_types: ['Debug', 'Release', 'Staging'],
      platforms: ['Any CPU', 'x64'],
    }).document,
    "run(flat, 'set_configurations', { build_types: ['Debug', ...",
  );
  assert.deepEqual(readSlnx(configured).buildTypes, ['Debug', 'Release', 'Staging']);
  assert.deepEqual(readSlnx(configured).platforms, ['Any CPU', 'x64']);
  const fewer = present(
    run(configured, 'remove_project', { project: 'src/Grid/Grid.csproj' }).document,
    "run(configured, 'remove_project', { project: 'src/Grid/Gr...",
  );
  assert.equal(readSlnx(fewer).projects.length, 1);
});

test('the checks say what is wrong, where, and a project that is not there', async () => {
  assert.deepEqual(await checks({ text: newExampleFile() }), []);
  const twice = present(
    run(
      present(
        run(newEmptyFile(), 'add_project', { project: 'a/A.csproj' }).document,
        "run(newEmptyFile(), 'add_project', { project: 'a/A.csproj...",
      ),
      'add_project',
      {
        project: 'b/B.csproj',
      },
    ).document,
    "run(present(run(newEmptyFile(), 'add_project', { project:...",
  ).replace('b/B.csproj', 'a/A.csproj');
  assert.ok((await checks({ text: twice })).some(one => one.severity === 'error' && one.message.includes('twice')));
  const named = present(
    run(newEmptyFile(), 'add_project', { project: 'gone/Gone.csproj' }).document,
    "run(newEmptyFile(), 'add_project', { project: 'gone/Gone....",
  );
  const missing = await checks({ text: named, beside: () => Promise.resolve(undefined) });
  assert.ok(missing.some(one => one.message.includes('gone/Gone.csproj, which is not there')));
  const there = await checks({ text: named, beside: () => Promise.resolve('<Project />') });
  assert.ok(!there.some(one => one.message.includes('not there')));
});
