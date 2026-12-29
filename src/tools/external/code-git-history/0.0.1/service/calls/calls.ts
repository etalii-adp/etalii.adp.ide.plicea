/* What the page of the Git history tool asks of its service: the course of the history of the repository an item is, a
   part of its commits with what they changed, and the files there were at a moment; and what the agent a person set may
   ask of it (githistory_summary): who worked on it, and which files changed most, in words. All of it is read from the
   clone (ToolServiceHost.repository), and nothing is kept but the order of the commits, for the histories that were
   last asked for: a page asks for part after part of the same one. */
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import type { ToolRepository, ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import {
  courseOf,
  dayOf,
  inOrder,
  PORTION,
  sizeOf,
  STRETCH,
  type Commit,
  type Course,
  type Moment,
  type SizedFile,
  type Touched,
} from '../../format/history';
import { nth } from '../../../../../../core/platform/present';

/* the commits of the histories that were last asked for, in the order they are played */
const KEPT = 4;
const kept = new Map<string, Promise<Moment[]>>();

async function historyOf(host: ToolServiceHost): Promise<{ repository: ToolRepository; commits: Moment[] }> {
  if (!host.repository) {
    throw new Error('This is in no Git repository.');
  }
  const repository = await host.repository();
  const key = [host.project, host.item, repository.within, repository.head].join('\n');
  let commits = kept.get(key);
  if (!commits) {
    commits = repository.commits().then(inOrder);
    commits.catch(() => kept.delete(key));
  }
  /* the one that was asked for last is let go of last */
  kept.delete(key);
  kept.set(key, commits);
  for (const old of [...kept.keys()].slice(0, -KEPT)) {
    kept.delete(old);
  }
  return { repository, commits: await commits };
}

/* a part of the commits, with what they changed */
async function commitsFrom(repository: ToolRepository, moments: readonly Moment[]): Promise<Commit[]> {
  const changes = await repository.changes(moments.map(one => one.hash));
  const at = new Map(moments.map(one => [one.hash, one.at]));
  return changes.map(one => ({ ...one, at: at.get(one.hash) ?? 0 }));
}

const NOTHING = { type: 'object', properties: {} } as const satisfies AgentParameters;

const history: ToolCall<Record<string, never>, Course> = {
  title: 'Read the history of the repository',
  looked: true,
  arguments: NOTHING,
  run: async (_, host) => {
    const { repository, commits } = await historyOf(host);
    return courseOf(repository.head, commits);
  },
};

const historyCommits: ToolCall<{ from: number; count: number }, Commit[]> = {
  title: 'Read commits of the repository',
  looked: true,
  arguments: {
    type: 'object',
    properties: {
      from: { type: 'integer', minimum: 0, description: 'How many commits come before the first one that is read.' },
      count: { type: 'integer', minimum: 1, maximum: PORTION, description: 'How many commits are read.' },
    },
    required: ['from', 'count'],
  },
  run: async ({ from, count }, host) => {
    const { repository, commits } = await historyOf(host);
    return commitsFrom(repository, commits.slice(from, from + count));
  },
};

const historyFiles: ToolCall<{ at?: number }, readonly SizedFile[]> = {
  title: 'Read the files of the repository',
  looked: true,
  arguments: {
    type: 'object',
    properties: {
      at: { type: 'integer', minimum: 0, description: 'The moment, in seconds since 1970; now where it is left out.' },
    },
  },
  run: async ({ at }, host) => {
    const { repository } = await historyOf(host);
    return repository.files(at);
  },
};

const historyTouched: ToolCall<{ from: number; count: number }, Touched> = {
  title: 'Read who changed files last',
  looked: true,
  arguments: {
    type: 'object',
    properties: {
      from: { type: 'integer', minimum: 0, description: 'How many commits come before the first one that is read.' },
      count: { type: 'integer', minimum: 1, maximum: STRETCH, description: 'How many commits are read.' },
    },
    required: ['from', 'count'],
  },
  run: async ({ from, count }, host) => {
    const { repository, commits } = await historyOf(host);
    const hashes = commits.slice(from, from + count).map(one => one.hash);
    return touchedIn(await repository.changes(hashes, false));
  },
};

/** Who changed files last within commits that are in the order they are played; one that was only taken away is left out. */
export function touchedIn(commits: ReadonlyArray<Pick<Commit, 'author' | 'files'>>): Touched {
  const people = new Map<string, number>();
  const files = new Map<string, number>();
  for (const { author, files: changed } of commits) {
    let person = people.get(author);
    if (person === undefined) {
      person = people.size;
      people.set(author, person);
    }
    for (const { path, change } of changed) {
      if (change === 'deleted') {
        files.delete(path);
      } else {
        files.set(path, person);
      }
    }
  }
  return { people: [...people.keys()], files: [...files] };
}

/* how many commits a summary reads what they changed of at most, the newest, and how many of each list it names */
const READ = 4000;
const LISTED = 15;

interface Asked {
  readonly since?: string;
  readonly until?: string;
  readonly folder?: string;
  readonly author?: string;
}
interface Counted {
  readonly name: string;
  readonly commits: number;
}
/** What a summary says of a history. */
export interface Summary {
  readonly total: number;
  readonly read: number;
  readonly from: number;
  readonly to: number;
  readonly contributors: readonly Counted[];
  readonly files: readonly Counted[];
  readonly largest: readonly SizedFile[];
  /** of how many of the files that are there each was the last to change them, as far as was read */
  readonly last: ReadonlyArray<{ readonly name: string; readonly files: number }>;
  readonly count: number;
  readonly latest: ReadonlyArray<Pick<Commit, 'hash' | 'at' | 'author' | 'subject'>>;
}
const DAY_WRITTEN = /^\d{4}-\d{2}-\d{2}$/;
/* the moment a day begins at, or ends at */
function momentOf(day: string | undefined, ends: boolean): number | undefined {
  if (day === undefined) {
    return undefined;
  }
  const at = !DAY_WRITTEN.test(day) ? Number.NaN : Date.parse(`${day}T${ends ? '23:59:59' : '00:00:00'}Z`);
  if (Number.isNaN(at)) {
    throw new Error(`${day} is no day: write one as 2026-12-24.`);
  }
  return Math.floor(at / 1000);
}
const most = (counts: ReadonlyMap<string, number>): Counted[] =>
  [...counts]
    .map(([name, commits]) => ({ name, commits }))
    .sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name));

