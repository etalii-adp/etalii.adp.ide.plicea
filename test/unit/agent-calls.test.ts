/* The calls of a tool's service the agent may make too (src/core/service/workspace/agent/calls.ts): offered as functions
   on an item of the tool's kind, named after its agent form, given the item beside what the call takes, refused for an
   item of another kind, and run with what the tool may reach for that item: here a script of a real package of
   Node.js, run to its end. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolServiceHost } from '../../src/core/platform/service/tool-service';
import { callTools } from '../../src/core/service/workspace/agent/calls';
import type { Node } from '../../src/core/service/workspace/nodes';
import { files, loopbackOf, networkOf, processesOf } from '../../src/tools/ide/ide-io/0.0.1/service/public';

let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-agent-calls-'));
  await writeFile(join(root, 'package.json'), JSON.stringify({ name: 'run', scripts: { start: 'node main.ts' } }));
  await writeFile(join(root, 'main.ts'), "const said: string = 'result 4';\nconsole.log(said);\n");
  await mkdir(join(root, 'node_modules'));
});
after(async () => {
  await rm(root, { recursive: true, force: true });
});

/* a project of two items: a Node.js project and a .NET project */
const NODES: Record<string, { name: string; type: string }> = {
  package0000000000000000000: { name: 'run', type: 'adp/code-nodejs-project@0.0.1' },
  project0000000000000000000: { name: 'Atlas.Grid', type: 'adp/code-net-project@0.0.1' },
};
const nodeOf = (id: string): Node | undefined =>
  NODES[id] ? ({ id, path: 'run', found: { name: NODES[id].name } } as unknown as Node) : undefined;
const disk = {
  node: nodeOf,
  levelsRead: async () => undefined,
  kind: (node: Node) => ({ type: NODES[node.id]?.type ?? '' }),
} as unknown as Parameters<typeof callTools>[0];
const hostOf = async (node: Node): Promise<ToolServiceHost> => ({
  item: node.id,
  project: 'project',
  account: 'account',
  secret: async () => undefined,
  setting: async () => undefined,
  settingOf: async () => undefined,
  kept: async () => null,
  keep: async () => undefined,
  forget: async () => undefined,
  push: () => undefined,
  offered: { ownComputer: true, online: false, processes: true, network: true },
  where: { root, file: join(root, 'package.json') },
  io: one => ({
    home: tmpdir(),
    files,
    run: processesOf(one).run,
    start: processesOf(one).start,
    locate: processesOf(one).locate,
    ask: networkOf(one).ask,
    connect: loopbackOf(one).connect,
  }),
});

test('the calls the agent may make are functions on an item of their kind, named after its agent form', async () => {
  const tools = callTools(disk, hostOf, 'adp/code-nodejs-project');
  const named = (name: string) => tools.find(one => one.name === name);
  const debug = named('nodejs_project_debug_start');
  assert.ok(debug, 'the agent debugs a Node.js project');
  assert.deepEqual(debug.parameters.required, ['item']);
  assert.ok('breakpoints' in debug.parameters.properties && 'script' in debug.parameters.properties);
  assert.equal(debug.deferrable, false, 'the functions of the tool in focus are shown');
  assert.equal(named('dotnet_project_debug_start')?.deferrable, true);
  /* what the page alone asks is not offered */
  assert.equal(named('nodejs_project_debugAsk'), undefined);
  assert.equal(named('nodejs_project_run'), undefined);

  const run = named('nodejs_project_run_program');
  assert.ok(run);
  const ran = await run.run({ item: 'package0000000000000000000', script: 'start', seconds: 60 });
  assert.match(ran.said, /The script start ended with exit code 0/, ran.said);
  assert.match(ran.said, /result 4/, ran.said);
  assert.match(ran.step ?? '', /: run$/);

  await assert.rejects(run.run({ item: 'project0000000000000000000', script: 'start' }), /is no Node\.JS Project/);
  await assert.rejects(run.run({ item: 'gone', script: 'start' }), /No item has the id "gone"/);
});

test('the calls of a tool without a kind are functions on the items it was added to, and refused for another', async () => {
  const added = {
    type: 'adp/code-net-analysis-sonar',
    called: 'code-net-analysis-sonar',
    name: 'sonar',
    label: '.NET Sonar analysis',
    calls: {
      look: {
        title: 'Look',
        arguments: { type: 'object' as const, properties: {} },
        run: (_: unknown, host: ToolServiceHost) => ({ of: host.item }),
        agent: {
          description: 'Looks.',
          meta: { title: 'Look', effect: { does: 'reads' as const } },
          said: (answer: unknown) => JSON.stringify(answer),
        },
      },
    },
    configured: [],
  };
  const withTools = {
    ...disk,
    toolsOf: (node: Node) => (node.id.startsWith('project') ? [added.type] : []),
  } as unknown as Parameters<typeof callTools>[0];
  const look = callTools(withTools, hostOf, undefined, undefined, [added]).find(one => one.name === 'sonar_look');
  assert.ok(look, 'the agent has the function');
  const answer = await look.run({ item: 'project0000000000000000000' });
  assert.match(String((answer as { said: string }).said), /project0/);
  await assert.rejects(Promise.resolve(look.run({ item: 'package0000000000000000000' })), /is not added to "run"/);
});
