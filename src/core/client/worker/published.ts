/* The online version's clone of Plicea's repository, brought to the version a page was published from (etalii.adp spec 105,
   data-model.md "States of the clone", research R4 and R8):

   - none: the published commit is cloned, one commit deep, through the relay, with the files of the examples and no
     others (git/browser/repository/part.ts), and the visitor works on a branch of their own, `showcase`, made from it;
   - current: the clone already holds the page's commit, and nothing is asked of the network;
   - updating: a newer commit is fetched, and the visitor's commits and what they had not committed are put on it
     (replay.ts);
   - differs: the publication and the visitor changed the same part of a file, so that file is the visitor's, the rest
     is the publication's, and the record says so until a newer publication or a start over. */
import { nth, perhaps } from '../../platform/present';
import { ignored } from '../../log';
import git from 'isomorphic-git';
import type { BrowserGitSettings, RunnerFs } from '../../git/browser';
import { FIRST_VISIT, LATER_VISIT, patient } from './patient';
import { atOnce, lay, replay } from './replay';
import { fetchObjects, holdOnly } from '../../git/browser/repository/part';
import { changeIndex, type FileTimes, type IndexChange } from '../../git/browser/index-file';
import { filesOf } from '../../git/browser/repository';
import { knownAs } from '../../platform/fields';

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
  /** set where a file is the visitor's though the publication changed it too */
  differs?: boolean;
  /** set while a newer publication is put under the visitor's work, and left where that did not finish */
  begun?: boolean;
}
/** Who the visitor's commits are by until they say otherwise (FR-012). */
/** The keys of the settings that name the author of the visitor's commits (FR-012): those of the Settings dialog's page
    "Git" (src/core/client/portal/ide/dialogs/layered.ts), which the worker, being no page, does not import; a unit test holds them equal. */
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
  /** the folder of the clone */
  dir: string;
  /** the folder of the repository whose files are fetched: the others are known by their names alone */
  only: string;
  /** the file of the record */
  record: string;
  /** how long to wait before each further try of a request that failed, where a test says so (patient.ts) */
  waits?: readonly number[];
}

export type Outcome = 'cloned' | 'current' | 'updated';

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
  await git.init({ fs: p.fs, dir: p.dir, defaultBranch: BRANCH });
  await git.addRemote({ fs: p.fs, dir: p.dir, remote: 'origin', url: p.address });
  await holdOnly(p.fs, p.dir, p.only);
  await fetchVersion(p, FIRST_VISIT, commit);
  for (const [path, value] of [
    ['user.name', VISITOR.name],
    ['user.email', VISITOR.email],
  ] as const) {
    await git.setConfig({ fs: p.fs, dir: p.dir, path, value });
  }
  await git.writeRef({ fs: p.fs, dir: p.dir, ref: `refs/heads/${BRANCH}`, value: commit, force: true });
  await git.writeRef({ fs: p.fs, dir: p.dir, ref: `refs/heads/${PUBLISHED}`, value: commit, force: true });
  await atOnce(p.fs, () => layAll(p, commit));
  return keep(p, { format: 1, published: commit, branch: BRANCH, deepest: commit });
}

/* A version fetched: its commit and its folders, and then the files of the one folder that are not here yet. `from` is
   the version that is. */
async function fetchVersion(p: Published, waits: readonly number[], commit: string, from?: string): Promise<void> {
  const { fs, dir } = p;
  const asked = { http: patient(p.http, p.waits ?? waits), url: p.through, headers: p.headers };
  await fetchObjects(fs, dir, asked, { wants: [commit], haves: from ? [from] : [], foldersOnly: true });
  const shallow = text(await fs.promises.readFile(`${dir}/.git/shallow`, 'utf8').catch(() => ''));
  if (!shallow.split('\n').includes(commit)) {
    await fs.promises.writeFile(`${dir}/.git/shallow`, `${shallow}${commit}\n`);
  }
  const here = { fs, dir, cache: {} };
  const held = async (of: string): Promise<Set<string>> => {
    const { tree } = (await git.readCommit({ ...here, oid: of })).commit;
    return new Set([...(await filesOf(here, tree, p.only)).values()].map(leaf => leaf.oid));
  };
  const before = from ? await held(from) : new Set<string>();
  const wants: string[] = [];
  for (const oid of await held(commit)) {
    if (before.has(oid)) {
      continue;
    }
    /* a first visit has none of them; a later one may, as of an update that did not finish */
    const there =
      !!from &&
      (await git.readBlob({ ...here, oid }).then(
        () => true,
        () => false,
      ));
    if (!there) {
      wants.push(oid);
    }
  }
  if (wants.length) {
    await fetchObjects(fs, dir, asked, { wants });
  }
}

/* the files of a fresh clone, and the index that says they are as committed and that the others are not laid out */
async function layAll(p: Published, commit: string): Promise<void> {
  const { fs, dir } = p;
  const here = { fs, dir, cache: {} };
  const entries = new Map<string, IndexChange>();
  for (const [path, leaf] of await filesOf(here, (await git.readCommit({ ...here, oid: commit })).commit.tree)) {
    if (path.startsWith(`${p.only}/`)) {
      await lay(here, path, leaf);
      entries.set(path, { ...leaf, stats: knownAs<FileTimes>(await fs.promises.lstat(`${dir}/${path}`)) });
    } else {
      entries.set(path, { ...leaf, skip: true });
    }
  }
  await changeIndex(fs, `${dir}/.git`, entries);
}

async function replayOn(
  p: Published,
  record: CloneRecord,
  commit: string,
): Promise<{ outcome: Outcome; record: CloneRecord }> {
  /* a clone from before held every file; from now on it holds those of the one folder as well */
  await holdOnly(p.fs, p.dir, p.only);
  await fetchVersion(p, LATER_VISIT, commit, record.published);
  /* said before the first file moves, and kept: a browser that closes halfway goes on from there */
  await keep(p, { ...record, begun: true });
  const { kept } = await replay({
    fs: p.fs,
    dir: p.dir,
    from: record.published,
    to: commit,
    branch: BRANCH,
    published: PUBLISHED,
    begun: !!record.begun,
    aside: `${p.record}.patch`,
  });
  const next: CloneRecord = { format: 1, published: commit, branch: BRANCH, deepest: commit };
  return { outcome: 'updated', record: await keep(p, kept ? { ...next, differs: true } : next) };
}

/** Fetches `more` commits further back than the oldest one held, for the log (research R4: an absolute depth). */
export async function deepen(p: Published, record: CloneRecord, more: number): Promise<CloneRecord> {
  let depth = 1;
  for (let at: string | undefined = record.published; at && at !== record.deepest; depth++) {
    const { commit } = await git.readCommit({ fs: p.fs, dir: p.dir, oid: at });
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
      .readCommit({ fs: p.fs, dir: p.dir, oid: deepest })
      .catch(() => ({ commit: { parent: [] as string[] } }));
    if (!commit.parent.length) {
      break;
    }
    const parent = nth(commit.parent, 0);
    const held = await git.readCommit({ fs: p.fs, dir: p.dir, oid: parent }).then(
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
