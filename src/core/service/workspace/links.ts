/* Following a link (research R12; project-format.md, section 8). A link names a repository, a branch or a tag of it,
   and a root folder in it; what shows under it is the project in that folder.

   - "." is the repository the link's own file is in. With no branch or tag, the folder is read as it is checked out
     there, and nothing is cloned.
   - "../" and one name is the repository in the folder of that name beside the one the link's own file is in, on this
     computer, as ../grid-loss-explorer. It is read as it is checked out there too, and names no branch or tag. No other
     way to a folder is followed, so that a project somebody else wrote reaches no further than what is beside it. What a link reads as it is checked out is the person's own files, and is changed under the link as the
     rest of the project is (Peter, 2026-12-23).
   - A branch or a tag, of that repository or of another, is read from a clone the program keeps in the data folder of
     the system: one clone for an address, with one work tree for each branch or tag that is linked. A work tree stays
     at the commit its branch stood at when it was made, until the link is updated. Nothing is cloned beside the
     project, and nothing is written into the project's own repository (FR-047).
   - A link that cannot be followed says why, in words for the error panel. So does one that leads back to its own
     project: to a folder that holds, or is held by, a folder it is read through, at the same commit.

   git is run through the table (git/run.ts) and in the data folder only: `clone --no-checkout`, `worktree add`,
   `fetch`, and `switch --detach` to bring a work tree to where its branch stands after a fetch. */
import { createHash } from 'node:crypto';
import { mkdir, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, resolve, sep } from 'node:path';
import { inFolder, readText } from '../../files';
import { Refused } from '../../storage/backend';
import type { KeptLink } from '../../platform/adp-file';
import { RefKind } from '../../storage/gen/adp/storage/v1/git_pb';
import { addTree, cloneBare, fetchAll, headCommit, refsOf, switchTreeTo } from '../../git/program/repository';
import { changing, GitRefused } from '../../git/program/run';
import { cloneRefs, type Kept, type RefRead } from '../../git/program/status';
import { localPathOf } from './where';

/* the repository a link's own file is in, as a link names it */
export const OWN = '.';
/* whether a link names the repository in a folder beside the one the link's own file is in */
export const isBeside = (repository: string): boolean => /^\.\.\/(?!\.{1,2}$)[^/\\]+$/.test(repository);
/* how many links a link is read through at most */
const DEEPEST = 8;
/* how long a clone that failed is not tried again: a level is read again whenever a file in it changes */
const NOT_AGAIN_MS = 30_000;

/* a link that cannot be followed: why, in words, and the branches and the tags of its repository where they were
   read before it failed, so that another one can be chosen */
export class NotFollowed extends Error {
  constructor(
    why: string,
    readonly refs: string[] = [],
  ) {
    super(why);
  }
}

/* where something is read from */
export interface Place {
  /* what names the repository: the folder of the project's own, as it really is, or the address of another */
  repository: string;
  /* the commit that is read, whole; empty where the folder is read as it is checked out */
  commit: string;
  /* the folder in the repository, from its root, with / between its folders; empty for the root itself */
  root: string;
  /* the folder the repository's files are in: a clone as it is checked out, or the work tree of a branch or a tag */
  tree: string;
}
/* where a link leads */
export interface Followed extends Place {
  /* the folder it leads to, as it really is */
  folder: string;
  /* the branch or the tag it follows; empty where the folder is read as it is checked out */
  ref: string;
  /* true where the folder is read as it is checked out: what it holds is changed under the link */
  editable: boolean;
  /* the branches and the tags of the repository, which a link to it can follow */
  refs: string[];
  /* true where what it follows is a tag */
  tag: boolean;
  /* the branches and then the tags of a repository the program keeps a clone of, each with the commit it stands at */
  heads: Head[];
}
/* a branch or a tag of a linked repository */
export interface Head {
  name: string;
  tag: boolean;
  /* the commit it stands at, as git abbreviates it */
  hash: string;
}

/* what was read of a repository for a link: the folder its files are in, the commit there and the one before it was
   brought up to date, and its branches and tags */
interface Read {
  tree: string;
  commit: string;
  before: string;
  refs: string[];
  tag: boolean;
  heads: Head[];
}

