/* The online version's program in its worker (etalii.adp spec 105, T019, research R2): the clone is made at the published
   version through the relay, the program's own service runs on it with git in the browser, and a page reaches it over
   ports. People make accounts and sign in over them, kept in the browser (amendment 1). Atlas opens, its log is the
   repository's real history, a commit is kept in the clone, a second page hears it, and GitHub out of reach is said
   with its reason, while a browser that keeps a clone works from it. Node's file system stands in for the browser's here, as browser-git does. */
// tag: real git
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import git from 'isomorphic-git';
import http from 'isomorphic-git/http/node';
import { AUTHOR_EMAIL, AUTHOR_NAME, BRANCH } from '../../src/core/client/worker/published';
import { browserGit } from '../../src/core/git/browser';
import { online } from '../../src/core/client/worker/online-class';
import type { CloneState, Online } from '../../src/core/client/worker/online';
import { portSocket, type PortSocket } from '../../src/core/service/backends/worker/port-socket';
import { Wire } from '../../src/core/service/backends/wire/client';
import { Admin, AdminState } from '../../src/core/storage/gen/adp/storage/v1/admin_pb';
import { Git } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { Identity } from '../../src/core/storage/gen/adp/storage/v1/identity_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { Workbench } from '../../src/core/storage/gen/adp/storage/v1/workbench_pb';
import { FIRST_WINDOW } from '../../src/core/service/example/gen/window';
import { useGit } from '../../src/core/git/port';
import { checked } from '../../src/core/git/program/answers';
import { gitIn } from './on-disk';
import { ORIGIN, relayed, type Relayed } from './relayed';
import { hierarchy, wait } from './support';

const ADDRESS = 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
const PATIENT = { limitMs: 60_000, retryMs: [5, 5, 5], pingMs: 0 };
let source: string;
let into: string;
let served: Relayed;
let published: string;
let shown: Online;

/* a page of the online version: its control port, and a wire that asks the worker for a connection over it */
function pageOf(of: Online, portal: 'user' | 'admin' = 'user') {
  const { port1: control, port2 } = new MessageChannel();
  const states: CloneState[] = [];
  control.onmessage = event => states.push(event.data as CloneState);
  control.start();
  of.serve(port2);
  let socket: PortSocket | undefined;
  /* the sign-in of the page, as the page keeps it; the administration portal is signed in by the worker */
  let token = '';
  const wire = new Wire(
    'clone',
    () => {
      const { port1, port2: theirs } = new MessageChannel();
      control.postMessage({ connect: theirs, portal }, [theirs]);
      return (socket = portSocket(port1));
    },
    { ...PATIENT, session: () => (portal === 'admin' ? (socket?.session ?? '') : token) },
  );
  const signed = (answer: { session: string }) => {
    token = answer.session;
    return answer;
  };
  return {
    wire,
    states,
    control,
    close: () => {
      wire.close();
      control.close();
    },
    /* makes an account and is signed in with it, as the sign-in page does: no start code */
    create: async (name: string, email: string, password = 'a password of theirs') =>
      signed(await wire.call(Identity.method.createAccount, { name, email, password, keep: true })),
    signIn: async (email: string, password = 'a password of theirs') =>
      signed(await wire.call(Identity.method.signIn, { email, password, keep: true })),
    signOut: async () => {
      await wire.call(Identity.method.signOut, {});
      token = '';
    },
  };
}

