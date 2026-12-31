/* A visitor's work put on a newer published version (etalii.adp spec 105, FR-022, research R8), without git's own replay:
   that one writes the whole index again for every file it moves, which takes minutes for a publication of a day later,
   and stops as a whole at the first conflict.

   Here the versions are compared by the ids git keeps of their files. What only the publication changed is taken, what
   only the visitor changed stays, and what both changed is merged; where that conflicts, or the file is no text, the
   visitor's file stays as it is. So a new publication always arrives, and never in place of something a visitor made.

   A browser can close halfway. Nothing refers to the newer version before all its files are there, and an update that
   finds files of an earlier one that did not finish takes them for what they are, and not for the visitor's changes. */
import git from 'isomorphic-git';
import type { RunnerFs } from '../../git/browser';
import { decoder, encoder, type Bytes } from '../../git/browser/file-system';
import { changeIndex, indexOf, type FileTimes, type IndexChange } from '../../git/browser/index-file';
import { outsideOf, type Outside } from '../../git/browser/repository/part';
import { filesOf, type Leaf } from '../../git/browser/repository';
import { applyHunks } from '../../git/browser/shelf';
import { merged } from '../../git/diff/three-way';
import { ignored } from '../../log';
import { knownAs } from '../../platform/fields';

type Files = ReadonlyMap<string, Leaf>;
interface At {
  fs: RunnerFs;
  dir: string;
  cache: object;
}

/** What an update is asked. */
export interface Newer {
  fs: RunnerFs;
  dir: string;
  /** the commit the clone was last brought to, and the one it is brought to, which is fetched already */
  from: string;
  to: string;
  /** the visitor's branch, which is checked out where no branch is */
  branch: string;
  /** the branch that is the published version */
  published: string;
  /** whether an update before this one was begun and did not finish */
  begun: boolean;
  /** where an update of before put aside, as a patch, what was not committed: what is left there was never put back */
  aside: string;
}

const same = (a: Leaf | undefined, b: Leaf | undefined): boolean => a?.oid === b?.oid;
const pathsOf = (...all: ReadonlyArray<ReadonlyMap<string, unknown>>): Set<string> =>
  new Set(all.flatMap(files => [...files.keys()]));

/* what a file is where `base` became `theirs` in the publication and `mine` in the visitor's work; `kept` is told of a
   file that is the visitor's though the publication changed it too */
async function together(
  at: At,
  base: Leaf | undefined,
  theirs: Leaf | undefined,
  mine: Leaf | undefined,
  kept: () => void,
): Promise<Leaf | undefined> {
  if (same(mine, base) || same(mine, theirs)) {
    return theirs;
  }
  if (same(theirs, base)) {
    return mine;
  }
  if (base && theirs && mine) {
    const [was, now, own] = await Promise.all([textOf(at, base), textOf(at, theirs), textOf(at, mine)]);
    if (was !== undefined && now !== undefined && own !== undefined) {
      const both = merged(was, own, now);
      if (!both.conflicted) {
        return { mode: mine.mode, oid: await git.writeBlob({ ...at, blob: encoder.encode(both.text) }) };
      }
    }
  }
  kept();
  return mine;
}
/* the text of a file, or nothing where it is no text: bytes that do not come back the same would be lost */
async function textOf(at: At, leaf: Leaf): Promise<string | undefined> {
  /* nor where it is not held here, as a file outside the examples */
  const read = await git.readBlob({ ...at, oid: leaf.oid }).catch(ignored('client/worker/replay'));
  if (!read) {
    return undefined;
  }
  const { blob } = read;
  const text = decoder.decode(blob);
  const back = encoder.encode(text);
  return !text.includes('\0') && back.length === blob.length && back.every((byte, n) => byte === blob[n])
    ? text
    : undefined;
}

