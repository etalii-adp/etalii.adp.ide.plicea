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
import { callsOf } from '../../src/tools/ide/ide-io/0.0.1/service/calls-of';
import { files } from '../../src/tools/ide/ide-io/0.0.1/service/public';
import { loopbackOf, networkOf, processesOf } from '../../src/tools/ide/ide-io/0.0.1/service/processes-of';
import { standIn } from '../support/stand-in';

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
  NODES[id] ? standIn<Node>({ id, path: 'run', found: { name: NODES[id].name } }) : undefined;
const disk = standIn<Parameters<typeof callTools>[0]>({
  node: nodeOf,
  levelsRead: () => Promise.resolve(undefined),
  kind: (node: Node) => ({ type: NODES[node.id]?.type ?? '' }),
});
const hostOf = (node: Node): Promise<ToolServiceHost> =>
  Promise.resolve({
    item: node.id,
    project: 'project',
    account: 'account',
    secret: () => Promise.resolve(undefined),
    setting: () => Promise.resolve(undefined),
    settingOf: () => Promise.resolve(undefined),
    kept: () => Promise.resolve(null),
    keep: () => Promise.resolve(undefined),
    forget: () => Promise.resolve(undefined),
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
      ...callsOf(one),
      connect: loopbackOf(one).connect,
    }),
  });

test('the calls the agent may make are functions on an item of their kind, named after its agent form', async () => {
  const tools = callTools(disk, hostOf, ['adp/code-nodejs-project']);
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
  const withTools = standIn<Parameters<typeof callTools>[0]>({
    ...disk,
    node: (id: string) => {
      const node = nodeOf(id);
      const tools = id.startsWith('project') ? ['adp/code-net-analysis-sonar'] : [];
      return node && { ...node, found: { ...node.found, tools } };
    },
  });
  const findings = callTools(withTools, hostOf).find(one => one.name === 'sonar_findings');
  assert.ok(findings, 'the agent has the function');
  await assert.rejects(
    Promise.resolve(findings.run({ item: 'package0000000000000000000' })),
    /\.NET Sonar analysis is not added to "run"/,
  );
  /* it answers for the item it was added to, which has no analysis yet */
  const answer = await findings.run({ item: 'project0000000000000000000' }).catch((error: unknown) => String(error));
  assert.doesNotMatch(JSON.stringify(answer), /is not added/);
});
