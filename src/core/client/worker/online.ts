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
import { AUTHOR_EMAIL, AUTHOR_NAME, type CloneRecord, type Outcome, type Published, VISITOR } from './published';
import type { LendSaid, Lender } from '../../service/backends/worker/lent';
import type { Workspace } from '../../service/workspace/stores/shared';
import { ownValues } from '../../service/workspace/stores/identity';
import type { Account } from '../../service/workspace/accounts';
import { readText } from '../../files';
import { ignored } from '../../log';
import { rm } from 'node:fs/promises';
import { windowFileOf } from '../../service/workspace/stores/others';
import { readKept, writeKept } from '../../service/workspace/system';
import { create, toJson } from '@bufbuild/protobuf';
import { WorkbenchSnapshotSchema } from '../../storage/gen/adp/storage/v1/workbench_pb';
import { FIRST_WINDOW } from '../../service/example/gen/window';
import { stringify } from 'yaml';
import { knownAs } from '../../platform/fields';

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

/* Who a commit of the visitor is by: the author the Settings dialog's page "Git" names at the person's own level, and
   the visitor of the online version where it names none, as git's configuration of the clone says (FR-012). */
export async function authorOf(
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
export async function adopted(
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
export async function firstWindow(workspace: Workspace, accountId: string): Promise<void> {
  const projectId = workspace.started?.id;
  const account = workspace.accounts.byId(accountId);
  if (!projectId || !account) {
    return;
  }
  const file = windowFileOf(workspace, account.id, projectId);
  if (await readKept(file)) {
    return;
  }
  const call = knownAs<Parameters<Workspace['opened']['of']>[0]>({
    id: '',
    user: '',
    connection: { account: account.id },
  });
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
