/* The program's service in the test's own process (etalii.adp spec 109, T035, research R11): what a worker runs in a
   page, on the example archive written into a folder of this computer, with the browser's git and the example parts.
   A page of it is the examples' person without signing in, as a page of the examples is. Node's file system stands
   in for the worker's, as in clone-online. */
import { FIRST_WINDOW } from '../../src/core/service/example/gen/window';
import { otherProjects } from '../../src/core/service/example/others';
import * as fs from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'isomorphic-git/http/node';
import { ownFiles } from '../../scripts/own-files.mjs';
import { memoryFs } from '../../src/core/client/worker/memory-fs';
import { online } from '../../src/core/client/worker/online-class';
import type { CloneState, Online } from '../../src/core/client/worker/online';
import { browserGit } from '../../src/core/git/browser';
import type { RunnerFs } from '../../src/core/git/browser/file-system';
import { useGit } from '../../src/core/git/port';
import { checked } from '../../src/core/git/program/answers';
import { parts } from '../../src/core/service/example/gen/parts';
import { listed } from '../../src/core/service/example/gen/projects';
import { isAnswer } from '../../src/core/service/backends/loopback';
import { faulty, type Faults } from '../../src/core/service/backends/loopback/pair';
import { Wire, type WireOptions } from '../../src/core/service/backends/wire/client';
import { portSocket, type PortSocket } from '../../src/core/service/backends/worker/port-socket';
import { filesOver } from '../../src/core/service/backends/worker';
import { pack } from '../../src/core/service/examples-archive';
import { makeExamples, readHistory, REMOTES, REPOSITORY } from '../../src/core/service/examples-history';
import { exampleAgent } from '../../src/core/service/workspace/example/agent';
import { exampleEnvironment } from '../../src/core/service/workspace/example/environment';
import { examplesInFolder, useExamples } from '../../src/core/service/workspace/examples';
import { Storage } from '../../src/core/storage';
import { Identity } from '../../src/core/storage/gen/adp/storage/v1/identity_pb';
import { installLocks } from './locks';
import { standIn } from '../support/stand-in';

process.env.TZ = 'UTC';
installLocks();
const ADDRESS = 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
const PATIENT: Partial<WireOptions> = { limitMs: 60_000, retryMs: [5, 5, 5], pingMs: 0 };
/* a call whose page has gone may still be writing its last file when its folder is removed: that is tried again */
const GONE = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } as const;
/** Who a page of the examples is. */
export const PERSON = listed.person;

/* the archive the build writes, made here as the build makes it, once for the tests of a file */
let archived: Promise<Uint8Array> | undefined;
export const exampleArchive = (): Promise<Uint8Array> =>
  (archived ??= (async () => {
    const schema = JSON.parse(await readFile('examples/history.schema.json', 'utf8')) as object;
    const history = readHistory(await readFile('examples/history.yaml', 'utf8'), schema);
    const files = new Map<string, Uint8Array>();
    for (const path of await ownFiles('examples')) {
      files.set(path, new Uint8Array(await readFile(join('examples', path))));
    }
    const memory = memoryFs() as RunnerFs;
    await makeExamples(memory, history, files);
    return pack(memory, [REPOSITORY, REMOTES]);
  })());

export interface WorkerOptions {
  /* the archive it is given when it asks for one; the examples' where nothing is said */
  archive?: () => Promise<Uint8Array>;
  /* the worker of a guest's page, which shows each document in its own tool */
  guest?: boolean;
  /* how long the example agent takes to answer; no time where nothing is said */
  answerMs?: number;
}

/** A worker's online version on a folder of this computer: what the archive writes at the root of the worker's file system
    is written under that folder. */
export function workerOn(folder: string, start: 'examples' | 'nothing', options: WorkerOptions = {}): Online {
  const under = (path: string): string => (path.startsWith(folder) ? path : join(folder, path));
  const files = standIn<typeof fs>({
    ...fs,
    promises: {
      ...fs.promises,
      mkdir: (path: string, how?: fs.MakeDirectoryOptions) => fs.promises.mkdir(under(path), how),
      /* the address of the examples' remote is a folder at the root of the worker's file system: here, under the folder */
      writeFile: (path: string, data: Uint8Array) =>
        fs.promises.writeFile(
          under(path),
          path.endsWith('/.git/config')
            ? Buffer.from(
                Buffer.from(data)
                  .toString('utf8')
                  .replaceAll(`= ${REMOTES}/`, `= ${join(folder, REMOTES)}/`),
              )
            : data,
        ),
    },
  });
  const browser = browserGit({ fs, http, address: ADDRESS, through: '', identity: PERSON });
  useGit(checked(browser));
  if (start === 'examples') {
    useExamples(examplesInFolder(join(folder, REPOSITORY, 'examples')));
  }
  const words = { ...parts, answerMs: options.answerMs ?? 0 };
  return online({
    fs: files,
    http,
    address: ADDRESS,
    through: '',
    only: 'examples',
    dir: join(folder, REPOSITORY),
    settings: join(folder, 'settings'),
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
    commit: '',
    userPortal: '../',
    start,
    person: PERSON,
    passwordCost: 1024,
    ...(start === 'examples'
      ? {
          archive: options.archive ?? exampleArchive,
          beside: [join(folder, REMOTES)],
          parts: {
            environment: exampleEnvironment(words),
            agent: exampleAgent(words),
            ownTools: true,
            firstWindow: FIRST_WINDOW,
            others: otherProjects(),
          },
        }
      : options.guest
        ? { parts: { ownTools: true } }
        : {}),
  });
}