before(async () => {
  source = await mkdtemp(join(tmpdir(), 'clone-online-source-'));
  into = await mkdtemp(join(tmpdir(), 'clone-online-'));
  await cp('examples', join(source, 'examples'), { recursive: true });
  const run = gitIn(source);
  run('init', '--quiet', '--initial-branch=develop');
  run('add', '.');
  run('-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'The examples as published');
  published = run('rev-parse', 'HEAD').trim();
  served = await relayed(source);
  const headers = { Origin: ORIGIN };
  const browser = browserGit({ fs, http, address: ADDRESS, through: served.url, headers });
  useGit(checked(browser));
  shown = online({
    fs,
    http,
    address: ADDRESS,
    through: served.url,
    only: 'examples',
    headers,
    dir: join(into, 'plicea'),
    settings: join(into, 'settings'),
    opens: 'examples/atlas-platform',
    examples: [
      'examples/smart-charging-strategy',
      'examples/field-service-app',
      'examples/the-ai-wave',
      'examples/ai-act-check',
      'examples/one-ocean',
      'examples/future-generations',
      'examples/litter-in-deventer',
      'examples/shared-wheels',
      'examples/still-stuck',
      'examples/everyone-is-right',
      'examples/one-substation',
      'examples/the-red-curtain',
      'examples/do-not-touch',
      'examples/just-one-wall',
      'examples/busy-doing-nothing',
      'examples/the-missing-tool',
      'examples/look-again',
      'examples/repair-cafe',
      'examples/turn-it-down',
      'examples/where-was-it',
      'examples/not-the-phone',
      'examples/four-years-left',
      'examples/who-lights-the-fuse',
      'examples/partner-or-parasite',
      'examples/best-year-ever',
      'examples/laugh-then-think',
      'examples/one-small-box',
      'examples/walls-that-talk',
      'examples/why-so-late',
      'examples/which-new-year',
      'examples/can-we-still-code',
      'examples/why-still-meat',
      'examples/who-is-mia',
      'examples/i-earned-this-face',
    ],
    commit: published,
    userPortal: '../',
  });
});
after(async () => {
  await shown.close();
  await served.close();
  await rm(source, { recursive: true, force: true });
  await rm(into, { recursive: true, force: true });
});

test('Atlas opens from the clone with the repository’s history, and a visitor’s commit is kept and told to every page', async () => {
  const one = pageOf(shown);
  await one.create('Ada', 'ada@example.org');
  const projects = await one.wire.call(Projects.method.read, {});
  const atlas = projects.projects.find(project => project.id === projects.lastOpenedId);
  assert.ok(atlas, 'a project opens');
  assert.match(atlas.name, /Atlas/);
  assert.equal(one.states.at(-1)?.state, 'ready');
  await one.wire.call(Projects.method.open, { projectId: atlas.id });
  const solution = await hierarchy(one.wire, atlas.id);
  assert.ok(solution.items.length > 10);
  /* the first window is the one the online version in the page opens with: its tabs and the levels that are open */
  const window = await one.wire.call(Workbench.method.read, { projectId: atlas.id });
  const named = new Map(solution.items.map(item => [item.id, item.name]));
  assert.deepEqual(
    window.tabIds.map(id => named.get(id)),
    FIRST_WINDOW.tabs,
  );
  assert.equal(window.expandedIds.length, FIRST_WINDOW.expanded.length);
  /* opening it changes nothing in the clone, as git itself sees it */
  assert.equal(gitIn(join(into, 'plicea'))('status', '--porcelain'), '');
  const before = await one.wire.call(Git.method.read, { projectId: atlas.id });
  assert.deepEqual(before.items, [], 'nothing shows as changed');
  const log = await one.wire.call(Git.method.log, { projectId: atlas.id });
  assert.deepEqual(
    log.commits.map(commit => commit.message),
    ['The examples as published'],
  );
  const state = await one.wire.call(Git.method.read, { projectId: atlas.id });
  assert.equal(state.roots[0]?.branch, BRANCH);

  /* the visitor renames an item and commits it; a second page of the same browser hears it */
  const two = pageOf(shown);
  await two.signIn('ada@example.org');
  await two.wire.call(Projects.method.open, { projectId: atlas.id });
  const item = present(
    solution.items.find(found => !found.container && found.parentId),
    'the one asked of solution.items',
  );
  await one.wire.call(Solution.method.rename, { projectId: atlas.id, itemId: item.id, name: `${item.name} renamed` });
  /* the name is its level's .adp's: that is what is committed */
  const level = { itemId: item.parentId, path: '.adp' };
  const changed = await one.wire.call(Git.method.read, { projectId: atlas.id });
  assert.ok(changed.items.length > 0, 'the rename is a change git sees');
  await one.wire.call(Git.method.commit, {
    projectId: atlas.id,
    message: 'Rename the pipelines',
    files: [level],
  });
  const after = await two.wire.call(Git.method.log, { projectId: atlas.id });
  assert.equal(nth(after.commits, 0).message, 'Rename the pipelines');
  assert.equal(nth(after.commits, 0).author, 'Visitor of the online version');
  const head = await git.resolveRef({ fs, dir: join(into, 'plicea'), ref: BRANCH });
  assert.ok(head.startsWith(nth(after.commits, 0).hash));
  /* with an author on the Settings dialog's page "Git", the next commit is by that author (FR-012) */
  await one.wire.call(Identity.method.setSettings, {
    settings: {
      values: { [AUTHOR_NAME]: JSON.stringify('Ada Visitor'), [AUTHOR_EMAIL]: JSON.stringify('ada@example.org') },
    },
  });
  await one.wire.call(Solution.method.rename, { projectId: atlas.id, itemId: item.id, name: `${item.name} again` });
  await one.wire.call(Git.method.commit, {
    projectId: atlas.id,
    message: 'Rename it again',
    files: [level],
  });
  const authored = await one.wire.call(Git.method.log, { projectId: atlas.id });
  assert.equal(nth(authored.commits, 0).author, 'Ada Visitor');
  /* nothing was sent to the repository */
  assert.ok(!served.standIn.requests.some(request => request.path.includes('receive-pack')));
  one.close();
  two.close();
  await wait(10);
});

test('the administration portal runs on the example data folder of the clone, signed in, in a repository of its own', async () => {
  const page = pageOf(shown, 'admin');
  const read = await page.wire.call(Admin.method.read, {});
  assert.equal(read.state, AdminState.READY);
  assert.equal(read.userPortal, '../');
  const { users } = await page.wire.call(Admin.method.readUsers, {});
  const folders = fs.readdirSync('examples/administration/users', { withFileTypes: true });
  /* every user is named by its folder, as its name is written in small letters with hyphens */
  assert.deepEqual(
    users.map(user => user.name.toLowerCase().replace(/ /g, '-')).sort(),
    folders
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
      .sort(),
  );
  /* the data folder is a repository of its own, its files committed once, and nothing of it is in the clone's */
  const data = join(into, 'settings', 'admin-data');
  const log = await git.log({ fs, dir: data });
  assert.equal(log.length, 1);
  assert.equal(await git.currentBranch({ fs, dir: data }), 'main');
  assert.match(nth(log, 0).commit.message, new RegExp(`examples/administration of ${published}`));
  const status = await git.statusMatrix({ fs, dir: data });
  assert.ok(
    status.every(([, head, work, stage]) => head === 1 && work === 1 && stage === 1),
    'all committed',
  );
  /* a second visit is the same administrator, and finds the data folder as it was */
  page.close();
  const again = pageOf(shown, 'admin');
  assert.equal((await again.wire.call(Admin.method.readUsers, {})).users.length, users.length);
  again.close();
  await wait(10);
});

test('two accounts of one browser each sign in and out, see Atlas, and have projects of their own; no password is reset (amendment 1)', async () => {
  const one = pageOf(shown);
  const two = pageOf(shown);
  await one.create('Cas', 'cas@example.org');
  await two.create('Dee', 'dee@example.org');
  /* an email address is one account's */
  await assert.rejects(two.create('Dee again', 'dee@example.org'));
  const made = await one.wire.call(Projects.method.create, {
    name: 'Cas Notes',
    sizeId: 'web',
    path: join(into, 'cas-notes'),
  });
  const listOf = async (page: ReturnType<typeof pageOf>) =>
    (await page.wire.call(Projects.method.read, {})).projects.map(project => project.name);
  assert.ok((await listOf(one)).includes('Cas Notes'));
  assert.ok(!(await listOf(two)).includes('Cas Notes'), 'a project of one account is not in another’s list');
  for (const page of [one, two]) {
    assert.ok(
      (await listOf(page)).some(name => name.includes('Atlas')),
      'Atlas is in both lists',
    );
  }
  /* signed out, nothing of the account is answered; signed in again, it is as it was */
  await one.signOut();
  await assert.rejects(one.wire.call(Projects.method.read, {}));
  await assert.rejects(one.signIn('cas@example.org', 'not their password'));
  await one.signIn('cas@example.org');
  assert.ok((await listOf(one)).includes('Cas Notes'));
  assert.ok(made.project);
  /* a password cannot be reset: no mail reaches anybody from a browser (FR-037) */
  await assert.rejects(
    two.wire.call(Identity.method.resetPassword, { email: 'dee@example.org', password: 'another', startCode: '' }),
    /kept in this browser only/,
  );
  const read = await two.wire.call(Identity.method.read, {});
  assert.equal(read.inBrowser, true);
  one.close();
  two.close();
  await wait(10);
});

test('the first account made where the former visitor worked takes the visitor’s projects over (FR-038)', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'clone-online-visitor-'));
  const of = online({ ...settingsOf(shown), settings: join(folder, 'settings'), commit: published });
  /* the visitor as the online version made it before amendment 1: its account, a project of its own, and visitor.json */
  const before = pageOf(of);
  const { session } = await before.create('Visitor of the online version', 'visitor@showcase.plicea.net');
  await before.wire.call(Projects.method.create, {
    name: 'Visitor Notes',
    sizeId: 'web',
    path: join(folder, 'visitor-notes'),
  });
  fs.writeFileSync(join(folder, 'settings', 'visitor.json'), JSON.stringify({ session }) + '\n');
  before.close();
  const page = pageOf(of);
  await page.create('Eve', 'eve@example.org');
  assert.equal((await page.wire.call(Identity.method.read, {})).user?.name, 'Eve');
  const listed = await page.wire.call(Projects.method.read, {});
  const names = listed.projects.map(project => project.name);
  assert.ok(names.includes('Visitor Notes'), 'the visitor’s project is the first account’s');
  /* a project made before amendment 2 is in Default (FR-047) */
  const defaultId = listed.workspaces.find(workspace => workspace.name === 'Default')?.id;
  assert.ok(defaultId);
  assert.equal(listed.projects.find(project => project.name === 'Visitor Notes')?.workspaceId, defaultId);
  assert.ok(!fs.existsSync(join(folder, 'settings', 'visitor.json')));
  /* the visitor's email address signs in no more; the account it became signs in again, as one user */
  await assert.rejects(page.signIn('visitor@showcase.plicea.net'));
  await page.wire.call(Identity.method.signOut, {});
  await page.signIn('eve@example.org');
  assert.equal((await page.wire.call(Identity.method.read, {})).user?.name, 'Eve');
  /* an email address in use is refused, for a new account as for the one that takes the visitor's work over */
  const again = pageOf(of);
  await assert.rejects(again.create('Eve again', 'eve@example.org'), /eve@example.org/);
  again.close();
  /* a second account is a new one */
  const other = pageOf(of);
  await other.create('Fay', 'fay@example.org');
  const theirs = (await other.wire.call(Projects.method.read, {})).projects.map(project => project.name);
  assert.ok(!theirs.includes('Visitor Notes'));
  page.close();
  other.close();
  await of.close();
  await rm(folder, { recursive: true, force: true });
});

