/* What changes a workflow (format/edit.ts), on Plicea's own workflows as real files with many comments: every change
   says what it should, leaves every other line as it was, and is refused in words where it cannot be made. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { addJob, addTrigger, removeTrigger, setFilter, setWorkflow, type Edited } from '../format/edit';
import {
  addNeed,
  addStep,
  moveStep,
  removeAll,
  removeJob,
  removeNeed,
  removeStep,
  renameJob,
  setJob,
  setStep,
  setValue,
  withLinks,
} from '../format/jobs-and-steps';
import { readWorkflow } from '../format/read-workflow';
import { nth } from '../../../../../../core/platform/present';

const FOLDER = '.github/workflows';
const FILES = readdirSync(FOLDER).map(name => [name, readFileSync(`${FOLDER}/${name}`, 'utf8')] as const);
const file = (name: string): string => FILES.find(([one]) => one === name)?.[1] ?? assert.fail(name);

const text = (edited: Edited): string => (edited.refused === undefined ? edited.text : assert.fail(edited.refused));
const refusal = (edited: Edited): string => edited.refused ?? assert.fail('it was not refused');
const comments = (of: string): string[] =>
  of
    .split('\n')
    .filter(line => /^\s*#/.test(line))
    .map(line => line.trim())
    .sort();
/* the lines only one of two texts has */
const changed = (before: string, after: string): { gone: string[]; come: string[] } => {
  const only = (one: string, other: string): string[] => {
    const left = other.split('\n');
    return one.split('\n').filter(line => {
      const at = left.indexOf(line);
      if (at >= 0) {
        left.splice(at, 1);
      }
      return at < 0;
    });
  };
  return { gone: only(before, after), come: only(after, before) };
};

const SMALL = `name: Check
on: push
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - run: npm ci
`;

test('every step of every workflow is moved to every place of its job and back, and the file is as it was', () => {
  for (const [name, before] of FILES) {
    for (const job of readWorkflow(before).jobs) {
      for (const step of job.steps) {
        for (const place of [0, job.steps.length]) {
          const moved = moveStep(before, job.id, step.at, job.id, place);
          const landed = place ? job.steps.length - 1 : 0;
          const there = readWorkflow(text(moved)).byId.get(job.id)?.steps ?? [];
          assert.equal(nth(there, landed).title, step.title, `${name} ${job.id} ${step.at}`);
          assert.deepEqual(comments(text(moved)), comments(before), `${name} ${job.id} ${step.at}`);
          const back = moveStep(text(moved), job.id, landed, job.id, step.at > landed ? step.at + 1 : step.at);
          assert.equal(text(back), before, `${name} ${job.id} ${step.at} to ${place}`);
        }
      }
    }
  }
});

test('every step and every job of every workflow is taken away with its comments, and nothing else', () => {
  for (const [name, before] of FILES) {
    const workflow = readWorkflow(before);
    for (const job of workflow.jobs) {
      const without = readWorkflow(text(removeJob(before, job.id)));
      assert.deepEqual(
        without.jobs.map(one => one.id),
        workflow.jobs.map(one => one.id).filter(id => id !== job.id),
        name,
      );
      assert.ok(without.jobs.every(one => !one.needs.includes(job.id)));
      for (const step of job.steps) {
        const { come } = changed(before, text(removeStep(before, job.id, step.at)));
        assert.deepEqual(come, job.steps.length === 1 ? ['    steps: []'] : [], `${name} ${job.id} ${step.at}`);
      }
    }
  }
});

