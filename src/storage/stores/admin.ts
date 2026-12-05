/* Admin: what the administration portal has and no project has (spec 101). In this version: how far the program is
   set up, and the set-up itself. The administrator signs in through the identity store. */
import { Admin, AdminState } from '../gen/adp/storage/v1/admin_pb';
import type { Link } from '../link';
import { session } from '../local';

/* how far a program is set up, as a page asks for it */
export type SetUpState = 'set-up' | 'folder' | 'ready';
const STATES: Record<number, SetUpState> = {
  [AdminState.SET_UP]: 'set-up',
  [AdminState.FOLDER]: 'folder',
  [AdminState.READY]: 'ready',
};

export class AdminStore {
  state: SetUpState = 'ready';
  /* the folder the set-up offers for the data of all users */
  offeredFolder = '';
  /* why the data folder that was chosen cannot be used, in the state folder */
  folderProblem = '';
  /* told to the administrator who is signed in alone */
  dataFolder = '';
  userPortal = '';

  constructor(private readonly link: Link) {}

  async load(): Promise<void> {
    const read = await this.link.call(Admin.method.read, {});
    this.state = STATES[read.state] ?? 'ready';
    this.offeredFolder = read.offeredFolder;
    this.folderProblem = read.folderProblem;
    this.dataFolder = read.dataFolder;
    this.userPortal = read.userPortal;
  }
  /* makes the administrator and takes the data folder, with the code only the person at the computer reads, and signs
     the administrator in; refused with the reason */
  async setUp(name: string, password: string, startCode: string, folder: string, keep: boolean): Promise<void> {
    const signed = await this.link.call(Admin.method.setUp, { name, password, startCode, folder, keep });
    if (signed.session) session.set(signed.session, keep);
    await this.load();
  }
  /* names another data folder where the chosen one cannot be used */
  async chooseFolder(startCode: string, folder: string): Promise<void> {
    await this.link.call(Admin.method.chooseFolder, { startCode, folder });
    await this.load();
  }
}