test('every account has Examples and Default, and adds, renames and deletes workspaces of its own; a delete names what is lost and needs the name typed (amendment 2)', async () => {
  const one = pageOf(shown);
  const two = pageOf(shown);
  await one.create('Hal', 'hal@example.org');
  await two.create('Ivy', 'ivy@example.org');
  const read = (page: ReturnType<typeof pageOf>) => page.wire.call(Projects.method.read, {});
  const first = await read(one);
  assert.deepEqual(
    first.workspaces.map(workspace => workspace.name),
    ['Examples', 'Default'],
  );
  const inExamples = first.projects.filter(project => project.workspaceId === 'examples').map(project => project.name);
  assert.ok(
    inExamples.some(name => name.includes('Atlas')),
    'Atlas is in Examples: ' + inExamples.join(', '),
  );
  assert.ok(inExamples.includes('Smart Charging Strategy'), 'Smart Charging Strategy is in Examples');
  /* Examples is never renamed, deleted or made in */
  await assert.rejects(
    one.wire.call(Projects.method.renameWorkspace, { workspaceId: 'examples', name: 'Mine' }),
    /published version/,
  );
  await assert.rejects(
    one.wire.call(Projects.method.deleteWorkspace, { workspaceId: 'examples', confirmName: 'Examples' }),
    /published version/,
  );
  /* a workspace of one's own: added, renamed, a project made in it */
  let mine = await one.wire.call(Projects.method.createWorkspace, { name: 'Research' });
  const research = present(
    mine.workspaces.find(workspace => workspace.name === 'Research'),
    'the one asked of mine.workspaces',
  );
  await assert.rejects(one.wire.call(Projects.method.createWorkspace, { name: 'research' }), /already/);
  mine = await one.wire.call(Projects.method.renameWorkspace, { workspaceId: research.id, name: 'Lab' });
  assert.ok(mine.workspaces.some(workspace => workspace.name === 'Lab'));
  const made = await one.wire.call(Projects.method.create, {
    name: 'Lab Notes',
    sizeId: 'web',
    workspaceId: research.id,
  });
  assert.equal(made.project?.workspaceId, research.id);
  assert.ok(!(await read(two)).workspaces.some(workspace => workspace.name === 'Lab'), 'another account sees no Lab');
  /* what a delete loses for good: a project with no remote */
  const loss = await one.wire.call(Projects.method.readWorkspaceLoss, { workspaceId: research.id });
  assert.equal(loss.projects.length, 1);
  assert.match(nth(loss.projects, 0).lost, /no remote/);
  await assert.rejects(
    one.wire.call(Projects.method.deleteWorkspace, {
      workspaceId: research.id,
      withRepositories: true,
      confirmName: 'lab',
    }),
    /Type Lab/,
  );
  const after = await one.wire.call(Projects.method.deleteWorkspace, {
    workspaceId: research.id,
    withRepositories: true,
    confirmName: 'Lab',
  });
  assert.deepEqual(
    after.workspaces.map(workspace => workspace.name),
    ['Examples', 'Default'],
  );
  assert.ok(!after.projects.some(project => project.name === 'Lab Notes'));
  /* Default stays while it is the only one of one's own */
  const defaultId = present(
    after.workspaces.find(workspace => workspace.name === 'Default'),
    'the one asked of after.workspaces',
  ).id;
  await assert.rejects(
    one.wire.call(Projects.method.deleteWorkspace, {
      workspaceId: defaultId,
      withRepositories: true,
      confirmName: 'Default',
    }),
    /only workspace/,
  );
  one.close();
  two.close();
  await wait(10);
});