/* a tree with some of its files changed or gone: only the folders on their way are written */
async function treeWith(at: At, tree: string | undefined, changes: Files | Map<string, undefined>): Promise<string> {
  const { tree: before } = tree ? await git.readTree({ ...at, oid: tree }) : { tree: [] };
  const entries = new Map(before.map(entry => [entry.path, entry]));
  const below = new Map<string, Map<string, Leaf | undefined>>();
  for (const [path, leaf] of changes) {
    const slash = path.indexOf('/');
    if (slash >= 0) {
      const name = path.slice(0, slash);
      const inside = below.get(name) ?? new Map<string, Leaf | undefined>();
      below.set(name, inside.set(path.slice(slash + 1), leaf));
    } else if (leaf) {
      entries.set(path, { path, mode: leaf.mode.toString(8).padStart(6, '0'), oid: leaf.oid, type: 'blob' });
    } else if (entries.get(path)?.type !== 'tree') {
      entries.delete(path);
    }
  }
  for (const [name, inside] of below) {
    const folder = entries.get(name);
    const oid = await treeWith(at, folder?.type === 'tree' ? folder.oid : undefined, inside as Files);
    if ((await git.readTree({ ...at, oid })).tree.length) {
      entries.set(name, { path: name, mode: '040000', oid, type: 'tree' });
    } else if (folder?.type === 'tree') {
      entries.delete(name);
    }
  }
  return git.writeTree({ ...at, tree: [...entries.values()] });
}

const treeOf = async (at: At, commit: string): Promise<string> =>
  (await git.readCommit({ ...at, oid: commit })).commit.tree;
const filesAt = async (at: At, commit: string): Promise<Files> => filesOf(at, await treeOf(at, commit));

/* the visitor's commits of a branch, the oldest first, and the published version they were made on: the one the clone
   was at, or an earlier one, where the branch stayed behind; nothing where it was made on none */
async function commitsOf(
  at: At,
  head: string,
  published: ReadonlySet<string>,
): Promise<{ on: string; mine: string[] } | undefined> {
  const mine: string[] = [];
  /* the visitor's own commits have one parent; a merge of theirs is replayed as its first line */
  for (let oid: string | undefined = head; oid;) {
    if (published.has(oid)) {
      return { on: oid, mine: mine.reverse() };
    }
    mine.push(oid);
    oid = (await git.readCommit({ ...at, oid })).commit.parent[0];
  }
  return undefined;
}

/* a branch's commits made again on the newer version; answers its new head */
async function rebased(at: At, on: string, mine: readonly string[], to: string, kept: () => void): Promise<string> {
  if (!mine.length) {
    return to;
  }
  const base = await filesAt(at, on);
  const theirs = await filesAt(at, to);
  const tree = await treeOf(at, to);
  let head = to;
  for (const oid of mine) {
    const { commit } = await git.readCommit({ ...at, oid });
    const own = await filesOf(at, commit.tree);
    const changes = new Map<string, Leaf | undefined>();
    /* each against the published version, and not against the commit before it, so that a file that both changed is
       settled the same way in every commit */
    for (const path of pathsOf(base, own)) {
      if (!same(own.get(path), base.get(path))) {
        const leaf = await together(at, base.get(path), theirs.get(path), own.get(path), kept);
        if (!same(leaf, theirs.get(path))) {
          changes.set(path, leaf);
        }
      }
    }
    head = await git.writeCommit({
      ...at,
      commit: {
        tree: changes.size ? await treeWith(at, tree, changes as Files) : tree,
        parent: [head],
        author: commit.author,
        committer: commit.committer,
        message: commit.message,
      },
    });
  }
  return head;
}

/* What lies in the folder of each file that is not as the commit `head` has it; a file outside the folder that is held
   is not laid out, and not gone. */
async function changedFiles(at: At, head: string, outside: Outside): Promise<Map<string, Leaf | undefined>> {
  const changed = new Map<string, Leaf | undefined>();
  for (const [path, , work] of await git.statusMatrix({ ...at, ref: head })) {
    if (work === 0) {
      if (!outside(path)) {
        changed.set(path, undefined);
      }
    } else if (work === 2) {
      changed.set(path, await leafAt(at, path));
    }
  }
  return changed;
}
async function leafAt(at: At, path: string): Promise<Leaf> {
  const file = `${at.dir}/${path}`;
  const stats = await at.fs.promises.lstat(file);
  const link = stats.isSymbolicLink() ? await at.fs.promises.readlink?.(file) : undefined;
  const blob = link === undefined ? ((await at.fs.promises.readFile(file)) as Bytes) : encoder.encode(link);
  return {
    mode: link === undefined ? (stats.mode & 0o111 ? 0o100755 : 0o100644) : 0o120000,
    /* kept among git's objects, so that it is there whatever happens to the file */
    oid: await git.writeBlob({ ...at, blob }),
  };
}