const exists = async (path: string): Promise<boolean> => !!(await stat(path).catch(() => null));
const holds = (folder: string, path: string): boolean => !folder || path === folder || path.startsWith(folder + '/');
/* how a repository is called in words: the address of another, and the project's own by what it is */
const called = (repository: string, own: boolean): string => (own ? 'This repository' : repository);

/* The root folder a link names, as it is written: a path in a repository with / between its folders, which stays in
   it and is nothing of git's own. */
export function rootOf(named: string): string {
  if (!named) {
    return '';
  }
  const parts = named.split('/');
  if (
    named.includes('\0') ||
    named.includes('\\') ||
    /^[A-Za-z]:/.test(named) ||
    parts.some(part => !part || part === '.' || part === '..') ||
    parts[0].toLowerCase() === '.git'
  ) {
    throw new NotFollowed(`"${named}" is not a folder of a repository: a root is written as docs/handbook.`);
  }
  return named;
}

/* the commit a work tree is at, where no branch is checked out in it: git keeps it in the tree's own HEAD */
async function headAt(tree: string): Promise<string> {
  try {
    const pointer = /^gitdir: (.+)$/m.exec(await readText(inFolder(tree, '.git')))?.[1].trim();
    if (!pointer) {
      return '';
    }
    const head = (await readText(inFolder(resolve(tree, pointer), 'HEAD'))).trim();
    return /^[0-9a-f]{40,64}$/.test(head) ? head : '';
  } catch {
    return '';
  }
}
/* the commit that is checked out in a clone, asked of git; empty where there is none */
async function checkedOut(tree: string): Promise<string> {
  try {
    return await headCommit(tree);
  } catch {
    return '';
  }
}
/* the branch of the remote, or else the tag, that a name is of */
const named = (refs: readonly RefRead[], ref: string): RefRead | undefined =>
  refs.find(one => one.kind === RefKind.REMOTE && one.label === ref) ??
  refs.find(one => one.kind === RefKind.TAG && one.name === ref);
/* the branches and then the tags, each once */
const followable = (refs: readonly RefRead[], branches: RefKind): string[] => [
  ...new Set([
    ...refs.filter(one => one.kind === branches).map(one => one.label),
    ...refs.filter(one => one.kind === RefKind.TAG).map(one => one.name),
  ]),
];

/* The links of a project to other repositories: their clones, what was read of each, and why one failed. */
export class Links {
  private readonly failed = new Map<string, { at: number; why: string }>();
  /* when the remote of a clone was last asked for a branch or a tag it did not have */
  private readonly missed = new Map<string, number>();
  /* what is kept of each clone from one link that reads it to the next: its branches and tags */
  private readonly kept = new Map<string, Kept>();
  /* why a folder of this computer may not be read by a link of the project in a repository, where it may not: with a
     data folder, a link reads no folder of another account's (spec 101, FR-018; service.ts says it) */
  confine: ((folder: string, project: string) => string | undefined) | undefined;

  constructor(
    /* the folder of the clones, in the data folder of the system */
    private readonly folder: string,
    private readonly now: () => number = Date.now,
  ) {}

  /* the clones whose remote was asked in the update that is going on */
  private asked?: Set<string>;
  /* One update of several links: the remote of a repository is asked once in it, however many of its branches and
     tags are linked. Each was asked for every link before, half a second each on Windows. */
  async once<T>(run: () => Promise<T>): Promise<T> {
    if (this.asked) {
      return run();
    }
    this.asked = new Set();
    try {
      return await run();
    } finally {
      this.asked = undefined;
    }
  }

  /* the folder the program keeps of an address: its clone, and the work trees of the branches and tags linked */
  home(address: string): string {
    return join(this.folder, createHash('sha256').update(address).digest('hex').slice(0, 16));
  }

