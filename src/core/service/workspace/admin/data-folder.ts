/* The data folder (spec 101, contracts/data-folder.md): the folder in which the data of all users is kept, as the
   program makes, reads and adds to it. It is a project in the form every project has (project-format.md) and a git
   repository of its own. What is written here is a change of that repository like any other, which the administrator
   commits in the administration portal; the one commit the program makes itself is "Set up the data folder".

   Nothing that authenticates is ever written here: a user's file holds the account's email, state and day, and the
   settings that belong to no project. */
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { inFolder, readBytes, readText, writeTo } from '../../../files';
import { newDiskName } from '../../../disk/names';
import { readRepository, writeRepository, type RepositoryDocument } from '../../../disk/repository';
import { readSettings, SHARED_HEADER, writeSettings } from '../../../disk/settings';
import type { AccountLine, Entry, KeptSettings, Settings } from '../../../platform/adp-file';
import { ATTRIBUTES_FILE, IGNORE_FILE } from '../../../disk/root-files';
import { SETTINGS_FILE, slug } from '../../../storage/rules';
import { commitOwn, init } from '../../../git/program/repository';
import { changing } from '../../../git/program/run';
import { versionOf } from '../text';
import { writeWhole, type Step } from '../write';
import { toolOf } from '../../../platform/kind';
import { textOrder } from '../../../platform/order';

const VERSION = '0.0.1';
const typed = (name: string): string => `adp/admin-${name}@${VERSION}`;
export const PORTAL_KIND = typed('portal');
export const USERS_KIND = typed('users');
export const USER_KIND = typed('user');
export const WORKSPACE_KIND = typed('workspace');
export const REPOSITORY_KIND = typed('repository');
export const USERS_FOLDER = 'users';
/* the users that were deleted with their data kept */
export const FORMER_FOLDER = 'former';
export const FORMER_NAME = 'Without a user';
/* the first workspace of every user */
export const DEFAULT_WORKSPACE = 'Default';
/* what the data folder's git never tracks: a person's own overrides, a preview, and every folder in a workspace,
   which is a clone with a git of its own (the folder contract, section 2) */
export const IGNORED = ['.user.adp', 'preview.cache', '/users/*/*/*/', '/former/*/*/*/'] as const;

/* the address the administrator's commits carry: one that is nobody's, since the administrator has none */
export const administratorEmail = (name: string): string => `${slug(name) || 'administrator'}@administration.invalid`;

/* The data folder as the one project of the administration portal (spec 101, FR-037, FR-045): its root is of the
   portal's kind; every folder in a workspace is closed to it, which are the folders git of the data folder ignores,
   so that nothing of a user's repository is an element, is read or is answered; and its users, workspaces and
   repositories are added, deleted and moved by the calls of the portal, each leaving its folder where it is. */
const IN_WORKSPACE = new Set([USERS_FOLDER, 'former']);
export const DATA_PROJECT = {
  rootKind: toolOf(PORTAL_KIND),
  closed: (path: string, folder: boolean): boolean => {
    const names = path.split('/').filter(Boolean);
    return IN_WORKSPACE.has(names[0]) && (names.length > 4 || (folder && names.length === 4));
  },
  closedWords: 'What is in a folder of a workspace is its user’s, and is not read here.',
  managed: true,
} as const;
export const ATTRIBUTES = '*.adp text eol=lf merge=union';
const BRANCH = 'main';
const FIRST_COMMIT = 'Set up the data folder';

export interface DataUser {
  /* the account's id */
  id: string;
  name: string;
  /* the name of the user's folder, under users/ */
  folder: string;
  account: AccountLine;
  settings: KeptSettings;
  /* true for one that was deleted with its data kept: its folder is with the users without a user */
  former?: boolean;
}
/* whose a workspace is: a user by its folder, or one that was deleted with its data kept */
export type Owner = Pick<DataUser, 'folder'> & { former?: boolean };
/* something of the data folder that is deleted for good, by its id */
export type Deletable =
  | { kind: 'former'; user: DataUser & { former: true } }
  | { kind: 'workspace'; user: DataUser; workspace: DataWorkspace; last: boolean }
  | {
      kind: 'repository';
      user: DataUser;
      workspace: DataWorkspace;
      repository: { id: string; name: string; file: string; repository: RepositoryDocument };
    };
