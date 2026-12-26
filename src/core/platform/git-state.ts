/* What git says of a repository that is watched, as the program, the storage and the tools read it. Shapes alone: git
   itself is behind src/core/git/port.ts. */
import type { ChangeState, Operation, RefKind } from '../storage/gen/adp/storage/v1/git_pb';

/* a file that is changed, by its path from the project's root folder */
export interface Changed {
  path: string;
  state: ChangeState;
  /* where a file that was renamed was, from the project's root folder */
  previous?: string;
}

export interface RefRead {
  name: string;
  label: string;
  kind: RefKind;
  /* the commit it points at, abbreviated and whole */
  hash: string;
  full: string;
  /* for a branch: the branch it follows, and how many commits each has that the other has not */
  upstream: string;
  ahead: number;
  behind: number;
}

/* a remote of the repository: its name and its fetch address, and its push address where that is another (spec 106) */
export interface RemoteRead {
  name: string;
  address: string;
  pushAddress: string;
}

/** What git says of the repository a project's root folder is in, at one moment. */
export interface RootRead {
  /* the branch that is checked out, or the tag or the commit where none is */
  branch: string;
  detached: string;
  /* the commit that is checked out, whole; empty in a repository with no commit yet */
  head: string;
  /* the message of that commit, which an amended commit starts from */
  lastMessage: string;
  upstream: string;
  ahead: number;
  behind: number;
  operation: Operation;
  fetched: string;
  refs: RefRead[];
  remotes: RemoteRead[];
  changed: Changed[];
  /* what git ignores of the project's root folder, each from there: a file, or a folder as a whole with a / at its
     end */
  ignored: string[];
  /* why git cannot be asked, where it cannot */
  unavailable: string;
  /* why no git can be run on this computer, where that is why */
  gitMissing?: string;
}

/** The repository a project's root folder is in, watched, as what answers a storage reads it (etalii.adp spec 113,
    contracts/store-host.md): the state as it was last read, and read again. */
export interface GitRoot {
  /** the repository's folder, and the project's root folder from it with / between its folders */
  readonly repository: string;
  readonly root: string;
  /** that folder, with where it is in the project: at the project's root folder, or at the link that leads to it
      (program/within.ts) */
  readonly within: { readonly root: string; readonly at: string };
  state: () => Promise<RootRead>;
  seen: () => Promise<RootRead>;
  settled: () => Promise<RootRead>;
  refresh: (tell?: boolean) => Promise<RootRead>;
  isNow: (state: RootRead) => boolean;
}
