/* What the agent may ask a language service (etalii.adp spec 126, story 9, contracts/agent.md), with the language of the
   tests: it reads what was found, asks what a name is, where it is defined and where it is used, and renames it in
   every file as one step; where the language service is not installed, switched off or waits for the project to be
   trusted, every function says so and does nothing; and no function installs a program, trusts a project or changes
   what a language service may send (FR-042, FR-043). */
import '../../../../../../test/support/with-test-tools';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, test } from 'node:test';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { callTools } from '../../../../../core/service/workspace/agent/calls';
import type { Node } from '../../../../../core/service/workspace/nodes';
import { languageCalls, languageDisposed } from '../public';
import { heard, hostOf, until, type Heard } from './support';
import { said } from '../../../../../../test/support/tools/test-language/0.0.1/service/service';
import { standIn } from '../../../../../../test/support/stand-in';
import { present } from '../../../../../core/platform/present';

const TEXTS = { 'a.tl': 'def alpha\nuse alpha twice alpha\nwrong\n', 'lib/b.tl': 'use alpha here\n' } as const;
let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-agent-language-'));
  await mkdir(join(root, 'lib'));
});
after(async () => {
  await rm(root, { recursive: true, force: true });
});
afterEach(() => {
  languageDisposed(said);
});

/* a project of one element, its root, whose files the language of the tests serves */
const ROOT = standIn<Node>({ id: 'root', path: '', found: { name: 'Project' } });
const disk = standIn<Parameters<typeof callTools>[0]>({
  node: () => undefined,
  levelsRead: () => Promise.resolve(undefined),
  kind: () => ({ type: '' }),
  at: (path: string) => (path === '' ? ROOT : undefined),
  root: ROOT,
});

/* the functions of the language the agent is offered in a project, by what follows the name of the tool; `host` is
   what a call of them runs with, and `rewritten` the steps of the history they made */
async function agentOf(project: string, with_: Partial<ToolServiceHost> = {}, to: Heard = heard()) {
  for (const [name, text] of Object.entries(TEXTS)) {
    await writeFile(join(root, name), text);
  }
  const rewritten: string[] = [];
  const host: ToolServiceHost = {
    ...hostOf(root, to, project),
    text: async address => readFile(join(root, address), 'utf8').catch(() => undefined),
    rewrite: async (label, texts) => {
      rewritten.push(label);
      for (const [address, text] of Object.entries(texts)) {
        await writeFile(join(root, address), text);
      }
    },
    ...with_,
  };
  const tools = callTools(disk, () => Promise.resolve(host)).filter(tool => tool.name.startsWith('testlanguage_'));
  const ask = async (name: string, args: Record<string, unknown> = {}): Promise<string> => {
    const tool = tools.find(one => one.name === `testlanguage_${name}`);
    assert.ok(tool, `the agent is offered no ${name}`);
    return (await tool.run(args)).said;
  };
  /* the files are shown to the language service, as a page that opened them tells it */
  const shown = async (): Promise<void> => {
    for (const [file, text] of Object.entries(TEXTS)) {
      await present(languageCalls(said).opened, 'languageCalls(said).opened').run({ file, text, version: 1 }, host);
    }
  };
  const onDisk = async (): Promise<Record<string, string>> =>
    Object.fromEntries(
      await Promise.all(
        Object.keys(TEXTS).map(async name => [name, await readFile(join(root, name), 'utf8')] as const),
      ),
    );
  return { tools, ask, shown, onDisk, rewritten, to };
}
const AT = { file: 'a.tl', line: 2, column: 6 };

