/* What the Git store reads of a repository, kept until something changed. */
import type { Workspace } from '../host';
import { type GitBase, tracked } from '../context';
import { makeGitRead } from './git-context/git-read';
import { makeGitLinked } from './git-context/git-linked';

/* What every part of the git service shares: the changelists of each account, the project a call is for, and how
   what git says is told to every window. */
export function gitContext(workspace: Workspace): GitBase {
  const { server, lists, listsOf, shelves, shelfOf, built, statesOf, known, learned, snapshot, tell } =
    makeGitRead(workspace);
  const {
    viewOf,
    project,
    linkedRoot,
    linkedBy,
    own,
    fileUnder,
    inLinked,
    now,
    seen,
    named,
    byGit,
    namedBy,
    fileOfLinked,
  } = makeGitLinked(workspace);
  return {
    workspace,
    server,
    lists,
    listsOf,
    shelves,
    shelfOf,
    built,
    statesOf,
    viewOf,
    known,
    learned,
    snapshot,
    tell,
    project,
    linkedRoot,
    linkedBy,
    own,
    fileUnder,
    inLinked,
    now,
    seen,
    named,
    byGit,
    namedBy,
    fileOfLinked,
    tracked,
  };
}