export interface DataWorkspace {
  id: string;
  name: string;
  /* the name of its folder, in the user's folder */
  folder: string;
}
/* something of the data folder that is not as its form has it: the file, by its path from the root, and what is
   said of it; a warning where the rest of the file is used all the same */
export interface Problem {
  file: string;
  says: string;
  warning?: true;
}
export interface Making {
  /* who the first commit is by */
  administrator: string;
  /* a folder of the program's own, for the message of that commit */
  scratch: string;
  newId: () => string;
  /* this moment, as a time in UTC */
  now?: () => string;
}

const textOf = (file: string): Promise<string | null> => readText(file).catch(() => null);
const isFolder = async (path: string): Promise<boolean> => !!(await stat(path).catch(() => null))?.isDirectory();
const level = (id: string, name: string, kind: string, children: Entry[] = []): Settings => ({
  header: [SHARED_HEADER],
  id,
  name,
  kind,
  children,
  canvas: [],
});
/* what a folder's own .adp holds, or why it does not read */
async function settingsIn(folder: string): Promise<Settings | { error: string } | null> {
  const text = await textOf(join(folder, SETTINGS_FILE));
  if (text === null) {
    return null;
  }
  const read = readSettings(text);
  return 'error' in read ? read : read.settings;
}
const sameEmail = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/* The data folder of an administration: where it is, and what it holds of the users, the projects and the settings. */
export class DataFolder {
  private constructor(
    readonly root: string,
    private readonly newId: () => string,
    private readonly now: () => string,
  ) {}

  /* a data folder that is there, to read and to add to */
  static at(root: string, newId: () => string, now: () => string = () => new Date().toISOString()): DataFolder {
    return new DataFolder(root, newId, now);
  }

  /* Makes a folder the data folder, or takes one that is: whatever of its root, its two files of git, its users'
     folder and its repository is not there is written, and what was written is committed as the administrator's.
     A file that is there is left as it is. fill adds what the computer had before the folder was made, and answers
     whether it wrote anything. */
  static async make(
    root: string,
    { administrator, scratch, newId, now }: Making,
    fill: (data: DataFolder) => Promise<boolean> = () => Promise.resolve(false),
  ): Promise<DataFolder> {
    const data = DataFolder.at(root, newId, now);
    await mkdir(join(root, USERS_FOLDER), { recursive: true });
    const wrote: string[] = [];
    const write = async (path: string, text: string): Promise<void> => {
      await writeTo(inFolder(root, ...path.split('/')), text, { flag: 'wx' });
      wrote.push(path);
    };
    if ((await textOf(join(root, IGNORE_FILE))) === null) {
      await write(IGNORE_FILE, IGNORED.join('\n') + '\n');
    }
    if ((await textOf(join(root, ATTRIBUTES_FILE))) === null) {
      await write(ATTRIBUTES_FILE, ATTRIBUTES + '\n');
    }
    const users = await settingsIn(join(root, USERS_FOLDER));
    const usersId = users && !('error' in users) ? users.id : newId();
    if (!users) {
      await write(`${USERS_FOLDER}/${SETTINGS_FILE}`, writeSettings(level(usersId, 'Users', USERS_KIND)));
    }
    if ((await textOf(join(root, SETTINGS_FILE))) === null) {
      await write(
        SETTINGS_FILE,
        writeSettings(level(newId(), 'Administration', PORTAL_KIND, [{ id: usersId, folder: USERS_FOLDER }])),
      );
    } else {
      await data.enter('', { id: usersId, folder: USERS_FOLDER }).then(changed => changed && wrote.push(SETTINGS_FILE));
    }
    if (!(await isFolder(join(root, '.git')))) {
      await init(root, BRANCH);
    }
    /* what the computer had before is taken in with the same commit: the users' folder as a whole */
    if (await fill(data)) {
      wrote.push(USERS_FOLDER);
    }
    if (wrote.length) {
      await mkdir(scratch, { recursive: true, mode: 0o700 });
      const message = join(scratch, `data-folder-${process.pid}.txt`);
      await writeTo(message, FIRST_COMMIT + '\n', { mode: 0o600 });
      try {
        await changing(root, () => commitOwn(root, message, administrator, administratorEmail(administrator), wrote));
      } finally {
        await rm(message, { force: true });
      }
    }
    return data;
  }

