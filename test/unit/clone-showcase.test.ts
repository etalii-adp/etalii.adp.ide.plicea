/* The showcase's program in its worker (etalii.adp spec 105, T019, research R2): the clone is made at the published
   version through the relay, the program's own service runs on it with git in the browser, and a page reaches it over
   ports with the visitor's token, without signing in. Atlas opens, its log is the repository's real history, a commit
   of the visitor's is kept in the clone, a second page hears it, and GitHub out of reach is said with its reason, while
   a browser that keeps a clone works from it. Node's file system stands in for the browser's here, as browser-git does. */
// tag: real git
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import git from 'isomorphic-git';
import http from 'isomorphic-git/http/node';
import { AUTHOR_EMAIL, AUTHOR_NAME, BRANCH } from '../../src/client/clone-worker/published';
import { browserRunner } from '../../src/client/clone-worker/runner';
import { showcase, type CloneState, type Showcase } from '../../src/client/clone-worker/showcase';
import { portSocket, type PortSocket } from '../../src/service/backends/clone/port-socket';
import { Wire } from '../../src/service/backends/common/wire/client';
import { Admin, AdminState } from '../../src/storage/gen/adp/storage/v1/admin_pb';
import { Git } from '../../src/storage/gen/adp/storage/v1/git_pb';
import { Identity } from '../../src/storage/gen/adp/storage/v1/identity_pb';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/storage/gen/adp/storage/v1/solution_pb';
import { Workbench } from '../../src/storage/gen/adp/storage/v1/workbench_pb';
import { FIRST_WINDOW } from '../../src/service/backends/_example/gen/examples/window';
import { useGitRunner } from '../../src/service/workspace/git/run';
import { gitIn } from './on-disk';
import { ORIGIN, relayed, type Relayed } from './relayed';
import { hierarchy, wait } from './support';

const ADDRESS = 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
const PATIENT = { limitMs: 60_000, retryMs: [5, 5, 5], pingMs: 0 };
let source: string;
let into: string;
let served: Relayed;
let published: string;
let shown: Showcase;

/* a page of the showcase: its control port, and a wire that asks the worker for a connection over it */
function pageOf(of: Showcase, portal: 'user' | 'admin' = 'user') {
  const { port1: control, port2 } = new MessageChannel();
  const states: CloneState[] = [];
  control.onmessage = event => states.push(event.data as CloneState);
  control.start();
  of.serve(port2);
  let socket: PortSocket | undefined;
  const wire = new Wire(
    'clone',
    () => {
      const { port1, port2: theirs } = new MessageChannel();
      control.postMessage({ connect: theirs, portal }, [theirs]);
      return (socket = portSocket(port1));
    },
    { ...PATIENT, session: () => socket?.session ?? '' },
  );
  return { wire, states, control, close: () => (wire.close(), control.close()) };
}

