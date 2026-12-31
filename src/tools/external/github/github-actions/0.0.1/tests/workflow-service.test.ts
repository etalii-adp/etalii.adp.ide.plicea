/* What the GitHub Actions canvas offers the agent (service/agent/agent.ts), Link (service/items/items.ts) and the
   Problems (service/checks/checks.ts), and how the cards are laid out (client/layout.ts): the workflow in words, the
   functions that change it, each refusing a mistake in words before anything changes, its jobs as Link lists them, and
   what GitHub would refuse, at its line. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { userTools } from '../../../../../../core/loader/set';
import { present } from '../../../../../../core/platform/present';
import { columnsOf, laidOut } from '../client/layout';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { readWorkflow } from '../format/read-workflow';
import { tool } from '../service/service';
import { checks } from '../service/checks/checks';
import { items } from '../service/items/items';
import { standIn } from '../../../../../../../test/support/stand-in';

/* what the agent is offered is the tool's own, with its notes */
const { agent } = tool;
const PLICEA = '.github/workflows';
const ATLAS = 'examples/atlas-platform/.github/workflows';
const read = (folder: string, name: string): string => readFileSync(`${folder}/${name}.yml`, 'utf8');
const RELEASE = read(ATLAS, 'release');

const run = (text: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(text, args);
};
const after = (text: string, name: string, args: Record<string, unknown>): string =>
  present(run(text, name, args).document, name);
const job = (text: string, id: string) => present(readWorkflow(text).byId.get(id), id);
const wrong = async (text: string, beside?: (name: string) => Promise<string | undefined>): Promise<string[]> =>
  (await checks(standIn({ text, beside }))).map(one =>
    typeof one === 'string' ? one : `${one.line ?? 0}: ${one.message}`,
  );

test('nothing is wrong with the workflows of Plicea and of the Atlas example, or with a new one', async () => {
  for (const folder of [PLICEA, ATLAS]) {
    const beside = (name: string): Promise<string> => Promise.resolve(readFileSync(`${folder}/${name}`, 'utf8'));
    for (const name of readdirSync(folder).filter(one => one.endsWith('.yml'))) {
      assert.deepEqual(await wrong(readFileSync(`${folder}/${name}`, 'utf8'), beside), [], `${folder}/${name}`);
    }
  }
  assert.deepEqual(await wrong(newExampleFile('Nightly: main')), []);
  assert.equal(readWorkflow(newExampleFile('Nightly: main')).name, 'Nightly: main');
  assert.equal(readWorkflow(newEmptyFile('Later')).broken, undefined);
});

test('the six workflows of the Atlas example name nothing of Plicea, whose they were', () => {
  const names = (folder: string): string[] => readdirSync(folder).filter(one => one.endsWith('.yml'));
  assert.equal(names(ATLAS).length, 6);
  for (const name of names(ATLAS)) {
    assert.doesNotMatch(readFileSync(`${ATLAS}/${name}`, 'utf8'), /plicea|@etalii|adp-plicea/i, name);
  }
});

test('what GitHub would refuse is found, at its line', async () => {
  const found = await wrong(
    'on: push\njobs:\n  a:\n    needs: nowhere\n    runs-on: ubuntu-latest\n    steps:\n      - run: ls\n',
  );
  assert.equal(found.length, 1);
  assert.match(present(found[0], 'the finding'), /^4: .*nowhere/);
  assert.equal((await wrong('on: [push\n')).length, 1);
  const calls = 'on: push\njobs:\n  a:\n    uses: ./.github/workflows/other.yml\n';
  assert.deepEqual(await wrong(calls, () => Promise.resolve(undefined)), [
    '4: a calls other.yml, and there is no such file beside this one.',
  ]);
  assert.match((await wrong(calls, () => Promise.resolve(newExampleFile('Other')))).join(), /has no workflow_call/);
});

test('the agent reads a workflow as its events, jobs and steps, and every function says what it does', () => {
  assert.ok(agent.functions.every(one => one.meta?.title && one.meta.effect));
  assert.ok(Object.values(userTools().agents ?? {}).includes(agent as never));
  const described = agent.describe(RELEASE);
  assert.match(described, /^The workflow "Release" has 4 jobs\.\nIt is started by: push/);
  assert.match(described, /Make the release of the tag, with the downloads/);
});

