/* Admin: what the administration portal has and no project has (spec 101): how far the program is set up, the set-up
   itself, and what is done with a user that is no change of a file alone. The administrator signs in through the
   identity store. */
import { fromBinary } from '@bufbuild/protobuf';
import { Admin, AdminState, UsersChangedSchema, UserState } from '../gen/adp/storage/v1/admin_pb';
import type { Link } from '../link';
import { session } from '../local';

/* how far a program is set up, as a page asks for it */
export type SetUpState = 'set-up' | 'folder' | 'ready';
const STATES: Record<number, SetUpState> = {
  [AdminState.SET_UP]: 'set-up',
  [AdminState.FOLDER]: 'folder',
  [AdminState.READY]: 'ready',
};

/* what is known of a user beside its file: nothing of it authenticates */
export interface UserFacts {
  /* when the user last signed in, as a time in UTC; empty where it never did */
  lastSignIn: string;
  openSignIns: number;
  workspaces: number;
  repositories: number;
  /* false for a user without a password, who cannot sign in until one is set */
  canSignIn: boolean;
}

export class AdminStore {
  /* what is known of each user, by its id, once loadUsers read it; kept as the backend tells what changed */
  readonly users = new Map<string, UserFacts>();
  private usersRevision = 0;
  private usersRead = false;
  state: SetUpState = 'ready';
  /* the folder the set-up offers for the data of all users */
  offeredFolder = '';
  /* why the data folder that was chosen cannot be used, in the state folder */
  folderProblem = '';
  /* told to the administrator who is signed in alone */
  dataFolder = '';
  userPortal = '';

  constructor(private readonly link: Link) {
    /* what changed of the users, whoever changed it: taken once the users were read, and read again after a gap */
    link.listen(
      'Admin',
      '',
      event => {
        if (!this.usersRead || event.revision <= this.usersRevision) return;
        if (event.revision > this.usersRevision + 1) {
          link.busy(this.loadUsers());
          return;
        }
        this.usersRevision = event.revision;
        const told = fromBinary(UsersChangedSchema, event.changes);
        for (const { userId, ...facts } of told.users) this.users.set(userId, facts);
        for (const id of told.gone) this.users.delete(id);
      },
      () => (this.usersRead ? this.loadUsers() : Promise.resolve()),
    );
  }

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

  /* reads what is known of every user */
  async loadUsers(): Promise<void> {
    const read = await this.link.call(Admin.method.readUsers, {});
    this.users.clear();
    for (const { userId, ...facts } of read.users) this.users.set(userId, facts);
    this.usersRevision = read.revision;
    this.usersRead = true;
  }
  /* a new user, with the workspace every user starts with: the id of its item in the data folder */
  async addUser(name: string, email: string, password: string): Promise<string> {
    return (await this.link.call(Admin.method.addUser, { name, email, password })).userId;
  }
  /* another name, email or state for a user; what is left out stays */
  async setAccount(userId: string, to: { name?: string; email?: string; state?: 'active' | 'locked' }): Promise<void> {
    await this.link.call(Admin.method.setAccount, {
      userId,
      name: to.name,
      email: to.email,
      state: to.state === undefined ? undefined : to.state === 'locked' ? UserState.LOCKED : UserState.ACTIVE,
    });
  }
  async setUserPassword(userId: string, password: string): Promise<void> {
    await this.link.call(Admin.method.setUserPassword, { userId, password });
  }
  /* ends every sign-in of a user: how many ended */
  async endSignIns(userId: string): Promise<number> {
    return (await this.link.call(Admin.method.endSignIns, { userId })).ended;
  }
  /* takes a user away, with its workspaces and repositories or keeping them without a user */
  async deleteUser(userId: string, withData: boolean): Promise<void> {
    await this.link.call(Admin.method.deleteUser, { userId, withData });
  }
}
