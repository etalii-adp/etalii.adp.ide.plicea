/* Puts a world together: a seed, the catalogue, and every call of the contract. */
import { Refused } from '../../../backend';
import { Admin, AdminState } from '../../../gen/adp/storage/v1/admin_pb';
import { Catalogue } from '../../../gen/adp/storage/v1/catalogue_pb';
import { Identity, Way } from '../../../gen/adp/storage/v1/identity_pb';
import { Projects } from '../../../gen/adp/storage/v1/projects_pb';
import { Severity } from '../../../gen/adp/storage/v1/status_pb';
import { Workbench } from '../../../gen/adp/storage/v1/workbench_pb';
import { catalogue, icons } from '../catalogue';
import { serveAgent, settleAgent } from './agent';
import { serveContent } from './content';
import { World } from './core';
import { serveCreate } from './create';
import { serveGit } from './git';
import { serveHistory } from './history';
import { serveLevels } from './levels';
import type { Seed } from './seed';
import { serveSolution } from './solution';
import { serveStatus } from './status';
import { wait } from '../wait';

export function makeWorld(seed: Seed, kept: Iterable<[string, Uint8Array]> = []): World {
  const world = new World(seed, catalogue(), icons(), kept);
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
    throw new Refused('not-here', 'A folder on a computer is opened with the ADP workspace program.');
  });
  server.on(Projects.method.clone, () => {
    throw new Refused('not-here', 'A repository is cloned to a computer with the ADP workspace program.');
  });
  server.on(Projects.method.forget, () => {
    throw new Refused('not-here', 'The projects of this workspace are its own, and stay in the list.');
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
  serveGit(world);
  serveStatus(world);
  serveHistory(world);
  serveAgent(world);
  serveCreate(world);
  /* what was kept while the agent was still answering */
  for (const id of world.opened()) settleAgent(world, world.project(id));
  return world;
}
