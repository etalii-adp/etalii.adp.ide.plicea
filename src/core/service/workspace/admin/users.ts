/* The users of the data folder and the accounts, held together (spec 101, research R3 and R8). What authenticates is
   an account's, in the system's data folder; what anybody who reads the data folder may know of a user (the name, the
   email, the state, the settings) is in the user's .adp there, and that file is where it is changed. sync brings the
   accounts in line with the files, whoever wrote them: the administrator's command, the user's own change or a hand.

   Until a data folder is chosen there is nothing to hold together, and every account signs in as before. */
import { rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { parse, stringify } from 'yaml';
import type { KeptSettings } from '../../../platform/adp-file';
import { SETTINGS_FILE } from '../../../storage/rules/names-and-paths';
import type { Account, Accounts } from '../accounts';
import { readKept, writeKept, type Folders } from '../system';
import { DEFAULT_WORKSPACE, USERS_FOLDER, type DataUser, type Problem } from './data-folder';
import type { DataFolder } from './data-folder-class';
import { drop } from '../../../platform/drop';

const LOCKED = 'This account is locked out. The administrator of this portal can let it in again.';
const TWICE = 'Two users have the email of this account. Neither signs in until the administrator changed one.';
const GONE = 'This account is no user of this portal any more.';
/* what is known of a user beside its file, for the administrator */
export interface UserFacts {
  userId: string;
  lastSignIn: string;
  openSignIns: number;
  workspaces: number;
  repositories: number;
  canSignIn: boolean;
  /* what its file says of it */
  name: string;
  email: string;
  state: string;
  created: string;
  settings: Record<string, string>;
}
const key = (email: string): string => email.trim().toLowerCase();
/* A user's file keeps one line of plain settings: the person's own level of the Settings dialog (`values`, one text
   per key) is kept there as one setting per key, `values.<key>`, and read back as the group (etalii.adp spec 105,
   FR-012: the author of the online version's commits is one of them). */
const VALUES = 'values.';
/* how a collaboration connects (spec 102, R11) is kept the same way, one setting per part: the relays and the STUN
   servers each as one text with a space between the addresses, which hold none */
const COLLABORATE = 'collaborate.';
const LISTS = ['relays', 'stun'];
const flat = (settings: Record<string, unknown>): Record<string, unknown> => {
  const { values, collaborate, ...rest } = settings;
  if (values && typeof values === 'object') {
    for (const [name, value] of Object.entries(values)) {
      if (typeof value === 'string') {
        rest[VALUES + name] = value;
      }
    }
  }
  if (collaborate && typeof collaborate === 'object') {
    for (const [name, value] of Object.entries(collaborate)) {
      if (typeof value === 'string') {
        rest[COLLABORATE + name] = value;
      } else if (Array.isArray(value)) {
        rest[COLLABORATE + name] = value.join(' ');
      }
    }
  }
  return rest;
};
const grouped = (settings: KeptSettings): Record<string, unknown> => {
  const values: Record<string, string> = {};
  const collaborate: Record<string, string | string[]> = {};
  const rest: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(settings)) {
    if (name.startsWith(VALUES) && typeof value === 'string') {
      values[name.slice(VALUES.length)] = value;
    } else if (name.startsWith(COLLABORATE) && typeof value === 'string') {
      const part = name.slice(COLLABORATE.length);
      collaborate[part] = LISTS.includes(part) ? value.split(' ').filter(Boolean) : value;
    } else {
      rest[name] = value;
    }
  }
  return {
    ...rest,
    ...(Object.keys(values).length ? { values } : {}),
    ...(Object.keys(collaborate).length ? { collaborate } : {}),
  };
};
/* the settings that say something: a text that is empty says nothing, and is not kept */
const saying = (settings: Record<string, unknown>): KeptSettings =>
  Object.fromEntries(
    Object.entries(settings).filter(
      ([, value]) =>
        (typeof value === 'string' && value !== '') || typeof value === 'boolean' || typeof value === 'number',
    ),
  ) as KeptSettings;

