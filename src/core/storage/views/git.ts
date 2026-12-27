/* What the storage says of the git of a project: its remotes, its changes and what an update did. */
import type { Item, ShelvedFile, Vcs } from './items';

/* what a difference is between: the commit before, which is the one that is checked out where none is named; the
   commit after, which is the file as it is on disk where none is named; and the path the file had before, from the
   project's root folder, where it had another */
export interface Between {
  readonly from?: string;
  readonly to?: string;
  readonly was?: string;
  /* the linked repository the commits are of, by the id of its link; none for the project's own */
  readonly root?: string;
}
/* the commit that last changed a line of a file: its hash, who made it when, and the first line of its message */
export interface LineBy {
  readonly hash: string;
  readonly author: string;
  readonly at: Date;
  readonly message: string;
}
/* how a branch is reset to a commit: soft leaves the files and what is to be committed, mixed leaves the files, and
   hard leaves neither */
export type ResetWay = 'soft' | 'mixed' | 'hard';
/* A branch or a tag. A branch says which one it follows, where it follows one, and how many commits it has that that
   one has not, and the other way round. */
export interface GitRef {
  readonly name: string;
  readonly label: string;
  readonly kind: 'local' | 'remote' | 'tag';
  readonly hash: string;
  readonly upstream: string;
  readonly ahead: number;
  readonly behind: number;
}
/* A remote of the project's repository: where it fetches from, where it pushes to where that is elsewhere, and the
   branches that follow a branch of it (spec 106). */
export interface GitRemote {
  readonly name: string;
  readonly address: string;
  readonly pushAddress: string;
  readonly followedBy: readonly string[];
}
/* A linked repository as git has it beside the project's own: by the id of its link and the name the link shows by,
   with the branch or the tag the link follows, which is all that is read of it, and the branches and tags it has. It
   is read-only here, unless its link reads it as it is checked out: editable says that what is changed there is
   committed here, in that repository. */
export interface LinkedRepository {
  readonly id: string;
  readonly name: string;
  readonly at: string;
  /* true where what the link follows is a tag */
  readonly tag: boolean;
  readonly editable: boolean;
  /* the message of the commit that is checked out there */
  readonly lastMessage: string;
  readonly refs: readonly GitRef[];
  /* where it is, as its link names it: an address, or a folder of this computer (spec 106, FR-010) */
  readonly repository: string;
  /* where it goes: the address its link names, or the remotes of that folder's repository; none where it goes nowhere */
  readonly remotes: readonly GitRemote[];
}
/* a file that is not committed: its path in the folder of its item, the changelist it is in, and where it was before
   it was renamed */
export interface ChangedFile {
  readonly file: string;
  readonly vcs: Vcs;
  readonly changelist: string;
  readonly was: string;
}
export interface Change {
  /* the repository it is of: the project's own, by an empty text, or that of a link, by the id of the link */
  readonly root: string;
  readonly item: Item;
  readonly files: readonly ChangedFile[];
}
export interface Changelist {
  readonly id: string;
  readonly name: string;
  readonly active: boolean;
}
/* Changes that were set aside under a name. deleted says that it was unshelved or deleted, and is listed as that
   until it is restored or deleted for good. */
export interface Shelved {
  readonly id: string;
  readonly name: string;
  readonly at: Date;
  readonly deleted: boolean;
  readonly files: readonly ShelvedFile[];
}

/* how an update takes in what the remote has: merged, rebased, or with the branch reset to it */
export type UpdateWay = 'merge' | 'rebase' | 'reset';
/* What an update brought in: when it was, the commits that came in, the newest first, and the files of the project
   that are another now, each by its path from the project's root folder. */
export interface UpdateInfo {
  readonly at: Date;
  readonly commits: ReadonlyArray<{
    readonly hash: string;
    readonly message: string;
    readonly author: string;
    readonly at: Date;
  }>;
  readonly files: readonly ShelvedFile[];
}

/* What a push would send: the branch that is checked out, the remote and the branch there it goes to, and the commits
   that go, the newest first, each with the files of the project it changed. newBranch says that the remote has no such branch yet and the push
   makes it; protectedBranch that nobody writes over it, so that "Force Push" is not offered. */
export interface Outgoing {
  readonly branch: string;
  readonly remote: string;
  readonly remoteBranch: string;
  readonly newBranch: boolean;
  readonly protectedBranch: boolean;
  readonly commits: ReadonlyArray<{
    readonly hash: string;
    readonly message: string;
    readonly author: string;
    readonly at: Date;
    readonly files: readonly ShelvedFile[];
  }>;
}

/* A branch, a tag or a commit beside what is checked out: the commits only it has, the commits only what is checked
   out has, both the newest first, and the files of the project that are another there. */
export interface Compared {
  readonly theirs: Outgoing['commits'];
  readonly ours: Outgoing['commits'];
  readonly files: readonly ShelvedFile[];
}
/* how a checkout goes on where local changes are in its way: it sets them aside and puts them back, or gives them up */
export type CheckoutWay = '' | 'smart' | 'force';

/* a file beside the items: its text, what it holds in a few words, and how to colour it where its name does not say */
export interface FileText extends FileState {
  readonly text: string;
  readonly holds: string;
  readonly syntax: string;
}
/* What a file is beside its text. notText says why a file is not opened: it is not text, it is too large, or it could
   not be read; nothing of such a file is shown. readOnly says that an error of the project's files touches it, and
   version is another whenever its content is. editable says that its text can be saved as text: the storage writes
   text, and no error keeps this file from being written as one. notWritten says why a document is shown and not
   changed, where the storage gave a reason. */
export interface FileState {
  readonly notText: string;
  readonly readOnly: boolean;
  readonly version: string;
  readonly editable: boolean;
  readonly notWritten?: string;
}