  /* a folder of the data folder by its path from the root, with / between its folders */
  private path(folder: string): string {
    return folder ? inFolder(this.root, ...folder.split('/')) : this.root;
  }
  /* Enters an element in the .adp of a folder, as one new line, where it is not entered. Answers whether the file was
     written. */
  private async enter(folder: string, entry: Entry): Promise<boolean> {
    const settings = await settingsIn(this.path(folder));
    if (!settings || 'error' in settings) {
      throw new Error(`${folder || 'The data folder'} has no settings that can be read.`);
    }
    if (settings.children.some(child => child.id === entry.id)) {
      return false;
    }
    settings.children.push(entry);
    await writeWhole(join(this.path(folder), SETTINGS_FILE), Buffer.from(writeSettings(settings)));
    return true;
  }
  /* a name for a new folder in a folder: what the name gives as a name on disk, with a number where it is taken */
  private async named(folder: string, name: string, otherwise: string): Promise<string> {
    const taken = await readdir(this.path(folder)).catch(() => []);
    return newDiskName(slug(name) || otherwise, '', taken);
  }

  /* The users of the data folder, in the order they are entered, and after them those nobody entered; with them what
     is not as the form has it. A user whose file does not read, or lacks its account, is no user until it is put
     right; two users of one email are both read, and said. */
  async read(): Promise<{ users: DataUser[]; problems: Problem[] }> {
    const users: DataUser[] = [];
    const problems: Problem[] = [];
    const at = this.path(USERS_FOLDER);
    const listed = await settingsIn(at);
    const entered = listed && !('error' in listed) ? listed.children.flatMap(child => child.folder ?? []) : [];
    if (listed && 'error' in listed) {
      problems.push({ file: `${USERS_FOLDER}/${SETTINGS_FILE}`, says: listed.error });
    }
    const onDisk = (await readdir(at, { withFileTypes: true }).catch(() => []))
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
      .sort(textOrder);
    for (const folder of [...new Set([...entered.filter(name => onDisk.includes(name)), ...onDisk])]) {
      const file = `${USERS_FOLDER}/${folder}/${SETTINGS_FILE}`;
      const settings = await settingsIn(join(at, folder));
      if (!settings) {
        continue;
      }
      if ('error' in settings) {
        problems.push({ file, says: settings.error });
      } else if (settings.kind !== USER_KIND) {
        problems.push({ file, says: `${settings.kind} is no user.` });
      } else if (!settings.account) {
        problems.push({ file, says: 'The account of this user is not complete: it has no account.' });
      } else {
        users.push({
          id: settings.id,
          name: settings.name,
          folder,
          account: settings.account,
          settings: settings.settings ?? {},
        });
      }
    }
    for (const user of users) {
      const twins = users.filter(other => sameEmail(other.account.email, user.account.email));
      if (twins.length > 1) {
        problems.push({
          file: `${USERS_FOLDER}/${user.folder}/${SETTINGS_FILE}`,
          says: `Two users have the email ${user.account.email.trim().toLowerCase()}: ${twins.map(twin => twin.name).join(' and ')}.`,
        });
      }
    }
    return { users, problems };
  }

