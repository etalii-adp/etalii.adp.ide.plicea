/* The online version's clone of Plicea's repository, brought to the version a page was published from (etalii.adp spec 105,
   data-model.md "States of the clone", research R4 and R8):

   - none: the published commit is cloned, one commit deep, through the relay, and the visitor works on a branch of
     their own, `showcase`, made from it;
   - current: the clone already holds the page's commit, and nothing is asked of the network;
   - updating: a newer commit is fetched, and the visitor's commits are replayed on it one by one, with what they had
     not committed set aside before and put back after;
   - differs: a replay met a conflict, so the visitor's branch stays exactly as it was and the record says so, until a
     later replay succeeds or the visitor starts over.

   git's work is done by the browser's git (cherry-pick, reset, patch and apply), so the replay is what the
   program would do with git; only the clone and the fetch by a commit's id are isomorphic-git's calls of their own. */
import { perhaps } from '../../platform/present';
import { ignored } from '../../log';
import git from 'isomorphic-git';
import type { Git } from '../../git/port';
import type { BrowserGitSettings, RunnerFs } from '../../git/browser';
import { FIRST_VISIT, LATER_VISIT, patient } from './patient';

/** The visitor's branch (data-model.md). This name, the database `plicea-showcase`, the record `showcase.json`, the
    worker's name and the visitor's address `visitor@showcase.plicea.net` are kept in visitors' browsers from before the
    showcase was named the online version of Plicea, and stay as they are, so that nothing a visitor did is lost. */
export const BRANCH = 'showcase';
/** The branch that is the published version, as `develop` of the repository was when the page was published: the
    links of a project to its own repository follow it (the examples' links name `develop`). */
export const PUBLISHED = 'develop';
/** The record of the clone kept beside the program's settings (data-model.md, `showcase.json`). */
export interface CloneRecord {
  format: 1;
  /** the commit the clone was last brought to */
  published: string;
  branch: typeof BRANCH;
  /** the oldest commit fetched so far */
  deepest: string;
  /** set when a newer publication could not be placed under the visitor's work */
  differs?: boolean;
}
/** Who the visitor's commits are by until they say otherwise (FR-012). */
/** The keys of the settings that name the author of the visitor's commits (FR-012): those of the Settings dialog's page
    "Git" (src/core/client/common/ide/layered.ts), which the worker, being no page, does not import; a unit test holds them equal. */
export const AUTHOR_NAME = 'git.authorName';
export const AUTHOR_EMAIL = 'git.authorEmail';
export const VISITOR = { name: 'Visitor of the online version', email: 'visitor@showcase.plicea.net' };

export interface Published {
  fs: RunnerFs & {
    promises: RunnerFs['promises'] & {
      rm: (path: string, options?: { recursive?: boolean; force?: boolean }) => Promise<void>;
    };
  };
  http: NonNullable<BrowserGitSettings['http']>;
  /** the repository's address, which the clone's `origin` names */
  address: string;
  /** the relay that reaches it */
  through: string;
  headers?: Record<string, string>;
  /** the browser's git on the same file system */
  git: Git;
  /** the folder of the clone */
  dir: string;
  /** the file of the record */
  record: string;
  /** how long to wait before each further try of a request that failed, where a test says so (patient.ts) */
  waits?: readonly number[];
}

export type Outcome = 'cloned' | 'current' | 'updated' | 'differs';

const text = (data: unknown): string =>
  typeof data === 'string' ? data : new TextDecoder().decode(data as Uint8Array);

/** The record of the clone, or none where there is none or one of another format. */
export async function recordOf(p: Published): Promise<CloneRecord | undefined> {
  try {
    const kept = JSON.parse(text(await p.fs.promises.readFile(p.record, 'utf8'))) as CloneRecord;
    return perhaps<unknown>(kept.format) === 1 && typeof kept.published === 'string' ? kept : undefined;
  } catch {
    return undefined;
  }
}
async function keep(p: Published, record: CloneRecord): Promise<CloneRecord> {
  const folder = p.record.slice(0, p.record.lastIndexOf('/'));
  if (folder) {
    await p.fs.promises.mkdir(folder, { recursive: true }).catch(ignored('client/worker/published'));
  }
  await p.fs.promises.writeFile(p.record, JSON.stringify(record, null, 2) + '\n');
  return record;
}

const at = (p: Published, waits: readonly number[]) => ({
  fs: p.fs as never,
  dir: p.dir,
  http: patient(p.http, p.waits ?? waits),
  url: p.through,
  headers: p.headers,
});

/** Brings the clone to `commit`, the version the page was published from. */
export async function bringUp(p: Published, commit: string): Promise<{ outcome: Outcome; record: CloneRecord }> {
  const record = await recordOf(p);
  if (!record) {
    return { outcome: 'cloned', record: await cloneAt(p, commit) };
  }
  if (record.published === commit) {
    return { outcome: 'current', record };
  }
  return replayOn(p, record, commit);
}

/** Drops the clone and everything the visitor did in it, and clones the page's version again. */
export async function startOver(p: Published, commit: string): Promise<CloneRecord> {
  await p.fs.promises.rm(p.dir, { recursive: true, force: true });
  await p.fs.promises.rm(p.record, { force: true });
  return cloneAt(p, commit);
}