test('the worker reads the author of commits by the keys of the Settings dialog', () => {
  /* the page's module draws, and is read as text here */
  const page = fs.readFileSync('src/core/client/portal/ide/dialogs/layered.ts', 'utf8');
  assert.ok(page.includes(`export const AUTHOR_NAME = '${AUTHOR_NAME}';`));
  assert.ok(page.includes(`export const AUTHOR_EMAIL = '${AUTHOR_EMAIL}';`));
});

test('a later visit opens the project that was open last, not the one the worker starts on', async () => {
  const first = online({ ...settingsOf(shown), commit: published });
  const page = pageOf(first);
  await page.create('Eve', 'eve@example.org');
  const listed = await page.wire.call(Projects.method.read, {});
  assert.match(listed.projects.find(project => project.id === listed.lastOpenedId)?.name ?? '', /Atlas/);
  const other = (
    await page.wire.call(Projects.method.create, { name: 'Eve Notes', sizeId: 'web', path: join(into, 'eve-notes') })
  ).project;
  assert.ok(other, 'there is another project to open');
  await page.wire.call(Projects.method.open, { projectId: other.id });
  page.close();
  await first.close();

  /* the next visit is another worker: signing in again, the project opened last is the one to open */
  const again = online({ ...settingsOf(shown), commit: published });
  const later = pageOf(again);
  await later.signIn('eve@example.org');
  const read = await later.wire.call(Projects.method.read, {});
  assert.equal(read.lastOpenedId, other.id, 'the project that was open last opens again');
  assert.ok(
    read.projects.some(project => project.name.includes('Atlas')),
    'Atlas stays in the list',
  );
  later.close();
  await again.close();
  await wait(10);
});

