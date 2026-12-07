/* The showcase's program, in its worker (etalii.adp spec 105, T019, research R2, R7): the clone is brought to the
   page's published version (published.ts), the program's own service is made on the browser's file system with the
   browser runner in place of git, the visitor's one account is made or found, and every connection a page asks for is
   served by that service, as the program serves a window over a WebSocket.

   What a page hears besides the envelopes goes over its control port: where the clone stands (`state`), with the
   reason where it failed, so that the page says it (FR-025, FR-026, FR-027). A page asks for a connection
   (`connect`, with the port of it), to try again (`again`), and to start over (`startOver`). Nothing here knows which
   file system or which network it runs on: main.ts gives it the browser's, the tests Node's. */
import { readFile, writeFile } from 'node:fs/promises';
import { create, toJson } from '@bufbuild/protobuf';
import { stringify } from 'yaml';
import { attachAdmin } from '../../service/workspace/admin/service';
import { attach, makeWorkspace } from '../../service/workspace/service';
import type { Workspace } from '../../service/workspace/stores/shared';
import { ownValues } from '../../service/workspace/stores/identity';
import { windowFileOf } from '../../service/workspace/stores/others';
import { readKept, writeKept } from '../../service/workspace/system';
import { FIRST_WINDOW } from '../../service/backends/_example/gen/examples/window';
import { WorkbenchSnapshotSchema } from '../../storage/gen/adp/storage/v1/workbench_pb';
import { startedOn } from '../../service/workspace/stores/projects';
import { portSocket, sayClosed, sayOpen } from '../../service/backends/clone/port-socket';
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
import { adminFolders, administration } from './administration';

/** Where the clone stands, as a page is told it. */
export type CloneState =
  | { state: 'preparing' }
  | { state: 'ready'; outcome: Outcome; record: CloneRecord }
  /* the network failed, and the page works from what this browser keeps (FR-026) */
  | { state: 'kept'; reason: string; record: CloneRecord }
  /* the network failed and nothing is kept: the page says why and offers to try again (FR-025) */
  | { state: 'failed'; reason: string };

/** What a page sends over its control port. */
export type ControlWord = { connect: MessagePort; portal?: Portal } | { again: true } | { startOver: true };
/** The portal a connection is to: the user portal, or the administration portal (T028). */
export type Portal = 'user' | 'admin';

export interface ShowcaseSettings extends Omit<Published, 'record'> {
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
}

/** Why the relay or GitHub did not answer, in the words a visitor reads (FR-027). */
export function reasonOf(error: unknown): string {
  const status = (error as { data?: { statusCode?: number; response?: string } })?.data?.statusCode;
  const said = (error as { data?: { response?: string } })?.data?.response;
  if (status === 429) return 'Too many visitors asked for the repository at once. Try again in a minute.';
  if (status === 403) return 'The relay to GitHub does not answer this address.';
  if (status && status >= 500) return 'GitHub cannot be reached at the moment.';
  if (status) return `GitHub answered ${status}${said ? `: ${String(said).trim()}` : ''}.`;
  /* what failed is said too, since an error that is no answer of the relay is not always the network */
  const what = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return `The repository cannot be reached: this browser may be offline. (${what})`;
}

export interface Showcase {
  /** serves a page: its control port */
  serve(control: MessagePort): void;
  /** where it stands now */
  readonly now: CloneState;
  /** the program, once it is made */
  ready(): Promise<{ workspace: Workspace; session: string } | undefined>;
  /** stops what watches the browser's files, of both portals */
  close(): Promise<void>;
  /** hands the browser's database over to the worker of another published version: every page of this one is told to
      load again, and what was written is kept first */
  retire(): Promise<void>;
}

/** What a worker tells its pages where a worker of another published version waits for the browser's database. */
export const NEWER = { newer: true } as const;