async function cloneAt(p: Published, commit: string): Promise<CloneRecord> {
  await p.fs.promises.rm(p.dir, { recursive: true, force: true });
  await git.clone({ ...at(p, FIRST_VISIT), ref: commit, depth: 1, singleBranch: true, noCheckout: true });
  await git.setConfig({ fs: p.fs as never, dir: p.dir, path: 'remote.origin.url', value: p.address });
  for (const [path, value] of [
    ['user.name', VISITOR.name],
    ['user.email', VISITOR.email],
  ]) {
    await git.setConfig({ fs: p.fs as never, dir: p.dir, path, value });
  }
  await git.writeRef({ fs: p.fs as never, dir: p.dir, ref: `refs/heads/${BRANCH}`, value: commit, force: true });
  await git.writeRef({ fs: p.fs as never, dir: p.dir, ref: `refs/heads/${PUBLISHED}`, value: commit, force: true });
  await git.checkout({ fs: p.fs as never, dir: p.dir, ref: BRANCH, force: true });
  return keep(p, { format: 1, published: commit, branch: BRANCH, deepest: commit });
}

/* the visitor's commits on their branch since the published one, the oldest first */
async function visitorsCommits(p: Published, published: string): Promise<string[]> {
  const head = await git.resolveRef({ fs: p.fs as never, dir: p.dir, ref: BRANCH });
  const mine: string[] = [];
  let at = head;
  while (at !== published) {
    const { commit } = await git.readCommit({ fs: p.fs as never, dir: p.dir, oid: at });
    mine.push(at);
    /* the visitor's own commits have one parent; a merge of theirs is replayed as its first line */
    if (!commit.parent.length) {
      break;
    }
    at = commit.parent[0];
  }
  return mine.reverse();
}

/* the files git tracks that differ from the last commit, staged or not */
async function uncommitted(p: Published): Promise<string[]> {
  const matrix = await git.statusMatrix({ fs: p.fs as never, dir: p.dir });
  return matrix.filter(([, head, work, stage]) => head === 1 && (work !== 1 || stage !== 1)).map(([path]) => path);
}

async function replayOn(
  p: Published,
  record: CloneRecord,
  commit: string,
): Promise<{ outcome: Outcome; record: CloneRecord }> {
  await git.fetch({ ...at(p, LATER_VISIT), ref: commit, depth: 1, singleBranch: true, tags: false });
  const head = await git.resolveRef({ fs: p.fs as never, dir: p.dir, ref: BRANCH });
  const mine = await visitorsCommits(p, record.published);
  /* what was not committed, set aside as a patch, as the program's shelf does */
  const changed = await uncommitted(p);
  const patch = changed.length ? await p.git.patch(p.dir, changed) : undefined;
  const patchFile = `${p.record}.patch`;
  if (patch?.length) {
    await p.fs.promises.writeFile(patchFile, patch);
  }
  const putBack = async () => {
    if (!patch?.length) {
      return;
    }
    await p.git.apply(p.dir, patchFile).catch(ignored('client/worker/published'));
    await p.fs.promises.rm(patchFile, { force: true });
  };
  await p.git.reset(p.dir, 'hard', head);
  await p.git.switchDetached(p.dir, commit);
  for (const oid of mine) {
    try {
      await p.git.cherryPick(p.dir, oid);
    } catch {
      /* a conflict: everything goes back as it was, and the record says the visitor's work differs */
      await p.git.cherryPickGoing(p.dir, 'abort').catch(ignored('client/worker/published'));
      await p.git.switch(p.dir, BRANCH);
      await p.git.reset(p.dir, 'hard', head);
      await putBack();
      return { outcome: 'differs', record: await keep(p, { ...record, differs: true }) };
    }
  }
  const replayed = await git.resolveRef({ fs: p.fs as never, dir: p.dir, ref: 'HEAD' });
  await git.writeRef({ fs: p.fs as never, dir: p.dir, ref: `refs/heads/${BRANCH}`, value: replayed, force: true });
  await git.writeRef({
    fs: p.fs as never,
    dir: p.dir,
    ref: 'HEAD',
    value: `refs/heads/${BRANCH}`,
    symbolic: true,
    force: true,
  });
  await putBack();
  await git.writeRef({ fs: p.fs as never, dir: p.dir, ref: `refs/heads/${PUBLISHED}`, value: commit, force: true });
  const next: CloneRecord = { format: 1, published: commit, branch: BRANCH, deepest: commit };
  return { outcome: 'updated', record: await keep(p, next) };
}

/** Fetches `more` commits further back than the oldest one held, for the log (research R4: an absolute depth). */
export async function deepen(p: Published, record: CloneRecord, more: number): Promise<CloneRecord> {
  let depth = 1;
  for (let at: string | undefined = record.published; at && at !== record.deepest; depth++) {
    const { commit } = await git.readCommit({ fs: p.fs as never, dir: p.dir, oid: at });
    at = commit.parent[0];
  }
  await git.fetch({
    ...at(p, LATER_VISIT),
    ref: record.published,
    depth: depth + more,
    singleBranch: true,
    tags: false,
  });
  let deepest = record.published;
  for (let n = 1; n < depth + more; n++) {
    const { commit } = await git
      .readCommit({ fs: p.fs as never, dir: p.dir, oid: deepest })
      .catch(() => ({ commit: { parent: [] as string[] } }));
    if (!commit.parent.length) {
      break;
    }
    const parent = commit.parent[0];
    const held = await git.readCommit({ fs: p.fs as never, dir: p.dir, oid: parent }).then(
      () => true,
      () => false,
    );
    if (!held) {
      break;
    }
    deepest = parent;
  }
  return keep(p, { ...record, deepest });
}