test('the agent adds a job with its steps, changes them and takes them away, and the rest of the file stays', () => {
  const added = after(RELEASE, 'add_job', {
    job: 'tell',
    name: 'Tell the team',
    needs: ['production'],
    steps: [{ name: 'Say it', run: 'echo "Released"' }],
  });
  assert.deepEqual(
    [job(added, 'tell').title, job(added, 'tell').needs, job(added, 'tell').steps.map(one => one.title)],
    ['Tell the team', ['production'], ['Say it']],
  );
  assert.ok(added.startsWith(RELEASE.trimEnd()));
  const more = after(added, 'add_step', { job: 'tell', position: 1, uses: 'actions/checkout@v7' });
  const moved = after(more, 'move_step', { job: 'tell', step: 1, position: 2 });
  assert.deepEqual(
    job(moved, 'tell').steps.map(one => one.title),
    ['Say it', 'actions/checkout'],
  );
  const changed = after(moved, 'change_step', {
    job: 'tell',
    step: 1,
    env: [{ name: 'TAG', value: '${{ github.ref }}' }],
  });
  assert.match(changed, /TAG: \$\{\{ github\.ref \}\}/);
  assert.equal(after(changed, 'remove_job', { job: 'tell' }), RELEASE);
  const scheduled = after(RELEASE, 'set_trigger', {
    event: 'schedule',
    filters: [{ filter: 'cron', values: ['0 3 * * 1'] }],
  });
  assert.deepEqual(
    readWorkflow(scheduled).triggers.map(one => one.event),
    ['push', 'schedule'],
  );
  assert.equal(readWorkflow(after(scheduled, 'remove_trigger', { event: 'schedule' })).triggers.length, 1);
});

test('a mistake of the agent is answered in words and changes nothing', () => {
  assert.throws(
    () => run(RELEASE, 'add_step', { job: 'nowhere', run: 'ls' }),
    /There is no job nowhere\. The jobs are/,
  );
  assert.throws(() => run(RELEASE, 'change_step', { job: 'release', step: 9, name: 'X' }), /which has 2 steps/);
  assert.throws(() => run(RELEASE, 'change_job', { job: 'outputs', needs: ['production'] }), /wait/);
  assert.throws(() => run(RELEASE, 'change_job', { job: 'release' }), /Nothing was changed/);
  assert.throws(() => run(RELEASE, 'add_job', { job: 'release', steps: [{ run: 'ls' }] }));
});

test('a job is linked by an id kept on the line of links, and takes the name it gets elsewhere', () => {
  const [first] = items.items(RELEASE);
  const id = '9k9gy7rmnio59la2z1klawthc';
  const linked = present(items.update(RELEASE, { key: present(first, 'a job').key, newId: id }), 'linked');
  assert.match(linked, new RegExp(`^# links: outputs=${id}$`, 'm'));
  const renamed = present(items.update(linked, { key: id, name: 'Make the downloads' }), 'renamed');
  assert.equal(job(renamed, 'outputs').title, 'Make the downloads');
  assert.equal(readWorkflow(renamed).findings.length, 0);
});

test('a name GitHub fills in later shows without that part, and the runners of a matrix by name', () => {
  const outputs = readWorkflow(read(ATLAS, 'outputs'));
  const build = readWorkflow(read(ATLAS, 'build'));
  assert.equal(outputs.byId.get('console')?.title, 'console');
  assert.equal(outputs.byId.get('console')?.runners, 'ubuntu-latest, macos-latest, windows-latest');
  assert.equal(build.byId.get('dotnet')?.title, 'dotnet');
});

test('a job stands to the right of those it waits for, and no two cards touch', () => {
  for (const name of ['build', 'outputs', 'release', 'coverage', 'diagnose', 'winget']) {
    const workflow = readWorkflow(read(ATLAS, name));
    const columns = columnsOf(workflow);
    for (const one of workflow.jobs) {
      for (const need of one.needs) {
        assert.ok(present(columns.get(one.id), one.id) > present(columns.get(need), need), `${name} ${one.id}`);
      }
    }
    const laid = laidOut(workflow, true);
    const all = [laid.start, ...laid.cards];
    all.forEach((a, at) => {
      for (const b of all.slice(at + 1)) {
        assert.ok(a.x !== b.x || a.y + a.height < b.y || b.y + b.height < a.y, `${name}: two cards touch`);
      }
    });
  }
});
