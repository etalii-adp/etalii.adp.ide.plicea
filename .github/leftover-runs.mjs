/* Cancels the Build runs of groups of the merge queue that are gone:
   node .github/leftover-runs.mjs, with GITHUB_TOKEN (actions: write), GITHUB_API_URL, GITHUB_REPOSITORY and GITHUB_RUN_ID.

   The queue builds a group for each pull request on what is ahead of it, on a branch of its own, and starts a run for
   it. Where one ahead is put out, it takes those branches away and builds every group behind it anew, but the runs of
   the old groups go on: on 26 December 2026 they kept every runner busy until the new groups ran out of the time the
   queue gives them, and pull requests were put out of which no test had failed.

   A job of the queue runs this before its tests, so that a leftover that gets a runner ends itself and the others. A run
   is a leftover only where its branch is gone and its commit is not on develop: the branch of a group that was merged is
   taken away too, and what is left of its run may finish. The runs are read before the branches: a branch is there
   before its run is, so a run that was read and has no branch afterwards lost it. Whatever cannot be read leaves
   everything as it is, and the job goes on to its tests. */
import { pathToFileURL } from 'node:url';

const QUEUE = 'gh-readonly-queue';
/* how long a job waits for its own run to be cancelled, so that it starts no test meanwhile */
const OWN_MS = 120_000;

/** Cancels the runs of groups that are gone, and answers their ids. ask is a call to GitHub's API: a method and a path
    below the repository, answered with the body, and refused where GitHub refuses it. */
export async function cancelLeftovers(ask, say = console.log) {
  const runs = [];
  for (const status of ['queued', 'in_progress']) {
    const read = await ask('GET', `actions/runs?event=merge_group&status=${status}&per_page=100`);
    runs.push(...read.workflow_runs.filter(run => run.head_branch?.startsWith(`${QUEUE}/`)));
  }
  if (!runs.length) {
    return [];
  }
  const there = new Set((await ask('GET', `git/matching-refs/heads/${QUEUE}`)).map(one => one.ref));
  const cancelled = [];
  for (const run of runs) {
    if (there.has(`refs/heads/${run.head_branch}`)) {
      continue;
    }
    try {
      /* behind develop, or the same: it was merged */
      const { status } = await ask('GET', `compare/develop...${run.head_sha}`);
      if (status === 'behind' || status === 'identical') {
        continue;
      }
      await ask('POST', `actions/runs/${run.id}/cancel`);
      cancelled.push(run.id);
      say(`Cancelled run ${run.id}: the group ${run.head_branch} is no longer in the merge queue.`);
    } catch (error) {
      /* another job may have cancelled it a moment before */
      say(`Run ${run.id} is left as it is: ${error.message}`);
    }
  }
  return cancelled;
}

async function main() {
  const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_TOKEN, GITHUB_RUN_ID } = process.env;
  const ask = async (method, path) => {
    const answer = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
      method,
      headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!answer.ok) {
      throw new Error(`${method} ${path.split('?')[0]} answered ${answer.status}`);
    }
    return method === 'GET' ? answer.json() : undefined;
  };
  try {
    const cancelled = await cancelLeftovers(ask);
    if (cancelled.includes(Number(GITHUB_RUN_ID))) {
      await new Promise(done => setTimeout(done, OWN_MS));
    }
  } catch (error) {
    console.log(`Nothing is cancelled: ${error.message}`);
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main();
}
