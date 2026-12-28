/* The users, workspaces and repositories of a data folder: read, added and written. */
import { inFolder, mkdir, readBytes, readdir, rm, writeTo } from '../../../../files';
import type { AccountLine, Entry, KeptSettings, Settings } from '../../../../platform/adp-file';
import {
  DEFAULT_WORKSPACE,
  type DataUser,
  type DataWorkspace,
  type Deletable,
  FORMER_FOLDER,
  type Owner,
  type Problem,
  REPOSITORY_KIND,
  USERS_FOLDER,
  USER_KIND,
  WORKSPACE_KIND,
  level,
  sameEmail,
  settingsIn,
  textOf,
} from '../data-folder';
import { writeWhole } from '../../files/write';
import { join } from 'node:path';
import { SETTINGS_FILE, slug } from '../../../../storage/rules/names-and-paths';
import { readSettings, writeSettings } from '../../../../disk/write-settings';
import { newDiskName } from '../../../../disk/names';
import { textOrder } from '../../../../platform/texts/order';
import { ignored } from '../../../../log';
import { versionOf } from '../../files/text';
import { type RepositoryDocument, readRepository, writeRepository } from '../../../../disk/repository';

/** The users, workspaces and repositories of a data folder: read, added and written. */
export abstract class KeptData {
  readonly root: string;
  protected readonly newId: () => string;
  protected readonly now: () => string;
  protected constructor(root: string, newId: () => string, now: () => string) {
    this.root = root;
    this.newId = newId;
    this.now = now;
  }
  /* a folder of the data folder by its path from the root, with / between its folders */
  protected path(folder: string): string {
    return folder ? inFolder(this.root, ...folder.split('/')) : this.root;
  }
  /* Enters an element in the .adp of a folder, as one new line, where it is not entered. Answers whether the file was
     written. */
  protected async enter(folder: string, entry: Entry): Promise<boolean> {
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
  protected async named(folder: string, name: string, otherwise: string): Promise<string> {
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
  protected async kept(folder: string): Promise<{ settings: Settings; base: string }> {
    const bytes = await readBytes(inFolder(this.path(folder), SETTINGS_FILE)).catch(
      ignored('workspace/data-folder-class'),
    );
    const read = bytes ? readSettings(bytes.toString('utf8')) : null;
    if (!bytes || !read || 'error' in read) {
      throw new Error(`${folder || 'The data folder'} has no settings that can be read.`);
    }
    return { settings: read.settings, base: versionOf(bytes) };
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
  protected home(user: Owner): string {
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
      const read = text === undefined ? undefined : readRepository(text);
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