export function showcase(settings: ShowcaseSettings): Showcase {
  const published: Published = { ...settings, record: `${settings.settings}/showcase.json` };
  const controls = new Set<MessagePort>();
  let now: CloneState = { state: 'preparing' };
  const tell = (state: CloneState) => {
    now = state;
    for (const control of controls) control.postMessage(state);
  };
  let program: Promise<{ workspace: Workspace; session: string }> | undefined;
  let preparing: Promise<{ workspace: Workspace; session: string } | undefined> | undefined;

  const made = async () => {
    const folders = { data: `${settings.settings}/data`, settings: `${settings.settings}/config` };
    const started = await startedOn(settings.dir, settings.opens);
    const workspace = await makeWorkspace({
      folders,
      name: 'showcase',
      says: settings.says,
      started: started && !('said' in started) ? started : undefined,
      /* the visitor's password is never typed nor asked: a small cost keeps the first visit quick (FR-023) */
      passwordCost: 1024,
    });
    workspace.commitsAs = account => authorOf(workspace, account);
    const session = await visitor(workspace, `${settings.settings}/visitor.json`);
    await firstWindow(workspace, session);
    return { workspace, session };
  };

  const prepare = () =>
    (preparing ??= (async () => {
      tell({ state: 'preparing' });
      try {
        const { outcome, record } = await bringUp(published, settings.commit);
        program ??= made();
        const ready = await program;
        tell({ state: 'ready', outcome, record });
        return ready;
      } catch (error) {
        console.error('The clone could not be brought up', error);
        const kept = await recordOf(published);
        if (kept) {
          program ??= made();
          const ready = await program;
          tell({ state: 'kept', reason: reasonOf(error), record: kept });
          return ready;
        }
        tell({ state: 'failed', reason: reasonOf(error) });
        preparing = undefined;
        return undefined;
      }
    })());

  /* the administration portal, made at its first connection once the clone is there */
  let admin: ReturnType<typeof administration> | undefined;
  const connect = async (port: MessagePort, portal: Portal = 'user') => {
    const ready = await prepare();
    if (!ready) return sayClosed(port, now.state === 'failed' ? now.reason : 'The showcase is not ready.');
    if (portal === 'admin') {
      admin ??= administration(settings, settings.userPortal ?? '');
      const made = await admin.catch((error: unknown) => {
        admin = undefined;
        sayClosed(
          port,
          `The administration portal cannot be opened: ${error instanceof Error ? error.message : String(error)}`,
        );
        return undefined;
      });
      if (!made) return;
      attachAdmin(made.portal, portSocket(port, { opened: true, kept: settings.kept }));
      return sayOpen(port, made.session);
    }
    attach(ready.workspace, portSocket(port, { opened: true, kept: settings.kept }));
    sayOpen(port, ready.session);
  };

  const again = async () => {
    preparing = undefined;
    await prepare();
  };
  const fresh = async () => {
    const ready = await program;
    ready?.workspace.opened.close();
    (await admin?.catch(() => undefined))?.portal.close();
    program = undefined;
    preparing = undefined;
    admin = undefined;
    try {
      /* the administration portal's data folder is the visitor's work too */
      const folders = adminFolders(settings.settings);
      for (const folder of [
        folders.data,
        folders.program.data,
        folders.program.settings,
        folders.users.data,
        folders.users.settings,
        folders.session,
      ])
        await settings.fs.promises.rm(folder, { recursive: true, force: true });
      await settings.forgetTokens?.();
      await startOver(published, settings.commit);
    } catch (error) {
      tell({ state: 'failed', reason: reasonOf(error) });
      return;
    }
    await prepare();
  };

  return {
    serve(control) {
      controls.add(control);
      /* a page that is gone is told nothing more (Node says so of a port whose other end closed) */
      (control as unknown as { addEventListener?(name: string, listener: () => void): void }).addEventListener?.(
        'close',
        () => {
          controls.delete(control);
          control.close();
        },
      );
      control.onmessage = (event: MessageEvent) => {
        const word = event.data as ControlWord;
        if ('connect' in word) void connect(word.connect, word.portal);
        else if ('again' in word) void again();
        else if ('startOver' in word) void fresh();
      };
      control.start();
      control.postMessage(now);
      void prepare();
    },
    get now() {
      return now;
    },
    ready: prepare,
    async close() {
      (await program?.catch(() => undefined))?.workspace.opened.close();
      (await admin?.catch(() => undefined))?.portal.close();
    },
    async retire() {
      await this.close();
      await settings.kept?.().catch(() => undefined);
      for (const control of controls) control.postMessage(NEWER);
    },
  };
}

/* Who a commit of the visitor is by: the author the Settings dialog's page "Git" names at the person's own level, and
   the visitor of the showcase where it names none, as git's configuration of the clone says (FR-012). */
async function authorOf(
  workspace: Workspace,
  account: Parameters<NonNullable<Workspace['commitsAs']>>[0],
): Promise<{ name: string; email: string } | undefined> {
  const values = await ownValues(workspace, account).catch(() => ({}) as Record<string, string>);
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

/* The visitor's one account (data-model.md, "Showcase account"): made at the first visit with a random password that
   nobody knows, and signed in for good; the token is kept beside the settings, so a later visit is the same visitor. */
async function visitor(workspace: Workspace, file: string): Promise<string> {
  const kept = await readFile(file, 'utf8')
    .then(text => JSON.parse(String(text)) as { session?: string })
    .catch(() => ({}) as { session?: string });
  if (kept.session && workspace.accounts.who(kept.session)) return kept.session;
  const account =
    workspace.accounts.all.find(found => found.email === VISITOR.email) ??
    (await workspace.accounts.create(VISITOR.name, VISITOR.email, crypto.randomUUID()));
  const session = await workspace.accounts.signIn(account, true);
  await writeFile(file, JSON.stringify({ session }) + '\n');
  return session;
}

/* The visitor's first window of the project that opens is the one the showcase in the page opens with: its tabs, what
   is selected and the levels that are open, by the names of its items (FR-003). A window the visitor kept is left as
   it is. */
async function firstWindow(workspace: Workspace, session: string): Promise<void> {
  const projectId = workspace.started?.id;
  const account = workspace.accounts.who(session);
  if (!projectId || !account) return;
  const file = windowFileOf(workspace, account.id, projectId);
  if (await readKept(file)) return;
  const call = { id: '', user: '', connection: { account: account.id } } as unknown as Parameters<
    Workspace['opened']['of']
  >[0];
  const { disk } = await workspace.opened.of(call, projectId);
  await disk.whole();
  const ids = new Map<string, string>();
  for (const item of await disk.items(disk.all()))
    if (item.name && item.id && !ids.has(item.name)) ids.set(item.name, item.id);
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
