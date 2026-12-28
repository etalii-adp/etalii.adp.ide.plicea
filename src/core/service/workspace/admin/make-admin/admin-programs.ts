/* The programs the administration starts and looks for. */
import { Admin } from '../../../../storage/gen/adp/storage/v1/admin_pb';
import { Refused } from '../../../../storage/backend';
import { DATA_PROJECT_ID } from '../service';
import { inTurn } from '../../stores/history';
import { type GitExecutable, gitNow, lookFor, setGitPath } from '../../../../git/program/executable';
import { installGit, installHint, installerOf } from '../../../../git/program/install';
import type { SetUp } from '../setup';
import type { Folders } from '../../system';
import type { Clock, StartCode } from '../../accounts';
import type { Workspace } from '../../stores/shared';
import type { ServeAdminAccountsParts } from './admin-accounts';
import type { ServeAdminCommandsParts } from './admin-command';

/** The programs the administration starts and looks for. */
export function serveAdminPrograms(
  given: {
    setUp: SetUp;
    folders: Folders;
    name: string;
    startCode: StartCode;
    clock: Clock;
    /* where the user portal is, once the program listens */
    userPortal: () => string;
    /* told when the set-up is done, so that the program can say that the user portal is open */
    onReady?: () => void;
    says?: ((text: string) => void) | undefined;
    watching?: Workspace['watching'];
    /* the user portal, once there is one: its accounts are the users' */
    users?: () => Workspace | undefined;
    /* the git there is where no program is run, as in the online version: answered as it is, and never looked for */
    git?: GitExecutable;
  },
  { server, workspace, accounts, withCode }: ServeAdminAccountsParts,
  { dataFolder, nothing, sizes }: ServeAdminCommandsParts,
): void {
  server.on(Admin.method.deleteData, async (request, call) => {
    const data = dataFolder();
    const found = await data.deletable(request.id);
    if (!found) {
      throw nothing();
    }
    if (found.kind === 'workspace' && found.last && !found.user.former) {
      throw new Refused(
        'in-use',
        `${found.workspace.name} is the last workspace of ${found.user.name}, and a user has one at least.`,
      );
    }
    /* the sizes of what goes are known no more */
    const ids = [request.id];
    const workspaces =
      found.kind === 'former' ? await data.workspaces(found.user) : found.kind === 'workspace' ? [found.workspace] : [];
    for (const workspace of workspaces) {
      ids.push(workspace.id);
      for (const repository of await data.repositories(found.user, workspace)) {
        ids.push(repository.id);
      }
    }
    const opened = await workspace.opened.of(call, DATA_PROJECT_ID);
    const paths = await inTurn(opened, () => data.deleteData(found));
    for (const id of ids) {
      sizes.forget(id);
    }
    if (found.kind === 'former') {
      const there = given.users?.();
      await there?.accounts.remove(found.user.id);
      await there?.users?.forget(found.user.id);
    }
    await workspace.opened.changed(DATA_PROJECT_ID, paths, call);
    return {};
  });
  /* The git the program runs, as the Git page of the Settings shows it (IntelliJ's Settings, Version Control, Git): which
     git, its version or what is wrong, and how it is installed from here. */
  const executable = async (
    git: GitExecutable,
  ): Promise<GitExecutable & { installer: string; installHint: string }> => ({
    ...git,
    installer: installerOf(),
    installHint: await installHint(),
  });
  /* before a sign-in, only whether git can be run and how it is installed: not where it is */
  server.on(
    Admin.method.readGit,
    async (_request, call) => {
      const git = await executable(given.git ?? (await gitNow()));
      return accounts.byId(call.connection?.account ?? '') ? git : { ...git, path: '', found: '', version: '' };
    },
    true,
  );
  server.on(Admin.method.testGit, async request => executable(given.git ?? (await lookFor(request.path.trim()))), true);
  server.on(Admin.method.setGitPath, async request => {
    const git = await setGitPath(given.folders.settings, request.path);
    given.says?.(git.problem ? `Git: ${git.problem}\n` : `Git: ${git.found} ${git.version}\n`);
    return executable(git);
  });
  server.on(Admin.method.installGit, async (request, call) => {
    if (!accounts.byId(call.connection?.account ?? '')) {
      await withCode(request.startCode);
    }
    const message = await installGit(process.platform, process.arch, text => given.says?.(`Git: ${text}`));
    /* the git that was installed is looked for where its installer put it */
    const git = await setGitPath(given.folders.settings, (await gitNow()).path);
    given.says?.(`Git: ${message}\n`);
    return { message, git: await executable(git) };
  });
}
