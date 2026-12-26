/* The runs of groups that are no longer in the merge queue are cancelled, and no other run is
   (.github/leftover-runs.mjs). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error -- a script of the workflow, which has no types
import { cancelLeftovers } from '../../.github/leftover-runs.mjs';

type Ask = (method: string, path: string) => Promise<unknown>;
const cancel = cancelLeftovers as (ask: Ask, say: (text: string) => void) => Promise<number[]>;
const branch = (name: string): string => `gh-readonly-queue/develop/${name}`;
const run = (id: number, name: string) => ({ id, head_branch: branch(name), head_sha: `sha-${name}` });

/* GitHub with these runs and branches, and the runs it was asked to cancel */
function github(more: Partial<Record<string, () => unknown>> = {}) {
  const posted: string[] = [];
  const asked: string[] = [];
  const answers: Record<string, () => unknown> = {
    'actions/runs?event=merge_group&status=queued&per_page=100': () => ({
      workflow_runs: [run(1, 'pr-1-new'), run(2, 'pr-1-old')],
    }),
    'actions/runs?event=merge_group&status=in_progress&per_page=100': () => ({
      workflow_runs: [run(3, 'pr-2-merged'), run(4, 'pr-3-old')],
    }),
    'git/matching-refs/heads/gh-readonly-queue': () => [{ ref: `refs/heads/${branch('pr-1-new')}` }],
    'compare/develop...sha-pr-1-old': () => ({ status: 'diverged' }),
    'compare/develop...sha-pr-2-merged': () => ({ status: 'behind' }),
    'compare/develop...sha-pr-3-old': () => ({ status: 'ahead' }),
    ...(more as Record<string, () => unknown>),
  };
  const ask: Ask = (method, path) => {
    asked.push(path);
    if (method === 'POST') {
      posted.push(path);
      return Promise.resolve(undefined);
    }
    const answer = answers[path];
    assert.ok(answer, `${path} is asked for`);
    return Promise.resolve(answer());
  };
  return { ask, posted, asked };
}
const refused = () => {
  throw new Error('answered 502');
};

test('the runs of groups that are gone are cancelled, those in the queue and those merged are not', async () => {
  const { ask, posted, asked } = github();
  assert.deepEqual(await cancel(ask, () => undefined), [2, 4]);
  assert.deepEqual(posted, ['actions/runs/2/cancel', 'actions/runs/4/cancel']);
  /* a group that is built after the branches were read is never taken for one that is gone */
  assert.ok(asked.findIndex(path => path.startsWith('git/')) > asked.findLastIndex(path => path.includes('status=')));
});
test('nothing is cancelled where the branches cannot be read, nor a run whose place is not known', async () => {
  const without = github({ 'git/matching-refs/heads/gh-readonly-queue': refused });
  await assert.rejects(async () => cancel(without.ask, () => undefined), /502/);
  assert.deepEqual(without.posted, []);
  const unknown = github({ 'compare/develop...sha-pr-1-old': refused });
  assert.deepEqual(await cancel(unknown.ask, () => undefined), [4]);
});
