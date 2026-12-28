/* Fetch and Update Project, as the program answers it: a part of the git store (context.ts). */
import { Refused, plural } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import { Git } from '../../../../../core/storage/gen/adp/storage/v1/git_pb';
import { fetch } from '../../../../ide/ide-git/0.0.1/service/public';
import { type UpdateInfo, NO_REMOTE, NO_UPSTREAM, TAKING, sentences } from './context';
import type { GitContext } from './steps/steps';
import { accountOf, inTurn } from './host';

/* Has the server answer the calls of git about updating a project and the repositories it links from their remotes. */
export function serveUpdate(context: GitContext): void {
  const {
    workspace,
    server,
    tell,
    project,
    linkedBy,
    own,
    now,
    byGit,
    hasRemote,
    upToDate,
    updateLinked,
    updateOwn,
    viewOf,
  } = context;
  /* "Fetch": the remotes are asked, and nothing is taken in */
  server.on(Git.method.fetch, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    await now(opened);
    await byGit(() => fetch(opened.git.repository));
    const state = await opened.git.settled();
    await tell(opened, call);
    if (!state.upstream && !hasRemote(state)) {
      throw new Refused(NO_REMOTE, 'This repository has no remote: there is nothing to fetch.');
    }
    return {
      message:
        state.upstream && state.behind
          ? `Fetched. ${state.upstream} has ${plural(state.behind, 'commit')} to take in.`
          : 'Fetch successful',
    };
  });

  /* "Update Project": a fetch, and then what the branch that is followed has is taken in as asked. The changes of the
     project that are not committed are set aside on the shelf first, a shelved change for each changelist, and put
     back into their changelists afterwards; where the update stops at a conflict they stay on the shelf until it is
     concluded, and where git refuses the update everything is as it was. */
  server.on(Git.method.update, async (request, call): Promise<UpdateInfo> => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    const linked = await linkedBy(opened, request.root);
    /* a linked repository is updated as its link is: the remote is asked, and what is read is where its branch
       stands now. Nothing is merged or rebased there, as nothing is committed there. */
    if (linked) {
      return inTurn(opened, async () => {
        const brought = await updateLinked(opened, [linked], call);
        if (brought.refused.length) {
          throw brought.refused[0];
        }
        return {
          message: sentences(brought.words) || upToDate(linked),
          files: brought.files,
          commits: brought.commits,
        };
      });
    }
    const how = TAKING[request.how];
    if (!how) {
      throw new Refused('invalid', 'Choose whether to merge or to rebase.');
    }
    /* one that is checked out beside the project, updated alone as the project's own is */
    if (opened.whole) {
      return inTurn(opened, () => updateOwn(opened, account, how, call));
    }
    return inTurn(opened, async () => {
      /* "Update Project" updates every repository of the project: the linked ones first, which nothing stops, and
         then its own. Where its own has nothing to update from, what the linked ones brought is the answer. */
      await opened.disk.levelsRead();
      const brought = await updateLinked(opened, opened.disk.linkedRoots(), call);
      const said = [...brought.words, ...brought.refused.map(refusal => refusal.message)];
      /* and the ones that are checked out beside it, where their branch follows one of a remote */
      for (const { link } of opened.disk.ownRoots()) {
        const one = viewOf(opened, link.id);
        if (!one || one.git.repository === opened.git.repository || !(await one.git.state()).upstream) {
          continue;
        }
        try {
          const done = await updateOwn(one, account, how, call);
          brought.files.push(...(done.files ?? []));
          brought.commits.push(...(done.commits ?? []));
          said.push(`${link.found.name}: ${done.message ?? ''}`);
          if (done.commits?.length) {
            brought.words.push(done.message ?? '');
          }
        } catch (error) {
          if (!(error instanceof Refused)) {
            throw error;
          }
          said.push(`${link.found.name}: ${error.message}`);
        }
      }
      try {
        const done = await updateOwn(opened, account, how, call);
        return {
          message: sentences([done.message ?? '', ...said]),
          files: [...(done.files ?? []), ...brought.files],
          commits: [...(done.commits ?? []), ...brought.commits],
        };
      } catch (error) {
        const nothing = error instanceof Refused && (error.code === NO_REMOTE || error.code === NO_UPSTREAM);
        if (!nothing || !brought.words.length) {
          throw error;
        }
        return { message: sentences([...said, error.message]), files: brought.files, commits: brought.commits };
      }
    });
  });
}