/** What a page has of a worker: its control port, what the worker told it of where it stands, and a connection each
    time one is asked for. */
export function connects(of: Online): { control: MessagePort; states: CloneState[]; connect: () => PortSocket } {
  const { port1: control, port2 } = new MessageChannel();
  const states: CloneState[] = [];
  control.onmessage = event => states.push(event.data as CloneState);
  control.start();
  of.serve(port2);
  return {
    control,
    states,
    connect: () => {
      const { port1, port2: theirs } = new MessageChannel();
      control.postMessage({ connect: theirs }, [theirs]);
      return portSocket(port1);
    },
  };
}

/** A page of a worker: it is signed in with what the worker tells its connection, as a page of the examples is. */
export function pageOf(
  of: Online,
  faults?: Faults,
  options: Partial<WireOptions> = {},
): { wire: Wire; states: CloneState[]; control: MessagePort; signOut: () => Promise<void>; close: () => void } {
  const { control, states, connect } = connects(of);
  let socket: PortSocket | undefined;
  let signedOut = false;
  const wire = new Wire(
    'clone',
    () => {
      socket = connect();
      return faults ? faulty(socket, faults, isAnswer) : socket;
    },
    {
      ...PATIENT,
      ...(faults ? { limitMs: 300 } : {}),
      ...options,
      session: () => (signedOut ? '' : (socket?.session ?? '')),
    },
  );
  return {
    wire,
    states,
    control,
    signOut: async () => {
      await wire.call(Identity.method.signOut, {});
      signedOut = true;
    },
    close: () => {
      wire.close();
      control.close();
    },
  };
}

/* what exampleServer gives */
export type ExampleServerMade = Promise<{
  shown: Online;
  folder: string;
  repository: string;
  page: (
    faults?: Faults,
    wire?: Partial<WireOptions>,
  ) => { wire: Wire; states: CloneState[]; control: MessagePort; signOut: () => Promise<void>; close: () => void };
  storage: (...also: Array<'icons' | 'wizard'>) => Promise<{ storage: Storage; told: () => number }>;
  close: () => Promise<void>;
}>;

/** The program's service on the examples (or on nothing), in a folder of its own that goes when it is closed. */
export async function exampleServer(
  start: 'examples' | 'nothing' = 'examples',
  options: WorkerOptions = {},
): ExampleServerMade {
  const folder = await mkdtemp(join(tmpdir(), 'example-server-'));
  const shown = workerOn(folder, start, options);
  const pages: Array<ReturnType<typeof pageOf>> = [];
  const page = (faults?: Faults, wire: Partial<WireOptions> = {}): ReturnType<typeof pageOf> => {
    const one = pageOf(shown, faults, wire);
    pages.push(one);
    return one;
  };
  return {
    shown,
    folder,
    /** where the examples' repository is */
    repository: join(folder, REPOSITORY),
    page,
    /** a page's storage with what every page reads first, and how often it was told of a change it did not make */
    async storage(...also: Array<'icons' | 'wizard'>): Promise<{ storage: Storage; told: () => number }> {
      const storage = new Storage(page().wire);
      let told = 0;
      storage.onForeign(() => {
        told++;
      });
      await Promise.all([
        storage.catalogue.load(),
        ...(also.includes('icons') ? [storage.catalogue.loadIcons()] : []),
        ...(also.includes('wizard') ? [storage.catalogue.loadWizard()] : []),
        storage.identity.load(),
        storage.projects.load(),
      ]);
      return { storage, told: () => told };
    },
    async close(): Promise<void> {
      for (const one of pages) {
        one.close();
      }
      await shown.close();
      await rm(folder, GONE);
    },
  };
}

/* what guestServer gives */
export type GuestServerMade = Promise<{
  folder: string;
  server: {
    files: (changes: ReadonlyArray<readonly [string, string | null]>) => Promise<string>;
    read: (paths: readonly string[]) => Promise<Array<string | null>>;
    backend: Wire;
  };
  close: () => Promise<void>;
}>;

/** The worker a guest's page has (src/core/service/backends/guest): one that started on nothing, in a folder of its own
    that goes when it is closed, with the files the page writes into it. */
export async function guestServer(): GuestServerMade {
  const folder = await mkdtemp(join(tmpdir(), 'guest-server-'));
  const shown = workerOn(folder, 'nothing', { guest: true });
  const page = pageOf(shown);
  return {
    folder,
    server: { backend: page.wire, ...filesOver(page.control) },
    async close(): Promise<void> {
      page.close();
      await shown.close();
      await rm(folder, GONE);
    },
  };
}