  /* git, with what it refuses said as a link that cannot be followed */
  private async git<T>(run: () => Promise<T>, what: string): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof GitRefused) {
        throw new NotFollowed(`${what} ${error.words}`);
      }
      if (error instanceof Refused) {
        throw new NotFollowed(error.message);
      }
      throw error;
    }
  }

  /* The clone of an address and the work tree of a branch or a tag of it, each made where it is not there yet. With
     `update` the remote is asked first, and the work tree is brought to where the branch stands now. */
  private async treeOf(address: string, ref: string, own: boolean, update = false): Promise<Read> {
    const home = this.home(address);
    const clone = join(home, 'repository');
    const who = called(address, own);
    return changing(clone, async () => {
      if (!(await exists(join(clone, '.git')))) {
        const failed = this.failed.get(address);
        if (failed && this.now() - failed.at < NOT_AGAIN_MS && !update) {
          throw new NotFollowed(failed.why);
        }
        await mkdir(home, { recursive: true, mode: 0o700 });
        try {
          await this.git(() => cloneBare(home, address, clone), `${who} cannot be cloned.`);
          this.failed.delete(address);
        } catch (error) {
          if (error instanceof NotFollowed) {
            this.failed.set(address, { at: this.now(), why: error.message });
          }
          throw error;
        }
      }
      const kept = this.kept.get(clone) ?? {};
      this.kept.set(clone, kept);
      const read = (): Promise<RefRead[]> => this.git(() => cloneRefs(clone, kept), `${who} cannot be read.`);
      const fetch = (): Promise<unknown> => this.git(() => fetchAll(clone), `${who} cannot be fetched.`);
      /* several links of one update that read the same repository ask its remote once */
      if (update && !this.asked?.has(clone)) {
        await fetch();
        this.asked?.add(clone);
      }
      let refs = await read();
      let found = named(refs, ref);
      /* a branch or a tag that was made since the clone was */
      const miss = clone + '\0' + ref;
      const missedAt = this.missed.get(miss);
      /* not asked again for a while where the remote was asked a moment ago and had none: a link to a branch that is
         not there is read again whenever its project is, and asked its remote every time, half a second each on
         Windows; "Update Project" asks whenever it is asked */
      if (!found && !update && !(missedAt !== undefined && this.now() - missedAt < NOT_AGAIN_MS)) {
        await fetch();
        refs = await read();
        found = named(refs, ref);
      }
      if (found) {
        this.missed.delete(miss);
      } else if (missedAt === undefined || this.now() - missedAt >= NOT_AGAIN_MS || update) {
        this.missed.set(miss, this.now());
      }
      if (!found) {
        throw new NotFollowed(`${who} has no branch or tag called ${ref}.`, followable(refs, RefKind.REMOTE));
      }
      const tree = join(home, 'trees', encodeURIComponent(ref));
      let before = '';
      if (!(await exists(join(tree, '.git')))) {
        await mkdir(join(home, 'trees'), { recursive: true, mode: 0o700 });
        await this.git(() => addTree(clone, tree, found.full), `${ref} of ${who} cannot be checked out.`);
      } else {
        before = await headAt(tree);
        if (update && before !== found.full) {
          await this.git(() => switchTreeTo(tree, found.full), `${ref} of ${who} cannot be brought up to date.`);
        }
      }
      return {
        tree,
        commit: (await headAt(tree)) || found.full,
        before,
        refs: followable(refs, RefKind.REMOTE),
        tag: found.kind === RefKind.TAG,
        heads: [
          ...refs
            .filter(one => one.kind === RefKind.REMOTE)
            .map(one => ({ name: one.label, tag: false, hash: one.hash })),
          ...refs.filter(one => one.kind === RefKind.TAG).map(one => ({ name: one.name, tag: true, hash: one.hash })),
        ],
      };
    });
  }

  /* The repository in a folder beside the one a link's own file is in, as it really is; refused in words where none is
     there, and where it is not to be read before anything says whether it is there. A link that is read from a branch or a tag has no folder of a person's
     to start from. */
  private async beside(named: string, from: Place, project: string): Promise<string> {
    if (from.commit) {
      throw new NotFollowed(
        `"${named}" is written from the folder of a repository on this computer, and this link is read from a branch or a tag.`,
      );
    }
    const why = this.confine?.(resolve(from.tree, named), project);
    if (why) {
      throw new NotFollowed(why);
    }
    const folder = await realpath(resolve(from.tree, named)).catch(() => '');
    if (!folder) {
      throw new NotFollowed(`There is no folder ${named} beside this repository.`);
    }
    if (!(await exists(join(folder, '.git')))) {
      throw new NotFollowed(`${named} is not a Git repository.`);
    }
    return folder;
  }

  /* Where a link leads. `through` is what it is read through: the project first, and last the place its own file is
     in. Refused in words where it cannot be followed. */
  async follow(link: KeptLink, through: readonly Place[], update = false): Promise<Followed & { before: string }> {
    if (through.length > DEEPEST) {
      throw new NotFollowed(`It is read through more than ${DEEPEST} links.`);
    }
    const from = through[through.length - 1];
    const root = rootOf(link.root ?? '');
    const ref = link.ref ?? '';
    const own = link.repository === OWN;
    const beside = isBeside(link.repository);
    if (beside && ref) {
      throw new NotFollowed(
        `"${link.repository}" is read as it is checked out there: a link to it names no branch or tag.`,
      );
    }
    const repository = own
      ? from.repository
      : beside
        ? await this.beside(link.repository, from, through[0].repository)
        : link.repository;
    /* the project's own repository, which is told in words as that, wherever the link is read from */
    const ours = repository === through[0].repository;
    const local = !own && this.confine ? await localPathOf(repository, through[0].repository) : null;
    const why = local ? this.confine?.(local, through[0].repository) : undefined;
    if (why) {
      throw new NotFollowed(why);
    }
    let at: Read;
    if (beside) {
      /* no branch or tag is offered to follow instead */
      at = { tree: repository, commit: '', before: '', refs: [], tag: false, heads: [] };
    } else if (own && !ref) {
      const refs = await refsOf(from.tree).catch((): RefRead[] => []);
      at = {
        tree: from.tree,
        commit: from.commit,
        before: from.commit,
        refs: followable(refs, from.commit ? RefKind.REMOTE : RefKind.LOCAL),
        tag: false,
        heads: [],
      };
    } else {
      /* a folder that is written from where somebody happens to stand names nothing in a file others read */
      if (!own && !repository.includes(':') && !isAbsolute(repository)) {
        throw new NotFollowed(
          `"${repository}" is not the address of a repository: it is written as git clones it in a terminal, as ../name for a repository beside this one, or as "." for the repository the link is in.`,
        );
      }
      if (!ref) {
        throw new NotFollowed('It names a repository and no branch or tag of it.');
      }
      at = await this.treeOf(repository, ref, ours, update);
    }
    const where = `${called(beside ? link.repository : repository, ours)}${ref ? ` at ${ref}` : ''}`;
    const folder = join(at.tree, ...root.split('/').filter(Boolean));
    const about = await stat(folder).catch(() => null);
    if (!about?.isDirectory()) {
      throw new NotFollowed(`${where} has no folder ${root}.`, at.refs);
    }
    const [real, tree] = await Promise.all([realpath(folder), realpath(at.tree)]);
    if (real !== tree && !real.startsWith(tree.endsWith(sep) ? tree : tree + sep)) {
      throw new NotFollowed(`${root} leads out of its repository through a link in the file system.`);
    }
    /* a folder that holds, or is held by, one it is read through, at the same commit */
    for (const place of through) {
      if (place.repository !== repository || !(holds(place.root, root) || holds(root, place.root))) {
        continue;
      }
      const same =
        place.commit === at.commit ||
        (!place.commit && (await checkedOut(place.tree)) === at.commit) ||
        (!at.commit && (await checkedOut(at.tree)) === place.commit);
      if (same) {
        throw new NotFollowed(
          place === through[0]
            ? `It leads back to its own project: ${root || 'the root of the repository'} ${holds(root, place.root) ? 'holds' : 'is in'} the project's folder.`
            : `It leads back to a link it is read through: ${root || 'the root of the repository'}.`,
        );
      }
    }
    return {
      repository,
      commit: at.commit,
      root,
      tree: at.tree,
      folder: real,
      ref,
      editable: !ref && !at.commit,
      refs: at.refs,
      tag: at.tag,
      heads: at.heads,
      before: at.before,
    };
  }
}
