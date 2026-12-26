/* The online version's program, in its worker (etalii.adp spec 105, T019, research R2, R7): the clone is brought to the
   page's published version (published.ts), the program's own service is made on the browser's file system with the
   browser's git in place of git, and every connection a page asks for is served by that service, as the program
   serves a window over a WebSocket. People make accounts and sign in on the sign-in page, as on a computer, and the
   accounts are kept in this browser (amendment 1); the clone is brought up at the first call that is not of signing in,
   so that the sign-in page fetches nothing of the repository (research R13).

   What a page hears besides the envelopes goes over its control port: where the clone stands (`state`), with the
   reason where it failed, so that the page says it (FR-025, FR-026, FR-027). A page asks for a connection
   (`connect`, with the port of it), to try again (`again`), and to start over (`startOver`). Nothing here knows which
   file system or which network it runs on: main.ts gives it the browser's, the tests Node's. */
import { ignored, log } from '../../log';
import { rm } from 'node:fs/promises';
import { readText } from '../../files';
import { create, toJson } from '@bufbuild/protobuf';
import { stringify } from 'yaml';
import { attachAdmin } from '../../service/workspace/admin/service';
import { attach, makeWorkspace } from '../../service/workspace/service';
import type { Workspace } from '../../service/workspace/stores/shared';
import type { Account } from '../../service/workspace/accounts';
import { DataFolder } from '../../service/workspace/admin/data-folder';
import { newShortGuid } from '../../storage/ids';
import { ownValues } from '../../service/workspace/stores/identity';
import { windowFileOf } from '../../service/workspace/stores/others';
import { readKept, writeKept } from '../../service/workspace/system';
import { FIRST_WINDOW } from '../../service/example/gen/window';
import { WorkbenchSnapshotSchema } from '../../storage/gen/adp/storage/v1/workbench_pb';
import { startedOn } from '../../service/workspace/stores/projects';
import { CLONE_FAILED, portSocket, sayClosed, sayOpen } from '../../service/backends/worker/port-socket';
import { Refused } from '../../storage';
import {
  AUTHOR_EMAIL,
  AUTHOR_NAME,
  bringUp,
  recordOf,
  startOver,
  VISITOR,
  type CloneRecord,
  type Outcome,
  type Published,
} from './published';
import { BEHIND, passing } from './patient';
import { adminFolders, administration } from './administration';
import { examplesStart } from './examples-start';
import type { Lender, LendSaid } from '../../service/backends/worker/lent';
import { present } from '../../platform/present';

/** Where the clone stands, as a page is told it. */
export type CloneState =
  | { state: 'preparing' }
  | { state: 'ready'; outcome: Outcome | 'examples' | 'nothing'; record: Partial<CloneRecord> }
  /* the network failed, and the page works from what this browser keeps (FR-026) */
  | { state: 'kept'; reason: string; record: CloneRecord }
  /* the network failed and nothing is kept: the page says why and offers to try again (FR-025); `asks` where the worker
     goes on asking by itself */
  | { state: 'failed'; reason: string; asks?: boolean };

/** What a page sends over its control port. */
export type ControlWord =
  | { connect: MessagePort; portal?: Portal }
  | { again: true }
  | { startOver: true }
  /* of a worker that started on nothing alone (the guest of a shared view, etalii.adp spec 109, research R10): the
     files the page writes into it and takes out of it, each by its path from the worker's folder, a text or null for
     one that goes; and the files it reads back. Each is answered under its `id`: with `filed` and the worker's `folder`, or with `texts`. */
  | { files: Array<[path: string, text: string | null]>; id: number }
  | { read: string[]; id: number }
  /* of a worker of a tool the page lends (lent.ts) */
  | LendSaid;
/** The portal a connection is to: the user portal, or the administration portal (T028). */
export type Portal = 'user' | 'admin';

/** What a worker starts on (etalii.adp spec 109, data-model.md): a clone of Plicea's repository at the published
    commit, the example archive, or no project. */