/* The users of an administration, as its data folder holds them, with why an account does not sign in. */
export class Users {
  /* why an account does not sign in, by its id */
  private readonly refused = new Map<string, string>();
  /* the users as they were last read, by the id of their account */
  private users = new Map<string, DataUser>();
  /* what of the data folder's users is not as its form has it, as it was last read */
  problems: Problem[] = [];
  /* when each user last signed in, by its id: kept in seen.yaml of the system's data folder, never in the data
     folder, which git would carry */
  private seen: Record<string, string> | undefined;
  /* told when something of a user changed that no file says: a sign-in */
  changed: () => void = () => undefined;

  private readonly accounts: Accounts;
  private readonly data: () => DataFolder | undefined;
  private readonly folders: Folders;
  private readonly now: () => string;

  constructor(
    accounts: Accounts,
    data: () => DataFolder | undefined,
    folders: Folders,
    now: () => string = () => new Date().toISOString(),
  ) {
    this.accounts = accounts;
    this.data = data;
    this.folders = folders;
    this.now = now;

    accounts.refusal = account => this.refused.get(account.id);
  }

  private get seenFile(): string {
    return join(this.folders.data, 'seen.yaml');
  }
  private async lastSeen(): Promise<Record<string, string>> {
    if (!this.seen) {
      const text = await readKept(this.seenFile);
      const read = ((text ? parse(text) : null) as { seen?: Record<string, unknown> } | null)?.seen ?? {};
      this.seen = Object.fromEntries(
        Object.entries(read).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
      );
    }
    return this.seen;
  }
  /* an account signed in: when, for the administrator to see */
  async signedIn(account: Pick<Account, 'id'>): Promise<void> {
    if (!this.data()) {
      return;
    }
    const seen = await this.lastSeen();
    seen[account.id] = this.now();
    await writeKept(this.seenFile, stringify({ seen }));
    this.changed();
  }
  /* a user that is no more is not remembered */
  async forget(id: string): Promise<void> {
    const seen = await this.lastSeen();
    if (!(id in seen)) {
      return;
    }
    drop(seen, id);
    await writeKept(this.seenFile, stringify({ seen }));
  }

  /* What is known of every user of the data folder beside its file, in the order the folder has them. Nothing of it
     authenticates. */
  async facts(): Promise<UserFacts[]> {
    const data = this.data();
    if (!data) {
      return [];
    }
    const seen = await this.lastSeen();
    const facts: UserFacts[] = [];
    for (const user of (await data.read()).users) {
      const workspaces = await data.workspaces(user);
      let repositories = 0;
      for (const workspace of workspaces) {
        repositories += await data.repositoryCount(user, workspace);
      }
      const account = this.accounts.byId(user.id);
      facts.push({
        userId: user.id,
        lastSignIn: seen[user.id] ?? '',
        openSignIns: account ? this.accounts.signInsOf(account) : 0,
        workspaces: workspaces.length,
        repositories,
        canSignIn: !!account,
        name: user.name,
        email: user.account.email,
        state: user.account.state,
        created: user.account.created,
        settings: Object.fromEntries(Object.entries(user.settings).map(([name, value]) => [name, String(value)])),
      });
    }
    return facts;
  }

  /* Reads the users and brings the accounts in line: a name and an email as the user's file has them, who is locked
     out, and who is no user any more: an account whose folder is gone, or is with the users that were deleted.
     Answers the accounts that were locked out or went since the last time, whose sign-ins it ended, so that who
     serves the pages can tell their windows. */
  async sync(): Promise<Account[]> {
    const data = this.data();
    if (!data) {
      return [];
    }
    const read = await data.read();
    const problems = [...read.problems];
    const refused = new Map<string, string>();
    const users = new Map<string, DataUser>();
    const fileOf = (user: DataUser): string => `${USERS_FOLDER}/${user.folder}/${SETTINGS_FILE}`;
    for (const user of read.users) {
      /* a user's second line, as a takeover wrote it before it knew the user (FR-038): the first is the user */
      if (users.has(user.id)) {
        continue;
      }
      const account = this.accounts.byId(user.id);
      if (!account) {
        problems.push({
          file: fileOf(user),
          says: `${user.name} cannot sign in until a password is set.`,
          warning: true,
        });
        continue;
      }
      users.set(user.id, user);
      if (read.users.some(other => other.id !== user.id && key(other.account.email) === key(user.account.email))) {
        refused.set(user.id, TWICE);
      } else {
        await this.accounts.change(user.id, { name: user.name, email: user.account.email }).catch(() => {
          /* an account that is no user has the email: said below, as an account whose folder is gone */
          refused.set(user.id, TWICE);
        });
        if (user.account.state === 'locked') {
          refused.set(user.id, LOCKED);
        }
      }
    }
    for (const account of this.accounts.all) {
      if (!users.has(account.id)) {
        refused.set(account.id, GONE);
        problems.push({
          file: `${USERS_FOLDER}/${SETTINGS_FILE}`,
          says: `The folder of the user ${account.name} (${account.email}) is gone.`,
        });
      }
    }
    const ended: Account[] = [];
    for (const [id, why] of refused) {
      const account = this.accounts.byId(id);
      if (!account || this.refused.has(id) || why === TWICE) {
        continue;
      }
      await this.accounts.signOut(account);
      ended.push(account);
    }
    this.refused.clear();
    for (const [id, why] of refused) {
      this.refused.set(id, why);
    }
    this.users = users;
    this.problems = problems;
    return ended;
  }

