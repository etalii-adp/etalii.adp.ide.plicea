/* The browser runner (etalii.adp spec 105, contracts/browser-git.md): what answers the rows of the program's git table
   (src/service/workspace/git/run.ts) in the showcase's worker, where no git can be started. Each row is answered with isomorphic-git
   on the clone's file system, and printed as git itself prints it for the row's arguments, so that every reader of
   git's output in src/service/workspace/git/ stays as it is. A row the browser cannot do is refused in words, and nothing is ever
   sent to the repository. */
import { ignored as letGo } from '../../log';
import { sha1 } from '@noble/hashes/legacy.js';
import ignore from 'ignore';
import git from 'isomorphic-git';
import { GitRefused, type GitRow, type GitRunner, type Ran } from '../../service/workspace/git/run';
import { hosting } from '../../service/backends/_example/gen/hosting';
import type { Credentials } from './credentials';
import { hunks, linesOf, steps } from './diff';

/* ---- what the runner is handed ------------------------------------------------------------------------------------ */

/** The part of a file system the runner and isomorphic-git use: `node:fs/promises` as the clone's worker has it. */
export interface RunnerFs {
  promises: {
    readFile(path: string, options?: 'utf8' | { encoding?: 'utf8' }): Promise<string | Uint8Array>;
    writeFile(path: string, data: string | Uint8Array, options?: unknown): Promise<void>;
    unlink(path: string): Promise<void>;
    readdir(path: string): Promise<string[]>;
    mkdir(path: string, options?: unknown): Promise<unknown>;
    rmdir(path: string): Promise<void>;
    stat(path: string): Promise<{
      isDirectory(): boolean;
      isFile(): boolean;
      isSymbolicLink(): boolean;
      size: number;
      mtimeMs: number;
      mode: number;
    }>;
    lstat(path: string): Promise<{
      isDirectory(): boolean;
      isFile(): boolean;
      isSymbolicLink(): boolean;
      size: number;
      mtimeMs: number;
      mode: number;
    }>;
    readlink?(path: string): Promise<string>;
    symlink?(target: string, path: string): Promise<void>;
    chmod?(path: string, mode: number): Promise<void>;
  };
}

export interface RunnerSettings {
  fs: RunnerFs;
  /** how isomorphic-git reaches a repository over HTTP */
  http?: Parameters<typeof git.fetch>[0]['http'];
  /** the repository's address as the program shows it, which is GitHub's */
  address: string;
  /** where a fetch of that address goes instead: the relay */
  through?: string;
  /** what every request to the relay carries (an `Origin` in the tests) */
  headers?: Record<string, string>;
  /** the time of a commit: now, unless a test pins it */
  now?: () => Date;
  /** what isomorphic-git says it is */
  version?: string;
  /** who commits where a repository names nobody, as git's global configuration says it: the showcase's visitor */
  identity?: { name: string; email: string };
  /** the relay's address, whose second passage takes a visitor's push of their own repository (spec 106) */
  relay?: string;
  /** the tokens a visitor pushes with */
  credentials?: Credentials;
  /* how a time in UTC ends: "Z" as newer git prints it (2.56 does), or "+00:00" as older git does (2.43) */
  utc?: 'Z' | '+00:00';
}

/* the rows git answers outside a repository: what it is, where one is, and making one */
const OUTSIDE: ReadonlySet<GitRow> = new Set<GitRow>(['version', 'where', 'clone', 'cloneBare', 'init', 'checkName']);

/** What the showcase cannot do in a browser (FR-004). */
export const NOT_HERE = 'This is not available in the showcase: it keeps its repository in this browser.';
/** What would send something to the repository (FR-019). */
export const SENDS_NOTHING = 'The showcase keeps its commits in this browser and sends nothing to the repository.';

const NOT_AVAILABLE: readonly GitRow[] = ['rebase', 'rebaseGoing', 'revert', 'revertGoing', 'blame', 'mergePreview'];

/* ---- answering ---------------------------------------------------------------------------------------------------- */

const encoder = new TextEncoder();
const decoder = new TextDecoder();
type Bytes = Uint8Array;
/* Buffer is there in Node and, by the worker's own copy of it, in the browser: isomorphic-git needs it as well */
const asBuffer = (bytes: Bytes): Ran['bytes'] =>
  (globalThis as unknown as { Buffer: { from(bytes: Bytes): Ran['bytes'] } }).Buffer.from(bytes);
function answer(out: string | Bytes = '', code = 0, said = ''): Ran {
  const bytes = typeof out === 'string' ? encoder.encode(out) : out;
  return { out: typeof out === 'string' ? out : decoder.decode(out), bytes: asBuffer(bytes), said, code };
}
const refuse = (words: string, code = 128): never => {
  throw new GitRefused(words, code);
};
const ZERO = '0'.repeat(40);
const short = (oid: string): string => oid.slice(0, 7);
const mode = (value: number): string => value.toString(8).padStart(6, '0');

/* ---- reading what git keeps --------------------------------------------------------------------------------------- */

interface Entry {
  path: string;
  mode: number;
  oid: string;
  stage: number;
  size: number;
  mtime: number;
}
/* The index as git and isomorphic-git write it (versions 2 and 3): every entry with its stage, which isomorphic-git has
   no call for. */
async function indexOf(fs: RunnerFs, gitdir: string): Promise<Entry[]> {
  let bytes: Bytes;
  try {
    bytes = (await fs.promises.readFile(`${gitdir}/index`)) as Bytes;
  } catch {
    return [];
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(4);
  const count = view.getUint32(8);
  const entries: Entry[] = [];
  let at = 12;
  for (let n = 0; n < count; n++) {
    const mtime = view.getUint32(at + 8);
    const entryMode = view.getUint32(at + 24);
    const size = view.getUint32(at + 36);
    const oid = [...bytes.subarray(at + 40, at + 60)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    const flags = view.getUint16(at + 60);
    let name = at + 62;
    if (version >= 3 && flags & 0x4000) name += 2;
    let end = name;
    while (bytes[end] !== 0) end++;
    const path = decoder.decode(bytes.subarray(name, end));
    entries.push({ path, mode: entryMode, oid, stage: (flags >> 12) & 3, size, mtime });
    at += (end - at + 8) & ~7;
  }
  return entries;
}

/* A file in conflict in the index, as `apply --3way` leaves it: its entry is replaced by one for each side that has
   it (1 the base, 2 ours, 3 theirs). isomorphic-git has no call for that, so the index is written here: every other
   entry as it was, in git's order, and the checksum git reads it by. */
async function writeConflict(
  fs: RunnerFs,
  gitdir: string,
  path: string,
  mode: number,
  sides: Array<[1 | 2 | 3, string]>,
): Promise<void> {
  const bytes = (await fs.promises.readFile(`${gitdir}/index`)) as Bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(4);
  const count = view.getUint32(8);
  const kept: Array<{ path: string; stage: number; raw: Bytes }> = [];
  let at = 12;
  for (let n = 0; n < count; n++) {
    const flags = view.getUint16(at + 60);
    let name = at + 62;
    if (version >= 3 && flags & 0x4000) name += 2;
    let end = name;
    while (bytes[end] !== 0) end++;
    const length = (end - at + 8) & ~7;
    const entryPath = decoder.decode(bytes.subarray(name, end));
    if (entryPath !== path) kept.push({ path: entryPath, stage: (flags >> 12) & 3, raw: bytes.slice(at, at + length) });
    at += length;
  }
  const named = encoder.encode(path);
  for (const [stage, oid] of sides) {
    const length = (62 + named.length + 8) & ~7;
    const raw = new Uint8Array(length);
    const entry = new DataView(raw.buffer);
    entry.setUint32(24, mode);
    for (let n = 0; n < 20; n++) raw[40 + n] = parseInt(oid.slice(2 * n, 2 * n + 2), 16);
    entry.setUint16(60, (stage << 12) | Math.min(named.length, 0xfff));
    raw.set(named, 62);
    kept.push({ path, stage, raw });
  }
  kept.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.stage - b.stage));
  const size = 12 + kept.reduce((sum, entry) => sum + entry.raw.length, 0);
  const out = new Uint8Array(size + 20);
  const header = new DataView(out.buffer);
  out.set(encoder.encode('DIRC'), 0);
  header.setUint32(4, version);
  header.setUint32(8, kept.length);
  let to = 12;
  for (const entry of kept) {
    out.set(entry.raw, to);
    to += entry.raw.length;
  }
  out.set(sha1(out.subarray(0, size)), size);
  await fs.promises.writeFile(`${gitdir}/index`, out);
}

interface Leaf {
  mode: number;
  oid: string;
}
/* every file of a tree by its path */
/* the tree with no file in it, as every git knows it without keeping it: what a commit without a parent is compared with */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

async function filesOf(fs: RunnerFs, dir: string, oid: string, within = ''): Promise<Map<string, Leaf>> {
  const files = new Map<string, Leaf>();
  const walk = async (tree: string, prefix: string): Promise<void> => {
    const { tree: entries } = await git.readTree({ fs, dir, oid: tree });
    for (const entry of entries) {
      const path = prefix + entry.path;
      if (entry.type === 'tree') {
        if (!within || (within + '/').startsWith(path + '/') || path.startsWith(within + '/'))
          await walk(entry.oid, path + '/');
      } else if (!within || path.startsWith(within + '/'))
        files.set(path, { mode: parseInt(entry.mode, 8), oid: entry.oid });
    }
  };
  await walk(oid, '');
  return files;
}

interface Who {
  name: string;
  email: string;
  timestamp: number;
  timezoneOffset: number;
}
interface Commit {
  oid: string;
  parents: string[];
  author: Who;
  committer: Who;
  message: string;
  tree: string;
}

/* a time as git's strict ISO 8601 says it, in the zone it was written in */
function iso(who: Who, utc: 'Z' | '+00:00' = 'Z'): string {
  const offset = -who.timezoneOffset;
  if (offset === 0) return new Date(who.timestamp * 1000).toISOString().slice(0, 19) + utc;
  const local = new Date((who.timestamp + offset * 60) * 1000).toISOString().slice(0, 19);
  const sign = offset < 0 ? '-' : '+';
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
  const minutes = String(Math.abs(offset) % 60).padStart(2, '0');
  return `${local}${sign}${hours}:${minutes}`;
}
const COMMIT = (commit: Commit, parents = commit.parents, utc?: 'Z' | '+00:00'): string =>
  [
    commit.oid,
    short(commit.oid),
    parents.join(' '),
    commit.author.name,
    commit.author.email,
    iso(commit.author, utc),
    commit.committer.name,
    iso(commit.committer, utc),
    commit.message,
  ].join('\x1f');

/* the text a patch of one file makes of the text it was made from */
function applyHunks(base: string, part: string): string {
  const lines = base === '' ? [] : base.replace(/\n$/, '').split('\n');
  const endedBefore = base === '' || base.endsWith('\n');
  const out: string[] = [];
  let at2 = 0;
  let ended = endedBefore;
  const body = part.split('\n');
  for (let n = 0; n < body.length; n++) {
    const header = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@/.exec(body[n]);
    if (!header) continue;
    const start = Number(header[1]) - (header[2] === '0' ? 0 : 1);
    while (at2 < start) out.push(lines[at2++]);
    for (n++; n < body.length && !body[n].startsWith('@@') && !body[n].startsWith('diff --git '); n++) {
      const line = body[n];
      if (line.startsWith(' ')) {
        out.push(line.slice(1));
        at2++;
      } else if (line.startsWith('-')) at2++;
      else if (line.startsWith('+')) out.push(line.slice(1));
      else if (line.startsWith('\\')) {
        /* which side lost its line break is the line before */
        if (body[n - 1].startsWith('-')) ended = true;
        else ended = false;
      }
    }
    n--;
  }
  while (at2 < lines.length) out.push(lines[at2++]);
  if (!out.length) return '';
  return out.join('\n') + (ended ? '\n' : '');
}