export type Start = 'published' | 'examples' | 'nothing';

export interface OnlineSettings extends Omit<Published, 'record'> {
  /** what it starts on; the published clone where nothing is said */
  start?: Start;
  /** the bytes of the example archive, asked for where it starts on the examples and has none yet */
  archive?: () => Promise<Uint8Array>;
  /** what is connected to the program besides its files: the example parts, where it starts on the examples */
  parts?: Workspace['parts'];
  /** the folders the archive writes beside `dir` (the remote of the examples), which go with it at Start Over */
  beside?: readonly string[];
  /** who the examples are opened as: an account that is there from the start, and that every connection of the user
      portal is told a sign-in of, so that a page opens without anybody signing in */
  person?: { name: string; email: string; password: string };
  /** the version the page was published from */
  commit: string;
  /** the folder of the program's settings and data (the record of the clone is kept there too) */
  settings: string;
  /** the project that opens, from the root of the clone */
  opens: string;
  /** what the program says, where somebody listens */
  says?: (text: string) => void;
  /** settles once what was written is kept in the browser's database: an answer to a page waits for it */
  kept?: () => Promise<void>;
  /** where the user portal is, for the administration portal's "Open User Portal" */
  userPortal?: string;
  /** forgets the tokens a visitor's pushes were remembered with: Start Over takes them too (spec 106, FR-026) */
  forgetTokens?: () => Promise<void>;
  /** the other examples of the clone, from its root, that the workspace Examples holds beside the one that opens */
  examples?: readonly string[];
  /** what borrows the workers of the tools from the pages, where there is one (lent.ts) */
  lender?: Lender;
  /** how long to wait before each time a clone that failed is asked for again behind the page's notice, where a test
      says so (patient.ts) */
  behind?: readonly number[];
  /** scrypt's cost for a password that is kept, where a test says so */
  passwordCost?: number;
}

/** Why the relay or GitHub did not answer, in the words a visitor reads (FR-027). */
export function reasonOf(error: unknown): string {
  const status = (error as { data?: { statusCode?: number; response?: string } } | undefined)?.data?.statusCode;
  const said = (error as { data?: { response?: string } } | undefined)?.data?.response;
  /* the relay's own limit, by its words (src/collaboration-relay/handler.ts); any other 429 is GitHub's */
  if (status === 429 && said?.startsWith("Too many requests to Plicea's repository")) {
    return 'This address asked for the repository too often. Try again in a minute.';
  }
  /* a page can read no 403 of the relay itself, which it gives without naming the page's origin: this one is GitHub's,
     to the address the relay reaches it from */
  if (status === 429 || status === 403) {
    return `GitHub hands out nothing to the relay at the moment (${status}). Try again in a minute.`;
  }
  if (status && status >= 500) {
    return 'GitHub cannot be reached at the moment.';
  }
  if (status) {
    return `GitHub answered ${status}${said ? `: ${String(said).trim()}` : ''}.`;
  }
  /* what failed is said too, since an error that is no answer of the relay is not always the network */
  const what = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return `The repository cannot be reached: this browser may be offline. (${what})`;
}

export interface Online {
  /** serves a page: its control port */
  serve: (control: MessagePort) => void;
  /** where it stands now */
  readonly now: CloneState;
  /** the program, once the clone is there; undefined where it could not be brought up */
  ready: () => Promise<Workspace | undefined>;
  /** stops what watches the browser's files, of both portals */
  close: () => Promise<void>;
  /** hands the browser's database over to the worker of another published version: every page of this one is told to
      load again, and what was written is kept first */
  retire: () => Promise<void>;
}

/** What a worker tells its pages where a worker of another published version waits for the browser's database. */
export const NEWER = { newer: true } as const;

/* Starts the online version of Plicea in the worker: it clones the published example, and tells every page how far
   that is. */
