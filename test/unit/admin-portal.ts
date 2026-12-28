/* A program of a test with both portals (spec 101): set up, the administrator signed in at the administration portal
   with the data folder open, and a user portal whose windows sign in. No password here is anybody's. */
import type { AdminPortal } from '../../src/core/service/workspace/admin/service';
import type { Size, UserFacts, UsersChanged } from '../../src/core/storage/gen/adp/storage/v1/admin_pb';
import type { Done } from '../../src/core/storage/gen/adp/storage/v1/common_pb';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fromBinary } from '@bufbuild/protobuf';
import { Refused } from '../../src/core/storage/backend';
import { Wire } from '../../src/core/service/backends/common/wire/client';
import { noFaults, pair } from '../../src/core/service/backends/loopback/pair';
import { Admin, AdminChangesSchema } from '../../src/core/storage/gen/adp/storage/v1/admin_pb';
import type { Event } from '../../src/core/storage/gen/adp/storage/v1/envelope_pb';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Identity, IdentityChangesSchema } from '../../src/core/storage/gen/adp/storage/v1/identity_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { newShortGuid } from '../../src/core/storage/ids';
import { attachAdmin } from '../../src/core/service/workspace/admin/attach-admin';
import { makeAdmin } from '../../src/core/service/workspace/admin/make-admin';
import { SetUp } from '../../src/core/service/workspace/admin/setup';
import { makeWorkspace } from '../../src/core/service/workspace/service';
import type { Workspace } from '../../src/core/service/workspace/stores/shared';
import { clock, CODE, page, PASSWORD, PASSWORD_COST, PATIENT, SILENT, told, type Page } from './program';
import { ADMIN } from './set-up';
import { nth } from '../../src/core/platform/present';

export const refused = async (run: Promise<unknown>, code: string): Promise<Refused> => {
  let caught: unknown;
  await run.catch((error: unknown) => (caught = error));
  assert.ok(caught instanceof Refused, `refused with ${code}: ${String(caught)}`);
  assert.equal(caught.code, code);
  return caught;
};
export const NOW = '2026-12-05T10:00:00.000Z';

/* what portal gives */
export type PortalMade = Promise<{
  home: string;
  folders: { data: string; settings: string };
  root: string;
  setUp: SetUp;
  admin: AdminPortal;
  wire: Wire;
  projectId: string;
  sizes: () => Size[];
  signIn: (email: string, password?: string) => Promise<Page>;
  signedIn: (window: Page) => Promise<boolean>;
  signedOut: (window: Page) => boolean;
  add: (name: string, email: string) => Promise<string>;
  facts: (userId: string) => Promise<UserFacts | undefined>;
  changed: () => UsersChanged[];
  file: (...path: string[]) => Promise<string>;
  undo: () => Promise<Done>;
  status: () => string;
}>;

/* a program that is set up, with the administrator signed in at the administration portal and the data folder open */
export async function portal(): PortalMade {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'adp-admin-users-')));
  const folders = { data: join(home, 'system', 'data'), settings: join(home, 'system', 'settings') };
  const ticking = clock();
  const setUp = await SetUp.open(folders, ticking, newShortGuid);
  let workspace: Workspace | undefined;
  const admin = makeAdmin({
    setUp,
    folders,
    name: 'the computer',
    startCode: CODE,
    clock: ticking,
    userPortal: () => 'http://127.0.0.1:4850/',
    watching: { watcher: SILENT },
    users: () => workspace,
  });
  const events: Event[] = [];
  const held = { token: '' };
  const wire = new Wire(
    'test',
    () => {
      const [near, far] = pair(noFaults(), () => false);
      attachAdmin(admin, far);
      return near;
    },
    { ...PATIENT, session: () => held.token },
  );
  wire.watch(event => events.push(event));
  const root = join(home, 'data');
  held.token = (await wire.call(Admin.method.setUp, { ...ADMIN, startCode: CODE.text, folder: root })).session;
  workspace = await makeWorkspace({
    folders,
    name: 'the computer',
    startCode: CODE,
    clock: ticking,
    data: () => setUp.data,
    watching: { watcher: SILENT },
    now: () => NOW,
    passwordCost: PASSWORD_COST,
  });
  const projectId = nth((await wire.call(Projects.method.read, {})).projects, 0).id;
  await wire.call(Projects.method.open, { projectId });
  /* a window of the user portal that signs in, or is refused */
  const signIn = async (email: string, password = PASSWORD): Promise<Page> => {
    const made = page(workspace);
    made.token = (await made.wire.call(Identity.method.signIn, { email, password, keep: false })).session;
    return made;
  };
  const signedIn = async (window: Page): Promise<boolean> =>
    (await window.wire.call(Identity.method.read, {})).signedIn;
  const signedOut = (window: Page): boolean =>
    told(window.events, 'Identity').some(event => fromBinary(IdentityChangesSchema, event.changes).signedOut);
  const add = async (name: string, email: string): Promise<string> =>
    (await wire.call(Admin.method.addUser, { name, email, password: PASSWORD })).userId;
  const facts = async (userId: string) =>
    (await wire.call(Admin.method.readUsers, {})).users.find(user => user.userId === userId);
  /* what the administrator's window was told: of the users, and of sizes */
  const heard = () => told(events, 'Admin').map(event => fromBinary(AdminChangesSchema, event.changes));
  const changed = () => heard().flatMap(one => one.users ?? []);
  const sizes = () => heard().flatMap(one => one.size?.size ?? []);
  const file = (...path: string[]): Promise<string> => readFile(join(root, ...path), 'utf8');
  const undo = () => wire.call(History.method.undo, { projectId, entryId: '' });
  const status = (): string => execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
  return {
    home,
    folders,
    root,
    setUp,
    admin,
    wire,
    projectId,
    sizes,
    signIn,
    signedIn,
    signedOut,
    add,
    facts,
    changed,
    file,
    undo,
    status,
  };
}
