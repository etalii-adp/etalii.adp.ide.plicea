/* How far the program is set up (spec 101, research R3, R6, R7): whether there is an administrator, and which folder
   holds the data of all users. The administrator is the one account of accounts of its own, kept under admin/ of the
   system's data folder; admin.yaml beside it names the data folder. Neither is in a repository, and neither is in the
   data folder. Until both are there and the folder can be used, the user portal is not open. */
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { constants, inFolder, mayUse, readText, readdir, statIfThere } from '../../../files';
import { parse, stringify } from 'yaml';
import { Refused } from '../../../storage/backend';
import { readSettings } from '../../../disk/write-settings';
import { SETTINGS_FILE } from '../../../storage/rules/names-and-paths';
import { Accounts, type Account, type Clock, type SignInName } from '../accounts';
import { readKept, writeKept, type Folders } from '../system';
import { DataFolder } from './data-folder-class';
import { ignored } from '../../../log';

/* the kind of the root of a data folder (contracts/data-folder.md, section 1) */
export const PORTAL = 'adp/admin-portal';

/* what the administrator signs in with: a name, as a person types one */
export const ADMIN_NAME: SignInName = {
  valid: text => text.length > 0 && text.length <= 64 && !/[\s\p{Cc}]/u.test(text),
  enter: 'Enter a name to sign in with, without spaces.',
  taken: () => 'This portal has an administrator already.',
  none: text => `${text || 'That name'} is not the administrator of this portal.`,
};

export type SetUpState = 'set-up' | 'folder' | 'ready';

const folderRefused = (why: string): Refused => new Refused('folder', why);

/* Whether a folder can hold the data of all users, and what it is then: not there yet, empty, or a data folder already.
   Anything else is refused in words (contracts/admin-service.md, SetUp). */
export async function folderFor(given: string): Promise<{ folder: string; holds: 'nothing' | 'data' }> {
  const typed = given.trim();
  /* a whole path is taken as it leads, without any .. in it */
  const folder = isAbsolute(typed) ? resolve(typed) : typed;
  if (!folder) {
    throw folderRefused('Enter the folder in which the data of all users is kept.');
  }
  if (!isAbsolute(folder)) {
    throw folderRefused(`${folder} is not a whole path. Enter the folder as your computer names it.`);
  }
  const found = await statIfThere(folder);
  if (!found) {
    return { folder, holds: 'nothing' };
  }
  if (!found.isDirectory()) {
    throw folderRefused(`${folder} is a file, and a folder is needed.`);
  }
  try {
    await mayUse(folder, constants.R_OK | constants.W_OK);
  } catch {
    throw folderRefused(`${folder} cannot be read and written by the program.`);
  }
  const names = await readdir(folder);
  if (!names.length) {
    return { folder, holds: 'nothing' };
  }
  const text = await readText(inFolder(folder, SETTINGS_FILE)).catch(ignored('workspace/setup'));
  const read = text === undefined ? undefined : readSettings(text);
  if (read && !('error' in read) && read.settings.kind.split('@')[0] === PORTAL) {
    return { folder, holds: 'data' };
  }
  throw folderRefused(
    `${folder} holds files that are not a data folder's. Name an empty folder, a folder that is not there yet, or a data folder.`,
  );
}

/* Sets up the data folder of an administration, and says what went wrong where it could not. */
export class SetUp {
  private folder = '';
  private problem = '';
  private held?: DataFolder | undefined;
  /* what is taken into a data folder when it is made: what the computer had before (research R8). Whoever holds the
     accounts of the user portal says it; it answers whether it wrote anything */
  fill: (data: DataFolder) => Promise<boolean> = () => Promise.resolve(false);

  private readonly file: string;
  readonly accounts: Accounts;
  readonly offered: string;
  private readonly newId: () => string;

  private constructor(file: string, accounts: Accounts, offered: string, newId: () => string) {
    this.file = file;
    this.accounts = accounts;
    this.offered = offered;
    this.newId = newId;
  }