export function online(settings: OnlineSettings): Online {
  const published: Published = { ...settings, record: `${settings.settings}/showcase.json` };
  const controls = new Set<MessagePort>();
  let now: CloneState = { state: 'preparing' };
  const tell = (state: CloneState) => {
    now = state;
    for (const control of controls) {
      control.postMessage(state);
    }
  };
  /* the program with its accounts, made without the clone (R13), and the clone brought up for it */
  let program: Promise<Workspace> | undefined;
  let preparing: Promise<Workspace | undefined> | undefined;
  const visitorFile = `${settings.settings}/visitor.json`;

  const made = async () => {
    const folders = { data: `${settings.settings}/data`, settings: `${settings.settings}/config` };
    /* the online version's own data folder in the browser: a user per account with its workspaces, Default first
       (amendment 2, research R15); the examples are the clone, listed as the workspace Examples (R16) */
    let data: DataFolder | undefined;
    const workspace: Workspace = await makeWorkspace({
      folders,
      name: 'online',
      says: settings.says,
      data: () => data,
      /* a password is kept as the program keeps one, at a cost the browser's scrypt computes in about a second */
      passwordCost: settings.passwordCost ?? 2 ** 14,
      inBrowser: { adopts: (name, email, password) => adopted(workspace, visitorFile, name, email, password) },
      ...(settings.parts ? { parts: settings.parts } : {}),
    });
    workspace.commitsAs = account => authorOf(workspace, account);
    workspace.examples = { folder: settings.dir, also: [] };
    /* the accounts made before workspaces are taken in, each with its projects in its Default (FR-047) */
    data = await DataFolder.make(
      `${settings.settings}/data-folder`,
      { administrator: VISITOR.name, scratch: `${settings.settings}/scratch`, newId: newShortGuid },
      made => present(workspace.users, 'workspace.users').takeIn(made),
    );
    await present(workspace.users, 'workspace.users').sync();
    const { person } = settings;
    if (person && !workspace.accounts.all.some(account => account.email === person.email)) {
      await present(workspace.users, 'workspace.users').created(
        await workspace.accounts.create(person.name, person.email, person.password),
      );
    }
    return workspace;
  };
  const accounts = () => (program ??= made());
  /* a sign-in of the examples' person, for a connection that brings none of its own */
  const asPerson = async (workspace: Workspace): Promise<string> => {
    const account = workspace.accounts.all.find(found => found.email === settings.person?.email);
    return account ? workspace.accounts.signIn(account, false) : '';
  };

  /* the clone is asked for again behind the notice of a page that was told it failed (FR-025), as long as a page is there */
  const behind = settings.behind ?? BEHIND;
  let asked = 0;
  let next: ReturnType<typeof setTimeout> | undefined;
  /* whoever asks for the clone itself starts the waits anew */
  const anew = () => {
    clearTimeout(next);
    next = undefined;
    asked = 0;
  };
  const askBehind = (error: unknown): boolean => {
    const status = (error as { data?: { statusCode?: number } } | undefined)?.data?.statusCode;
    if (asked >= behind.length || !controls.size || (status !== undefined && !passing(status))) {
      return false;
    }
    clearTimeout(next);
    next = setTimeout(() => {
      next = undefined;
      if (controls.size) {
        void prepare();
      }
    }, behind[asked++]);
    return true;
  };

  const prepare = (): Promise<Workspace | undefined> =>
    (preparing ??= (async () => {
      tell({ state: 'preparing' });
      const workspace = await accounts();
      const opens = async () => {
        const started = await startedOn(settings.dir, settings.opens);
        workspace.started = started && !('said' in started) ? started : undefined;
        /* the other examples of the clone are in Examples beside it (FR-041) */
        const also = [];
        for (const one of settings.examples ?? []) {
          if (one !== settings.opens) {
            const at = await startedOn(settings.dir, one);
            if (at && !('said' in at)) {
              also.push(at);
            }
          }
        }
        workspace.examples = { folder: settings.dir, also };
      };
      try {
        /* no project: a workspace that holds nothing yet */
        if (settings.start === 'nothing') {
          tell({ state: 'ready', outcome: 'nothing', record: {} });
          return workspace;
        }
        if (settings.start === 'examples') {
          await examplesStart(settings.fs, settings.dir, present(settings.archive, 'settings.archive'));
          await opens();
          tell({ state: 'ready', outcome: 'examples', record: {} });
          return workspace;
        }
        const { outcome, record } = await bringUp(published, settings.commit);
        await opens();
        /* a page that said the clone failed loads again once it hears this: what was cloned is kept first */
        if (asked) {
          await settings.kept?.();
        }
        anew();
        tell({ state: 'ready', outcome, record });
        return workspace;
      } catch (error) {
        if (settings.start && settings.start !== 'published') {
          log.error('worker', 'The examples could not be written', error);
          tell({ state: 'failed', reason: error instanceof Error ? error.message : String(error) });
          preparing = undefined;
          return undefined;
        }
        log.error('worker', 'The clone could not be brought up', error);
        const kept = await recordOf(published);
        if (kept) {
          await opens();
          tell({ state: 'kept', reason: reasonOf(error), record: kept });
          return workspace;
        }
        tell({ state: 'failed', reason: reasonOf(error), asks: askBehind(error) });
        preparing = undefined;
        return undefined;
      }
    })());

  /* the accounts whose first window of the project that opens is written */
  const windowed = new Map<string, Promise<void>>();
  /* what a call other than signing in waits for: the clone, and the account's first window of Atlas */
  const cloneFor = async (account: string) => {
    const workspace = await prepare();
    /* the page says it as a storage that cannot be reached, with Try Again (FR-025, FR-027); the connection stays,
       since signing in needs no clone */
    if (!workspace) {
      throw new Refused(CLONE_FAILED, now.state === 'failed' ? now.reason : 'The online version is not ready.');
    }
    /* once for an account: the calls a page sends together wait for the one making of it */
    if (account) {
      let made = windowed.get(account);
      if (!made) {
        windowed.set(account, (made = firstWindow(workspace, account)));
      }
      await made;
    }
  };

  /* the administration portal, made at its first connection once the clone is there */
  let admin: ReturnType<typeof administration> | undefined;
  const connect = async (port: MessagePort, portal: Portal = 'user') => {
    if (portal === 'admin') {
      if (!(await prepare())) {
        sayClosed(port, now.state === 'failed' ? now.reason : 'The online version is not ready.');
        return;
      }
      admin ??= administration(settings, settings.userPortal ?? '');
      const made = await admin.catch((error: unknown) => {
        admin = undefined;
        sayClosed(
          port,
          `The administration portal cannot be opened: ${error instanceof Error ? error.message : String(error)}`,
        );
        return undefined;
      });
      if (!made) {
        return;
      }
      attachAdmin(made.portal, portSocket(port, { opened: true, kept: settings.kept }));
      sayOpen(port, made.session);
      return;
    }
    /* the user portal is open at once, signed in to nothing: the page signs in over it (amendment 1) */
    const workspace = await accounts();
    attach(workspace, portSocket(port, { opened: true, kept: settings.kept }), cloneFor);
    sayOpen(port, await asPerson(workspace));
  };

  const again = async () => {
    anew();
    preparing = undefined;
    await prepare();
  };
  const fresh = async () => {
    anew();
    (await program?.catch(ignored('client/worker/online')))?.opened.close();
    windowed.clear();
    (await admin?.catch(ignored('client/worker/online')))?.portal.close();
    program = undefined;
    preparing = undefined;
    admin = undefined;
    try {
      /* the administration portal's data folder is the visitors' work too, and every account of this browser goes with
         the user portal's own folders (FR-037) */
      const folders = adminFolders(settings.settings);
      for (const folder of [
        `${settings.settings}/data`,
        `${settings.settings}/config`,
        `${settings.settings}/visitor.json`,
        `${settings.settings}/data-folder`,
        folders.data,
        folders.program.data,
        folders.program.settings,
        folders.users.data,
        folders.users.settings,
        folders.session,
      ]) {
        await settings.fs.promises.rm(folder, { recursive: true, force: true });
      }
      await settings.forgetTokens?.();
      if (settings.start === 'examples' || settings.start === 'nothing') {
        /* the examples are written again from their archive */
        for (const folder of [settings.dir, ...(settings.beside ?? [])]) {
          await settings.fs.promises.rm(folder, { recursive: true, force: true });
        }
      } else {
        await startOver(published, settings.commit);
      }
    } catch (error) {
      tell({ state: 'failed', reason: reasonOf(error) });
      return;
    }
    await prepare();
  };

  /* the files a page writes into a worker that started on nothing, under its folder; nothing leaves that folder */
  const inside = (path: string): string => {
    if (settings.start !== 'nothing') {
      throw new Error('Only a worker that started on nothing is written into.');
    }
    if (!path || path.startsWith('/') || path.split('/').some(part => part === '..' || part === '')) {
      throw new Error(`${path} is no path in the worker's folder.`);
    }
    return `${settings.dir}/${path}`;
  };
  const filed = async (files: ReadonlyArray<[string, string | null]>): Promise<void> => {
    for (const [path, text] of files) {
      const at = inside(path);
      if (text === null) {
        await settings.fs.promises.rm(at, { recursive: true, force: true });
      } else {
        await settings.fs.promises.mkdir(at.slice(0, at.lastIndexOf('/')), { recursive: true });
        await settings.fs.promises.writeFile(at, new TextEncoder().encode(text));
      }
    }
  };
  const readBack = (paths: readonly string[]): Promise<Array<string | null>> =>
    Promise.all(
      paths.map(path =>
        settings.fs.promises
          /* Aikido does not see the check of inside(), which refuses a path that leaves the clone; and these files
             are in the memory of the browser, not on a computer.
             nosemgrep: AIK_ts_generic_path_traversal */
          .readFile(inside(path), 'utf8')
          .then(read => (typeof read === 'string' ? read : new TextDecoder().decode(read)))
          .catch(() => null),
      ),
    );

  return {
    serve(control) {
      controls.add(control);
      settings.lender?.page(control);
      /* a page that is gone is told nothing more (Node says so of a port whose other end closed) */
      (control as unknown as { addEventListener?: (name: string, listener: () => void) => void }).addEventListener?.(
        'close',
        () => {
          controls.delete(control);
          settings.lender?.gone(control);
          control.close();
        },
      );
      control.onmessage = (event: MessageEvent) => {
        const word = event.data as ControlWord;
        if (settings.lender?.heard(word)) {
          return;
        }
        if ('connect' in word) {
          void connect(word.connect, word.portal);
        } else if ('again' in word) {
          void again();
        } else if ('startOver' in word) {
          void fresh();
        } else if ('files' in word) {
          void filed(word.files).then(
            () => {
              control.postMessage({ filed: word.id, folder: settings.dir });
            },
            (error: unknown) => {
              control.postMessage({ filed: word.id, error: String(error) });
            },
          );
        } else if ('read' in word) {
          void readBack(word.read).then(
            texts => {
              control.postMessage({ read: word.id, texts });
            },
            (error: unknown) => {
              control.postMessage({ read: word.id, texts: [], error: String(error) });
            },
          );
        }
      };
      control.start();
      control.postMessage(now);
      /* the examples, and a workspace without a project, are there for whoever comes: a page waits for them before
         it shows itself (connect in src/core/storage/index.ts) */
      if (settings.start === 'examples' || settings.start === 'nothing') {
        void prepare();
      }
      /* a page that shows the clone's state is told it once something other than signing in asks for the clone */
    },
    get now() {
      return now;
    },
    ready: prepare,
    async close() {
      anew();
      (await program?.catch(ignored('client/worker/online')))?.opened.close();
      (await admin?.catch(ignored('client/worker/online')))?.portal.close();
    },
    async retire() {
      await this.close();
      await settings.kept?.().catch(ignored('client/worker/online'));
      for (const control of controls) {
        control.postMessage(NEWER);
      }
    },
  };
}

