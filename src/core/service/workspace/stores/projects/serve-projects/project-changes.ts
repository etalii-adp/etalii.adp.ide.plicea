/* Renaming, moving, forgetting and removing a project. */
import { Projects } from '../../../../../storage/gen/adp/storage/v1/projects_pb';
import { type Workspace, accountOf } from '../../shared';
import { CLONE, fromHome, lossOf, rootAsked } from '../../projects';
import { isAbsolute, join } from 'node:path';
import { homedir } from 'node:os';
import { cloneFolderName, slug } from '../../../../../storage/rules/names-and-paths';
import { localPathOf, repositoryOf } from '../../../files/where';
import { clone, remoteAddresses } from '../../../../../git/program/repository';
import { Refused } from '../../../../../storage/backend';
import { GitRefused } from '../../../../../git/program/run';
import { readRoot } from '../../../../../git/program/status/watched-root';
import type { ProjectPlacesParts } from './project-places';
import type { ServeProjectMakingParts } from './project-made';

/** Renaming, moving, forgetting and removing a project. */
export function serveProjectChanges(
  workspace: Workspace,
  {
    server,
    placeOf,
    confined,
    holding,
    NO_WORKSPACES,
    listOf,
    workspaceIdOf,
    tell,
    snapshot,
    keep,
  }: ProjectPlacesParts,
  { chosen, folderFor, enter, workspaceName }: ServeProjectMakingParts,
): void {
  /* The repository a new project would be made in, and where that goes (spec 106, FR-003): the wizard says so in its
     step "Repository" and asks nothing where it has a remote. A folder that would be a repository of its own, or that
     the person may not make a project in, is none: the create says why. */
  server.on(Projects.method.readRepositoryAt, async (request, call) => {
    const account = accountOf(workspace, call);
    const asked = request.path.trim();
    const place = await placeOf(account);
    const into = place ? chosen(place, request.workspaceId) : undefined;
    const name = request.name.trim();
    if (!asked && !name) {
      return {};
    }
    const folder = asked ? fromHome(asked) : join(into?.path ?? join(homedir(), 'git'), slug(name));
    if (!isAbsolute(folder)) {
      return {};
    }
    if (
      await confined(account, folder, '').then(
        () => false,
        () => true,
      )
    ) {
      return {};
    }
    const repository = holding(place, folder) ? null : await repositoryOf(folder);
    if (!repository) {
      return {};
    }
    const remotes = await remoteAddresses(repository).catch(() => []);
    return { folder: repository, remotes };
  });
  /* A project from an address (FR-006): the repository is cloned into the folder the person names, or one of the
     repository's name, with the branch or the tag that was asked checked out, and the project in its root folder is
     entered. What is the person's own is with git's credential helper and the SSH agent, as in a terminal (FR-037).
     The root folder is checked before anything is cloned, the address and the name of the branch or the tag by the
     table before git is started, and where git refuses it leaves no folder itself.
     A clone whose root folder holds no project stays where it is, which is said: "Open" enters a project of it. */
  server.on(Projects.method.clone, async (request, call) => {
    const account = accountOf(workspace, call);
    const from = fromHome(request.address.trim());
    if (!from) {
      throw new Refused('incomplete', 'Enter the address of the repository.');
    }
    const at = request.ref.trim();
    rootAsked(request.root, 'the repository');
    const place = await placeOf(account);
    const into = place ? chosen(place, request.workspaceId) : undefined;
    const folder = await folderFor(request.folder, cloneFolderName(from), CLONE, into?.path);
    await confined(account, folder, 'A repository is cloned into one of them.');
    /* a repository of this computer is cloned from one of the person's own workspaces alone */
    const local = await localPathOf(from, homedir());
    if (local) {
      await confined(account, local, 'A repository on this computer is cloned from one of them.');
    }
    try {
      await clone(homedir(), from, folder, at);
    } catch (error) {
      if (error instanceof GitRefused) {
        throw new Refused(error.missing ? 'unavailable' : 'git', error.words);
      }
      throw error;
    }
    try {
      return await enter(account, folder, request.root, call);
    } catch (error) {
      if (error instanceof Refused && error.code === 'no-project') {
        throw new Refused(
          'no-project',
          `The repository is cloned into ${folder}, and ${error.message} "Open" enters a project of that folder by its root folder.`,
        );
      }
      throw error;
    }
  });
  /* what deleting a workspace loses for good, per project of it (spec 105, FR-044, research R17) */
  server.on(Projects.method.readWorkspaceLoss, async (request, call) => {
    const account = accountOf(workspace, call);
    const place = await placeOf(account);
    if (!place) {
      throw NO_WORKSPACES();
    }
    const held = chosen(place, request.workspaceId || '-');
    const kept = await listOf(account);
    const projects = [];
    for (const project of kept.projects.filter(one => workspaceIdOf(one, place) === held.id)) {
      projects.push({ name: project.name, lost: lossOf(await readRoot(project.repository, project.root)) });
    }
    return { projects };
  });
  /* ---- making, renaming and deleting a workspace ---- */
  server.on(Projects.method.createWorkspace, async (request, call) => {
    const account = accountOf(workspace, call);
    const place = await placeOf(account);
    if (!place) {
      throw NO_WORKSPACES();
    }
    await place.data.addWorkspace(place.user, workspaceName(place, request.name));
    await tell(account, call);
    return snapshot(account);
  });
  server.on(Projects.method.renameWorkspace, async (request, call) => {
    const account = accountOf(workspace, call);
    const place = await placeOf(account);
    if (!place) {
      throw NO_WORKSPACES();
    }
    const held = chosen(place, request.workspaceId || '-');
    await place.data.renameWorkspace(place.user, held, workspaceName(place, request.name, held));
    await tell(account, call);
    return snapshot(account);
  });
  server.on(Projects.method.deleteWorkspace, async (request, call) => {
    const account = accountOf(workspace, call);
    const place = await placeOf(account);
    if (!place) {
      throw NO_WORKSPACES();
    }
    const held = chosen(place, request.workspaceId || '-');
    /* in the online version a delete is lost for good: the name is typed to confirm it, and checked here (FR-044) */
    if (workspace.inBrowser && request.confirmName !== held.name) {
      throw new Refused('confirm', `Type ${held.name} to delete it.`);
    }
    if (place.workspaces.length === 1) {
      throw new Refused('last', `${held.name} is your only workspace, and stays.`);
    }
    const holds = await place.data.repositoryCount(place.user, held);
    if (holds && !request.withRepositories) {
      throw new Refused(
        'not-empty',
        `${held.name} holds ${holds} ${holds === 1 ? 'repository. It is' : 'repositories. They are'} deleted with it.`,
      );
    }
    /* its projects leave the list before their folders go */
    const kept = await listOf(account);
    const gone = kept.projects.filter(project => workspaceIdOf(project, place) === held.id);
    if (gone.length) {
      kept.projects = kept.projects.filter(project => !gone.includes(project));
      if (gone.some(project => project.id === kept.lastOpenedId)) {
        kept.lastOpenedId = kept.projects[0]?.id ?? '';
      }
      await keep(account, kept);
    }
    await place.data.deleteWorkspace(place.user, held);
    await tell(account, call);
    return snapshot(account);
  });
}
