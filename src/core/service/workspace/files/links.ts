/* Following a link (research R12; project-format.md, section 8). A link names a repository, a branch or a tag of it,
   and a root folder in it; what shows under it is the project in that folder.

   - "." is the repository the link's own file is in. With no branch or tag, the folder is read as it is checked out
     there, and nothing is cloned.
   - "../../" and one name is the repository in the folder of that name beside the one the link's own file is in, on this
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

/* the repository a link's own file is in, as a link names it */
export const OWN = '.';
/* whether a link names the repository in a folder beside the one the link's own file is in */
export const isBeside = (repository: string): boolean => /^\.\.\/(?!\.{1,2}$)[^/\\]+$/.test(repository);
/* how many links a link is read through at most */
export const DEEPEST = 8;
/* how long a clone that failed is not tried again: a level is read again whenever a file in it changes */
export const NOT_AGAIN_MS = 30_000;

/* a link that cannot be followed: why, in words, and the branches and the tags of its repository where they were
   read before it failed, so that another one can be chosen */
export class NotFollowed extends Error {
  readonly refs: string[];

  constructor(why: string, refs: string[] = []) {
    super(why);
    this.refs = refs;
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
export interface Read {
  tree: string;
  commit: string;
  before: string;
  refs: string[];
  tag: boolean;
  heads: Head[];
}
