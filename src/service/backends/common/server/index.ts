/* Puts a world together: a seed, the catalogue, and every call of the contract. */
import { create } from '@bufbuild/protobuf';
import { Refused } from '../../../../storage/backend';
import { Admin, AdminState } from '../../../../storage/gen/adp/storage/v1/admin_pb';
import { Catalogue } from '../../../../storage/gen/adp/storage/v1/catalogue_pb';
import { newShortGuid } from '../../../../storage/ids';
import { slug } from '../../../../storage/rules';
import { Identity, Way } from '../../../../storage/gen/adp/storage/v1/identity_pb';
import { Projects, WorkspaceSchema, type Workspace } from '../../../../storage/gen/adp/storage/v1/projects_pb';
import { Severity } from '../../../../storage/gen/adp/storage/v1/status_pb';
import { Workbench } from '../../../../storage/gen/adp/storage/v1/workbench_pb';
import { catalogue, icons } from '../catalogue';
import { serveAdmin } from './admin';
import { serveAgent, settleAgent } from './agent';
import { serveContent } from './content';
import { World } from '../../../common/core';
import { serveCreate, tellProjects } from './create';
import { serveGit } from '../../../../git/simulated/git';
import { serveHistory } from './history';
import { serveLayers } from './layers';
import { serveLevels } from './levels';
import type { Seed } from './seed';
import { serveSolution } from './solution';
import { serveStatus } from './status';
import { wait } from '../wait';

