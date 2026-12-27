/* The projects of the workspace, and opening one. */
import {
  Projects,
  ProjectsSnapshotSchema,
  type Project,
  type ProjectsSnapshot,
} from '../gen/adp/storage/v1/projects_pb';
import { REMOTE_LIMIT_MS } from '../backend';
import type { Link } from '../link';
import { Listeners } from '../listeners';
import type { ProjectAnswers } from '../views/wizard';
import type { ProjectInfo, WorkspaceInfo } from '../views';

/** The id of the online version's workspace of the published examples (etalii.adp spec 105, amendment 2). */
export const EXAMPLES_WORKSPACE = 'examples';

const info = (project: Project): ProjectInfo => ({
  id: project.id,
  name: project.name,
  initials: project.initials,
  colour: project.colour,
  path: project.path,
  branch: project.branch,
  about: project.about,
  opened: project.opened,
  asset: project.asset,
  errors: project.errors,
  workspaceId: project.workspaceId,
});

/* The projects and workspaces of who is signed in, and the calls that make, clone, rename and remove them. */
export class ProjectsStore {
  revision = 0;
  list: readonly ProjectInfo[] = [];
  /* the workspaces of who is signed in, in their order; none where the storage has no workspaces */
  workspaces: readonly WorkspaceInfo[] = [];
  /* the workspaces something is made or cloned into: all but the online version's Examples, which holds the published
     examples alone (etalii.adp spec 105, FR-041) */
  get makesIn(): readonly WorkspaceInfo[] {
    return this.workspaces.filter(workspace => workspace.id !== EXAMPLES_WORKSPACE);
  }
  lastOpenedId = '';
  /* the project the storage was started on, which the sign-in page leads to; empty where it was started on none */
  startedId = '';
  /* true where the storage opens folders of the computer it runs on */
  folders = false;
  private readonly listeners = new Listeners();
  /* reads the list again */
  readonly load: () => Promise<void>;

  private readonly link: Link;

  constructor(link: Link) {
    this.link = link;

    /* a project that was made in another window, or by somebody else, is listed here as well */
    this.load = link.snapshots(
      'Projects',
      '',
      ProjectsSnapshotSchema,
      () => link.call(Projects.method.read, {}),
      (snapshot, told) => {
        this.take(snapshot);
        if (told) {
          this.listeners.tell();
        }
      },
      true,
    );
  }
  /* tells when the list changed from elsewhere; what a page does itself it knows already */
  onChange(listener: () => void): () => void {
    return this.listeners.add(listener);
  }

  /* Makes a project of the answers of the New Project wizard, or is refused with the reason. The project is the first
     of the list, and the one a page opens next. */
  async create(answers: ProjectAnswers): Promise<ProjectInfo> {
    const made = (
      await this.link.call(Projects.method.create, {
        name: answers.name,
        path: answers.path ?? '',
        branch: answers.branch ?? '',
        sizeId: answers.sizeId,
        optionIds: [...answers.optionIds],
        recipeIds: [...answers.recipeIds],
        exampleId: answers.exampleId ?? '',
        workspaceId: answers.workspaceId ?? '',
        remote: answers.remote ?? '',
        empty: !!answers.empty,
      })
    ).project;
    if (!made) {
      throw new Error('The storage made no project.');
    }
    if (!this.list.some(project => project.id === made.id)) {
      this.list = [info(made), ...this.list];
    }
    this.lastOpenedId = made.id;
    return info(made);
  }
  /* The repository a new project of that name and path would be made in, and its remotes (spec 106, FR-003): no
     folder where it would be a repository of its own, and nothing where the storage cannot say. */
  async repositoryAt(
    name: string,
    path = '',
    workspaceId = '',
  ): Promise<{ folder: string; remotes: Array<{ name: string; address: string }> }> {
    try {
      const at = await this.link.call(Projects.method.readRepositoryAt, { name, path, workspaceId });
      return { folder: at.folder, remotes: at.remotes.map(({ name, address }) => ({ name, address })) };
    } catch {
      return { folder: '', remotes: [] };
    }
  }
  private take(snapshot: ProjectsSnapshot): void {
    this.revision = snapshot.revision;
    this.list = snapshot.projects.map(info);
    this.workspaces = snapshot.workspaces.map(({ id, name, folder, repositories }) => ({
      id,
      name,
      folder,
      repositories,
    }));
    this.lastOpenedId = snapshot.lastOpenedId;
    this.startedId = snapshot.startedId;
    this.folders = snapshot.folders;
  }
  /* Enters a folder of the computer in the person's list, as a project, or is refused with the reason: root is the
     project's root folder in it, where that is not the folder itself. */
  async add(folder: string, root = ''): Promise<ProjectInfo> {
    const added = (await this.link.call(Projects.method.add, { folder, root })).project;
    if (!added) {
      throw new Error('The storage entered no project.');
    }
    await this.load();
    return info(added);
  }
  /* Clones a repository into a folder of the computer and enters the project in it in the person's list, or is
     refused with the reason, which is git's own where git refused. A folder that is not named is one of the
     repository's name, ref is the branch or the tag to check out where it is not the one the repository has checked
     out itself, and root the project's root folder where that is not the repository's own. It takes as long as git
     does. The list is told with the project in it before this is answered. Where no folder is named it is cloned into
     the workspace that is named, or the person's first. */
  async clone(address: string, folder = '', ref = '', root = '', workspaceId = ''): Promise<ProjectInfo> {
    const cloned = (
      await this.link.call(
        Projects.method.clone,
        { address, folder, ref, root, workspaceId },
        undefined,
        false,
        REMOTE_LIMIT_MS,
      )
    ).project;
    if (!cloned) {
      throw new Error('The storage cloned no repository.');
    }
    return info(cloned);
  }
  /* makes a workspace of who is signed in, or is refused with the reason: a name that one of them has already */
  async createWorkspace(name: string): Promise<void> {
    this.take(await this.link.call(Projects.method.createWorkspace, { name }));
  }
  /* gives a workspace another name; its folder keeps the name it has */
  async renameWorkspace(id: string, name: string): Promise<void> {
    this.take(await this.link.call(Projects.method.renameWorkspace, { workspaceId: id, name }));
  }
  /* Deletes a workspace with its folder, or is refused with the reason: the last one stays, and one that holds
     repositories goes only where withRepositories says so, and they with it. */
  async deleteWorkspace(id: string, withRepositories = false, confirmName = ''): Promise<void> {
    this.take(
      await this.link.call(Projects.method.deleteWorkspace, { workspaceId: id, withRepositories, confirmName }),
    );
  }
  /* what deleting a workspace loses for good, per project of it: lost is empty where all is on a remote (etalii.adp
     spec 105, FR-044) */
  async workspaceLoss(id: string): Promise<Array<{ name: string; lost: string }>> {
    return (await this.link.call(Projects.method.readWorkspaceLoss, { workspaceId: id })).projects.map(one => ({
      name: one.name,
      lost: one.lost,
    }));
  }
  /* takes a project off the person's list; its files stay as they are */
  async forget(id: string): Promise<void> {
    this.take(await this.link.call(Projects.method.forget, { projectId: id }));
  }
  /* opens a project, or is refused with the reason it cannot be opened here */
  async open(id: string): Promise<ProjectInfo> {
    const opened = (await this.link.call(Projects.method.open, { projectId: id })).project;
    if (!opened) {
      throw new Error('The storage opened no project.');
    }
    this.lastOpenedId = id;
    return info(opened);
  }
}
