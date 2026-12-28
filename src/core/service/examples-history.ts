/* The examples as a git repository (etalii.adp spec 109, research R7): what the build and the tests make the example
   archive of. examples/history.yaml says which commits there are, who made them and when, what each brings of the
   files of examples/, which are only on the remote, and what is not committed yet; this module holds that to its
   rules and makes the repository, with its remote beside it, on a file system it is given. Nothing of it is in a
   page or in the worker: they read the archive (examples-archive.ts). */
import Ajv2020 from 'ajv/dist/2020.js';
import { parse } from 'yaml';
import type { Bytes, RunnerFs } from '../git/browser/file-system';
import { makeRepository, type Made, type MadeCommit } from '../git/browser/made';
import { leading, nth, present } from '../platform/present';

interface HistoryCommit {
  id: string;
  message: string;
  author: string;
  daysAgo: number;
  time: string;
  parents: string[];
  brings?: string[];
  appends?: Array<{ path: string; text: string }>;
  only?: 'local' | 'remote';
  branch?: string;
  remoteBranch?: string;
  tag?: string;
}
type Change = { path: string; line: string; was?: string } | { path: string; added: true };
export interface History {
  date: string;
  people: Record<string, string>;
  branch: string;
  upstream: string;
  remote: { name: string; folder: string };
  commits: HistoryCommit[];
  changed: Change[];
}

/** The folder of the repository the examples are in, as the online version's clone of Plicea has it, and of its remotes. */
export const REPOSITORY = '/plicea';
export const REMOTES = '/remotes';
/** Where the examples are in that repository. */
export const EXAMPLES = 'examples';
/* the folder of examples/ that holds what is said around the examples (the YAML files the build reads, etalii.adp
   spec 110): it is no example, and no commit of the history brings it */
export const SOURCE = 'source';