export function makeWorld(seed: Seed, kept: Iterable<[string, Uint8Array]> = []): World {
  /* a seed that is a data folder brings the kinds it is made of */
  const world = new World(seed, seed.admin?.catalogue ?? catalogue(), icons(), kept);
  const { server } = world;

  server.on(Catalogue.method.read, () => world.catalogue);
  server.on(Catalogue.method.readIcons, () => world.icons);

  server.on(Identity.method.read, () => ({
    workspace: seed.workspace,
    user: seed.user,
    signedIn: world.signedIn,
    providers: seed.providers,
    /* a workspace that is hosted has its accounts already, and takes each of the three ways */
    ways: [Way.PASSWORD, Way.SINGLE_SIGN_ON, Way.GIT_PROVIDER],
    accounts: true,
  }));
  server.on(Identity.method.signIn, request => {
    if (seed.password && request.password !== seed.password)
      throw new Refused('denied', 'The email or the password is not right.');
    world.signedIn = true;
    return { user: seed.user };
  });
  /* the workspace is asked for its identity provider, and has none */
  server.on(Identity.method.singleSignOn, async request => {
    await wait(seed.answerMs);
    throw new Refused(
      'not-set-up',
      `Single sign-on is not set up for ${request.workspace}. A workspace administrator can connect an identity provider. Until then, sign in with your email and password.`,
    );
  });
  /* a git provider confirms who you are, and the workspace knows no user with that account */
  server.on(Identity.method.providerSignIn, async request => {
    await wait(seed.answerMs);
    throw new Refused(
      'not-linked',
      `No user of ${request.workspace || 'this workspace'} is linked to this ${request.provider} account. Sign in with your email and password, then link the account in your account settings.`,
    );
  });
  server.on(Identity.method.signOut, () => {
    world.signedIn = false;
    return {};
  });
  /* the accounts of such a workspace are its administrator's to make, and a password is set where they are kept */
  server.on(Identity.method.createAccount, () => {
    throw new Refused('not-here', `Accounts of ${seed.workspace} are made by a workspace administrator.`);
  });
  server.on(Identity.method.resetPassword, () => {
    throw new Refused('not-here', `A password of ${seed.workspace} is set by a workspace administrator.`);
  });
  /* a person's settings stay in the browser here: the page keeps its own copy, and nothing is told */
  server.on(Identity.method.setSettings, () => ({}));
  /* the administration portal of the showcase is set up, and has nothing to set up (spec 101, FR-050) */
  server.on(Admin.method.read, () => ({ state: AdminState.READY, dataFolder: 'data', userPortal: '../' }));
  const noSetUp = (): never => {
    throw new Refused('done', 'This portal is set up already.');
  };
  server.on(Admin.method.setUp, noSetUp);
  server.on(Admin.method.chooseFolder, noSetUp);

  server.on(Projects.method.read, () => world.projects);
  /* a folder is on a computer, and this storage is in a page */
  server.on(Projects.method.add, () => {
    throw new Refused('not-here', 'A folder on a computer is opened with the Plicea workspace program.');
  });
  server.on(Projects.method.clone, () => {
    throw new Refused('not-here', 'A repository is cloned to a computer with the Plicea workspace program.');
  });
  server.on(Projects.method.forget, () => {
    throw new Refused('not-here', 'The projects of this workspace are its own, and stay in the list.');
  });
  /* The workspaces of the example's person are of this page: one is made, renamed and deleted as the program does it
     on a computer, and lasts as long as the page (spec 101, FR-050). */
  const workspaceOf = (id: string): Workspace => {
    const found = world.projects.workspaces.find(one => one.id === id);
    if (!found) throw new Refused('unknown', 'That workspace is not one of yours.');
    return found;
  };
  const workspaceName = (given: string, but?: Workspace): string => {
    const name = given.trim().replace(/\s+/g, ' ');
    if (!name) throw new Refused('incomplete', 'Enter a name for the workspace.');
    if (world.projects.workspaces.some(one => one !== but && one.name.toLowerCase() === name.toLowerCase()))
      throw new Refused('taken', `You have a workspace called "${name}" already.`);
    return name;
  };
  server.on(Projects.method.createWorkspace, (request, call) => {
    const name = workspaceName(request.name);
    const folders = new Set(world.projects.workspaces.map(one => one.folder));
    let folder = '~/' + (slug(name) || 'workspace');
    for (let more = 2; folders.has(folder); more++) folder = `~/${slug(name) || 'workspace'}-${more}`;
    world.projects.workspaces.push(create(WorkspaceSchema, { id: newShortGuid(), name, folder }));
    tellProjects(world, call);
    return world.projects;
  });
  server.on(Projects.method.renameWorkspace, (request, call) => {
    const held = workspaceOf(request.workspaceId);
    held.name = workspaceName(request.name, held);
    tellProjects(world, call);
    return world.projects;
  });
  server.on(Projects.method.deleteWorkspace, (request, call) => {
    const held = workspaceOf(request.workspaceId);
    if (world.projects.workspaces.length === 1)
      throw new Refused('last', `${held.name} is your only workspace, and stays.`);
    const gone = world.projects.projects.filter(project => project.workspaceId === held.id);
    if (gone.length && !request.withRepositories)
      throw new Refused(
        'not-empty',
        `${held.name} holds ${gone.length} ${gone.length === 1 ? 'repository. It is' : 'repositories. They are'} deleted with it.`,
      );
    world.projects.workspaces = world.projects.workspaces.filter(one => one !== held);
    world.drop(gone.map(project => project.id));
    tellProjects(world, call);
    return world.projects;
  });
  world.on(Projects.method.open, (state, request) => {
    const project = world.projects.projects.find(project => project.id === request.projectId)!;
    project.errors = state.kept.status!.problems.filter(problem => problem.severity === Severity.ERROR).length;
    world.projects.lastOpenedId = project.id;
    return { project };
  });

  world.on(Workbench.method.read, state => state.kept.workbench ?? {});
  /* a window's own state: it is kept, and nobody else is told */
  world.on(Workbench.method.write, (state, request) => {
    state.kept.workbench = request.workbench;
    server.quiet.add(state.id);
    return {};
  });

  serveSolution(world);
  serveContent(world);
  serveLevels(world);
  serveLayers(world);
  serveGit(world);
  serveStatus(world);
  serveHistory(world);
  serveAgent(world);
  serveCreate(world);
  /* The administration portal of the showcase (spec 101, FR-050): its world is a data folder, the administrator is
     signed in, and the calls of the portal are answered from the seed. */
  if (seed.admin) {
    world.signedIn = true;
    serveAdmin(world, seed.admin);
  }
  /* what was kept while the agent was still answering */
  for (const id of world.opened()) settleAgent(world, world.project(id));
  return world;
}