  /* an account that was made gets its folder, with the workspace every user starts with */
  async created(account: Account): Promise<void> {
    const data = this.data();
    if (!data) {
      return;
    }
    /* an account that took over another's work (the online version's first account, FR-038) is that user already */
    const there = (await data.read()).users.find(user => user.id === account.id);
    this.users.set(
      account.id,
      there ?? (await data.addUser({ id: account.id, name: account.name, email: account.email })),
    );
    this.refused.delete(account.id);
  }

  /* the user an account is, as it was last read */
  userOf(account: Pick<Account, 'id'>): DataUser | undefined {
    return this.users.get(account.id);
  }
  /* the data folder and the user an account is in it, read again where the user is not known yet; nothing where
     there is no data folder, or the account has no folder in it */
  async placeOf(account: Pick<Account, 'id'>): Promise<{ data: DataFolder; user: DataUser } | undefined> {
    const data = this.data();
    if (!data) {
      return undefined;
    }
    if (!this.users.has(account.id)) {
      await this.sync();
    }
    const user = this.users.get(account.id);
    return user ? { data, user } : undefined;
  }

  /* the settings of a user that belong to no project, as its file has them */
  async settingsOf(account: Account): Promise<Record<string, unknown>> {
    await this.sync();
    return grouped(this.users.get(account.id)?.settings ?? {});
  }
  /* writes them to the user's file, as its one line of settings */
  async setSettings(account: Account, settings: Record<string, unknown>): Promise<void> {
    const data = this.data();
    await this.sync();
    const user = this.users.get(account.id);
    if (!data || !user) {
      return;
    }
    const kept = { ...user, settings: saying(flat(settings)) };
    await data.writeUser(kept);
    this.users.set(account.id, kept);
  }

  /* What the computer had before the data folder was made (research R8): every account gets its folder and the
     workspace "Default", its settings move from the system's settings folder into its file, and each clone its list
     of projects names gets a repository file there that says where the clone is. No clone is moved, and the list
     stays where it is. An account that has a folder already is left as it is. Answers whether anything was written. */
  async takeIn(data: DataFolder): Promise<boolean> {
    const there = new Set((await data.read()).users.map(user => user.id));
    let wrote = false;
    for (const account of this.accounts.all) {
      if (there.has(account.id)) {
        continue;
      }
      const settingsFile = join(this.folders.settings, 'accounts', account.id, 'settings.yaml');
      const settings = await readKept(settingsFile);
      const user = await data.addUser({
        id: account.id,
        name: account.name,
        email: account.email,
        settings: saying((settings ? (parse(settings) as Record<string, unknown> | null) : null) ?? {}),
      });
      if (settings !== null) {
        await rm(settingsFile, { force: true });
      }
      const workspace = (await data.workspaces(user)).find(found => found.name === DEFAULT_WORKSPACE);
      const list = await readKept(join(this.folders.data, 'accounts', account.id, 'projects.yaml'));
      const projects =
        ((list ? parse(list) : null) as { projects?: Array<{ repository?: unknown }> } | null)?.projects ?? [];
      const clones = new Set(
        projects.flatMap(project => (typeof project.repository === 'string' ? project.repository : [])),
      );
      for (const clone of clones) {
        if (workspace) {
          await data.addRepository(user, workspace, basename(clone) || clone, { outside: clone });
        }
      }
      wrote = true;
    }
    await this.sync();
    return wrote;
  }
}