test('a later visit asks nothing of GitHub; GitHub out of reach is said, and a kept clone is worked from', async () => {
  const asked = served.standIn.requests.length;
  const again = online({ ...settingsOf(shown), commit: published });
  const page = pageOf(again);
  await page.signIn('ada@example.org');
  await page.wire.call(Projects.method.read, {});
  assert.equal(served.standIn.requests.length, asked, 'the clone is current: nothing is fetched');
  page.close();
  (await again.ready())?.opened.close();

  /* a newer version, and GitHub not reachable: the kept clone is worked from, and the page is told why */
  served.standIn.block(true);
  const blocked = online({ ...settingsOf(shown), commit: 'f'.repeat(40) });
  const kept = pageOf(blocked);
  await kept.signIn('ada@example.org');
  await kept.wire.call(Projects.method.read, {});
  const said = kept.states.at(-1);
  assert.equal(said?.state, 'kept');
  assert.match((said as { reason: string }).reason, /GitHub cannot be reached/);
  kept.close();
  (await blocked.ready())?.opened.close();

  /* a browser that keeps nothing cannot show a project: it says why, and tries again when asked */
  const empty = await mkdtemp(join(tmpdir(), 'clone-online-empty-'));
  const none = online({
    ...settingsOf(shown),
    dir: join(empty, 'plicea'),
    settings: join(empty, 'settings'),
    commit: published,
  });
  const nothing = pageOf(none);
  /* an account is made without the repository: signing in fetches nothing of it (research R13) */
  const before = served.standIn.requests.length;
  await nothing.create('Bea', 'bea@example.org');
  assert.equal(served.standIn.requests.length, before, 'nothing was asked of the repository');
  const failed = await nothing.wire.call(Projects.method.read, {}).catch((error: unknown) => error);
  assert.ok(failed instanceof Error);
  assert.equal(nothing.states.at(-1)?.state, 'failed');
  served.standIn.block(false);
  nothing.control.postMessage({ again: true });
  for (let n = 0; n < 1200 && nothing.states.at(-1)?.state !== 'ready'; n++) {
    await wait(25);
  }
  assert.equal(nothing.states.at(-1)?.state, 'ready');
  nothing.close();
  (await none.ready())?.opened.close();
  await rm(empty, { recursive: true, force: true });
});