/** The history a text says, held to its schema. */
export function readHistory(text: string, schema: object): History {
  const history: unknown = parse(text, { prettyErrors: true, strict: true, uniqueKeys: true });
  const allows = new Ajv2020({ allErrors: true }).compile(schema);
  if (!allows(history)) {
    throw new Error(
      'history.yaml: ' + (allows.errors ?? []).map(error => `${error.instancePath || '/'} ${error.message}`).join('; '),
    );
  }
  return history as History;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const under = (path: string, folder: string): boolean =>
  folder === '.' || path === folder || path.startsWith(folder + '/');

/* the text of a file as the last commit has it: its line as it was, or without it */
function before(path: string, bytes: Bytes, change: { line: string; was?: string }): Bytes {
  const lines = decoder.decode(bytes).split('\n');
  const found = lines.flatMap((line, at) => (line.trim() === change.line ? [at] : []));
  if (found.length !== 1) {
    throw new Error(`history.yaml: ${path} has the line ${change.line} ${found.length} times; it must have it once.`);
  }
  const at = nth(found, 0);
  if (change.was === undefined) {
    lines.splice(at, 1);
  } else {
    lines[at] = nth(lines, at).replace(change.line, () => present(change.was, 'change.was'));
  }
  return encoder.encode(lines.join('\n'));
}

/** What a history makes of the files of examples/ (by their paths from there): the repository's commits, branches,
    tags and remote, and the files that differ from the last commit once it is made. A rule that does not hold is
    thrown, with the path or the commit it is about. */
export function historyMade(history: History, given: Map<string, Bytes>): { made: Made; working: Map<string, Bytes> } {
  const wrong = (why: string): Error => new Error(`history.yaml: ${why}`);
  const files = new Map([...given].filter(([path]) => !under(path, SOURCE)));
  const day = Date.parse(`${history.date}T00:00:00Z`) / 1000;
  if (Number.isNaN(day)) {
    throw wrong(`${history.date} is no day.`);
  }
  const exists = (path: string): boolean => path === '.' || [...files.keys()].some(file => under(file, path));

  /* what is not committed: files nobody brings, and files whose commit has another line */
  const added = history.changed.flatMap(change => ('added' in change ? [change.path] : []));
  const edited = new Map<string, { line: string; was?: string }>();
  for (const change of history.changed) {
    if (!exists(change.path)) {
      throw wrong(`${change.path}, which is changed, is no file or folder of the examples.`);
    }
    if ('added' in change) {
      continue;
    }
    if (!files.has(change.path)) {
      throw wrong(`${change.path}, of which a line is changed, is no file.`);
    }
    if (edited.has(change.path)) {
      throw wrong(`${change.path} is changed twice.`);
    }
    edited.set(change.path, change);
  }
  const committed = new Map<string, Bytes>();
  const working = new Map<string, Bytes>();
  for (const [path, bytes] of files) {
    if (added.some(folder => under(path, folder))) {
      working.set(path, bytes);
    } else if (edited.has(path)) {
      committed.set(path, before(path, bytes, present(edited.get(path), 'edited.get(path)')));
      working.set(path, bytes);
    } else {
      committed.set(path, bytes);
    }
  }

  /* which commit brings a file: the one that names the longest path it is under */
  const ids = new Set<string>();
  const brought = new Map<string, HistoryCommit>();
  for (const commit of history.commits) {
    if (ids.has(commit.id)) {
      throw wrong(`two commits are named ${commit.id}.`);
    }
    ids.add(commit.id);
    if (!(commit.author in history.people)) {
      throw wrong(`${commit.author}, of ${commit.id}, is not among the people.`);
    }
    for (const path of commit.brings ?? []) {
      if (!exists(path)) {
        throw wrong(`${path}, which ${commit.id} brings, is no file or folder of the examples.`);
      }
      if (brought.has(path)) {
        throw wrong(`${path} is brought by ${present(brought.get(path), 'brought.get(path)').id} and by ${commit.id}.`);
      }
      if (commit.only === 'remote') {
        throw wrong(`${commit.id} is only on the remote and brings ${path}, which the files here would then lack.`);
      }
      brought.set(path, commit);
    }
  }
  const owner = new Map<string, string>();
  const own = new Map<string, Map<string, Bytes | null>>(history.commits.map(commit => [commit.id, new Map()]));
  for (const [path, bytes] of committed) {
    let best: [length: number, commit: HistoryCommit] | undefined;
    for (const [folder, commit] of brought) {
      if (under(path, folder) && (!best || folder.length > best[0])) {
        best = [folder === '.' ? 0 : folder.length, commit];
      }
    }
    if (!best) {
      throw wrong(`no commit brings ${path}.`);
    }
    owner.set(path, best[1].id);
    present(own.get(best[1].id), 'own.get(best[1].id)').set(`${EXAMPLES}/${path}`, bytes);
  }
  for (const [path, commit] of brought) {
    if (path !== '.' && ![...owner].some(([file, id]) => id === commit.id && under(file, path))) {
      throw wrong(`${commit.id} brings ${path}, of which nothing is committed.`);
    }
  }

  /* the commits, with what is behind each, so that what one appends to is there and what is only on one side is */
  const behind = new Map<string, Set<string>>();
  const appended = new Set<string>();
  const commits: MadeCommit[] = [];
  for (const commit of history.commits) {
    const before = new Set<string>([commit.id]);
    for (const parent of commit.parents) {
      const theirs = behind.get(parent);
      if (!theirs) {
        throw wrong(`${commit.id} follows ${parent}, which is not a commit before it.`);
      }
      for (const one of theirs) {
        before.add(one);
      }
    }
    behind.set(commit.id, before);
    const mine = present(own.get(commit.id), 'own.get(commit.id)');
    for (const { path, text } of commit.appends ?? []) {
      if (commit.only !== 'remote') {
        throw wrong(`${commit.id} appends to ${path} and is not only on the remote.`);
      }
      const from = owner.get(path);
      if (!from || !before.has(from)) {
        throw wrong(`${commit.id} appends to ${path}, which no commit before it brings.`);
      }
      if (appended.has(path)) {
        throw wrong(`${path} is appended to twice.`);
      }
      appended.add(path);
      const had = present(committed.get(path), 'committed.get(path)');
      const more = encoder.encode(text);
      const both = new Uint8Array(had.length + more.length);
      both.set(had);
      both.set(more, had.length);
      mine.set(`${EXAMPLES}/${path}`, both);
    }
    const [hours, minutes] = leading(commit.time.split(':').map(Number), 2);
    commits.push({
      id: commit.id,
      parents: commit.parents,
      message: commit.message,
      name: commit.author,
      email: present(history.people[commit.author], 'history.people[commit.author]'),
      at: day - commit.daysAgo * 86400 + hours * 3600 + minutes * 60,
      files: mine,
    });
  }
  for (let n = 1; n < commits.length; n++) {
    for (const parent of nth(commits, n).parents) {
      if (
        present(
          commits.find(one => one.id === parent),
          'commits.find(one => one.id === parent)',
        ).at > nth(commits, n).at
      ) {
        throw wrong(`${nth(commits, n).id} is made before ${parent}, which it follows.`);
      }
    }
  }

  const named = (pick: (commit: HistoryCommit) => string | undefined, what: string): Record<string, string> => {
    const refs: Record<string, string> = {};
    for (const commit of history.commits) {
      const name = pick(commit);
      if (name === undefined) {
        continue;
      }
      if (name in refs) {
        throw wrong(`the ${what} ${name} is at ${refs[name]} and at ${commit.id}.`);
      }
      refs[name] = commit.id;
    }
    return refs;
  };
  const branches = named(commit => commit.branch, 'branch');
  const remoteBranches = named(commit => commit.remoteBranch, 'branch of the remote');
  const tags = named(commit => commit.tag, 'tag');
  if (!(history.branch in branches)) {
    throw wrong(`no commit is on the branch ${history.branch}, which is checked out.`);
  }
  if (!(history.upstream in remoteBranches)) {
    throw wrong(`the remote has no branch ${history.upstream} to follow.`);
  }
  /* a commit is only on one side where the other side's branches do not reach it */
  const reached = (refs: Record<string, string>): Set<string> =>
    new Set(Object.values(refs).flatMap(id => [...present(behind.get(id), 'behind.get(id)')]));
  const [here, there] = [reached({ ...branches, ...tags }), reached({ ...remoteBranches, ...tags })];
  for (const commit of history.commits) {
    const only = here.has(commit.id) && !there.has(commit.id) ? 'local' : !here.has(commit.id) ? 'remote' : undefined;
    if (!here.has(commit.id) && !there.has(commit.id)) {
      throw wrong(`no branch or tag reaches ${commit.id}.`);
    }
    if (only !== commit.only) {
      throw wrong(`${commit.id} is ${only ? `only ${only}` : 'on both sides'} by the branches, and says otherwise.`);
    }
  }

  return {
    made: {
      commits,
      head: history.branch,
      branches,
      tags,
      remote: {
        name: history.remote.name,
        folder: `${REMOTES}/${history.remote.folder}`,
        branches: remoteBranches,
      },
      follows: { [history.branch]: history.upstream },
    },
    working,
  };
}

/** Makes the examples' repository and its remote on a file system, with what is not committed yet; answers the id
    git has for each commit, by its name in the history. Where they are made under another folder (`at`, a folder of
    a disk), the repository still names its remote where the archive has it. */
export async function makeExamples(
  fs: RunnerFs,
  history: History,
  files: Map<string, Bytes>,
  at = '',
): Promise<Record<string, string>> {
  const { made, working } = historyMade(history, files);
  const remote = { ...made.remote, folder: at + made.remote.folder };
  const ids = await makeRepository(fs, at + REPOSITORY, { ...made, remote }, made.remote.folder);
  for (const [path, bytes] of working) {
    const file = `${at}${REPOSITORY}/${EXAMPLES}/${path}`;
    await fs.promises.mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true });
    await fs.promises.writeFile(file, bytes);
  }
  return ids;
}