/* The changes an update of before this way of doing it put aside and never put back, laid over the files that are as
   it left them: each file of the patch with what it said. */
async function setAside(at: At, patch: string): Promise<Map<string, Leaf | undefined>> {
  const found = new Map<string, Leaf | undefined>();
  const read = await at.fs.promises.readFile(patch, 'utf8').catch(ignored('client/worker/replay'));
  for (const part of String(read ?? '').split(/^(?=diff --git )/m)) {
    const path = /^diff --git a\/(.*) b\//.exec(part)?.[1];
    const [, from = '', to = ''] = /^index ([0-9a-f]+)\.\.([0-9a-f]+)/m.exec(part) ?? [];
    if (!path || !from) {
      continue;
    }
    if (/^0+$/.test(to)) {
      found.set(path, undefined);
      continue;
    }
    const mode = Number.parseInt(/^(?:new file mode|new mode) (\d+)/m.exec(part)?.[1] ?? '100644', 8);
    const was = /^0+$/.test(from) ? '' : await textOf(at, { mode, oid: await git.expandOid({ ...at, oid: from }) });
    if (was !== undefined) {
      found.set(path, { mode, oid: await git.writeBlob({ ...at, blob: encoder.encode(applyHunks(was, part)) }) });
    }
  }
  return found;
}

const gone = async (at: At, path: string): Promise<void> => {
  await at.fs.promises.unlink(`${at.dir}/${path}`);
  /* and every folder it leaves empty */
  for (let end = path.lastIndexOf('/'); end > 0; end = path.lastIndexOf('/', end - 1)) {
    const folder = `${at.dir}/${path.slice(0, end)}`;
    if ((await at.fs.promises.readdir(folder)).length) {
      break;
    }
    await at.fs.promises.rmdir(folder);
  }
};
/** Writes a file of the repository into its folder. */
export const lay = async (at: At, path: string, leaf: Leaf): Promise<void> => {
  const file = `${at.dir}/${path}`;
  const { blob } = await git.readBlob({ ...at, oid: leaf.oid });
  await at.fs.promises.mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true });
  if (leaf.mode === 0o120000 && at.fs.promises.symlink) {
    await at.fs.promises.unlink(file).catch(ignored('client/worker/replay'));
    await at.fs.promises.symlink(decoder.decode(blob), file);
    return;
  }
  await at.fs.promises.writeFile(file, blob);
  if (leaf.mode === 0o100755) {
    await at.fs.promises.chmod?.(file, 0o700);
  }
};

/** Runs something that writes many files, all of them kept in the browser's database at once where the file system can. */
export const atOnce = async (fs: RunnerFs, run: () => Promise<void>): Promise<void> => {
  const { gathered } = fs.promises as { gathered?: (run: () => Promise<void>) => Promise<void> };
  await (gathered ? gathered(run) : run());
};

/* What git keeps of a merge that is going on: it was between versions that are no longer checked out. */
const GOING = ['MERGE_HEAD', 'MERGE_MSG', 'MERGE_MODE', 'CHERRY_PICK_HEAD', 'REVERT_HEAD'];

/** Brings the clone from one published version to a newer one, with the visitor's work on it; answers whether the
    visitor's files were kept somewhere the publication changed them too. */