async function summed(args: Asked, host: ToolServiceHost): Promise<Summary> {
  const { repository, commits } = await historyOf(host);
  const since = momentOf(args.since, false) ?? 0;
  const until = momentOf(args.until, true) ?? Infinity;
  const folder = (args.folder ?? '').split('/').filter(Boolean).join('/');
  const author = args.author?.toLowerCase();
  const inside = (path: string): boolean => !folder || path === folder || path.startsWith(folder + '/');
  const asked = commits.filter(one => one.at >= since && one.at <= until);
  const reading = asked.slice(-READ);
  const people = new Map<string, number>();
  const changed = new Map<string, number>();
  const found: Commit[] = [];
  for (let at = 0; at < reading.length; at += PORTION) {
    for (const commit of await commitsFrom(repository, reading.slice(at, at + PORTION))) {
      const files = commit.files.filter(file => inside(file.path));
      if ((folder && !files.length) || (author && !commit.author.toLowerCase().includes(author))) {
        continue;
      }
      found.push(commit);
      people.set(commit.author, (people.get(commit.author) ?? 0) + 1);
      for (const file of files) {
        changed.set(file.path, (changed.get(file.path) ?? 0) + 1);
      }
    }
  }
  const files = (await repository.files(args.until === undefined ? undefined : until)).filter(file =>
    inside(file.path),
  );
  const there = new Set(files.map(file => file.path));
  const touched = touchedIn(found);
  const last = new Map<string, number>();
  for (const [path, person] of touched.files) {
    if (there.has(path)) {
      const name = nth(touched.people, person);
      last.set(name, (last.get(name) ?? 0) + 1);
    }
  }
  return {
    total: asked.length,
    read: reading.length,
    from: found[0]?.at ?? 0,
    to: found.at(-1)?.at ?? 0,
    contributors: most(people),
    files: most(changed).slice(0, LISTED),
    largest: [...files].sort((a, b) => b.size - a.size).slice(0, LISTED),
    last: [...last]
      .map(([name, count]) => ({ name, files: count }))
      .sort((a, b) => b.files - a.files || a.name.localeCompare(b.name))
      .slice(0, LISTED),
    count: files.length,
    latest: found
      .slice(-LISTED)
      .reverse()
      .map(({ hash, at, author, subject }) => ({ hash: hash.slice(0, 10), at, author, subject })),
  };
}

/** A summary in words a model reads well. */
export function saidOf(summary: Summary): string {
  const { contributors, files, largest, latest } = summary;
  const commits = contributors.reduce((sum, one) => sum + one.commits, 0);
  if (!commits) {
    return 'No commit of the history is what was asked for.';
  }
  const listed = (title: string, lines: readonly string[]): string =>
    lines.length ? `\n${title}:\n${lines.map(line => `- ${line}`).join('\n')}` : '';
  return [
    `${commits} commits by ${contributors.length} contributors from ${dayOf(summary.from)} to ${dayOf(summary.to)}, merges left out. ${summary.count} files.`,
    summary.read < summary.total
      ? ` Only the newest ${summary.read} of ${summary.total} commits were read: ask with since and until for others.`
      : '',
    listed(
      'Contributors by commits',
      contributors.slice(0, LISTED).map(one => `${one.name}: ${one.commits}`),
    ),
    listed(
      'Contributors by how many of the files they were the last to change',
      summary.last.map(one => `${one.name}: ${one.files}`),
    ),
    listed(
      'Files by how many commits changed them',
      files.map(one => `${one.name}: ${one.commits}`),
    ),
    listed(
      'Largest files',
      largest.map(one => `${one.path}: ${sizeOf(one.size)}`),
    ),
    listed(
      'Latest commits',
      latest.map(one => `${one.hash} ${dayOf(one.at)} ${one.author}: ${one.subject}`),
    ),
  ].join('');
}

const summary: ToolCall<Asked, Summary> = {
  title: 'Sum up the history of the repository',
  arguments: {
    type: 'object',
    properties: {
      since: {
        type: 'string',
        minLength: 10,
        maxLength: 10,
        description: 'The first day, as 2026-01-31; from the first commit if left out.',
      },
      until: {
        type: 'string',
        minLength: 10,
        maxLength: 10,
        description: 'The last day, as 2026-12-24; until now if left out.',
      },
      folder: {
        type: 'string',
        description: 'Only what changed in this folder, by its path from the root of the repository.',
      },
      author: { type: 'string', description: 'Only commits of who has this in their name.' },
    },
  },
  run: summed,
  agent: {
    description:
      'Says who worked on a Git repository and what they changed: the contributors by how many commits they made, of how many files they were the last to change, the files that changed most, the largest files, and the latest commits, over the whole history or a part of it.',
    meta: { title: 'Sum up the Git history', effect: { does: 'reads' } },
    said: saidOf,
  },
};

export const calls = { history, historyCommits, historyFiles, historyTouched, summary } satisfies ToolCalls;
