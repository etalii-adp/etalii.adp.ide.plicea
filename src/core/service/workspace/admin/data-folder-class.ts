/* The folder the administration keeps its users and workspaces in, as a repository of its own. */
import {
  ATTRIBUTES,
  BRANCH,
  DEFAULT_WORKSPACE,
  type DataUser,
  type DataWorkspace,
  FIRST_COMMIT,
  FORMER_FOLDER,
  FORMER_NAME,
  IGNORED,
  type Making,
  type Owner,
  PORTAL_KIND,
  USERS_FOLDER,
  USERS_KIND,
  USER_KIND,
  WORKSPACE_KIND,
  administratorEmail,
  isFolder,
  level,
  settingsIn,
  textOf,
} from './data-folder';
import { join } from 'node:path';
import { inFolder, mkdir, readdir, rm, statIfThere, writeTo } from '../../../files';
import { ATTRIBUTES_FILE, IGNORE_FILE } from '../../../disk/root-files';
import { SETTINGS_FILE, slug } from '../../../storage/rules/names-and-paths';
import { writeSettings } from '../../../disk/write-settings';
import { commitOwn, init } from '../../../git/program/repository';
import { changing } from '../../../git/program/run';
import type { AccountLine, Settings } from '../../../platform/adp-file';
import { type Step, writeWhole } from '../files/write';
import { newDiskName } from '../../../disk/names';
import { KeptData } from './data-folder/data-folder-kept';

/* The data folder of an administration: where it is, and what it holds of the users, the projects and the settings. */
export class DataFolder extends KeptData {
  private constructor(root: string, newId: () => string, now: () => string) {
    super(root, newId, now);
  }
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
    if ((await textOf(join(root, IGNORE_FILE))) === undefined) {
      await write(IGNORE_FILE, IGNORED.join('\n') + '\n');
    }
    if ((await textOf(join(root, ATTRIBUTES_FILE))) === undefined) {
      await write(ATTRIBUTES_FILE, ATTRIBUTES + '\n');
    }
    const users = await settingsIn(join(root, USERS_FOLDER));
    const usersId = users && !('error' in users) ? users.id : newId();
    if (!users) {
      await write(`${USERS_FOLDER}/${SETTINGS_FILE}`, writeSettings(level(usersId, 'Users', USERS_KIND)));
    }
    if ((await textOf(join(root, SETTINGS_FILE))) === undefined) {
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
    to: { name?: string | undefined; email?: string | undefined; state?: AccountLine['state'] | undefined },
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
  /* How many repositories a workspace holds: those its files name, and every folder in it with a git of its own that
     no file names (the folder contract, section 6). */
  async repositoryCount(user: Owner, workspace: Pick<DataWorkspace, 'folder'>): Promise<number> {
    const at = join(this.home(user), workspace.folder);
    const named = await this.repositories(user, workspace);
    const folders = new Set(named.flatMap(one => one.repository.folder ?? []));
    let loose = 0;
    for (const entry of await readdir(at, { withFileTypes: true }).catch(() => [])) {
      if (entry.isDirectory() && !folders.has(entry.name) && (await statIfThere(join(at, entry.name, '.git')))) {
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
}