test('a clone that failed is asked for again behind the notice, and the page is told once it is there', async () => {
  const empty = await mkdtemp(join(tmpdir(), 'clone-online-behind-'));
  const made = (name: string, behind: readonly number[]) =>
    online({
      ...settingsOf(shown),
      dir: join(empty, name, 'plicea'),
      settings: join(empty, name, 'settings'),
      commit: published,
      waits: [],
      behind,
    });
  const until = async (is: () => boolean) => {
    for (let n = 0; n < 1200 && !is(); n++) {
      await wait(25);
    }
    assert.ok(is());
  };
  const failures = (page: ReturnType<typeof pageOf>) => page.states.filter(state => state.state === 'failed');

  /* GitHub answers again while the worker still asks: nobody has to press Try Again */
  served.standIn.block(true);
  const one = made('one', [50, 200, 200, 200, 200]);
  const page = pageOf(one);
  await page.create('Eve', 'eve@example.org');
  await assert.rejects(page.wire.call(Projects.method.read, {}));
  await until(() => failures(page).length >= 2);
  assert.equal(nth(failures(page), 0).asks, true);
  served.standIn.block(false);
  await until(() => page.states.at(-1)?.state === 'ready');
  assert.ok((await page.wire.call(Projects.method.read, {})).projects.length);
  page.close();
  (await one.ready())?.opened.close();

  /* it stops after the last wait, and says so */
  served.standIn.block(true);
  const two = made('two', [10]);
  const other = pageOf(two);
  await other.create('Fay', 'fay@example.org');
  await assert.rejects(other.wire.call(Projects.method.read, {}));
  await until(() => failures(other).length === 2);
  await wait(100);
  assert.deepEqual(
    failures(other).map(state => state.asks),
    [true, false],
  );
  other.close();
  await two.close();
  served.standIn.block(false);
  await rm(empty, { recursive: true, force: true });
});

/* the settings an online version was made with, for another made on the same folders */
const settingsOf = (_: Online) => ({
  fs,
  http,
  address: ADDRESS,
  through: served.url,
  only: 'examples',
  headers: { Origin: ORIGIN },
  dir: join(into, 'plicea'),
  settings: join(into, 'settings'),
  opens: 'examples/atlas-platform',
});