  /* A new user: its folder, with the account in its .adp, and the workspace every user starts with. */
  async addUser(user: { id: string; name: string; email: string; settings?: KeptSettings }): Promise<DataUser> {
    const folder = await this.named(USERS_FOLDER, user.name, 'user');
    const account: AccountLine = { email: user.email, state: 'active', created: this.now() };
    const at = join(this.path(USERS_FOLDER), folder);
    await mkdir(at);
    const settings = level(user.id, user.name, USER_KIND);
    settings.account = account;
    if (user.settings && Object.keys(user.settings).length) {
      settings.settings = user.settings;
    }
    await writeTo(inFolder(at, SETTINGS_FILE), writeSettings(settings), { flag: 'wx' });
    await this.enter(USERS_FOLDER, { id: user.id, folder });
    const made: DataUser = { id: user.id, name: user.name, folder, account, settings: user.settings ?? {} };
    await this.addWorkspace(made, DEFAULT_WORKSPACE);
    return made;
  }

  /* a folder's own .adp as it reads now, with the version of its bytes: what a step that writes it starts from */
  private async kept(folder: string): Promise<{ settings: Settings; base: string }> {
    const bytes = await readBytes(inFolder(this.path(folder), SETTINGS_FILE)).catch(() => null);
    const read = bytes ? readSettings(bytes.toString('utf8')) : null;
    if (!bytes || !read || 'error' in read) {
      throw new Error(`${folder || 'The data folder'} has no settings that can be read.`);
    }
    return { settings: read.settings, base: versionOf(bytes) };
  }
  private static written(folder: string, settings: Settings, base: string | null): Step {
    return { do: 'write', path: `${folder}/${SETTINGS_FILE}`, bytes: Buffer.from(writeSettings(settings)), base };
  }

  /* The steps of a new user (spec 101, research R11), for a command of the data folder's history: its folder with the
     account in its .adp, the workspace every user starts with, and its line among the users. */
  async planUser(user: { id: string; name: string; email: string }): Promise<{ steps: Step[]; folder: string }> {
    const folder = await this.named(USERS_FOLDER, user.name, 'user');
    const at = `${USERS_FOLDER}/${folder}`;
    const workspace = { id: this.newId(), folder: slug(DEFAULT_WORKSPACE) || 'workspace' };
    const settings = level(user.id, user.name, USER_KIND, [workspace]);
    settings.account = { email: user.email, state: 'active', created: this.now() };
    const users = await this.kept(USERS_FOLDER);
    return {
      folder,
      steps: [
        { do: 'folder', path: at },
        { do: 'folder', path: `${at}/${workspace.folder}` },
        DataFolder.written(at, settings, null),
        DataFolder.written(`${at}/${workspace.folder}`, level(workspace.id, DEFAULT_WORKSPACE, WORKSPACE_KIND), null),
        DataFolder.written(
          USERS_FOLDER,
          { ...users.settings, children: [...users.settings.children, { id: user.id, folder }] },
          users.base,
        ),
      ],
    };
  }

  /* the step that gives a user another name, email or state: one write of its file, or none where nothing differs */
  async planAccount(
    user: DataUser,
    to: { name?: string; email?: string; state?: AccountLine['state'] },
  ): Promise<Step[]> {
    const at = `${USERS_FOLDER}/${user.folder}`;
    const { settings, base } = await this.kept(at);
    const account = { ...user.account, ...(to.email === undefined ? {} : { email: to.email }) };
    if (to.state) {
      account.state = to.state;
    }
    const next = { ...settings, name: to.name ?? settings.name, account };
    return writeSettings(next) === writeSettings(settings) ? [] : [DataFolder.written(at, next, base)];
  }