before(async () => {
  source = await mkdtemp(join(tmpdir(), 'clone-showcase-source-'));
  into = await mkdtemp(join(tmpdir(), 'clone-showcase-'));
  await cp('examples', join(source, 'examples'), { recursive: true });
  const run = gitIn(source);
  run('init', '--quiet', '--initial-branch=develop');
  run('add', '.');
  run('-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'The examples as published');
  published = run('rev-parse', 'HEAD').trim();
  served = await relayed(source);
  const headers = { Origin: ORIGIN };
  const run_ = browserRunner({ fs, http, address: ADDRESS, through: served.url, headers });
  useGitRunner(run_);
  shown = showcase({
    fs,
    http,
    address: ADDRESS,
    through: served.url,
    headers,
    run: run_,
    dir: join(into, 'plicea'),
    settings: join(into, 'settings'),
    opens: 'examples/atlas-platform',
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
  const projects = await one.wire.call(Projects.method.read, {});
  const atlas = projects.projects.find(project => project.id === projects.lastOpenedId);
  assert.ok(atlas, 'a project opens');
  assert.match(atlas.name, /Atlas/);
  assert.equal(one.states.at(-1)?.state, 'ready');
  await one.wire.call(Projects.method.open, { projectId: atlas.id });
  const solution = await hierarchy(one.wire, atlas.id);
  assert.ok(solution.items.length > 10);
  /* the first window is the one the showcase in the page opens with: its tabs and the levels that are open */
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
  await two.wire.call(Projects.method.open, { projectId: atlas.id });
  const item = solution.items.find(found => !found.container && found.parentId)!;
  await one.wire.call(Solution.method.rename, { projectId: atlas.id, itemId: item.id, name: `${item.name} renamed` });
  const changed = await one.wire.call(Git.method.read, { projectId: atlas.id });
  assert.ok(changed.items.length > 0, 'the rename is a change git sees');
  await one.wire.call(Git.method.commit, {
    projectId: atlas.id,
    message: 'Rename the pipelines',
    files: [{ itemId: item.id }],
  });
  const after = await two.wire.call(Git.method.log, { projectId: atlas.id });
  assert.equal(after.commits[0].message, 'Rename the pipelines');
  assert.equal(after.commits[0].author, 'Visitor of the showcase');
  const head = await git.resolveRef({ fs, dir: join(into, 'plicea'), ref: BRANCH });
  assert.ok(head.startsWith(after.commits[0].hash));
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
    files: [{ itemId: item.id }],
  });
  const authored = await one.wire.call(Git.method.log, { projectId: atlas.id });
  assert.equal(authored.commits[0].author, 'Ada Visitor');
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
  assert.match(log[0].commit.message, new RegExp(`examples/administration of ${published}`));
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

test('the worker reads the author of commits by the keys of the Settings dialog', () => {
  /* the page's module draws, and is read as text here */
  const page = fs.readFileSync('src/client/common/ide/layered.ts', 'utf8');
  assert.ok(page.includes(`export const AUTHOR_NAME = '${AUTHOR_NAME}';`));
  assert.ok(page.includes(`export const AUTHOR_EMAIL = '${AUTHOR_EMAIL}';`));
});

test('a later visit asks nothing of GitHub; GitHub out of reach is said, and a kept clone is worked from', async () => {
  const asked = served.standIn.requests.length;
  const again = showcase({ ...settingsOf(shown), commit: published });
  const page = pageOf(again);
  await page.wire.call(Projects.method.read, {});
  assert.equal(served.standIn.requests.length, asked, 'the clone is current: nothing is fetched');
  page.close();
  (await again.ready())?.workspace.opened.close();

  /* a newer version, and GitHub not reachable: the kept clone is worked from, and the page is told why */
  served.standIn.block(true);
  const blocked = showcase({ ...settingsOf(shown), commit: 'f'.repeat(40) });
  const kept = pageOf(blocked);
  await kept.wire.call(Projects.method.read, {});
  const said = kept.states.at(-1);
  assert.equal(said?.state, 'kept');
  assert.match((said as { reason: string }).reason, /GitHub cannot be reached/);
  kept.close();
  (await blocked.ready())?.workspace.opened.close();

  /* a browser that keeps nothing cannot show a project: it says why, and tries again when asked */
  const empty = await mkdtemp(join(tmpdir(), 'clone-showcase-empty-'));
  const none = showcase({
    ...settingsOf(shown),
    dir: join(empty, 'plicea'),
    settings: join(empty, 'settings'),
    commit: published,
  });
  const nothing = pageOf(none);
  const failed = await nothing.wire.call(Projects.method.read, {}).catch((error: unknown) => error);
  assert.ok(failed instanceof Error);
  assert.equal(nothing.states.at(-1)?.state, 'failed');
  served.standIn.block(false);
  nothing.control.postMessage({ again: true });
  for (let n = 0; n < 200 && nothing.states.at(-1)?.state !== 'ready'; n++) await wait(25);
  assert.equal(nothing.states.at(-1)?.state, 'ready');
  nothing.close();
  (await none.ready())?.workspace.opened.close();
  await rm(empty, { recursive: true, force: true });
});

/* the settings a showcase was made with, for another made on the same folders */
const settingsOf = (_: Showcase) => ({
  fs,
  http,
  address: ADDRESS,
  through: served.url,
  headers: { Origin: ORIGIN },
  run: browserRunner({ fs, http, address: ADDRESS, through: served.url, headers: { Origin: ORIGIN } }),
  dir: join(into, 'plicea'),
  settings: join(into, 'settings'),
  opens: 'examples/atlas-platform',
});