/* Who a commit of the visitor is by: the author the Settings dialog's page "Git" names at the person's own level, and
   the visitor of the online version where it names none, as git's configuration of the clone says (FR-012). */
async function authorOf(
  workspace: Workspace,
  account: Parameters<NonNullable<Workspace['commitsAs']>>[0],
): Promise<{ name: string; email: string } | undefined> {
  const values = await ownValues(workspace, account).catch((): Record<string, string> => ({}));
  const text = (key: string): string => {
    try {
      const value = JSON.parse(values[key] ?? '""') as unknown;
      return typeof value === 'string' ? value.trim() : '';
    } catch {
      return '';
    }
  };
  const name = text(AUTHOR_NAME);
  const email = text(AUTHOR_EMAIL);
  return name || email ? { name: name || VISITOR.name, email: email || VISITOR.email } : undefined;
}

/* The account the online version made for its visitor before amendment 1, given to the first account made in this browser,
   with the name, email address and password typed for it (FR-038, research R14): its projects, windows and settings
   stay where they are. The file that named it goes once it is given, so later accounts are new. */
async function adopted(
  workspace: Workspace,
  file: string,
  name: string,
  email: string,
  password: string,
): Promise<Account | undefined> {
  const kept = await readText(file)
    .then(text => JSON.parse(String(text)) as { session?: string })
    .catch(ignored('client/worker/online'));
  if (!kept) {
    return undefined;
  }
  const visitor =
    (kept.session ? workspace.accounts.who(kept.session) : undefined) ??
    workspace.accounts.all.find(found => found.email === VISITOR.email);
  if (!visitor) {
    await rm(file, { force: true });
    return undefined;
  }
  /* an email address another account has is refused before anything changes, as a new account's would be */
  await workspace.accounts.change(visitor.id, { name, email });
  await rm(file, { force: true });
  await workspace.accounts.signOut(visitor);
  /* the visitor's user of the data folder is the account's too, with its new name (amendment 2) */
  const place = await workspace.users?.placeOf(visitor);
  if (place) {
    await place.data.writeUser({ ...place.user, name, account: { ...place.user.account, email } });
  }
  return workspace.accounts.setPasswordOf(visitor.id, password, { name, email });
}

