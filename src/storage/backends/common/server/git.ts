/* The calls of the Git store: the log and the branches, committing, pushing, updating, fetching, rolling back, and what
   git ignores. */
import { create } from '@bufbuild/protobuf';
import { Refused, methodName } from '../../../backend';
import {
  ChangeState,
  Git,
  GitCommitSchema,
  IgnoredFileSchema,
  type GitSnapshot,
} from '../../../gen/adp/storage/v1/git_pb';
import { newGitHash } from '../../../ids';
import type { World } from './core';
import { gitOf, itemOf, sealHistory, subtree, tellGit, unmark } from './project';

const refOf = (git: GitSnapshot, name: string) => git.refs.find(ref => ref.name === name);
/* a new commit on top of the log, with the branch moved to it */
function commitOnTop(
  git: GitSnapshot,
  message: string,
  parents: string[],
  touched: { itemId: string; state: ChangeState }[] = [],
): void {
  const commit = create(GitCommitSchema, {
    hash: newGitHash(),
    lane: 0,
    parents,
    message,
    author: git.people[0] ?? '',
    when: 'Just now',
    days: 0,
    touched,
  });
  git.commits.unshift(commit);
  const head = refOf(git, git.branch);
  if (head) head.hash = commit.hash;
}

export function serveGit(world: World): void {
  const { server } = world;

  server.on(Git.method.read, ref => {
    const state = world.project(ref.projectId);
    /* every item has a last change, made the first time it is asked for */
    for (const item of state.items.values()) gitOf(state, item);
    return state.kept.git!;
  });

  server.on(Git.method.commit, (request, call) => {
    const state = world.project(request.projectId);
    const git = state.kept.git!;
    const message = request.message.trim();
    if (!message) throw new Refused('invalid', 'Write a commit message first.');
    const chosen = (itemId: string, path: string): boolean =>
      request.files.some(file => file.itemId === itemId && file.path === path);
    const touched: { itemId: string; state: ChangeState }[] = [];
    let count = 0;
    for (const group of git.changes) {
      const taken = group.files.filter(file => chosen(group.itemId, file.path));
      if (!taken.length) continue;
      count += taken.length;
      touched.push({ itemId: group.itemId, state: taken[0].state });
      group.files = group.files.filter(file => !taken.includes(file));
      /* an item with nothing left to commit is unchanged again */
      if (!group.files.length) {
        const tracked = git.items.find(item => item.itemId === group.itemId);
        if (tracked) tracked.state = ChangeState.UNSPECIFIED;
      }
    }
    if (!count) throw new Refused('invalid', 'Select at least one file to commit.');
    git.changes = git.changes.filter(change => change.files.length);
    commitOnTop(git, message, [refOf(git, git.branch)?.hash ?? ''].filter(Boolean), touched);
    git.ahead++;
    if (request.push) {
      const up = refOf(git, git.upstream);
      if (up) up.hash = refOf(git, git.branch)!.hash;
      git.ahead = 0;
    }
    sealHistory(world, state, call);
    tellGit(world, state, call);
    return { message: `Committed ${count} files to ${git.branch}${request.push ? ' and pushed to origin' : ''}` };
  });

  /* takes the commits of the upstream branch in, with a merge commit on top of the log */
  server.on(Git.method.pull, (ref, call) => {
    const state = world.project(ref.projectId);
    const git = state.kept.git!;
    if (!git.behind) return { message: `${git.branch} is up to date with ${git.upstream}` };
    const incoming = git.behind;
    commitOnTop(
      git,
      `Merge remote-tracking branch '${git.upstream}' into ${git.branch}`,
      [refOf(git, git.branch)?.hash ?? '', refOf(git, git.upstream)?.hash ?? ''].filter(Boolean),
    );
    git.behind = 0;
    git.ahead++;
    sealHistory(world, state, call);
    tellGit(world, state, call);
    return { message: `Merged ${incoming} incoming commits into ${git.branch}` };
  });

  server.on(Git.method.push, (ref, call) => {
    const state = world.project(ref.projectId);
    const git = state.kept.git!;
    if (!git.ahead) return { message: 'Nothing to push' };
    if (git.behind)
      throw new Refused(
        'behind',
        `Update the project first: ${git.upstream} has ${git.behind} commits you do not have.`,
        'Update',
        methodName(Git.method.pull),
      );
    const outgoing = git.ahead;
    const up = refOf(git, git.upstream);
    if (up) up.hash = refOf(git, git.branch)?.hash ?? up.hash;
    git.ahead = 0;
    tellGit(world, state, call);
    return { message: `Pushed ${outgoing} commits to ${git.upstream}` };
  });

  server.on(Git.method.fetch, ref => {
    world.project(ref.projectId);
    return { message: `Fetched origin. Nothing new since ${world.seed.sinceFetch}.` };
  });

  server.on(Git.method.rollback, (request, call) => {
    const state = world.project(request.projectId);
    const item = itemOf(state, request.itemId);
    unmark(state, subtree(state, item));
    tellGit(world, state, call);
    return { message: 'Rolled back local changes in ' + item.name };
  });

  server.on(Git.method.setIgnored, (request, call) => {
    const state = world.project(request.projectId);
    const git = state.kept.git!;
    itemOf(state, request.ownerId);
    git.ignored = git.ignored.filter(file => !(file.ownerId === request.ownerId && file.path === request.path));
    git.ignored.push(
      create(IgnoredFileSchema, { ownerId: request.ownerId, path: request.path, ignored: request.ignored }),
    );
    tellGit(world, state, call);
    return {};
  });
}