  /* what the system's data folder says of the set-up; `passwordCost` as Accounts has it, smaller where nobody types
     the password (the online version) */
  static async open(folders: Folders, clock: Clock, newId: () => string, passwordCost?: number): Promise<SetUp> {
    const made = new SetUp(
      join(folders.data, 'admin.yaml'),
      /* Aikido takes every call named open for one that opens a file. This one makes the accounts of a folder of the
         system's own, by a name that is fixed here.
         nosemgrep: AIK_ts_generic_path_traversal */
      await Accounts.open(join(folders.data, 'admin'), clock, ADMIN_NAME, passwordCost),
      join(folders.data, 'data'),
      newId,
    );
    const text = await readKept(made.file);
    const kept = (text ? parse(text) : null) as { dataFolder?: unknown } | null;
    if (typeof kept?.dataFolder === 'string') {
      await made.take(kept.dataFolder);
    }
    return made;
  }

  get state(): SetUpState {
    if (!this.accounts.any) {
      return 'set-up';
    }
    return this.folder ? 'ready' : 'folder';
  }
  /* true once the user portal may answer */
  get ready(): boolean {
    return this.state === 'ready';
  }
  get dataFolder(): string {
    return this.folder;
  }
  /* the data folder, to read and to add to, once one is chosen and can be used */
  get data(): DataFolder | undefined {
    return this.held;
  }
  /* why the data folder that was chosen cannot be used, where it cannot */
  get folderProblem(): string {
    return this.problem;
  }

  /* the folder that was chosen, held as the data folder where it still is one */
  private async take(folder: string): Promise<void> {
    try {
      const { holds } = await folderFor(folder);
      if (holds !== 'data') {
        throw folderRefused(`${folder} is no data folder any more.`);
      }
      this.folder = folder;
      this.held = DataFolder.at(folder, this.newId);
      this.problem = '';
    } catch (error) {
      this.folder = '';
      this.held = undefined;
      this.problem = error instanceof Refused ? error.message : `${folder} cannot be read.`;
    }
  }

  /* makes a folder the data folder: what it lacks of one is written and committed in the administrator's name
     (data-folder.ts), and admin.yaml names it */
  private async choose(given: string, administrator: string): Promise<void> {
    const { folder } = await folderFor(given);
    let data: DataFolder;
    try {
      data = await DataFolder.make(
        folder,
        { administrator, scratch: join(dirname(this.file), 'admin', 'scratch'), newId: this.newId },
        made => this.fill(made),
      );
    } catch (error) {
      if (error instanceof Refused) {
        throw error;
      }
      throw folderRefused(`${folder} cannot be made: ${error instanceof Error ? error.message : String(error)}`);
    }
    await writeKept(this.file, stringify({ dataFolder: folder }));
    this.folder = folder;
    this.held = data;
    this.problem = '';
  }

  /* The set-up: the administrator and the data folder, or nothing at all. The folder is checked before the
     administrator is made, so a folder that is refused leaves the program as it was. */
  async setUp(name: string, password: string, folder: string): Promise<Account> {
    if (this.accounts.any) {
      throw new Refused('done', 'This portal is set up already. Sign in as its administrator.');
    }
    if (!ADMIN_NAME.valid(name.trim())) {
      throw new Refused('incomplete', ADMIN_NAME.enter);
    }
    if (!password) {
      throw new Refused('incomplete', 'Enter a password.');
    }
    await folderFor(folder);
    await this.choose(folder, name.trim());
    return this.accounts.create(name, name, password);
  }

  /* another data folder, where the one that was chosen cannot be used */
  async chooseFolder(folder: string): Promise<void> {
    if (this.state !== 'folder') {
      throw new Refused('done', 'The data folder of this portal is chosen, and can be used.');
    }
    await this.choose(folder, this.accounts.all[0]?.name ?? 'administrator');
  }
}