/* The visitor's first window of the project that opens is the one the online version in the page opens with: its tabs, what
   is selected and the levels that are open, by the names of its items (FR-003). A window the visitor kept is left as
   it is. */
async function firstWindow(workspace: Workspace, accountId: string): Promise<void> {
  const projectId = workspace.started?.id;
  const account = workspace.accounts.byId(accountId);
  if (!projectId || !account) {
    return;
  }
  const file = windowFileOf(workspace, account.id, projectId);
  if (await readKept(file)) {
    return;
  }
  const call = { id: '', user: '', connection: { account: account.id } } as unknown as Parameters<
    Workspace['opened']['of']
  >[0];
  const { disk } = await workspace.opened.of(call, projectId);
  await disk.whole();
  const ids = new Map<string, string>();
  for (const item of await disk.items(disk.all())) {
    if (item.name && item.id && !ids.has(item.name)) {
      ids.set(item.name, item.id);
    }
  }
  const id = (name: string): string => ids.get(name) ?? '';
  const known = (names: string[]): string[] => names.map(id).filter(Boolean);
  const window = create(WorkbenchSnapshotSchema, {
    selectedId: id(FIRST_WINDOW.selected),
    documentId: id(FIRST_WINDOW.document),
    tabIds: known(FIRST_WINDOW.tabs),
    expandedIds: known(FIRST_WINDOW.expanded),
  });
  await writeKept(file, stringify(toJson(WorkbenchSnapshotSchema, window)));
}