test('a step of one job goes to another, with its comments, as deep as the steps there', () => {
  const before = file('build.yml');
  const at =
    readWorkflow(before)
      .byId.get('plicea')
      ?.steps.findIndex(step => step.uses.startsWith('actions/cache')) ?? -1;
  const after = text(moveStep(before, 'plicea', at, 'publish', 1));
  assert.match(
    after,
    /https:\/\/api\.github\.com[\s\S]*# the browser is kept between runs[^\n]*\n[^\n]*\n {6}- uses: actions\/cache@v6/,
  );
  assert.equal(readWorkflow(after).byId.get('publish')?.steps[1]?.uses, 'actions/cache@v6');
  /* a list at another depth, and one with no steps yet */
  const deep = `jobs:
  one:
    steps:
    # says hello
    - run: |
        echo hello
          deeper
    - run: echo two
  two:
      steps:
          - run: echo three
  three:
    runs-on: ubuntu-latest
`;
  const there = text(moveStep(deep, 'one', 0, 'two', 1));
  assert.match(there, / {10}- run: echo three\n {10}# says hello\n {10}- run: \|\n {14}echo hello\n {16}deeper\n/);
  const back = text(moveStep(there, 'two', 1, 'one', 0));
  assert.equal(back, deep);
  assert.match(
    text(moveStep(deep, 'one', 0, 'three', 0)),
    /three:\n.*\n {4}steps:\n {6}# says hello\n {6}- run: \|\n {10}echo hello\n {12}deeper\n/,
  );
});

test('a field of a job or a step is set, changed and taken away on its own line', () => {
  const before = file('release.yml');
  assert.deepEqual(changed(before, text(setJob(before, 'release', 'timeout-minutes', '20'))), {
    gone: [],
    come: ['    timeout-minutes: 20'],
  });
  assert.deepEqual(changed(before, text(setJob(before, 'release', 'runs-on', 'ubuntu-24.04, self-hosted'))), {
    gone: ['    runs-on: ubuntu-latest'],
    come: ['    runs-on: [ubuntu-24.04, self-hosted]'],
  });
  const named = text(setStep(before, 'npm', 0, 'name', 'Check out the code: all'));
  assert.deepEqual(changed(before, named), {
    gone: ['      - uses: actions/checkout@v7'],
    come: ["      - name: 'Check out the code: all'", '        uses: actions/checkout@v7'],
  });
  assert.equal(text(setStep(named, 'npm', 0, 'name', '')), before);
  assert.match(refusal(setStep(before, 'npm', 0, 'uses', '')), /Delete the step instead/);
  assert.match(refusal(setStep(before, 'npm', 0, 'run', 'ls')), /uses an action/);
});

test('commands of several lines become a block, and one line again', () => {
  const several = text(setStep(SMALL, 'build', 0, 'run', 'npm ci\nnpm test # all of them\n'));
  assert.match(several, / {6}- run: \|\n {10}npm ci\n {10}npm test # all of them\n$/);
  assert.equal(text(setStep(several, 'build', 0, 'run', 'npm ci')), SMALL);
  const indented = text(setStep(SMALL, 'build', 0, 'run', '  echo one\necho two'));
  assert.equal(nth(nth(readWorkflow(indented).jobs, 0).steps, 0).run, '  echo one\necho two\n');
});

test('a value keeps what it is: a version stays a text, true is true, and an expression is left as it is', () => {
  let now = text(addStep(SMALL, 'build', { uses: 'actions/setup-python@v7' }, 0));
  now = text(setValue(now, 's.build.0', 'with', 'python-version', '3.10'));
  now = text(setValue(now, 's.build.0', 'with', 'check-latest', 'true'));
  now = text(setValue(now, 's.build.0', 'env', 'TOKEN', '${{ secrets.TOKEN }}'));
  assert.match(
    now,
    /with:\n {10}python-version: '3\.10'\n {10}check-latest: true\n {8}env:\n {10}TOKEN: \$\{\{ secrets\.TOKEN \}\}\n/,
  );
  now = text(setValue(now, 's.build.0', 'env', 'TOKEN', undefined));
  assert.doesNotMatch(now, /env:/);
  assert.match(refusal(setValue(now, 't.push', 'with', 'x', '1')), /takes no with/);
  assert.match(text(setValue(SMALL, 'w', 'env', 'CI', 'yes')), /^name: Check\non: push\nenv:\n {2}CI: yes\njobs:/);
});

test('what starts a workflow is added, filtered and taken away, however on: is written', () => {
  for (const on of ['on: push', 'on: [push]', 'on:\n  - push', 'on:\n  push:']) {
    const before = SMALL.replace('on: push', on);
    const added = text(addTrigger(before, 'schedule'));
    assert.match(added, /on:\n {2}push:\n {2}schedule:\n {4}- cron: 0 6 \* \* 1\n/, on);
    const filtered = text(setFilter(added, 'push', 'branches', ['main', 'releases/**']));
    assert.match(filtered, / {2}push:\n {4}branches: \[main, releases\/\*\*\]\n/);
    assert.equal(text(setFilter(filtered, 'push', 'branches', [])), added);
    assert.deepEqual(
      readWorkflow(text(removeTrigger(added, 'push'))).triggers.map(one => one.event),
      ['schedule'],
    );
  }
  const times = text(setFilter(text(addTrigger(SMALL, 'schedule')), 'schedule', 'cron', ['0 6 * * 1', '30 5 * * 1-5']));
  assert.deepEqual(nth(readWorkflow(times).triggers, 1).crons, ['0 6 * * 1', '30 5 * * 1-5']);
  assert.match(refusal(setFilter(times, 'schedule', 'cron', ['every day'])), /is no time GitHub reads/);
  assert.match(refusal(addTrigger(SMALL, 'push')), /already/);
  assert.match(refusal(addTrigger(SMALL, 'pushed')), /no event pushed/);
});

test('a job is added, waits for others, and takes a new id everywhere it is named', () => {
  const before = file('outputs.yml');
  const added = addJob(before, {
    name: 'Sign the files',
    needs: ['hostable', 'desktop'],
    steps: [{ run: 'echo signed' }],
  });
  assert.equal(added.refused === undefined && added.element, 'j.sign-the-files');
  assert.ok(
    text(added).endsWith(`
  sign-the-files:
    name: Sign the files
    needs: [hostable, desktop]
    runs-on: ubuntu-latest
    steps:
      - run: echo signed
`),
  );
  assert.match(refusal(addNeed(text(added), 'hostable', 'sign-the-files')), /neither would ever start/);
  assert.match(text(removeNeed(text(added), 'sign-the-files', 'desktop')), /\n {4}needs: hostable\n/);
  const renamed = text(renameJob(before, 'version', 'number'));
  assert.doesNotMatch(renamed, /needs\.version|needs: version/);
  assert.equal(
    renamed.match(/needs\.number\.outputs\.version/g)?.length,
    before.match(/needs\.version\.outputs\.version/g)?.length,
  );
  assert.deepEqual(readWorkflow(renamed).findings, []);
  assert.equal(text(renameJob(renamed, 'number', 'version')), before);
  assert.match(refusal(renameJob(before, 'version', 'npm')), /already/);
  assert.match(refusal(renameJob(before, 'version', '1st job')), /cannot be the id/);
});

test('a workflow with nothing in it takes its first job and step', () => {
  for (const empty of ['', 'name: New\non: workflow_dispatch\njobs: {}\n', 'jobs:\n']) {
    const job = text(addJob(empty, { name: 'Build' }));
    const step = text(addStep(job, 'build', { run: 'echo hello' }));
    assert.match(
      step,
      /jobs:\n {2}build:\n {4}name: Build\n {4}runs-on: ubuntu-latest\n {4}steps:\n {6}- run: echo hello\n$/,
    );
    assert.deepEqual(readWorkflow(text(removeAll(step, ['j.build']))).jobs, []);
  }
});

test('the name and the permissions of the workflow are set, and a permission that is none is refused', () => {
  const before = file('coverage.yml');
  assert.deepEqual(changed(before, text(setWorkflow(before, 'permissions', 'contents: read, packages: write'))), {
    gone: [],
    come: ['  packages: write'],
  });
  assert.match(refusal(setWorkflow(before, 'permissions', 'everything')), /is no permission/);
  assert.match(
    text(setWorkflow(SMALL, 'permissions', 'contents: read')),
    /on: push\npermissions:\n {2}contents: read\njobs:/,
  );
});

test('what is written through an anchor, or would lose a comment, is refused rather than changed', () => {
  const shared = `on: push
jobs:
  one:
    runs-on: ubuntu-latest
    env: &shared
      CI: yes
    steps:
      - run: ls
  two:
    needs: # both of them
      - one # the first
    runs-on: ubuntu-latest
    env: *shared
    steps:
      - run: ls
`;
  assert.match(refusal(setValue(shared, 'j.two', 'env', 'CI', 'no')), /alias/);
  assert.match(refusal(setValue(shared, 'j.one', 'env', 'CI', 'no')), /anchor/);
  const three = text(addJob(shared, { id: 'three' }));
  assert.match(text(addNeed(three, 'two', 'three')), /needs: # both of them\n {6}- one # the first\n {6}- three\n/);
  assert.match(
    refusal(setFilter('on:\n  push:\n    branches:\n      # ours\n      - main\n', 'push', 'branches', ['next'])),
    /comments/,
  );
  assert.match(refusal(addJob('on: [push\njobs: {}', { id: 'one' })), /changed as text first/);
});

test('a file with Windows line endings keeps them, and the line of links follows the jobs', () => {
  const windows = file('release.yml').replace(/\n/g, '\r\n');
  const linked = withLinks(windows, new Map([['release', 'abc123']]));
  assert.ok(linked.endsWith('\r\n# links: release=abc123\r\n'));
  const renamed = text(renameJob(linked, 'release', 'publish-it'));
  assert.ok(!/[^\r]\n/.test(renamed));
  assert.deepEqual([...readWorkflow(renamed).links], [['publish-it', 'abc123']]);
  assert.equal(withLinks(renamed, new Map()).includes('links:'), false);
  assert.deepEqual(readWorkflow(text(removeAll(renamed, ['j.publish-it']))).links.size, 0);
});