/* a three-way merge of two texts made from one, line by line: what one side changed and the other did not is taken,
   and where both changed the same or neighbouring lines differently, both are kept between conflict markers */
export function merge3(base: string, ours: string, theirs: string): { text: string; conflicted: boolean } {
  const b = linesOf(base).lines;
  type Chunk = { start: number; end: number; lines: string[] };
  const chunksOf = (other: string[]): Chunk[] => {
    const chunks: Chunk[] = [];
    let pending: Chunk | undefined;
    for (const step of steps(b, other)) {
      if (step.kind === ' ') {
        if (pending) chunks.push(pending);
        pending = undefined;
        continue;
      }
      pending ??= { start: step.before, end: step.before, lines: [] };
      if (step.kind === '-') pending.end = step.before + 1;
      else pending.lines.push(step.line);
    }
    if (pending) chunks.push(pending);
    return chunks;
  };
  const sides = [chunksOf(linesOf(ours).lines), chunksOf(linesOf(theirs).lines)];
  const taken = [0, 0];
  /* what one side makes of the base's lines from `start` to `end`, by its chunks there */
  const textOf = (chunks: Chunk[], start: number, end: number): string[] => {
    const out: string[] = [];
    let n = start;
    for (const chunk of chunks) {
      out.push(...b.slice(n, chunk.start), ...chunk.lines);
      n = chunk.end;
    }
    return [...out, ...b.slice(n, end)];
  };
  const out: string[] = [];
  let conflicted = false;
  let n = 0;
  for (;;) {
    const next = Math.min(...sides.map((chunks, side) => chunks[taken[side]]?.start ?? Infinity));
    if (next === Infinity) break;
    out.push(...b.slice(n, next));
    n = next;
    let end = n;
    const inRegion: Chunk[][] = [[], []];
    for (let grew = true; grew;) {
      grew = false;
      for (const side of [0, 1]) {
        const chunk = sides[side][taken[side]];
        if (chunk && chunk.start <= end) {
          inRegion[side].push(chunk);
          taken[side]++;
          end = Math.max(end, chunk.end);
          grew = true;
        }
      }
    }
    const [mine, yours] = inRegion.map(chunks => textOf(chunks, n, end));
    if (!inRegion[1].length || mine.join('\n') === yours.join('\n')) out.push(...mine);
    else if (!inRegion[0].length) out.push(...yours);
    else {
      conflicted = true;
      out.push('<<<<<<< ours', ...mine, '=======', ...yours, '>>>>>>> theirs');
    }
    n = end;
  }
  out.push(...b.slice(n));
  const ended = (ours === '' || ours.endsWith('\n')) && (theirs === '' || theirs.endsWith('\n'));
  return { text: out.length ? out.join('\n') + (ended ? '\n' : '') : '', conflicted };
}

/* ---- the runner --------------------------------------------------------------------------------------------------- */