export async function replay(p: Newer): Promise<{ kept: boolean }> {
  const { fs, dir } = p;
  const at: At = { fs, dir, cache: {} };
  let mineKept = false;
  const kept = () => {
    mineKept = true;
  };
  const current = (await git.currentBranch({ ...at, test: true })) ?? undefined;
  const checkedOut = current && current !== p.published ? current : p.branch;
  /* a commit that is checked out without a branch of the visitor's: the files are as it has them */
  const elsewhere = current === checkedOut ? undefined : await git.resolveRef({ ...at, ref: 'HEAD' });
  const shallow = String(await fs.promises.readFile(`${dir}/.git/shallow`, 'utf8').catch(() => ''))
    .split('\n')
    .filter(Boolean);

  /* the visitor's branches, each made again on the newer version */
  const published = new Set([p.from, ...shallow]);
  const heads = new Map<string, string>();
  for (const branch of await git.listBranches({ ...at })) {
    const head = await git.resolveRef({ ...at, ref: `refs/heads/${branch}` });
    const made = branch === p.published ? undefined : await commitsOf(at, head, published);
    if (made) {
      heads.set(branch, await rebased(at, made.on, made.mine, p.to, kept));
    }
  }

  /* what is not committed */
  const before = await git.resolveRef({ ...at, ref: `refs/heads/${checkedOut}` });
  const was = await filesAt(at, before);
  const next = await filesAt(at, heads.get(checkedOut) ?? before);
  const outside = await outsideOf(fs, `${dir}/.git`);
  const work = await changedFiles(at, before, outside);
  const index = new Map((await indexOf(fs, `${dir}/.git`)).map(entry => [entry.path, entry]));
  const others = await Promise.all(
    [...shallow.filter(oid => oid !== p.from), ...(elsewhere ? [elsewhere] : [])].map(oid => filesAt(at, oid)),
  );
  const patch = await setAside(at, p.aside);
  /* an update of before did not finish: it says so, it left a commit checked out without a branch, or the index has files of a
     version that is not checked out */
  const unfinished =
    p.begun ||
    !!elsewhere ||
    patch.size > 0 ||
    [...index].some(
      ([path, entry]) => !same(entry, was.get(path)) && others.some(files => same(entry, files.get(path))),
    );

  const paths = pathsOf(was, next, work, patch, ...(unfinished ? others : []));
  const targets = new Map<string, Leaf | undefined>();
  const lies = new Map<string, Leaf | undefined>();
  for (const path of paths) {
    if (outside(path) && !work.has(path)) {
      /* nothing of the visitor's: it goes where a clone from before laid it out */
      const laid = await fs.promises.lstat(`${dir}/${path}`).catch(ignored('client/worker/replay'));
      lies.set(path, laid && was.get(path));
      targets.set(path, undefined);
      continue;
    }
    const there = work.has(path) ? work.get(path) : was.get(path);
    lies.set(path, there);
    /* a file as another published version has it is not the visitor's where an update did not finish */
    const left = work.has(path) && unfinished && others.some(files => same(there, files.get(path)));
    const untouched = left || !work.has(path);
    const own = untouched ? (patch.has(path) ? patch.get(path) : was.get(path)) : there;
    targets.set(path, await together(at, was.get(path), next.get(path), own, kept));
  }

  /* the files, all of them written to the browser's database at once where the file system can */
  const move = async (): Promise<void> => {
    for (const [path, leaf] of targets) {
      if (!leaf && lies.get(path)) {
        await gone(at, path);
      }
    }
    for (const [path, leaf] of targets) {
      if (leaf && !same(leaf, lies.get(path))) {
        await lay(at, path, leaf);
      }
    }
  };
  await atOnce(fs, move);

  /* the index as the commit has it, and what the visitor added to it */
  const entries = new Map<string, IndexChange | undefined>();
  for (const path of pathsOf(index, next)) {
    const leaf = next.get(path);
    const entry = index.get(path);
    if (!leaf) {
      if (was.has(path) || !targets.get(path)) {
        entries.set(path, undefined);
      }
    } else if (outside(path) && !targets.get(path)) {
      if (!same(leaf, entry) || !entry?.skip) {
        entries.set(path, { ...leaf, skip: true });
      }
    } else if (!same(leaf, entry) || entry?.stage || !same(leaf, lies.get(path))) {
      const lays = same(targets.get(path), leaf);
      const stats = lays ? knownAs<FileTimes>(await fs.promises.lstat(`${dir}/${path}`)) : undefined;
      entries.set(path, { ...leaf, ...(stats ? { stats } : {}) });
    }
  }
  await changeIndex(fs, `${dir}/.git`, entries);
  for (const name of GOING) {
    await fs.promises.unlink(`${dir}/.git/${name}`).catch(ignored('client/worker/replay'));
  }
  for (const [branch, value] of [...heads, [p.published, p.to] as const]) {
    await git.writeRef({ ...at, ref: `refs/heads/${branch}`, value, force: true });
  }
  await git.writeRef({ ...at, ref: 'HEAD', value: `refs/heads/${checkedOut}`, symbolic: true, force: true });
  await fs.promises.unlink(p.aside).catch(ignored('client/worker/replay'));
  return { kept: mineKept };
}