  /* The steps that take a user away with its data kept: its folder moves to the users without a user, which are made
     with their .adp and entered in the root when first needed, and its line moves with it. */
  async planFormer(user: Pick<DataUser, 'id' | 'folder'>): Promise<Step[]> {
    const steps: Step[] = [];
    const users = await this.kept(USERS_FOLDER);
    const there = await isFolder(this.path(FORMER_FOLDER));
    const folder = newDiskName(user.folder, '', await readdir(this.path(FORMER_FOLDER)).catch(() => []));
    const entry = { id: user.id, folder };
    if (there) {
      const former = await this.kept(FORMER_FOLDER);
      steps.push(
        DataFolder.written(
          FORMER_FOLDER,
          { ...former.settings, children: [...former.settings.children, entry] },
          former.base,
        ),
      );
    } else {
      const id = this.newId();
      const root = await this.kept('');
      steps.push(
        { do: 'folder', path: FORMER_FOLDER },
        DataFolder.written(FORMER_FOLDER, level(id, FORMER_NAME, USERS_KIND, [entry]), null),
        {
          do: 'write',
          path: SETTINGS_FILE,
          bytes: Buffer.from(
            writeSettings({
              ...root.settings,
              children: [...root.settings.children, { id, folder: FORMER_FOLDER }],
            }),
          ),
          base: root.base,
        },
      );
    }
    steps.push(
      { do: 'rename', from: `${USERS_FOLDER}/${user.folder}`, to: `${FORMER_FOLDER}/${folder}` },
      DataFolder.written(
        USERS_FOLDER,
        { ...users.settings, children: users.settings.children.filter(child => child.id !== user.id) },
        users.base,
      ),
    );
    return steps;
  }

  /* takes a user away with its data: its folder with everything in it, the clones included, and its line among the
     users. Nothing brings it back. Answers the paths that changed. */
  async deleteUser(user: Pick<DataUser, 'id' | 'folder'>): Promise<string[]> {
    await rm(join(this.path(USERS_FOLDER), user.folder), { recursive: true, force: true, maxRetries: 5 });
    const { settings } = await this.kept(USERS_FOLDER);
    const children = settings.children.filter(child => child.id !== user.id);
    if (children.length !== settings.children.length) {
      await writeWhole(
        join(this.path(USERS_FOLDER), SETTINGS_FILE),
        Buffer.from(writeSettings({ ...settings, children })),
      );
    }
    return [`${USERS_FOLDER}/${user.folder}`, `${USERS_FOLDER}/${SETTINGS_FILE}`];
  }

  /* what is kept of a user, written to its file: the name, the account and the settings, each its own line */
  async writeUser(user: DataUser): Promise<void> {
    const at = join(this.path(USERS_FOLDER), user.folder);
    const settings = await settingsIn(at);
    if (!settings || 'error' in settings) {
      throw new Error(`The file of ${user.name} cannot be read.`);
    }
    const text = writeSettings({ ...settings, name: user.name, account: user.account, settings: user.settings });
    if (text !== writeSettings(settings)) {
      await writeWhole(join(at, SETTINGS_FILE), Buffer.from(text));
    }
  }

  /* the folder of a user, or of one that was deleted with its data kept */
  private home(user: Owner): string {
    return join(this.path(user.former ? FORMER_FOLDER : USERS_FOLDER), user.folder);
  }
  /* the users that were deleted with their data kept, by the name of their folder */
  async former(): Promise<Array<DataUser & { former: true }>> {
    const at = this.path(FORMER_FOLDER);
    const found: Array<DataUser & { former: true }> = [];
    for (const entry of (await readdir(at, { withFileTypes: true }).catch(() => [])).sort((a, b) =>
      a.name < b.name ? -1 : 1,
    )) {
      const settings = entry.isDirectory() ? await settingsIn(join(at, entry.name)) : null;
      if (settings && !('error' in settings) && settings.kind === USER_KIND && settings.account) {
        found.push({
          id: settings.id,
          name: settings.name,
          folder: entry.name,
          account: settings.account,
          settings: settings.settings ?? {},
          former: true,
        });
      }
    }
    return found;
  }

