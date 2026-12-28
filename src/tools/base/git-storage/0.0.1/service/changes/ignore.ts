/* What git ignores: a line of the project's own .gitignore for one file or one folder beside the elements, as the program answers it: a part of the git store (context.ts). */
import { files } from '../../../../../ide/ide-io/0.0.1/service/public';
import {
  Refused,
  IGNORE_FILE,
  PREVIEW_FILE,
  SETTINGS_FILE,
  USER_SETTINGS_FILE,
} from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import { ChangeState, Git } from '../../../../../../core/storage/gen/adp/storage/v1/git_pb';
import { added, ignoredIn, lineOf, removed, path as pathIn } from '../../../../../ide/ide-git/0.0.1/service/public';
import { nameOf, readBy } from '../context';
import type { GitContext } from '../steps/steps';
import { carryOut, inTurn } from '../host';
import { ignored } from '../../../../../../core/log';

/* Has the server answer "Add to .gitignore" and "Remove from .gitignore", as commands that Undo takes back. */
export function serveIgnore(context: GitContext): void {
  const { workspace, server, tell, project, now, viewOf } = context;
  /* "Add to .gitignore" and "Remove from .gitignore" of a file beside the elements. What is written is the .gitignore
     of the project's root folder, as a command that Undo takes back; git is asked nothing but what it ignores now.
     A file git tracks is refused: a line in .gitignore does not make git ignore it. */
  server.on(Git.method.setIgnored, async (request, call) => {
    const whole = await project(request, call);
    return inTurn(whole, async () => {
      const { disk } = whole;
      const owner = disk.node(request.ownerId);
      if (!owner) {
        throw new Refused('gone', 'That file is of an item that is no longer there.');
      }
      const link = readBy(owner);
      if (link) {
        throw workspace.readOnly(link);
      }
      /* what is under a link to a folder that is checked out is ignored by the .gitignore of that folder */
      const home = owner.linked ? owner : owner.via;
      const opened = (home && viewOf(whole, home.id)) ?? whole;
      const { git } = opened;
      const { at } = git.within;
      const ignoring = at ? `${at}/${IGNORE_FILE}` : IGNORE_FILE;
      const state = await now(opened);
      if (!owner.found.folder) {
        throw new Refused('invalid', `${owner.found.name} holds no files beside it.`);
      }
      if (!request.path) {
        throw new Refused('invalid', 'No file was named.');
      }
      const path = pathIn([owner.path, request.path].filter(Boolean).join('/'));
      const inside = at ? path.slice(at.length + 1) : path;
      /* an element is committed with the project: what is ignored here is a file beside the elements */
      if (disk.at(path)) {
        throw new Refused('invalid', `${path} is an item of the project, and is not ignored from here.`);
      }
      const name = nameOf(path);
      /* what git keeps for itself is no file of the project, in whatever folder it is */
      if (path.split('/').some(part => part.toLowerCase() === '.git')) {
        throw new Refused('invalid', `${path} is git's own, and no file of the project.`);
      }
      if (name === SETTINGS_FILE) {
        throw new Refused('invalid', '.adp files are always committed.');
      }
      const about = await files.about(await disk.absolute(path)).catch(ignored('git-storage/ignore'));
      if (!about) {
        throw new Refused('gone', `${path} is not there any more.`);
      }
      const isIgnored = ignoredIn(state.ignored, path);
      const kept = await files.read(await disk.absolute(ignoring)).catch(ignored('git-storage/ignore'));
      const text = kept?.toString('utf8') ?? '';
      let next: string;
      if (request.ignored) {
        if (isIgnored) {
          throw new Refused('invalid', `git ignores ${path} already.`);
        }
        const untracked = state.changed.some(
          change => change.path === path && change.state === ChangeState.UNVERSIONED,
        );
        if (!about.isDirectory() && !untracked) {
          throw new Refused(
            'invalid',
            `git tracks ${path}. A line in .gitignore does not make git ignore a file it tracks.`,
          );
        }
        next = added(text, lineOf(inside, about.isDirectory()));
      } else {
        if (!isIgnored) {
          throw new Refused('invalid', `git does not ignore ${path}.`);
        }
        if (name === USER_SETTINGS_FILE || name === PREVIEW_FILE) {
          throw new Refused('invalid', `${name} is one person's own, and is never committed.`);
        }
        const without = removed(text, inside);
        if (without === null) {
          throw new Refused(
            'invalid',
            `No line of .gitignore names ${path} alone. A line that names more than it ignores it, and is changed by hand.`,
          );
        }
        next = without;
      }
      await carryOut(
        workspace,
        whole,
        call,
        request.ignored ? `Add ${name} to .gitignore` : `Remove ${name} from .gitignore`,
        [
          {
            do: 'write',
            path: ignoring,
            bytes: Buffer.from(next, 'utf8'),
            base: kept ? workspace.versionOf(kept) : null,
          },
        ],
      );
      await git.refresh(false);
      await tell(opened, call);
      return {};
    });
  });
}
