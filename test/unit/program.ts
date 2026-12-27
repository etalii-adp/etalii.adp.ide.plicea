/* The program in a test: its storage with the folders of the system in a folder of the test, a window of a browser on
   it over a connection as a page has one, and an account made on it. No password here is anybody's: each is a text
   of the test. */
import { mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Wire } from '../../src/core/service/backends/common/wire/client';
import { noFaults, pair } from '../../src/core/service/backends/loopback/pair';
import type { Event } from '../../src/core/storage/gen/adp/storage/v1/envelope_pb';
import { Identity } from '../../src/core/storage/gen/adp/storage/v1/identity_pb';
import { newShortGuid } from '../../src/core/storage/ids';
import { StartCode, type Clock } from '../../src/core/service/workspace/accounts';
import { DataFolder } from '../../src/core/service/workspace/admin/data-folder-class';
import { attach, makeWorkspace } from '../../src/core/service/workspace/service';
import type { Workspace } from '../../src/core/service/workspace/stores/shared';
import type { Watcher } from '../../src/core/service/workspace/watch';

/* a clock on which waiting takes no time, and is written down */
export const clock = (): Clock & { waited: number[] } => {
  const made = {
    at: 1_000_000,
    waited: [] as number[],
    now: () => made.at,
    wait: (ms: number) => {
      made.waited.push(ms);
      made.at += ms;
      return Promise.resolve();
    },
  };
  return made;
};
export const CODE = new StartCode(Buffer.from('a code of the test'));
export const PASSWORD = 'a pass phrase of the test';
/* Scrypt's cost for the accounts of a test: a thirty-second of the program's own. Every account a test makes is kept
   with it, and at the program's cost each takes a tenth of a second of the processor and 32 MB, which on a computer
   that runs many test files at once is what most of their time went to. accounts.test.ts keeps the program's cost. */
export const PASSWORD_COST = 2 ** 10;

/* a watcher that says nothing: a test that names what changed itself is told of it once */
export const SILENT: Watcher = () => () => undefined;

/* A program for a test, with its workspace and the folders it keeps. */
export async function program(
  given: {
    watching?: Workspace['watching'];
    says?: ((text: string) => void) | undefined;
    started?: Workspace['started'];
    /* true for a program that is set up: it has a data folder, in which every account gets its folder (spec 101) */
    dataFolder?: boolean;
  } = {},
): Promise<{ workspace: Workspace; home: string; waited: number[]; dataFolder: string }> {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'adp-workspace-')));
  const ticking = clock();
  const { dataFolder: withData, ...rest } = given;
  const dataFolder = join(home, 'data-folder');
  const data = withData
    ? await DataFolder.make(dataFolder, {
        administrator: 'administrator',
        scratch: join(home, 'data', 'admin', 'scratch'),
        newId: newShortGuid,
      })
    : undefined;
  const workspace = await makeWorkspace({
    folders: { data: join(home, 'data'), settings: join(home, 'settings') },
    name: 'the computer',
    startCode: CODE,
    clock: ticking,
    passwordCost: PASSWORD_COST,
    ...(data ? { data: () => data } : {}),
    ...rest,
  });
  return { workspace, home, waited: ticking.waited, dataFolder };
}
/* How a test's own connection waits: long enough for a call that starts git a few times while eight test files run at
   once on a slow disk (on Windows such a call passed five seconds), with no pause before it connects again and no
   ping. A call that never answers still fails, after this long. */
export const PATIENT = { limitMs: 30_000, retryMs: [5, 5, 5], pingMs: 0 };
/* a window of a browser on the program: its connection, the token it holds, and what it was told */
export interface Page {
  wire: Wire;
  events: Event[];
  token: string;
}
/* A page on a program's workspace, connected over a wire in memory, with the events it heard. */
export function page(workspace: Workspace, token = ''): Page {
  const made: Page = { wire: undefined as never, events: [], token };
  made.wire = new Wire(
    'test',
    () => {
      const [near, far] = pair(noFaults(), () => false);
      attach(workspace, far);
      return near;
    },
    { ...PATIENT, session: () => made.token },
  );
  made.wire.watch(event => made.events.push(event));
  return made;
}
/* a page somebody made an account on, or signed in on */
export async function account(workspace: Workspace, name: string, email: string, keep = false): Promise<Page> {
  const made = page(workspace);
  const signed = await made.wire.call(Identity.method.createAccount, {
    name,
    email,
    password: PASSWORD,
    startCode: CODE.text,
    keep,
  });
  made.token = signed.session;
  return made;
}
export const told = (events: Event[], store: string): Event[] => events.filter(event => event.store === store);