  /* What an id is of, of what can be deleted for good (FR-036): a user that was deleted with its data kept, a
     workspace, or a repository a workspace's file names. last says a workspace is the only one of a user. */
  async deletable(id: string): Promise<Deletable | undefined> {
    const former = await this.former();
    const gone = former.find(user => user.id === id);
    if (gone) {
      return { kind: 'former', user: gone };
    }
    for (const user of [...(await this.read()).users, ...former]) {
      const workspaces = await this.workspaces(user);
      for (const workspace of workspaces) {
        if (workspace.id === id) {
          return { kind: 'workspace', user, workspace, last: workspaces.length === 1 };
        }
        const repository = (await this.repositories(user, workspace)).find(one => one.id === id);
        if (repository) {
          return { kind: 'repository', user, workspace, repository };
        }
      }
    }
    return undefined;
  }
  /* the whole path of a repository's clone: in its workspace's folder, or where its file says it is outside */
  cloneOf(user: Owner, workspace: Pick<DataWorkspace, 'folder'>, repository: RepositoryDocument): string {
    return repository.outside ?? join(this.home(user), workspace.folder, repository.folder ?? '');
  }
  /* Deletes for good, and answers the paths that changed, from the root: a user that was deleted with its data kept;
     a workspace with every clone in it; or a repository: its file and its line, and its clone where that is in the
     workspace. A clone outside the data folder is not the data folder's to delete, and stays. */
  async deleteData(found: Deletable): Promise<string[]> {
    const gone = { recursive: true, force: true, maxRetries: 5 } as const;
    const without = async (folder: string, id: string): Promise<void> => {
      const { settings } = await this.kept(folder);
      const children = settings.children.filter(child => child.id !== id);
      if (children.length !== settings.children.length) {
        await writeWhole(join(this.path(folder), SETTINGS_FILE), Buffer.from(writeSettings({ ...settings, children })));
      }
    };
    const home = `${found.user.former ? FORMER_FOLDER : USERS_FOLDER}/${found.user.folder}`;
    if (found.kind === 'former') {
      await rm(this.path(home), gone);
      await without(FORMER_FOLDER, found.user.id);
      return [home, `${FORMER_FOLDER}/${SETTINGS_FILE}`];
    }
    const at = `${home}/${found.workspace.folder}`;
    if (found.kind === 'workspace') {
      await rm(this.path(at), gone);
      await without(home, found.workspace.id);
      return [at, `${home}/${SETTINGS_FILE}`];
    }
    const { file, repository } = found.repository;
    if (repository.folder) {
      await rm(join(this.path(at), repository.folder), gone);
    }
    await rm(join(this.path(at), file), { force: true });
    await without(at, found.repository.id);
    return [`${at}/${file}`, `${at}/${SETTINGS_FILE}`, ...(repository.folder ? [`${at}/${repository.folder}`] : [])];
  }

  /* the workspaces of a user, in the order they are entered */
  async workspaces(user: Owner): Promise<DataWorkspace[]> {
    const at = join(this.home(user));
    const settings = await settingsIn(at);
    if (!settings || 'error' in settings) {
      return [];
    }
    const found: DataWorkspace[] = [];
    for (const child of settings.children) {
      if (!child.folder) {
        continue;
      }
      const own = await settingsIn(join(at, child.folder));
      if (own && !('error' in own) && own.kind === WORKSPACE_KIND) {
        found.push({ id: own.id, name: own.name, folder: child.folder });
      }
    }
    return found;
  }

  /* The repositories a workspace's files name: each with where its clone is. A file that does not read is left out
     here, and is a row of the Problems where the folder is shown. */
  async repositories(
    user: Owner,
    workspace: Pick<DataWorkspace, 'folder'>,
  ): Promise<Array<{ id: string; name: string; file: string; repository: RepositoryDocument }>> {
    const at = join(this.home(user), workspace.folder);
    const settings = await settingsIn(at);
    if (!settings || 'error' in settings) {
      return [];
    }
    const found = [];
    for (const child of settings.children) {
      if (!child.file) {
        continue;
      }
      const text = await textOf(join(at, child.file));
      const read = text === null ? null : readRepository(text);
      if (read && !('error' in read) && read.identity.kind === REPOSITORY_KIND) {
        found.push({ id: read.identity.id, name: read.identity.name, file: child.file, repository: read.repository });
      }
    }
    return found;
  }