export function browserRunner(settings: RunnerSettings): GitRunner {
  const { fs } = settings;
  const now = settings.now ?? (() => new Date());
  const cache = {};
  const at = (dir: string) => ({ fs, dir, cache });

  const hasRemote = async (dir: string, name: string): Promise<boolean> =>
    (await git.listRemotes({ ...at(dir) })).some(one => one.remote === name);
  /* the clone of the published examples: where it goes stays as the showcase made it (spec 106, FR-019) */
  const examplesClone = async (dir: string): Promise<boolean> =>
    (await git.listRemotes({ ...at(dir) })).some(one => one.url === settings.address);

  /* the showcase takes only an https:// address of a listed hosting service for a visitor's remote (FR-016) */
  const SHOWCASE_ONLY = `The showcase pushes over HTTPS to ${hosting.map(one => one.name).join(', ')} only.`;
  const serviceOf = (address: string) => {
    const parsed = /^https:\/\/([^/@:]+)(\/[^?#]+)$/i.exec(address);
    const host = parsed?.[1].toLowerCase();
    const service = host && hosting.find(one => new URL(one.address.replace(/\{\w+\}/g, 'x')).host === host);
    return parsed && service ? { host: host as string, path: parsed[2], service } : undefined;
  };
  const showcaseAddress = (address: string): void => {
    if (settings.credentials && !serviceOf(address)) refuse(`${SHOWCASE_ONLY} ${address} is not one of them.`, 1);
  };
  /* A visitor's push of their own repository (spec 106, FR-020): through the relay's second passage, with the token
     given for this push or the one this browser remembers for the repository. The examples' clone sends nothing
     (FR-019). A refusal of the service forgets the token and says what the service said. */
  const pushOwn = async (
    dir: string,
    to: string,
    branch: string,
    as: string,
    force: boolean,
    follow: boolean,
  ): Promise<Ran> => {
    if (await examplesClone(dir)) return refuse(SENDS_NOTHING, 1);
    const address = await git.getConfig({ ...at(dir), path: `remote.${to}.url` });
    if (typeof address !== 'string')
      return refuse(
        `fatal: '${to}' does not appear to be a git repository\nfatal: Could not read from remote repository.`,
      );
    const reached = serviceOf(address);
    if (!reached || !settings.relay || !settings.http || !settings.credentials)
      return refuse(`${SHOWCASE_ONLY} ${address} is not one of them.`, 1);
    const { service } = reached;
    const credentials = settings.credentials;
    const token = await credentials.forPush(address);
    if (!token)
      return refuse(
        `A token is needed to push to ${service.name}: none was given, and this browser remembers none for ${address}.`,
        1,
      );
    let refusedAuth = false;
    try {
      const pushed = await git.push({
        ...at(dir),
        http: settings.http,
        url: `${settings.relay}/${reached.host}${reached.path}`,
        remote: to,
        ref: branch,
        remoteRef: as,
        force,
        headers: settings.headers,
        onAuth: () => ({ username: service.username, password: token }),
        onAuthFailure: () => {
          refusedAuth = true;
          return { cancel: true };
        },
      });
      if (!pushed.ok) {
        const why = Object.values(pushed.refs ?? {}).find(one => !one.ok)?.error ?? 'the remote refused the push';
        return refuse(
          `! [remote rejected] ${branch} -> ${as} (${why})\nerror: failed to push some refs to '${address}'`,
          1,
        );
      }
    } catch (error) {
      if (refusedAuth || (error as { data?: { statusCode?: number } }).data?.statusCode === 401) {
        await credentials.refused(address);
        return refuse(
          `${service.name} refused the token: Authentication failed for '${address}'. It is not kept.`,
          128,
        );
      }
      const data = (error as { data?: { statusCode?: number; response?: string } }).data;
      const said = data?.response?.trim() || (error as Error).message;
      return refuse(`fatal: unable to access '${address}': ${said}`, 128);
    } finally {
      credentials.done();
    }
    const oid = await git.resolveRef({ ...at(dir), ref: `refs/heads/${branch}` });
    await git.writeRef({ ...at(dir), ref: `refs/remotes/${to}/${as}`, value: oid, force: true });
    if (follow) {
      await git.setConfig({ ...at(dir), path: `branch.${branch}.remote`, value: to });
      await git.setConfig({ ...at(dir), path: `branch.${branch}.merge`, value: `refs/heads/${as}` });
    }
    return answer('', 0, follow ? `branch '${branch}' set up to track '${to}/${as}'.\n` : '');
  };

  const shallowOf = async (dir: string): Promise<Set<string>> => {
    const text = (await fs.promises.readFile(`${dir}/.git/shallow`, 'utf8').catch(() => '')) as string;
    return new Set(text.split('\n').filter(Boolean));
  };
  const commits = new Map<string, Commit>();
  const commitOf = async (dir: string, oid: string, shallow: Set<string>): Promise<Commit> => {
    const kept = commits.get(oid);
    if (kept) return { ...kept, parents: shallow.has(oid) ? [] : kept.parents };
    const { commit } = await git.readCommit({ ...at(dir), oid });
    const read: Commit = {
      oid,
      parents: commit.parent,
      author: commit.author,
      committer: commit.committer,
      message: commit.message,
      tree: commit.tree,
    };
    commits.set(oid, read);
    return { ...read, parents: shallow.has(oid) ? [] : read.parents };
  };

  /* a branch, a tag, HEAD or a commit, as the commit it names */
  const commitNamed = async (dir: string, name: string): Promise<string> => {
    let oid: string | undefined;
    if (/^[0-9a-f]{4,40}$/.test(name))
      oid = await git.expandOid({ ...at(dir), oid: name }).catch(letGo('client/clone-worker/runner'));
    if (!oid)
      for (const full of name === 'HEAD'
        ? ['HEAD']
        : [name, `refs/heads/${name}`, `refs/tags/${name}`, `refs/remotes/${name}`])
        if ((oid = await git.resolveRef({ ...at(dir), ref: full }).catch(letGo('client/clone-worker/runner')))) break;
    if (!oid) return refuse(`fatal: ambiguous argument '${name}': unknown revision or path not in the working tree.`);
    /* a tag with a message names its commit */
    for (;;) {
      const { type, object } = await git.readObject({ ...at(dir), oid, format: 'parsed' });
      if (type !== 'tag') return oid;
      oid = (object as { object: string }).object;
    }
  };
  const headOf = (dir: string): Promise<string | undefined> =>
    git.resolveRef({ ...at(dir), ref: 'HEAD' }).catch(letGo('client/clone-worker/runner'));
  const branchOf = (dir: string): Promise<string | undefined> =>
    git.currentBranch({ ...at(dir), fullname: false, test: true }).then(branch => branch || undefined);

  /* every commit from the given ones back, children before parents, newest first otherwise (--date-order) */
  const history = async (dir: string, from: string[], stop: Set<string> = new Set()): Promise<Commit[]> => {
    const shallow = await shallowOf(dir);
    const all = new Map<string, Commit>();
    const children = new Map<string, number>();
    const queue = [...from];
    while (queue.length) {
      const oid = queue.pop() as string;
      if (all.has(oid) || stop.has(oid)) continue;
      const commit = await commitOf(dir, oid, shallow);
      all.set(oid, commit);
      for (const parent of commit.parents) {
        if (stop.has(parent)) continue;
        children.set(parent, (children.get(parent) ?? 0) + 1);
        queue.push(parent);
      }
    }
    const ready = [...new Set(from)]
      .filter(oid => all.has(oid) && !children.get(oid))
      .map(oid => all.get(oid) as Commit);
    const ordered: Commit[] = [];
    while (ready.length) {
      ready.sort((a, b) => b.committer.timestamp - a.committer.timestamp);
      const next = ready.shift() as Commit;
      ordered.push(next);
      for (const parent of next.parents) {
        const left = (children.get(parent) ?? 0) - 1;
        children.set(parent, left);
        if (left === 0 && all.has(parent)) ready.push(all.get(parent) as Commit);
      }
    }
    return ordered;
  };
  const reachable = async (dir: string, from: string): Promise<Set<string>> =>
    new Set((await history(dir, [from])).map(commit => commit.oid));

  /* What a commit changed of a path, by the trees: whether the two have the same there. */
  const treeAt = async (dir: string, tree: string, path: string): Promise<string | undefined> => {
    if (!path) return tree;
    let oid = tree;
    for (const name of path.split('/')) {
      const { tree: entries } = await git.readTree({ ...at(dir), oid });
      const found = entries.find(entry => entry.path === name);
      if (!found) return undefined;
      oid = found.oid;
    }
    return oid;
  };

  /* A log as `git log --date-order` prints it, of a folder where one is named: a commit is shown where it changed the
     folder, a merge that has the folder as one of its parents had follows that parent alone, and the parents a shown
     commit is printed with are the nearest shown ones (--parents). */
  const logOf = async (
    dir: string,
    from: string[],
    within: string,
    stop = new Set<string>(),
  ): Promise<Array<{ commit: Commit; parents: string[] }>> => {
    const shallow = await shallowOf(dir);
    if (!within) return (await history(dir, from, stop)).map(commit => ({ commit, parents: commit.parents }));
    const followed = new Map<string, string[]>();
    const shown = new Set<string>();
    const queue = [...from];
    const seen = new Set<string>();
    while (queue.length) {
      const oid = queue.pop() as string;
      if (seen.has(oid) || stop.has(oid)) continue;
      seen.add(oid);
      const commit = await commitOf(dir, oid, shallow);
      const mine = await treeAt(dir, commit.tree, within);
      const theirs = await Promise.all(
        commit.parents.map(async parent => treeAt(dir, (await commitOf(dir, parent, shallow)).tree, within)),
      );
      const same = commit.parents.findIndex((_, n) => theirs[n] === mine);
      if (same >= 0) followed.set(oid, [commit.parents[same]]);
      else {
        followed.set(oid, commit.parents);
        if (mine !== undefined || theirs.some(tree => tree !== undefined)) shown.add(oid);
      }
      queue.push(...(followed.get(oid) as string[]));
    }
    const nearest = (oid: string, path = new Set<string>()): string[] => {
      if (shown.has(oid)) return [oid];
      if (path.has(oid)) return [];
      path.add(oid);
      return (followed.get(oid) ?? []).flatMap(parent => nearest(parent, path));
    };
    const ordered = await history(dir, from, stop);
    return ordered
      .filter(commit => shown.has(commit.oid))
      .map(commit => ({
        commit,
        parents: [...new Set((followed.get(commit.oid) ?? []).flatMap(parent => nearest(parent)))],
      }));
  };

  /* the branch the one that is checked out follows, and where its remote's copy of it is */
  const upstreamOf = async (dir: string, branch: string): Promise<{ name: string; ref: string } | undefined> => {
    const remote = await git.getConfig({ ...at(dir), path: `branch.${branch}.remote` });
    const merge = await git.getConfig({ ...at(dir), path: `branch.${branch}.merge` });
    if (!remote || !merge) return undefined;
    const name = String(merge).replace(/^refs\/heads\//, '');
    /* a branch that follows a branch of its own repository */
    if (remote === '.') return { name, ref: `refs/heads/${name}` };
    return { name: `${remote}/${name}`, ref: `refs/remotes/${remote}/${name}` };
  };
  /* how many commits each of two has that the other has not */
  const apart = async (dir: string, ours: string, theirs: string): Promise<[number, number]> => {
    const a = await reachable(dir, ours);
    const b = await reachable(dir, theirs);
    return [[...a].filter(oid => !b.has(oid)).length, [...b].filter(oid => !a.has(oid)).length];
  };

  /* ---- the state of the files ---- */

  const worktreeMode = (stats: { mode: number; isSymbolicLink(): boolean }): number =>
    stats.isSymbolicLink() ? 0o120000 : stats.mode & 0o111 ? 0o100755 : 0o100644;
  const contentOf = async (dir: string, path: string): Promise<Bytes> => {
    const stats = await fs.promises.lstat(`${dir}/${path}`);
    if (stats.isSymbolicLink() && fs.promises.readlink)
      return encoder.encode(await fs.promises.readlink(`${dir}/${path}`));
    return (await fs.promises.readFile(`${dir}/${path}`)) as Bytes;
  };
  const hashOf = async (dir: string, path: string): Promise<string> =>
    (await git.hashBlob({ object: await contentOf(dir, path) })).oid;
  /* every file of the folder by its path, but git's own */
  const worktreeOf = async (
    dir: string,
    within: string,
  ): Promise<Map<string, { mode: number; size: number; mtime: number }>> => {
    const found = new Map<string, { mode: number; size: number; mtime: number }>();
    const walk = async (folder: string): Promise<void> => {
      const names = await fs.promises.readdir(folder ? `${dir}/${folder}` : dir).catch(() => [] as string[]);
      for (const name of names) {
        const path = folder ? `${folder}/${name}` : name;
        if (path === '.git') continue;
        const stats = await fs.promises.lstat(`${dir}/${path}`);
        if (stats.isDirectory()) await walk(path);
        else found.set(path, { mode: worktreeMode(stats), size: stats.size, mtime: Math.floor(stats.mtimeMs / 1000) });
      }
    };
    await walk(within);
    return found;
  };
  /* what git ignores, as git's isIgnored reads it but with a folder's own "/" kept, so that "build/" matches the folder build */
  const ignoreText = async (path: string): Promise<string> =>
    String(await fs.promises.readFile(path, 'utf8').catch(() => ''));
  const ignored = async (dir: string, filepath: string): Promise<boolean> => {
    const folder = filepath.endsWith('/');
    const pieces = filepath.split('/').filter(Boolean);
    if (pieces[pieces.length - 1] === '.git') return true;
    const excludes = await ignoreText(`${dir}/.git/info/exclude`);
    let ignoring = false;
    for (let i = 0; i < pieces.length; i++) {
      const rules = ignore();
      if (i === 0) rules.add(excludes);
      rules.add(await ignoreText(i ? `${dir}/${pieces.slice(0, i).join('/')}/.gitignore` : `${dir}/.gitignore`));
      const rest = pieces.slice(i);
      /* a folder above that is ignored holds everything in it */
      for (let n = 1; n < rest.length; n++) if (rules.ignores(rest.slice(0, n).join('/') + '/')) return true;
      const path = rest.join('/') + (folder ? '/' : '');
      ignoring = ignoring ? !rules.test(path).unignored : rules.test(path).ignored;
    }
    return ignoring;
  };

  /* `status --porcelain=v2 -z --branch --untracked-files=all --ignored=matching -- <root>` */
  const status = async (dir: string, root: string): Promise<string> => {
    const within = root === '.' ? '' : root;
    const inside = (path: string) => !within || path.startsWith(within + '/');
    const head = await headOf(dir);
    const branch = await branchOf(dir);
    let out = `# branch.oid ${head ?? '(initial)'}\0# branch.head ${branch ?? '(detached)'}\0`;
    if (branch) {
      const upstream = await upstreamOf(dir, branch);
      if (upstream) {
        out += `# branch.upstream ${upstream.name}\0`;
        const theirs = await git
          .resolveRef({ ...at(dir), ref: upstream.ref })
          .catch(letGo('client/clone-worker/runner'));
        if (theirs && head) {
          const [ahead, behind] = await apart(dir, head, theirs);
          out += `# branch.ab +${ahead} -${behind}\0`;
        }
      }
    }
    const committed = head
      ? await filesOf(fs, dir, (await commitOf(dir, head, new Set())).tree, within)
      : new Map<string, Leaf>();
    const index = (await indexOf(fs, `${dir}/.git`)).filter(entry => inside(entry.path));
    const staged = new Map(index.filter(entry => entry.stage === 0).map(entry => [entry.path, entry]));
    const conflicted = new Map<string, Entry[]>();
    for (const entry of index.filter(entry => entry.stage > 0))
      conflicted.set(entry.path, [...(conflicted.get(entry.path) ?? []), entry]);
    const files = await worktreeOf(dir, within);
    /* An entry written in the same second as the index is racily clean, as git calls it: a file changed in that second
       to the same size, as `state: active` becomes `state: locked`, keeps the time the index has, so its content is
       compared instead. */
    const indexed = await fs.promises
      .lstat(`${dir}/.git/index`)
      .then(stats => Math.floor(stats.mtimeMs / 1000))
      .catch(() => 0);
    const lines: Array<[string, string]> = [];
    const removed: Array<{ path: string; leaf: Leaf; worktree: number }> = [];
    const added: Array<{ path: string; entry: Entry; xy: string; worktree: number }> = [];
    for (const path of new Set([...committed.keys(), ...staged.keys()])) {
      if (conflicted.has(path)) continue;
      const before = committed.get(path);
      const entry = staged.get(path);
      const file = files.get(path);
      let x = '.';
      if (!before) x = 'A';
      else if (!entry) x = 'D';
      else if (before.oid !== entry.oid || before.mode !== entry.mode) x = 'M';
      let y = '.';
      let worktree = file?.mode ?? 0;
      if (entry) {
        if (!file) y = 'D';
        else if (file.mode !== entry.mode) y = 'M';
        else if (file.size !== entry.size || file.mtime !== entry.mtime || entry.mtime >= indexed) {
          if ((await hashOf(dir, path)) !== entry.oid) y = 'M';
        }
      } else worktree = 0;
      if (x === '.' && y === '.') continue;
      if (x === 'D') {
        removed.push({ path, leaf: before as Leaf, worktree });
        continue;
      }
      if (x === 'A') {
        added.push({ path, entry: entry as Entry, xy: x + y, worktree });
        continue;
      }
      const b = before as Leaf;
      const e = entry as Entry;
      lines.push([path, `1 ${x}${y} N... ${mode(b.mode)} ${mode(e.mode)} ${mode(worktree)} ${b.oid} ${e.oid} ${path}`]);
    }
    /* a file that was staged away and staged again under another name, the same, is renamed */
    for (const gone of removed) {
      const to = added.findIndex(add => add.entry.oid === gone.leaf.oid);
      if (to >= 0) {
        const [add] = added.splice(to, 1);
        lines.push([
          add.path,
          `2 R${add.xy[1]} N... ${mode(gone.leaf.mode)} ${mode(add.entry.mode)} ${mode(add.worktree)} ${gone.leaf.oid} ${add.entry.oid} R100 ${add.path}\0${gone.path}`,
        ]);
      } else
        lines.push([
          gone.path,
          `1 D. N... ${mode(gone.leaf.mode)} 000000 000000 ${gone.leaf.oid} ${ZERO} ${gone.path}`,
        ]);
    }
    for (const add of added)
      lines.push([
        add.path,
        `1 ${add.xy} N... 000000 ${mode(add.entry.mode)} ${mode(add.worktree)} ${ZERO} ${add.entry.oid} ${add.path}`,
      ]);
    for (const [path, stages] of conflicted) {
      const of = (stage: number) => stages.find(entry => entry.stage === stage);
      const [base, ours, theirs] = [of(1), of(2), of(3)];
      const xy =
        base && ours && theirs
          ? 'UU'
          : !base && ours && theirs
            ? 'AA'
            : base && !ours && theirs
              ? 'DU'
              : base && ours && !theirs
                ? 'UD'
                : ours
                  ? 'AU'
                  : theirs
                    ? 'UA'
                    : 'DD';
      const m = (entry?: Entry) => mode(entry?.mode ?? 0);
      const h = (entry?: Entry) => entry?.oid ?? ZERO;
      lines.push([
        path,
        `u ${xy} N... ${m(base)} ${m(ours)} ${m(theirs)} ${mode(files.get(path)?.mode ?? 0)} ${h(base)} ${h(ours)} ${h(theirs)} ${path}`,
      ]);
    }
    lines.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    for (const [, line] of lines) out += line + '\0';
    /* what git does not track: each file, or what it ignores, a folder that matches as a whole once */
    const tracked = new Set([...staged.keys(), ...conflicted.keys()]);
    const trackedFolders = new Set<string>();
    for (const path of tracked) {
      const names = path.split('/');
      for (let n = 1; n < names.length; n++) trackedFolders.add(names.slice(0, n).join('/'));
    }
    const untracked: string[] = [];
    const ignoring: string[] = [];
    const walk = async (folder: string): Promise<void> => {
      const names = (await fs.promises.readdir(folder ? `${dir}/${folder}` : dir).catch(() => [] as string[])).sort();
      for (const name of names) {
        const path = folder ? `${folder}/${name}` : name;
        if (path === '.git' || tracked.has(path)) continue;
        const stats = await fs.promises.lstat(`${dir}/${path}`);
        if (stats.isDirectory()) {
          if (!trackedFolders.has(path) && (await ignored(dir, path + '/'))) {
            if ((await worktreeOf(dir, path)).size) ignoring.push(path + '/');
          } else await walk(path);
        } else if (await ignored(dir, path)) ignoring.push(path);
        else untracked.push(path);
      }
    };
    await walk(within);
    for (const path of untracked.sort()) out += `? ${path}\0`;
    for (const path of ignoring.sort()) out += `! ${path}\0`;
    return out;
  };

  /* `for-each-ref --format=<REF_FORMAT> refs/heads refs/remotes refs/tags` */
  const refs = async (dir: string): Promise<string> => {
    const head = await branchOf(dir);
    const lines: Array<[string, string]> = [];
    const named = async (full: string) => {
      const object = await git.resolveRef({ ...at(dir), ref: full });
      let peeled = '';
      const { type } = await git.readObject({ ...at(dir), oid: object, format: 'parsed' });
      if (type === 'tag') peeled = await commitNamed(dir, object);
      return { object, peeled };
    };
    for (const branch of await git.listBranches({ ...at(dir) })) {
      const full = `refs/heads/${branch}`;
      const { object } = await named(full);
      let upstream = '';
      let track = '';
      const followed = await upstreamOf(dir, branch);
      if (followed) {
        upstream = followed.name;
        const theirs = await git
          .resolveRef({ ...at(dir), ref: followed.ref })
          .catch(letGo('client/clone-worker/runner'));
        if (!theirs) track = 'gone';
        else {
          const [ahead, behind] = await apart(dir, object, theirs);
          track = [ahead ? `ahead ${ahead}` : '', behind ? `behind ${behind}` : ''].filter(Boolean).join(', ');
        }
      }
      lines.push([full, [full, object, short(object), '', upstream, track, branch === head ? '*' : ' '].join('\0')]);
    }
    for (const remote of await git.listRemotes({ ...at(dir) }))
      for (const branch of await git.listBranches({ ...at(dir), remote: remote.remote })) {
        const full = `refs/remotes/${remote.remote}/${branch}`;
        const { object } = await named(full);
        lines.push([full, [full, object, short(object), '', '', '', ' '].join('\0')]);
      }
    for (const tag of await git.listTags({ ...at(dir) })) {
      const full = `refs/tags/${tag}`;
      const { object, peeled } = await named(full);
      lines.push([full, [full, object, short(object), peeled, '', '', ' '].join('\0')]);
    }
    lines.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    return lines.map(([, line]) => line + '\n').join('');
  };

  /* every commit a branch, a remote's branch or a tag points at, and HEAD (--all) */
  const allTips = async (dir: string): Promise<string[]> => {
    const tips: string[] = [];
    const head = await headOf(dir);
    if (head) tips.push(head);
    for (const branch of await git.listBranches({ ...at(dir) }))
      tips.push(await commitNamed(dir, `refs/heads/${branch}`));
    for (const remote of await git.listRemotes({ ...at(dir) }))
      for (const branch of await git.listBranches({ ...at(dir), remote: remote.remote }))
        if (branch !== 'HEAD') tips.push(await commitNamed(dir, `refs/remotes/${remote.remote}/${branch}`));
    for (const tag of await git.listTags({ ...at(dir) })) tips.push(await commitNamed(dir, `refs/tags/${tag}`));
    return tips;
  };
  const printLog = (shown: Array<{ commit: Commit; parents: string[] }>, limit: number, skip: number): string =>
    shown
      .slice(skip, skip + limit)
      .map(({ commit, parents }) => COMMIT(commit, parents, settings.utc) + '\0')
      .join('');

  /* what two trees differ in, as `diff --name-status -z` prints it, with a file that moved unchanged as renamed */
  const nameStatus = async (
    dir: string,
    from: Map<string, Leaf>,
    to: Map<string, Leaf>,
  ): Promise<Array<[string, string]>> => {
    const entries: Array<[string, string]> = [];
    const gone: string[] = [];
    const come: string[] = [];
    for (const path of new Set([...from.keys(), ...to.keys()])) {
      const a = from.get(path);
      const b = to.get(path);
      if (a && b) {
        if (a.oid === b.oid && a.mode === b.mode) continue;
        entries.push([path, `${(a.mode & 0o170000) !== (b.mode & 0o170000) ? 'T' : 'M'}\0${path}\0`]);
      } else if (a) gone.push(path);
      else come.push(path);
    }
    for (const path of gone.sort()) {
      const to2 = come.find(other => to.get(other)?.oid === from.get(path)?.oid);
      if (to2) {
        come.splice(come.indexOf(to2), 1);
        entries.push([to2, `R100\0${path}\0${to2}\0`]);
      } else entries.push([path, `D\0${path}\0`]);
    }
    for (const path of come) entries.push([path, `A\0${path}\0`]);
    void dir;
    return entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  };

  const rows: Partial<Record<GitRow, (dir: string, values: readonly unknown[]) => Promise<Ran>>> = {
    version: async () => answer(`git version 2.47.0 (isomorphic-git ${settings.version ?? git.version()})\n`),
    remotes: async dir => answer((await git.listRemotes({ ...at(dir) })).map(remote => remote.remote + '\n').join('')),
    remoteAddress: async (dir, [name, push]) => {
      const url =
        (push ? await git.getConfig({ ...at(dir), path: `remote.${name}.pushurl` }) : undefined) ??
        (await git.getConfig({ ...at(dir), path: `remote.${name}.url` }));
      return url ? answer(`${url}\n`) : refuse(`error: No such remote '${name}'`, 2);
    },
    /* `remote -v`: each remote's address to fetch from and to push to */
    remotesWithAddresses: async dir => {
      const lines: string[] = [];
      /* git names them in the order of their names */
      const remotes = (await git.listRemotes({ ...at(dir) })).sort((a, b) =>
        a.remote < b.remote ? -1 : a.remote > b.remote ? 1 : 0,
      );
      for (const { remote, url } of remotes) {
        const push = (await git.getConfig({ ...at(dir), path: `remote.${remote}.pushurl` })) ?? url;
        lines.push(`${remote}\t${url} (fetch)\n`, `${remote}\t${push} (push)\n`);
      }
      return answer(lines.join(''));
    },
    remoteAdd: async (dir, [name, to]) => {
      if (await examplesClone(dir)) return refuse(NOT_HERE, 1);
      showcaseAddress(String(to));
      const remote = String(name);
      if (await hasRemote(dir, remote)) return refuse(`error: remote ${remote} already exists.`, 3);
      await git.addRemote({ ...at(dir), remote, url: String(to) });
      return answer();
    },
    /* the remote's section, its branches and the branches that follow one of them, under the other name */
    remoteRename: async (dir, [from, to]) => {
      if (await examplesClone(dir)) return refuse(NOT_HERE, 1);
      const [a, b] = [String(from), String(to)];
      if (!(await hasRemote(dir, a))) return refuse(`error: No such remote: '${a}'`, 2);
      if (a !== b && (await hasRemote(dir, b))) return refuse(`error: remote ${b} already exists.`, 3);
      if (a === b) return answer();
      const config = (key: string) => git.getConfigAll({ ...at(dir), path: `remote.${a}.${key}` });
      const [urls, pushes, fetches] = await Promise.all([config('url'), config('pushurl'), config('fetch')]);
      const moved = (value: unknown): string => String(value).split(`refs/remotes/${a}/`).join(`refs/remotes/${b}/`);
      for (const [key, values] of [
        ['url', urls],
        ['pushurl', pushes],
        ['fetch', fetches.map(moved)],
      ] as const)
        for (const value of values)
          await git.setConfig({ ...at(dir), path: `remote.${b}.${key}`, value: String(value), append: true });
      await git.deleteRemote({ ...at(dir), remote: a });
      for (const ref of await git.listBranches({ ...at(dir), remote: a })) {
        /* a symbolic one, as HEAD of a remote, says "ref: " and the ref it stands for */
        const value = (await git.resolveRef({ ...at(dir), ref: `refs/remotes/${a}/${ref}`, depth: 1 })).replace(
          /^ref: /,
          '',
        );
        await git.writeRef({
          ...at(dir),
          ref: `refs/remotes/${b}/${ref}`,
          value: moved(value),
          symbolic: !/^[0-9a-f]{40}$/.test(value),
          force: true,
        });
        await git.deleteRef({ ...at(dir), ref: `refs/remotes/${a}/${ref}` });
      }
      for (const branch of await git.listBranches({ ...at(dir) }))
        if ((await git.getConfig({ ...at(dir), path: `branch.${branch}.remote` })) === a)
          await git.setConfig({ ...at(dir), path: `branch.${branch}.remote`, value: b });
      return answer();
    },
    remoteSetUrl: async (dir, [name, to]) => {
      if (await examplesClone(dir)) return refuse(NOT_HERE, 1);
      showcaseAddress(String(to));
      const remote = String(name);
      if (!(await hasRemote(dir, remote))) return refuse(`error: No such remote '${remote}'`, 2);
      await git.setConfig({ ...at(dir), path: `remote.${remote}.url`, value: String(to) });
      return answer();
    },
    /* the remote, its branches, and what the branches that followed one of them said of it */
    remoteRemove: async (dir, [name]) => {
      if (await examplesClone(dir)) return refuse(NOT_HERE, 1);
      const remote = String(name);
      if (!(await hasRemote(dir, remote))) return refuse(`error: No such remote: '${remote}'`, 2);
      for (const branch of await git.listBranches({ ...at(dir) }))
        if ((await git.getConfig({ ...at(dir), path: `branch.${branch}.remote` })) === remote)
          for (const key of ['remote', 'merge'])
            await git.setConfig({ ...at(dir), path: `branch.${branch}.${key}`, value: undefined });
      for (const ref of await git.listBranches({ ...at(dir), remote }))
        await git.deleteRef({ ...at(dir), ref: `refs/remotes/${remote}/${ref}` });
      await git.deleteRemote({ ...at(dir), remote });
      return answer();
    },
    headBranch: async dir => {
      const branch = await branchOf(dir);
      return branch ? answer(`${branch}\n`) : answer('', 1);
    },
    headTag: async dir => {
      const head = await headOf(dir);
      if (!head) return answer('', 128, 'fatal: No names found, cannot describe anything.');
      for (const tag of (await git.listTags({ ...at(dir) })).sort())
        if ((await commitNamed(dir, `refs/tags/${tag}`)) === head) return answer(`${tag}\n`);
      return answer('', 128, `fatal: no tag exactly matches '${head}'`);
    },
    lastCommit: async dir => {
      const head = await headOf(dir);
      if (!head) return answer('', 128, 'fatal: your current branch appears to be broken');
      const commit = await commitOf(dir, head, await shallowOf(dir));
      const subject = commit.message.split('\n\n')[0].replace(/\n/g, ' ').trim();
      return answer(
        [commit.oid, short(commit.oid), commit.author.name, iso(commit.author, settings.utc), subject].join('\x1f') +
          '\n',
      );
    },
    aheadBehind: async (dir, [upstream]) => {
      const head = await headOf(dir);
      const theirs = await commitNamed(dir, String(upstream));
      if (!head)
        return refuse("fatal: ambiguous argument 'HEAD...': unknown revision or path not in the working tree.");
      const [ahead, behind] = await apart(dir, head, theirs);
      return answer(`${ahead}\t${behind}\n`);
    },
    where: async dir => {
      const top = await git.findRoot({ fs, filepath: dir }).catch(letGo('client/clone-worker/runner'));
      if (!top) return refuse('fatal: not a git repository (or any of the parent directories): .git');
      return answer(`${top}\n${top}/.git\n${top === dir ? '.git' : `${top}/.git`}\n`);
    },
    status: async (dir, [root]) => answer(await status(dir, String(root))),
    checkIgnore: async (dir, [paths]) => {
      const found: string[] = [];
      for (const path of paths as string[]) if (await ignored(dir, path)) found.push(path);
      return answer(found.map(path => path + '\0').join(''), found.length ? 0 : 1);
    },
    refs: async dir => answer(await refs(dir)),
    log: async (dir, [limit, skip, from, within]) => {
      const start = from ? await commitNamed(dir, String(from)) : await headOf(dir);
      if (!start) return refuse('fatal: your current branch appears to be broken');
      return answer(printLog(await logOf(dir, [start], String(within)), Number(limit), Number(skip)));
    },
    logAll: async (dir, [limit, skip, within]) =>
      answer(printLog(await logOf(dir, await allTips(dir), String(within)), Number(limit), Number(skip))),
    containing: async (dir, [commit]) => {
      const oid = await commitNamed(dir, String(commit));
      const lines: string[] = [];
      for (const branch of await git.listBranches({ ...at(dir) }))
        if ((await reachable(dir, await commitNamed(dir, `refs/heads/${branch}`))).has(oid))
          lines.push(`refs/heads/${branch}`);
      for (const remote of await git.listRemotes({ ...at(dir) }))
        for (const branch of await git.listBranches({ ...at(dir), remote: remote.remote }))
          if ((await reachable(dir, await commitNamed(dir, `refs/remotes/${remote.remote}/${branch}`))).has(oid))
            lines.push(`refs/remotes/${remote.remote}/${branch}`);
      return answer(
        lines
          .sort()
          .map(line => line + '\n')
          .join(''),
      );
    },
    show: async (dir, [hash, root]) => {
      const oid = await commitNamed(dir, String(hash));
      const commit = await commitOf(dir, oid, await shallowOf(dir));
      const within = root === '' || root === '.' ? '' : String(root);
      let out = COMMIT(commit, commit.parents, settings.utc) + '\0';
      if (commit.parents.length > 1) return answer(out + '\0');
      const before = commit.parents.length
        ? await filesOf(fs, dir, (await commitOf(dir, commit.parents[0], new Set())).tree, within)
        : new Map<string, Leaf>();
      const entries = await nameStatus(dir, before, await filesOf(fs, dir, commit.tree, within));
      /* a commit that changed nothing of the folder it is asked of is not shown at all */
      if (!entries.length) return answer(within ? '' : out);
      return answer(out + '\n' + entries.map(([, entry]) => entry).join(''));
    },
    fileAt: async (dir, [rev, file]) => {
      const oid = await commitNamed(dir, String(rev));
      try {
        const { blob } = await git.readBlob({ ...at(dir), oid, filepath: String(file) });
        return answer(blob);
      } catch {
        return refuse(`fatal: path '${file}' does not exist in '${rev}'`);
      }
    },
    diff: async (dir, [from, to, within]) => {
      const folder = within === '.' || within === '' ? '' : String(within);
      /* the files of a commit; the tree with no file in it, which every git knows without keeping it, has none */
      const files = async (rev: string): Promise<Map<string, Leaf>> =>
        rev === EMPTY_TREE
          ? new Map()
          : filesOf(fs, dir, (await commitOf(dir, await commitNamed(dir, rev), new Set())).tree, folder);
      const a = await files(String(from));
      const b = await files(String(to));
      return answer((await nameStatus(dir, a, b)).map(([, entry]) => entry).join(''));
    },
    outgoing: async (dir, [upstream, branch]) => {
      const theirs = await commitNamed(dir, String(upstream));
      const ours = await commitNamed(dir, String(branch));
      const shown = await logOf(dir, [ours], '', await reachable(dir, theirs));
      return answer(shown.map(({ commit }) => COMMIT(commit, commit.parents, settings.utc) + '\0').join(''));
    },
    checkName: async (dir, [name]) => {
      void dir;
      const value = String(name);
      const wrong =
        value === 'HEAD' ||
        value.startsWith('-') ||
        value.split('/').some(part => part.startsWith('.') || part.endsWith('.lock')) ||
        value.endsWith('.');
      return wrong ? refuse(`fatal: '${value}' is not a valid branch name`) : answer(`${value}\n`);
    },
    patch: async (dir, [paths]) => {
      const head = await headOf(dir);
      const committed = head
        ? await filesOf(fs, dir, (await commitOf(dir, head, new Set())).tree)
        : new Map<string, Leaf>();
      let out = '';
      for (const path of [...(paths as string[])].sort()) {
        const before = committed.get(path);
        const exists = await fs.promises.lstat(`${dir}/${path}`).then(
          () => true,
          () => false,
        );
        if (!before && !exists) continue;
        const old = before ? decoder.decode((await git.readBlob({ ...at(dir), oid: before.oid })).blob) : '';
        const now = exists ? decoder.decode(await contentOf(dir, path)) : '';
        const oldOid = before?.oid ?? ZERO;
        const newOid = exists ? await hashOf(dir, path) : ZERO;
        if (oldOid === newOid) continue;
        const fileMode = exists ? worktreeMode(await fs.promises.lstat(`${dir}/${path}`)) : 0;
        out += `diff --git a/${path} b/${path}\n`;
        if (!before) out += `new file mode ${mode(fileMode)}\nindex 0000000..${short(newOid)}\n`;
        else if (!exists) out += `deleted file mode ${mode(before.mode)}\nindex ${short(oldOid)}..0000000\n`;
        else if (before.mode !== fileMode)
          out += `old mode ${mode(before.mode)}\nnew mode ${mode(fileMode)}\nindex ${short(oldOid)}..${short(newOid)}\n`;
        else out += `index ${short(oldOid)}..${short(newOid)} ${mode(fileMode)}\n`;
        const body = hunks(old, now);
        if (body)
          out += `--- ${before ? `a/${path}` : '/dev/null'}\n+++ ${exists ? `b/${path}` : '/dev/null'}\n${body}`;
      }
      return answer(out);
    },
    conflictSide: async (dir, [side, file]) => {
      const stage = { base: 1, ours: 2, theirs: 3 }[side as 'base'];
      const entry = (await indexOf(fs, `${dir}/.git`)).find(found => found.path === file && found.stage === stage);
      if (!entry)
        return refuse(`fatal: path '${file}' does not have ${side === 'base' ? 'a base' : `${side} version`}`);
      return answer((await git.readBlob({ ...at(dir), oid: entry.oid })).blob);
    },
    push: async (dir, [to, branch, as, force]) =>
      pushOwn(dir, String(to), String(branch), String(as), Boolean(force), false),
    pushNew: async (dir, [to, branch]) => pushOwn(dir, String(to), String(branch), String(branch), false, true),
  };

  /* ---- changing ---- */

  /* who a commit is by, now: the name and address of git's configuration, as git takes them */
  const person = async (dir: string, given?: { name: string; email: string }): Promise<Who> => {
    const when = now();
    /* a repository's own identity first, then the browser's own, as git reads its global configuration */
    const name =
      given?.name ??
      ((await git.getConfig({ ...at(dir), path: 'user.name' })) as string | undefined) ??
      settings.identity?.name;
    const email =
      given?.email ??
      ((await git.getConfig({ ...at(dir), path: 'user.email' })) as string | undefined) ??
      settings.identity?.email;
    if (!name || !email) return refuse('Author identity unknown\n\n*** Please tell me who you are.');
    return { name, email, timestamp: Math.floor(when.getTime() / 1000), timezoneOffset: when.getTimezoneOffset() };
  };
  /* a message as `commit -F` keeps it: no blank lines around it, no space at the ends of its lines, one blank line at
     most between paragraphs, and a line break at its end */
  const cleaned = (text: string): string => {
    const lines = text
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map(line => line.replace(/\s+$/, ''));
    const kept: string[] = [];
    for (const line of lines) if (line || (kept.length && kept[kept.length - 1])) kept.push(line);
    while (kept.length && !kept[kept.length - 1]) kept.pop();
    return kept.length ? kept.join('\n') + '\n' : '';
  };
  /* a tree written from every file of it by its path */
  const writeTree = async (dir: string, files: Map<string, Leaf>): Promise<string> => {
    const write = async (prefix: string): Promise<string> => {
      const entries = new Map<string, { mode: string; path: string; oid: string; type: 'blob' | 'tree' | 'commit' }>();
      const folders = new Set<string>();
      for (const [path, leaf] of files) {
        if (!path.startsWith(prefix)) continue;
        const rest = path.slice(prefix.length);
        const slash = rest.indexOf('/');
        if (slash >= 0) folders.add(rest.slice(0, slash));
        else
          entries.set(rest, {
            mode: mode(leaf.mode),
            path: rest,
            oid: leaf.oid,
            type: leaf.mode === 0o160000 ? 'commit' : 'blob',
          });
      }
      for (const folder of folders)
        entries.set(folder, { mode: '040000', path: folder, oid: await write(prefix + folder + '/'), type: 'tree' });
      return git.writeTree({ ...at(dir), tree: [...entries.values()] });
    };
    return write('');
  };
  const indexTree = async (dir: string): Promise<Map<string, Leaf>> =>
    new Map(
      (await indexOf(fs, `${dir}/.git`))
        .filter(entry => entry.stage === 0)
        .map(entry => [entry.path, { mode: entry.mode, oid: entry.oid }]),
    );
  const treeFiles = async (dir: string, commit?: string): Promise<Map<string, Leaf>> =>
    commit ? filesOf(fs, dir, (await commitOf(dir, commit, new Set())).tree) : new Map<string, Leaf>();
  const exists = (dir: string, path: string) =>
    fs.promises.lstat(`${dir}/${path}`).then(
      () => true,
      () => false,
    );
  const writeFile = async (dir: string, path: string, leaf: Leaf): Promise<void> => {
    const at2 = `${dir}/${path}`;
    await fs.promises.mkdir(at2.slice(0, at2.lastIndexOf('/')), { recursive: true });
    const { blob } = await git.readBlob({ ...at(dir), oid: leaf.oid });
    if (await exists(dir, path)) await fs.promises.unlink(at2);
    if (leaf.mode === 0o120000 && fs.promises.symlink) await fs.promises.symlink(decoder.decode(blob), at2);
    else {
      await fs.promises.writeFile(at2, blob);
      if (leaf.mode === 0o100755) await fs.promises.chmod?.(at2, 0o755);
    }
  };
  /* a file is gone, and so is every folder it leaves empty */
  const removeFile = async (dir: string, path: string): Promise<void> => {
    if (!(await exists(dir, path))) return;
    await fs.promises.unlink(`${dir}/${path}`);
    const above = (of: string): string => of.slice(0, Math.max(0, of.lastIndexOf('/')));
    for (let folder = above(path); folder; folder = above(folder)) {
      if ((await fs.promises.readdir(`${dir}/${folder}`)).length) break;
      await fs.promises.rmdir(`${dir}/${folder}`);
    }
  };
  /* what HEAD points at is set: a branch, or a commit */
  const pointHead = async (dir: string, branch: string | undefined, oid: string): Promise<void> => {
    if (branch) {
      await git.writeRef({ ...at(dir), ref: `refs/heads/${branch}`, value: oid, force: true });
      await git.writeRef({ ...at(dir), ref: 'HEAD', value: `refs/heads/${branch}`, symbolic: true, force: true });
    } else await git.writeRef({ ...at(dir), ref: 'HEAD', value: oid, force: true });
  };
  /* The files and the index go from one commit to another, as `switch` and a merge do: a file that is the same in both
     is left as it is, changed or not; a file that differs is refused where it has changes of its own, unless `force`. */
  const moveFiles = async (dir: string, from: string | undefined, to: string, force = false): Promise<void> => {
    const before = await treeFiles(dir, from);
    const after = await treeFiles(dir, to);
    const index = await indexTree(dir);
    const touched = [...new Set([...before.keys(), ...after.keys()])].filter(path => {
      const a = before.get(path);
      const b = after.get(path);
      return a?.oid !== b?.oid || a?.mode !== b?.mode;
    });
    if (!force) {
      const blocked: string[] = [];
      for (const path of touched) {
        const committed = before.get(path);
        const staged = index.get(path);
        const there = await exists(dir, path);
        const changed =
          committed?.oid !== staged?.oid ||
          (there ? !committed || (await hashOf(dir, path)) !== committed.oid : !!committed);
        if (
          changed &&
          !(after.get(path)?.oid === staged?.oid && there && staged && (await hashOf(dir, path)) === staged.oid)
        )
          blocked.push(path);
      }
      if (blocked.length)
        refuse(
          `error: Your local changes to the following files would be overwritten by checkout:\n${blocked.map(path => `\t${path}`).join('\n')}\nPlease commit your changes or stash them before you switch branches.\nAborting`,
          1,
        );
    }
    for (const path of touched) {
      const leaf = after.get(path);
      if (leaf) {
        await writeFile(dir, path, leaf);
        await git.add({ ...at(dir), filepath: path });
      } else {
        await removeFile(dir, path);
        await git.remove({ ...at(dir), filepath: path });
      }
    }
    if (force) {
      /* what is staged of a file the two commits have the same, and a file in conflict, is taken back as well */
      const staged = await indexOf(fs, `${dir}/.git`);
      for (const path of new Set(staged.map(entry => entry.path))) {
        const leaf = after.get(path);
        const entries = staged.filter(entry => entry.path === path);
        if (!leaf) {
          await git.remove({ ...at(dir), filepath: path });
          await removeFile(dir, path);
        } else if (
          entries.length > 1 ||
          entries[0].oid !== leaf.oid ||
          !(await exists(dir, path)) ||
          (await hashOf(dir, path)) !== leaf.oid
        ) {
          await writeFile(dir, path, leaf);
          if (entries.length > 1) await git.remove({ ...at(dir), filepath: path });
          await git.add({ ...at(dir), filepath: path });
        }
      }
      for (const [path, leaf] of after)
        if (!(await exists(dir, path))) {
          await writeFile(dir, path, leaf);
          await git.add({ ...at(dir), filepath: path });
        }
    }
  };
  const makeCommit = async (
    dir: string,
    tree: string,
    parents: string[],
    message: string,
    author: Who,
    committer: Who,
  ): Promise<string> => git.writeCommit({ ...at(dir), commit: { tree, parent: parents, author, committer, message } });
  const unmerged = async (dir: string): Promise<string[]> => [
    ...new Set((await indexOf(fs, `${dir}/.git`)).filter(entry => entry.stage > 0).map(entry => entry.path)),
  ];
  const own = (dir: string, name: string) => `${dir}/.git/${name}`;
  const readOwn = async (dir: string, name: string): Promise<string | undefined> =>
    (
      (await fs.promises.readFile(own(dir, name), 'utf8').catch(letGo('client/clone-worker/runner'))) as
        string | undefined
    )?.trim();
  const removeOwn = async (dir: string, ...names: string[]): Promise<void> => {
    for (const name of names) await fs.promises.unlink(own(dir, name)).catch(letGo('client/clone-worker/runner'));
  };
  /* git marks the side that is checked out HEAD in a conflict, isomorphic-git by its branch */
  const markedAsGit = async (dir: string, ours: string | undefined, theirs?: [string, string]): Promise<void> => {
    const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const path of await unmerged(dir)) {
      if (!(await exists(dir, path))) continue;
      let text = (await fs.promises.readFile(`${dir}/${path}`, 'utf8')) as string;
      if (ours) text = text.replace(new RegExp(`^<<<<<<< ${literal(ours)}$`, 'gm'), '<<<<<<< HEAD');
      if (theirs) text = text.replace(new RegExp(`^>>>>>>> ${literal(theirs[0])}$`, 'gm'), `>>>>>>> ${theirs[1]}`);
      await fs.promises.writeFile(`${dir}/${path}`, text);
    }
  };
  const conflictWords = async (dir: string): Promise<string> =>
    (await unmerged(dir)).map(path => `Auto-merging ${path}\nCONFLICT (content): Merge conflict in ${path}\n`).join('');

  const writing: Partial<Record<GitRow, (dir: string, values: readonly unknown[]) => Promise<Ran>>> = {
    add: async (dir, [paths]) => {
      for (const path of paths as string[]) {
        if (await exists(dir, path)) await git.add({ ...at(dir), filepath: path });
        else if ((await indexTree(dir)).has(path)) await git.remove({ ...at(dir), filepath: path });
        else refuse(`fatal: pathspec '${path}' did not match any files`);
      }
      return answer();
    },
    forget: async (dir, [paths]) => {
      const index = await indexTree(dir);
      for (const path of paths as string[]) {
        if (!index.has(path)) refuse(`fatal: pathspec '${path}' did not match any files`);
        await git.remove({ ...at(dir), filepath: path });
      }
      return answer();
    },
    restore: async (dir, [paths]) => {
      const head = await headOf(dir);
      const committed = await treeFiles(dir, head);
      const index = await indexTree(dir);
      for (const path of paths as string[])
        if (!committed.has(path) && !index.has(path))
          refuse(`error: pathspec '${path}' did not match any file(s) known to git`, 1);
      for (const path of paths as string[]) {
        const leaf = committed.get(path);
        if (leaf) {
          await writeFile(dir, path, leaf);
          await git.add({ ...at(dir), filepath: path });
        } else {
          await git.remove({ ...at(dir), filepath: path });
          await removeFile(dir, path);
        }
      }
      return answer();
    },
    clean: async (dir, [paths]) => {
      const index = await indexTree(dir);
      let out = '';
      for (const path of [...(paths as string[])].sort())
        if (!index.has(path) && (await exists(dir, path)) && !(await ignored(dir, path))) {
          await removeFile(dir, path);
          out += `Removing ${path}\n`;
        }
      return answer(out);
    },
    commit: async (dir, [file, amend, paths]) => commitRow(dir, String(file), Boolean(amend), paths as string[]),
    commitAs: async (dir, [file, name, email, paths, amend]) =>
      commitRow(dir, String(file), Boolean(amend), paths as string[], { name: String(name), email: String(email) }),
    branch: async (dir, [name, from]) => {
      const oid = from ? await commitNamed(dir, String(from)) : await headOf(dir);
      if (!oid) return refuse(`fatal: not a valid object name: '${(await branchOf(dir)) ?? 'HEAD'}'`);
      if (await git.resolveRef({ ...at(dir), ref: `refs/heads/${name}` }).catch(letGo('client/clone-worker/runner')))
        return refuse(`fatal: a branch named '${name}' already exists`);
      await git.writeRef({ ...at(dir), ref: `refs/heads/${name}`, value: oid });
      return answer();
    },
    switch: async (dir, [name]) => {
      let oid = await git
        .resolveRef({ ...at(dir), ref: `refs/heads/${name}` })
        .catch(letGo('client/clone-worker/runner'));
      const branch = String(name);
      if (!oid) {
        /* a branch of a remote of the same name is followed by a new branch, as git does */
        const remotes = await git.listRemotes({ ...at(dir) });
        for (const remote of remotes) {
          const theirs = await git
            .resolveRef({ ...at(dir), ref: `refs/remotes/${remote.remote}/${branch}` })
            .catch(letGo('client/clone-worker/runner'));
          if (!theirs) continue;
          await moveFiles(dir, await headOf(dir), theirs);
          await git.writeRef({ ...at(dir), ref: `refs/heads/${branch}`, value: theirs });
          await git.setConfig({ ...at(dir), path: `branch.${branch}.remote`, value: remote.remote });
          await git.setConfig({ ...at(dir), path: `branch.${branch}.merge`, value: `refs/heads/${branch}` });
          await pointHead(dir, branch, theirs);
          return answer();
        }
        return refuse(`fatal: invalid reference: ${branch}`);
      }
      await moveFiles(dir, await headOf(dir), oid);
      await pointHead(dir, branch, oid);
      return answer();
    },
    switchDetached: async (dir, [rev]) => {
      if (await isWorktree(dir)) {
        const gitdir = (/^gitdir: (.+)$/m.exec((await fs.promises.readFile(`${dir}/.git`, 'utf8')) as string) ?? [])[1];
        const oid = await git.resolveRef({ fs, dir, gitdir, ref: String(rev) }).catch(() => String(rev));
        await git.checkout({ fs, dir, gitdir, ref: oid, force: true, cache });
        return answer();
      }
      const oid = await commitNamed(dir, String(rev));
      await moveFiles(dir, await headOf(dir), oid);
      await pointHead(dir, undefined, oid);
      return answer();
    },
    branchRename: async (dir, [from, to]) => {
      const [a, b] = [String(from), String(to)];
      if (!(await git.resolveRef({ ...at(dir), ref: `refs/heads/${a}` }).catch(letGo('client/clone-worker/runner'))))
        return refuse(`error: refname refs/heads/${a} not found\nfatal: branch rename failed`);
      if (await git.resolveRef({ ...at(dir), ref: `refs/heads/${b}` }).catch(letGo('client/clone-worker/runner')))
        return refuse(`fatal: a branch named '${b}' already exists`);
      await git.renameBranch({ ...at(dir), oldref: a, ref: b });
      for (const key of ['remote', 'merge']) {
        const value = await git.getConfig({ ...at(dir), path: `branch.${a}.${key}` });
        if (value === undefined) continue;
        await git.setConfig({ ...at(dir), path: `branch.${b}.${key}`, value });
        await git.setConfig({ ...at(dir), path: `branch.${a}.${key}`, value: undefined });
      }
      return answer();
    },
    branchDelete: async (dir, [name, unmergedToo]) => {
      const branch = String(name);
      const oid = await git
        .resolveRef({ ...at(dir), ref: `refs/heads/${branch}` })
        .catch(letGo('client/clone-worker/runner'));
      if (!oid) return refuse(`error: branch '${branch}' not found`, 1);
      if ((await branchOf(dir)) === branch)
        return refuse(`error: cannot delete branch '${branch}' used by worktree at '${dir}'`, 1);
      if (!unmergedToo) {
        const upstream = await upstreamOf(dir, branch);
        const against =
          (upstream &&
            (await git.resolveRef({ ...at(dir), ref: upstream.ref }).catch(letGo('client/clone-worker/runner')))) ||
          (await headOf(dir));
        if (!against || !(await reachable(dir, against)).has(oid))
          return refuse(
            `error: the branch '${branch}' is not fully merged\nhint: If you are sure you want to delete it, run 'git branch -D ${branch}'`,
            1,
          );
      }
      await git.deleteBranch({ ...at(dir), ref: branch });
      for (const key of ['remote', 'merge'])
        if ((await git.getConfig({ ...at(dir), path: `branch.${branch}.${key}` })) !== undefined)
          await git.setConfig({ ...at(dir), path: `branch.${branch}.${key}`, value: undefined });
      return answer(`Deleted branch ${branch} (was ${short(oid)}).\n`);
    },
    reset: async (dir, [how, rev]) => {
      const oid = await commitNamed(dir, String(rev));
      const head = await headOf(dir);
      const branch = await branchOf(dir);
      if (how === 'hard') await moveFiles(dir, head, oid, true);
      else if (how === 'mixed') {
        const after = await treeFiles(dir, oid);
        for (const path of new Set([...(await indexTree(dir)).keys(), ...after.keys()]))
          await git.resetIndex({ ...at(dir), filepath: path, ref: oid });
      }
      if (head) await git.writeRef({ ...at(dir), ref: 'ORIG_HEAD', value: head, force: true });
      await pointHead(dir, branch, oid);
      return answer();
    },
    merge: async (dir, [theirs]) => {
      const head = await headOf(dir);
      const branch = await branchOf(dir);
      const theirOid = await commitNamed(dir, String(theirs));
      if (!head || !branch) return refuse(NOT_HERE, 1);
      const ours = await reachable(dir, head);
      if (ours.has(theirOid)) return answer('Already up to date.\n');
      const name = String(theirs);
      const what = /^[0-9a-f]{4,40}$/.test(name)
        ? `commit '${name}'`
        : (await git.resolveRef({ ...at(dir), ref: `refs/tags/${name}` }).catch(letGo('client/clone-worker/runner')))
          ? `tag '${name}'`
          : (await git.resolveRef({ ...at(dir), ref: `refs/heads/${name}` }).catch(letGo('client/clone-worker/runner')))
            ? `branch '${name}'`
            : `remote-tracking branch '${name}'`;
      const message = `Merge ${what} into ${branch}\n`;
      if ((await reachable(dir, theirOid)).has(head)) {
        await moveFiles(dir, head, theirOid);
        await pointHead(dir, branch, theirOid);
        await git.writeRef({ ...at(dir), ref: 'ORIG_HEAD', value: head, force: true });
        return answer(`Updating ${short(head)}..${short(theirOid)}\nFast-forward\n`);
      }
      const author = await person(dir);
      try {
        const done = await git.merge({
          ...at(dir),
          ours: branch,
          theirs: name,
          noUpdateBranch: true,
          abortOnConflict: false,
          fastForward: false,
          message,
          author,
          committer: author,
        });
        await moveFiles(dir, head, done.oid as string);
        await pointHead(dir, branch, done.oid as string);
        await git.writeRef({ ...at(dir), ref: 'ORIG_HEAD', value: head, force: true });
        return answer("Merge made by the 'ort' strategy.\n");
      } catch (error) {
        if ((error as { code?: string }).code !== 'MergeConflictError') throw error;
        await fs.promises.writeFile(own(dir, 'MERGE_HEAD'), `${theirOid}\n`);
        await fs.promises.writeFile(own(dir, 'MERGE_MSG'), message);
        await fs.promises.writeFile(own(dir, 'ORIG_HEAD'), `${head}\n`);
        await markedAsGit(dir, branch);
        return refuse(
          `${await conflictWords(dir)}Automatic merge failed; fix conflicts and then commit the result.`,
          1,
        );
      }
    },
    mergeGoing: async (dir, [how]) => going(dir, 'MERGE_HEAD', String(how)),
    cherryPick: async (dir, [hash]) => {
      const head = await headOf(dir);
      const branch = await branchOf(dir);
      const oid = await commitNamed(dir, String(hash));
      if (!head) return refuse(NOT_HERE, 1);
      const picked = await commitOf(dir, oid, new Set());
      try {
        const made = await git.cherryPick({
          ...at(dir),
          oid,
          noUpdateBranch: true,
          abortOnConflict: false,
          committer: await person(dir),
        });
        await moveFiles(dir, head, made);
        await pointHead(dir, branch, made);
        return answer();
      } catch (error) {
        if ((error as { code?: string }).code !== 'MergeConflictError') throw error;
        await fs.promises.writeFile(own(dir, 'CHERRY_PICK_HEAD'), `${oid}\n`);
        await fs.promises.writeFile(own(dir, 'MERGE_MSG'), picked.message);
        await markedAsGit(dir, branch, [short(oid), `${short(oid)} (${picked.message.split('\n')[0]})`]);
        return refuse(
          `error: could not apply ${short(oid)}... ${picked.message.split('\n')[0]}\nhint: After resolving the conflicts, mark them with\nhint: "git add/rm <pathspec>", then run\nhint: "git cherry-pick --continue".`,
          1,
        );
      }
    },
    cherryPickGoing: async (dir, [how]) => going(dir, 'CHERRY_PICK_HEAD', String(how)),
    resolveWith: async (dir, [side, file]) => {
      const stage = side === 'ours' ? 2 : 3;
      const entry = (await indexOf(fs, `${dir}/.git`)).find(found => found.path === file && found.stage === stage);
      if (!entry) return refuse(`error: path '${file}' does not have ${side === 'ours' ? 'our' : 'their'} version`, 1);
      await writeFile(dir, String(file), { mode: entry.mode, oid: entry.oid });
      return answer();
    },
    apply: async (dir, [file]) => applyPatch(dir, String(file)),
    fetch: async (dir, [from]) => {
      /* with no remote, git fetches nothing and says nothing */
      if (!from && !(await git.listRemotes({ ...at(dir) })).length) return answer();
      const remote = String(from || 'origin');
      const url = await git.getConfig({ ...at(dir), path: `remote.${remote}.url` });
      if (typeof url === 'string' && url.startsWith('/')) {
        if (!(await isRepository(url))) return refuse(`fatal: '${url}' does not appear to be a git repository`);
        await fetchFolder(dir, url, remote);
        return answer();
      }
      if (url !== settings.address || !settings.http || !settings.through) return refuse(NOT_HERE, 1);
      const shallow = (await shallowOf(dir)).size > 0;
      await git.fetch({
        ...at(dir),
        http: settings.http,
        url: settings.through,
        remote,
        prune: true,
        tags: false,
        singleBranch: false,
        ...(shallow ? { depth: 1 } : {}),
        headers: settings.headers,
      });
      return answer();
    },
    cloneBare: async (_dir, [from, into]) =>
      String(from).startsWith('/') ? cloneFolder(String(from), String(into)) : refuse(NOT_HERE, 1),
    worktree: async (dir, [into, rev]) => addWorktree(dir, String(into), String(rev)),
    /* a repository of its own in the folder, as a project the New Project wizard made is (spec 105, T029) */
    init: async (dir, [branch]) => {
      await git.init({ fs, dir, defaultBranch: String(branch) });
      return answer();
    },
    clone: async (dir, [from, into, ref]) => {
      if (from !== settings.address || !settings.http || !settings.through) return refuse(NOT_HERE, 1);
      await git.clone({
        fs,
        dir: String(into),
        http: settings.http,
        url: settings.through,
        ...(ref ? { ref: String(ref) } : {}),
        singleBranch: true,
        depth: 1,
        headers: settings.headers,
      });
      await git.setConfig({ fs, dir: String(into), path: 'remote.origin.url', value: settings.address });
      void dir;
      return answer();
    },
  };

  /* ---- a repository of this browser, cloned and fetched from its folder (the links of a project to its own
     repository, research R2) ---- */

  /* whether a folder holds a repository of its own */
  const isRepository = (folder: string) =>
    fs.promises.stat(`${folder}/.git`).then(
      stats => stats.isDirectory(),
      () => false,
    );
  /* every file below `from` that is not below `to` yet, copied there: git's objects never change once written */
  const copyMissing = async (from: string, to: string): Promise<void> => {
    await fs.promises.mkdir(to, { recursive: true }).catch(letGo('client/clone-worker/runner'));
    for (const name of await fs.promises.readdir(from)) {
      const [source, target] = [`${from}/${name}`, `${to}/${name}`];
      if ((await fs.promises.stat(source)).isDirectory()) await copyMissing(source, target);
      else if (
        !(await fs.promises.lstat(target).then(
          () => true,
          () => false,
        ))
      )
        await fs.promises.writeFile(target, (await fs.promises.readFile(source)) as Bytes);
    }
  };
  /* what `git fetch` of a folder of this browser does: its objects, and its branches as the remote's */
  const fetchFolder = async (dir: string, from: string, remote: string): Promise<void> => {
    await copyMissing(`${from}/.git/objects`, `${dir}/.git/objects`);
    const shallow = (await fs.promises.readFile(`${from}/.git/shallow`, 'utf8').catch(() => '')) as string;
    if (shallow) {
      const known = await shallowOf(dir);
      for (const oid of shallow.split('\n').filter(Boolean)) known.add(oid);
      await fs.promises.writeFile(`${dir}/.git/shallow`, [...known].join('\n') + '\n');
    }
    const theirs = new Map<string, string>();
    for (const branch of await git.listBranches({ ...at(from) }))
      theirs.set(branch, await git.resolveRef({ ...at(from), ref: `refs/heads/${branch}` }));
    for (const branch of await git.listBranches({ ...at(dir), remote }))
      if (branch !== 'HEAD' && !theirs.has(branch))
        await git.deleteRef({ ...at(dir), ref: `refs/remotes/${remote}/${branch}` });
    for (const [branch, oid] of theirs)
      await git.writeRef({ ...at(dir), ref: `refs/remotes/${remote}/${branch}`, value: oid, force: true });
  };
  /* `clone --no-checkout -- <folder> <into>` of a folder of this browser */
  const cloneFolder = async (from: string, into: string): Promise<Ran> => {
    if (!(await isRepository(from))) return refuse(`fatal: repository '${from}' does not exist`);
    await git.init({ fs, dir: into, defaultBranch: (await git.currentBranch({ ...at(from) })) ?? 'main' });
    await git.addRemote({ fs, dir: into, remote: 'origin', url: from });
    await fetchFolder(into, from, 'origin');
    const branch = await git.currentBranch({ ...at(from) });
    if (branch) {
      const oid = await git.resolveRef({ fs, dir: into, ref: `refs/remotes/origin/${branch}` });
      await git.writeRef({ fs, dir: into, ref: `refs/heads/${branch}`, value: oid, force: true });
      await git.setConfig({ fs, dir: into, path: `branch.${branch}.remote`, value: 'origin' });
      await git.setConfig({ fs, dir: into, path: `branch.${branch}.merge`, value: `refs/heads/${branch}` });
    }
    return answer();
  };
  /* `worktree add <into> <commit>`: a folder with the commit's files, whose .git names a folder of the repository's that
     holds its own HEAD and index and reaches the repository's objects through a link, as isomorphic-git reads it */
  const addWorktree = async (dir: string, into: string, rev: string): Promise<Ran> => {
    const oid = await commitNamed(dir, rev);
    const name = into.slice(into.lastIndexOf('/') + 1);
    const own = `${dir}/.git/worktrees/${name}`;
    if (!fs.promises.symlink) return refuse(NOT_HERE, 1);
    await fs.promises.mkdir(own, { recursive: true });
    await fs.promises.symlink(`${dir}/.git/objects`, `${own}/objects`);
    await fs.promises.writeFile(`${own}/HEAD`, oid + '\n');
    await fs.promises.writeFile(`${own}/commondir`, '../..\n');
    await fs.promises.writeFile(`${own}/gitdir`, `${into}/.git\n`);
    const shallow = (await fs.promises.readFile(`${dir}/.git/shallow`, 'utf8').catch(() => '')) as string;
    if (shallow) await fs.promises.writeFile(`${own}/shallow`, shallow);
    await fs.promises.mkdir(into, { recursive: true });
    await fs.promises.writeFile(`${into}/.git`, `gitdir: ${own}\n`);
    await git.checkout({ fs, dir: into, gitdir: own, ref: oid, force: true, cache });
    return answer();
  };
  const isWorktree = (dir: string) =>
    fs.promises.lstat(`${dir}/.git`).then(
      stats => stats.isFile(),
      () => false,
    );

  /* `commit -F <file> [--amend] --only -- <paths>`: what the named files are in the folder is committed, and nothing
     else that is staged; with no file named, what is staged */
  const commitRow = async (
    dir: string,
    file: string,
    amend: boolean,
    paths: string[],
    as?: { name: string; email: string },
  ): Promise<Ran> => {
    const message = cleaned((await fs.promises.readFile(file, 'utf8')) as string);
    if (!message) return refuse('Aborting commit due to empty commit message.', 1);
    if ((await unmerged(dir)).length)
      return refuse('error: Committing is not possible because you have unmerged files.', 128);
    const head = await headOf(dir);
    /* the first commit of a repository is on the branch HEAD names, which is not there yet */
    const branch =
      (await branchOf(dir)) ??
      (head
        ? undefined
        : (await git.currentBranch({ ...at(dir), fullname: false }).catch(letGo('client/clone-worker/runner'))) ||
          undefined);
    const previous = head ? await commitOf(dir, head, await shallowOf(dir)) : undefined;
    if (amend && !previous) return refuse('fatal: You have nothing to amend.');
    const committed = await treeFiles(dir, head);
    const index = await indexTree(dir);
    let files: Map<string, Leaf>;
    /* a folder names what git knows below it, as git's pathspec does */
    const known = [...new Set([...committed.keys(), ...index.keys()])];
    const named = paths.flatMap(path =>
      committed.has(path) || index.has(path) ? [path] : known.filter(file => file.startsWith(`${path}/`)),
    );
    if (!paths.length) {
      /* an amended commit that names no file gets another message alone */
      if (!amend) return refuse('fatal: No paths with --include/--only does not make sense.');
      files = committed;
    } else {
      files = new Map(committed);
      for (const path of paths)
        if (!named.some(file => file === path || file.startsWith(`${path}/`)))
          return refuse(`error: pathspec '${path}' did not match any file(s) known to git`, 1);
      for (const path of named) {
        const there = await exists(dir, path);
        if (!there) files.delete(path);
        else {
          const { oid } = await git.hashBlob({ object: await contentOf(dir, path) });
          await git.writeBlob({ ...at(dir), blob: await contentOf(dir, path) });
          files.set(path, { mode: worktreeMode(await fs.promises.lstat(`${dir}/${path}`)), oid });
        }
      }
    }
    const tree = await writeTree(dir, files);
    const parents = amend ? (previous as Commit).parents : head ? [head] : [];
    if (!amend && previous && tree === previous.tree) return refuse('nothing to commit, working tree clean', 1);
    const committer = await person(dir, as);
    const author = amend && !as ? (previous as Commit).author : committer;
    const oid = await makeCommit(dir, tree, parents, message, author, committer);
    for (const path of named) {
      if (await exists(dir, path)) await git.add({ ...at(dir), filepath: path });
      else if (index.has(path)) await git.remove({ ...at(dir), filepath: path });
    }
    await pointHead(dir, branch, oid);
    return answer();
  };

  /* `merge` or `cherry-pick` with `--abort` or `--continue` */
  const going = async (dir: string, kept: 'MERGE_HEAD' | 'CHERRY_PICK_HEAD', how: string): Promise<Ran> => {
    const theirs = await readOwn(dir, kept);
    const what = kept === 'MERGE_HEAD' ? 'merge' : 'cherry-pick';
    if (!theirs)
      return refuse(
        kept === 'MERGE_HEAD'
          ? 'fatal: There is no merge to abort (MERGE_HEAD missing).'
          : 'error: no cherry-pick or revert in progress\nfatal: cherry-pick failed',
      );
    const head = (await headOf(dir)) as string;
    const branch = await branchOf(dir);
    if (how === 'abort') {
      await moveFiles(dir, head, head, true);
      await removeOwn(dir, kept, 'MERGE_MSG');
      return answer();
    }
    if ((await unmerged(dir)).length)
      return refuse(
        `error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nfatal: Exiting because of an unresolved conflict.`,
      );
    const message = cleaned((await readOwn(dir, 'MERGE_MSG')) ?? `${what}\n`);
    const tree = await writeTree(dir, await indexTree(dir));
    const committer = await person(dir);
    const picked = kept === 'CHERRY_PICK_HEAD' ? await commitOf(dir, theirs, new Set()) : undefined;
    const oid = await makeCommit(
      dir,
      tree,
      kept === 'MERGE_HEAD' ? [head, theirs] : [head],
      message,
      picked?.author ?? committer,
      committer,
    );
    await pointHead(dir, branch, oid);
    await removeOwn(dir, kept, 'MERGE_MSG');
    return answer();
  };

  /* `apply --3way <file>` of a patch the runner made itself (`patch`): a file that is as the patch found it becomes what
     the patch made of it; one that changed meanwhile is merged with it, three ways, with a conflict where both changed
     the same lines */
  const applyPatch = async (dir: string, file: string): Promise<Ran> => {
    const text = (await fs.promises.readFile(file, 'utf8')) as string;
    const parts = text.split(/^(?=diff --git )/m).filter(part => part.startsWith('diff --git '));
    const conflicts: string[] = [];
    /* as `--3way` does: the files must be as the index has them */
    const staged = new Map(
      (await indexOf(fs, `${dir}/.git`)).filter(entry => entry.stage === 0).map(entry => [entry.path, entry]),
    );
    for (const part of parts) {
      const path = /^diff --git a\/(.*) b\//.exec(part)?.[1] as string;
      const entry = staged.get(path);
      const there = await exists(dir, path);
      const created = /^new file mode/m.test(part);
      if (!entry && !created) return refuse(`error: ${path}: does not exist in index`, 1);
      if (entry ? !there || (await hashOf(dir, path)) !== entry.oid : there)
        return refuse(`error: ${path}: ${entry ? 'does not match index' : 'already exists in working directory'}`, 1);
    }
    for (const part of parts) {
      const path = /^diff --git a\/(.*) b\//.exec(part)?.[1] as string;
      const [, from = '0', to = '0'] = /^index ([0-9a-f]+)\.\.([0-9a-f]+)/m.exec(part) ?? [];
      const newMode = /^new file mode (\d+)/m.exec(part)?.[1] ?? /^new mode (\d+)/m.exec(part)?.[1];
      const base = /^0+$/.test(from)
        ? ''
        : decoder.decode(
            (await git.readBlob({ ...at(dir), oid: await git.expandOid({ ...at(dir), oid: from }) })).blob,
          );
      const wanted = applyHunks(base, part);
      const there = await exists(dir, path);
      const now2 = there ? decoder.decode(await contentOf(dir, path)) : '';
      if (/^0+$/.test(to)) {
        if (there && now2 !== base) conflicts.push(path);
        else {
          await removeFile(dir, path);
          if ((await indexTree(dir)).has(path)) await git.remove({ ...at(dir), filepath: path });
        }
        continue;
      }
      let result = wanted;
      let conflicted = false;
      if (there && now2 !== base && now2 !== wanted) {
        const merged = merge3(base, now2, wanted);
        result = merged.text;
        conflicted = merged.conflicted;
      }
      await fs.promises.mkdir(`${dir}/${path}`.slice(0, `${dir}/${path}`.lastIndexOf('/')), { recursive: true });
      await fs.promises.writeFile(`${dir}/${path}`, result);
      if (newMode === '100755') await fs.promises.chmod?.(`${dir}/${path}`, 0o755);
      if (!conflicted) await git.add({ ...at(dir), filepath: path });
      else {
        conflicts.push(path);
        const entry = staged.get(path) as Entry;
        const theirs = await git.writeBlob({ ...at(dir), blob: encoder.encode(wanted) });
        const base = await git.expandOid({ ...at(dir), oid: from });
        await writeConflict(fs, `${dir}/.git`, path, entry.mode, [
          [1, base],
          [2, entry.oid],
          [3, theirs],
        ]);
      }
    }
    if (conflicts.length)
      return refuse(conflicts.map(path => `Applied patch to '${path}' with conflicts.\nU ${path}`).join('\n'), 1);
    return answer();
  };

  Object.assign(rows, writing);
  for (const row of NOT_AVAILABLE) rows[row] = async () => refuse(NOT_HERE, 1);
  void now;

  return async (within, name, values) => {
    const row = rows[name];
    if (!row) return refuse(NOT_HERE, 1);
    /* as git: every row but those that make a repository or ask where one is needs one around it */
    if (
      !OUTSIDE.has(name) &&
      !(await git.findRoot({ fs, filepath: within }).catch(letGo('client/clone-worker/runner')))
    )
      return refuse('fatal: not a git repository (or any of the parent directories): .git');
    return row(within, values);
  };
}
