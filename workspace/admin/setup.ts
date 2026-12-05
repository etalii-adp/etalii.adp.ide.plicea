/* How far the program is set up (spec 101, research R3, R6, R7): whether there is an administrator, and which folder
   holds the data of all users. The administrator is the one account of accounts of its own, kept under admin/ of the
   system's data folder; admin.yaml beside it names the data folder. Neither is in a repository, and neither is in the
   data folder. Until both are there and the folder can be used, the user portal is not open. */
import { access, constants, mkdir, readdir, readFile, stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { parse, stringify } from 'yaml';
import { Refused } from '../../src/storage/backend';
import { readSettings } from '../../src/storage/disk/settings';
import { SETTINGS_FILE } from '../../src/storage/rules';
import { Accounts, type Account, type Clock, type SignInName } from '../accounts';
import { readKept, writeKept, type Folders } from '../system';

/* the kind of the root of a data folder (contracts/data-folder.md, section 1) */
export const PORTAL = 'adp/admin-portal';
const PORTAL_VERSION = '0.0.1';

/* what the administrator signs in with: a name, as a person types one */
export const ADMIN_NAME: SignInName = {
  valid: text => text.length > 0 && text.length <= 64 && !/[\s\p{Cc}]/u.test(text),
  enter: 'Enter a name to sign in with, without spaces.',
  taken: () => 'This portal has an administrator already.',
  none: text => `${text || 'That name'} is not the administrator of this portal.`,
};

export type SetUpState = 'set-up' | 'folder' | 'ready';

const folderRefused = (why: string): Refused => new Refused('folder', why);

/* the settings of the root of a data folder that is made */
const rootSettings = (id: string): string => `id: ${id}\nname: "Administration"\nkind: ${PORTAL}@${PORTAL_VERSION}\n`;

/* Whether a folder can hold the data of all users, and what it is then: not there yet, empty, or a data folder already.
   Anything else is refused in words (contracts/admin-service.md, SetUp). */
export async function folderFor(given: string): Promise<{ folder: string; holds: 'nothing' | 'data' }> {
  const folder = given.trim();
  if (!folder) throw folderRefused('Enter the folder in which the data of all users is kept.');
  if (!isAbsolute(folder))
    throw folderRefused(`${folder} is not a whole path. Enter the folder as your computer names it.`);
  const found = await stat(folder).catch(() => null);
  if (!found) return { folder, holds: 'nothing' };
  if (!found.isDirectory()) throw folderRefused(`${folder} is a file, and a folder is needed.`);
  try {
    await access(folder, constants.R_OK | constants.W_OK);
  } catch {
    throw folderRefused(`${folder} cannot be read and written by the program.`);
  }
  const names = await readdir(folder);
  if (!names.length) return { folder, holds: 'nothing' };
  const text = await readFile(join(folder, SETTINGS_FILE), 'utf8').catch(() => null);
  const read = text === null ? null : readSettings(text);
  if (read && !('error' in read) && read.settings.kind.split('@')[0] === PORTAL) return { folder, holds: 'data' };
  throw folderRefused(
    `${folder} holds files that are not a data folder's. Name an empty folder, a folder that is not there yet, or a data folder.`,
  );
}

export class SetUp {
  private folder = '';
  private problem = '';

  private constructor(
    private readonly file: string,
    readonly accounts: Accounts,
    readonly offered: string,
    private readonly newId: () => string,
  ) {}

  /* what the system's data folder says of the set-up */
  static async open(folders: Folders, clock: Clock, newId: () => string): Promise<SetUp> {
    const made = new SetUp(
      join(folders.data, 'admin.yaml'),
      await Accounts.open(join(folders.data, 'admin'), clock, ADMIN_NAME),
      join(folders.data, 'data'),
      newId,
    );
    const text = await readKept(made.file);
    const kept = (text ? parse(text) : null) as { dataFolder?: unknown } | null;
    if (typeof kept?.dataFolder === 'string') await made.take(kept.dataFolder);
    return made;
  }

  get state(): SetUpState {
    if (!this.accounts.any) return 'set-up';
    return this.folder ? 'ready' : 'folder';
  }
  /* true once the user portal may answer */
  get ready(): boolean {
    return this.state === 'ready';
  }
  get dataFolder(): string {
    return this.folder;
  }
  /* why the data folder that was chosen cannot be used, where it cannot */
  get folderProblem(): string {
    return this.problem;
  }

  /* the folder that was chosen, held as the data folder where it still is one */
  private async take(folder: string): Promise<void> {
    try {
      const { holds } = await folderFor(folder);
      if (holds !== 'data') throw folderRefused(`${folder} is no data folder any more.`);
      this.folder = folder;
      this.problem = '';
    } catch (error) {
      this.folder = '';
      this.problem = error instanceof Refused ? error.message : `${folder} cannot be read.`;
    }
  }

  /* makes a folder the data folder: its root's settings where it holds none, and its name in admin.yaml */
  private async choose(given: string): Promise<void> {
    const { folder, holds } = await folderFor(given);
    if (holds === 'nothing') {
      try {
        await mkdir(folder, { recursive: true });
        await writeKept(join(folder, SETTINGS_FILE), rootSettings(this.newId()));
      } catch (error) {
        throw folderRefused(`${folder} cannot be made: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    await writeKept(this.file, stringify({ dataFolder: folder }));
    this.folder = folder;
    this.problem = '';
  }

  /* The set-up: the administrator and the data folder, or nothing at all. The folder is checked before the
     administrator is made, so a folder that is refused leaves the program as it was. */
  async setUp(name: string, password: string, folder: string): Promise<Account> {
    if (this.accounts.any) throw new Refused('done', 'This portal is set up already. Sign in as its administrator.');
    if (!ADMIN_NAME.valid(name.trim())) throw new Refused('incomplete', ADMIN_NAME.enter);
    if (!password) throw new Refused('incomplete', 'Enter a password.');
    await folderFor(folder);
    await this.choose(folder);
    return this.accounts.create(name, name, password);
  }

  /* another data folder, where the one that was chosen cannot be used */
  async chooseFolder(folder: string): Promise<void> {
    if (this.state !== 'folder')
      throw new Refused('done', 'The data folder of this portal is chosen, and can be used.');
    await this.choose(folder);
  }
}