  /* A repository of a workspace: its file, which says the folder of the clone in the workspace or the whole path of
     a clone outside the data folder, entered in the workspace's file. */
  async addRepository(
    user: Owner,
    workspace: Pick<DataWorkspace, 'folder'>,
    name: string,
    where: { folder: string } | { outside: string },
  ): Promise<{ id: string; file: string }> {
    const parent = `${USERS_FOLDER}/${user.folder}/${workspace.folder}`;
    const taken = await readdir(this.path(parent)).catch(() => []);
    const file = newDiskName(slug(name) || 'repository', SETTINGS_FILE, taken);
    const id = this.newId();
    const text = writeRepository({ header: [], id, name, kind: REPOSITORY_KIND }, { ...where, added: this.now() });
    await writeTo(inFolder(this.path(parent), file), text, { flag: 'wx' });
    await this.enter(parent, { id, file });
    return { id, file };
  }

  /* How many repositories a workspace holds: those its files name, and every folder in it with a git of its own that
     no file names (the folder contract, section 6). */
  async repositoryCount(user: Owner, workspace: Pick<DataWorkspace, 'folder'>): Promise<number> {
    const at = join(this.home(user), workspace.folder);
    const named = await this.repositories(user, workspace);
    const folders = new Set(named.flatMap(one => one.repository.folder ?? []));
    let loose = 0;
    for (const entry of await readdir(at, { withFileTypes: true }).catch(() => [])) {
      if (
        entry.isDirectory() &&
        !folders.has(entry.name) &&
        (await stat(join(at, entry.name, '.git')).catch(() => null))
      ) {
        loose++;
      }
    }
    return named.length + loose;
  }

  /* another name for a workspace: its folder keeps its name, so that every clone in it stays where it is */
  async renameWorkspace(user: Owner, workspace: Pick<DataWorkspace, 'folder'>, name: string): Promise<void> {
    const at = join(this.home(user), workspace.folder);
    const settings = await settingsIn(at);
    if (!settings || 'error' in settings) {
      throw new Error(`The file of the workspace ${workspace.folder} cannot be read.`);
    }
    if (settings.name === name) {
      return;
    }
    await writeWhole(join(at, SETTINGS_FILE), Buffer.from(writeSettings({ ...settings, name })));
  }

  /* deletes a workspace: its folder with everything in it, the clones included, and its line in the user's file */
  async deleteWorkspace(user: Owner, workspace: Pick<DataWorkspace, 'id' | 'folder'>): Promise<void> {
    const parent = join(this.home(user));
    await rm(join(parent, workspace.folder), { recursive: true, force: true, maxRetries: 5 });
    const settings = await settingsIn(parent);
    if (!settings || 'error' in settings) {
      return;
    }
    const children = settings.children.filter(child => child.id !== workspace.id);
    if (children.length !== settings.children.length) {
      await writeWhole(join(parent, SETTINGS_FILE), Buffer.from(writeSettings({ ...settings, children })));
    }
  }

  /* the whole path of a workspace's folder */
  folderOf(user: Owner, workspace: Pick<DataWorkspace, 'folder'>): string {
    return join(this.home(user), workspace.folder);
  }

  /* a new workspace of a user: a folder with its .adp, entered in the user's file */
  async addWorkspace(user: Owner, name: string): Promise<DataWorkspace> {
    const parent = `${USERS_FOLDER}/${user.folder}`;
    const folder = await this.named(parent, name, 'workspace');
    const id = this.newId();
    await mkdir(join(this.path(parent), folder));
    await writeTo(inFolder(this.path(parent), folder, SETTINGS_FILE), writeSettings(level(id, name, WORKSPACE_KIND)), {
      flag: 'wx',
    });
    await this.enter(parent, { id, folder });
    return { id, name, folder };
  }
}
