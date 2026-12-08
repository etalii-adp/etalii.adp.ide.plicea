/* What the commits of an example say of each other: what a commit has behind it, what one has that another has not,
   and where the repository is checked out. There is no repository behind it: the log is all there is. */
import type { GitCommit, GitRef, GitRoot } from '../../../../storage/gen/adp/storage/v1/git_pb';
import type { ProjectState } from '../../../common/core';

export const refOf = (root: GitRoot, name: string): GitRef | undefined => root.refs.find(ref => ref.name === name);
/* the commits a commit has behind it, itself included */
export function behind(log: readonly GitCommit[], hash: string): Set<string> {
  const byHash = new Map(log.map(commit => [commit.hash, commit]));
  const reached = new Set<string>();
  const follow = (one: string): void => {
    const commit = byHash.get(one);
    if (!commit || reached.has(one)) return;
    reached.add(one);
    commit.parents.forEach(follow);
  };
  follow(hash);
  return reached;
}
/* the commits one commit has behind it and another has not, the newest first, as the log has them */
export function without(log: readonly GitCommit[], has: string, hasNot: string): GitCommit[] {
  const [within, out] = [behind(log, has), behind(log, hasNot)];
  return log.filter(commit => within.has(commit.hash) && !out.has(commit.hash));
}
/* the commit a branch, a tag or a commit that is named is, or nothing where the log has none of that name */
export const commitAt = (state: ProjectState, root: GitRoot, name: string): string =>
  name ? (refOf(root, name)?.hash ?? state.kept.log.find(commit => commit.hash.startsWith(name))?.hash ?? '') : '';
/* the commit that is checked out: where the branch is, or the tag or the commit that is checked out with no branch */
export const headOf = (state: ProjectState, root: GitRoot): string =>
  root.branch ? (refOf(root, root.branch)?.hash ?? '') : commitAt(state, root, root.detached);