test('the agent reads what was found, what a name is, where it is defined and used, and renames it as one step', async () => {
  const { ask, shown, onDisk, rewritten, to } = await agentOf('asks');
  await shown();
  await until(() => to.found.get('Test language')?.size === 1, 'the finding');
  assert.equal(await ask('findings', { path: '' }), 'a.tl:3:1: error: This is wrong. [T001]');
  assert.equal(await ask('findings', { path: 'lib' }), 'The Test language language service found nothing there.');
  assert.equal(await ask('describe', AT), '**alpha** has 5 letters');
  assert.equal(await ask('definition', AT), 'a.tl:1:5');
  assert.equal(
    await ask('uses', AT),
    [
      'a.tl:1:5: def alpha',
      'a.tl:2:5: use alpha twice alpha',
      'a.tl:2:17: use alpha twice alpha',
      'lib/b.tl:1:5: use alpha here',
    ].join('\n'),
  );
  assert.match(await ask('state'), /^The Test language language service runs \(version 1\.0\.0\)\. It answers: /);

  /* a rename that is not applied changes nothing, and one that is changes every file in one step */
  assert.equal(
    await ask('rename', { ...AT, to: 'omega', apply: false }),
    'Would change 2 files:\na.tl: 3 places\nlib/b.tl: 1 place',
  );
  assert.deepEqual(await onDisk(), TEXTS);
  assert.deepEqual(rewritten, []);
  assert.equal(
    await ask('rename', { ...AT, to: 'omega', apply: true }),
    'Changed 2 files:\na.tl: 3 places\nlib/b.tl: 1 place',
  );
  assert.deepEqual(await onDisk(), {
    'a.tl': 'def omega\nuse omega twice omega\nwrong\n',
    'lib/b.tl': 'use omega here\n',
  });
  assert.deepEqual(rewritten, ['Rename to omega']);
});

/* every function says how the language service is and does nothing: no file is changed. A language service is tried
   when it is first asked something, so its state is asked last. */
async function saysOnly(agent: Awaited<ReturnType<typeof agentOf>>, sentence: RegExp): Promise<void> {
  const { ask, onDisk, rewritten } = agent;
  for (const [name, args] of [
    ['describe', AT],
    ['definition', AT],
    ['uses', AT],
    ['findings', { path: '' }],
    ['state', {}],
  ] as const) {
    assert.match(await ask(name, args), sentence, name);
  }
  await assert.rejects(ask('rename', { ...AT, to: 'omega', apply: true }), (error: Error) => {
    assert.match(error.message, sentence);
    assert.match(error.message, /Nothing was changed\.$/);
    return true;
  });
  assert.deepEqual(await onDisk(), TEXTS);
  assert.deepEqual(rewritten, []);
}

test('where the language service is not installed, the agent is told so by every function', async () => {
  const agent = await agentOf('none', {
    offered: { ownComputer: false, online: false, processes: false, network: false },
  });
  await saysOnly(agent, /^The Test language language service is not installed\./);
});

test('where the language service is switched off, the agent is told so by every function', async () => {
  const to = heard();
  to.settings.on = false;
  await saysOnly(await agentOf('off', {}, to), /^The Test language language service is switched off\./);
});

test('where the project is not trusted, the agent is told so by every function, and cannot trust it', async t => {
  const program = said.program as { runsCode?: true };
  program.runsCode = true;
  t.after(() => {
    delete program.runsCode;
  });
  let answers = 0;
  const agent = await agentOf('untrusted', {
    trust: {
      answered: () => Promise.resolve(false),
      answer: () => {
        answers++;
        return Promise.resolve();
      },
    },
  });
  await saysOnly(agent, /^The Test language language service waits for the project to be trusted\./);
  assert.equal(answers, 0, 'a function of the agent answered the question of trust');
});

test('the agent is offered what reads, the rename and the fix alone: nothing installs, trusts or restarts', async () => {
  const { tools } = await agentOf('offered');
  assert.deepEqual(tools.map(tool => tool.name.replace('testlanguage_', '')).sort(), [
    'definition',
    'describe',
    'findings',
    'fix',
    'fixes',
    'rename',
    'served',
    'state',
    'uses',
  ]);
  for (const tool of tools) {
    assert.equal(tool.effect?.does, /_(rename|fix)$/.test(tool.name) ? 'changes' : 'reads', tool.name);
    assert.doesNotMatch(
      `${tool.name} ${tool.title} ${tool.description}`,
      /install|trust|telemetry|restart/i,
      tool.name,
    );
    assert.equal(tool.deferrable, true, 'with tool search on, its functions are deferred as any other tool');
  }
});
