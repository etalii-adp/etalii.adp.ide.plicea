/* Admin: what the administration portal has and no project has (spec 101): how far the program is set up, the set-up
   itself, and what is done with a user that is no change of a file alone. The administrator signs in through the
   identity store. */
import { fromBinary } from '@bufbuild/protobuf';
import {
  Admin,
  AdminChangesSchema,
  AdminState,
  CheckedOutKind,
  SizeState,
  UserState,
  type Size,
} from '../gen/adp/storage/v1/admin_pb';
import type { Link } from '../link';
import { session } from '../local/session-kept';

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
  /* what the user's file says of it: its name, its email, whether it is locked out, and when it was made */
  name: string;
  email: string;
  state: string;
  created: string;
  /* the settings the user keeps that belong to no project, each as its text */
  settings: Record<string, string>;
}

/* the git the program runs (the Git page of the Settings): the path the administrator set, the git that runs, its
   version, what is wrong with it, and how git is installed from here ('windows', 'macos' or nothing) */
export interface GitInfo {
  path: string;
  found: string;
  version: string;
  problem: string;
  installer: string;
  installHint: string;
}
const gitInfo = (read: GitInfo): GitInfo => ({
  path: read.path,
  found: read.found,
  version: read.version,
  problem: read.problem,
  installer: read.installer,
  installHint: read.installHint,
});

/* what a folder takes on disk, as far as it is counted */
export interface SizeInfo {
  /* gone: its folder is not there, or went while it was counted */
  state: 'counting' | 'done' | 'stopped' | 'gone';
  bytes: number;
  files: number;
  /* when the count ended, as a time in UTC; empty while it is counted */
  at: string;
}
const SIZE_STATES: Record<number, SizeInfo['state']> = {
  [SizeState.COUNTING]: 'counting',
  [SizeState.DONE]: 'done',
  [SizeState.STOPPED]: 'stopped',
  [SizeState.GONE]: 'gone',
};
const CHECKED_OUT: Record<number, 'branch' | 'tag' | 'commit'> = {
  [CheckedOutKind.BRANCH]: 'branch',
  [CheckedOutKind.TAG]: 'tag',
  [CheckedOutKind.COMMIT]: 'commit',
};
/* the details of git of a repository, with every address as it is shown: without what authenticates */
export type RepositoryInfo =
  /* the folder is not there or holds no repository; where the clone is, where that is outside the data folder */
  | { repository: false; outside: string }
  | {
      repository: true;
      outside: string;
      remotes: Array<{ name: string; fetch: string; push: string }>;
      checkedOut: { kind: 'branch' | 'tag' | 'commit'; name: string };
      /* none in a repository that has no commit yet */
      lastCommit: { hash: string; author: string; date: string; subject: string } | undefined;
      upstream: string;
      ahead: number;
      behind: number;
      changedFiles: number;
      branches: string[];
    };

/* What the administration portal holds and no project does: the sizes, the users and their settings, as the backend
   tells them. */
export class AdminStore {
  /* every size that is known, by the id of the repository or the workspace, once loadSizes read them */
  readonly sizes = new Map<string, SizeInfo>();
  private sizesRead = false;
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

  private readonly link: Link;

  constructor(link: Link) {
    this.link = link;

    /* what changed of the users, whoever changed it: taken once the users were read, and read again after a gap */
    link.listen(
      'Admin',
      '',
      event => {
        if (!(this.usersRead || this.sizesRead) || event.revision <= this.usersRevision) {
          return;
        }
        if (event.revision > this.usersRevision + 1) {
          link.busy(this.reread());
          return;
        }
        this.usersRevision = event.revision;
        const told = fromBinary(AdminChangesSchema, event.changes);
        if (this.usersRead) {
          for (const { userId, ...facts } of told.users?.users ?? []) {
            this.users.set(userId, facts);
          }
          for (const id of told.users?.gone ?? []) {
            this.users.delete(id);
          }
        }
        if (this.sizesRead && told.size?.size) {
          this.took(told.size.size);
        }
      },
      () => this.reread(),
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
    if (signed.session) {
      session.set(signed.session, keep);
    }
    await this.load();
  }
  /* names another data folder where the chosen one cannot be used */
  async chooseFolder(startCode: string, folder: string): Promise<void> {
    await this.link.call(Admin.method.chooseFolder, { startCode, folder });
    await this.load();
  }

  private took(size: Size): void {
    this.sizes.set(size.id, {
      state: SIZE_STATES[size.state] ?? 'gone',
      bytes: Number(size.bytes),
      files: Number(size.files),
      at: size.at,
    });
  }
  /* what was read is read again, after a gap in what was told */
  private async reread(): Promise<void> {
    if (this.usersRead) {
      await this.loadUsers();
    }
    if (this.sizesRead) {
      await this.loadSizes();
    }
  }
  /* reads every size that is known */
  async loadSizes(): Promise<void> {
    const read = await this.link.call(Admin.method.readSizes, {});
    this.sizes.clear();
    for (const size of read.sizes) {
      this.took(size);
    }
    this.usersRevision = read.revision;
    this.sizesRead = true;
  }
  /* counts what the folder of a repository or a workspace takes on disk; how far it is arrives in sizes */
  async calculateSize(id: string): Promise<void> {
    if (!this.sizesRead) {
      await this.loadSizes();
    }
    await this.link.call(Admin.method.calculateSize, { id });
  }
  async stopSize(id: string): Promise<void> {
    await this.link.call(Admin.method.stopSize, { id });
  }
  /* the details of git of a repository, by the id of its item */
  async repository(repositoryId: string): Promise<RepositoryInfo> {
    const read = await this.link.call(Admin.method.readRepository, { repositoryId });
    if (!read.repository) {
      return { repository: false, outside: read.outside };
    }
    return {
      repository: true,
      outside: read.outside,
      remotes: read.remotes.map(({ name, fetch, push }) => ({ name, fetch, push })),
      checkedOut: { kind: CHECKED_OUT[read.checkedOutKind] ?? 'commit', name: read.checkedOut },
      lastCommit: read.lastHash
        ? { hash: read.lastHash, author: read.lastAuthor, date: read.lastDate, subject: read.lastSubject }
        : undefined,
      upstream: read.upstream,
      ahead: read.ahead,
      behind: read.behind,
      changedFiles: read.changedFiles,
      branches: [...read.branches],
    };
  }
  /* deletes a workspace, a repository or a user that was deleted with its data kept, for good */
  async deleteData(id: string): Promise<void> {
    await this.link.call(Admin.method.deleteData, { id });
    this.sizes.delete(id);
  }

  /* the git the program runs */
  async readGit(): Promise<GitInfo> {
    return gitInfo(await this.link.call(Admin.method.readGit, {}));
  }
  /* what the git at a path is, or the one the program finds where the path is empty; nothing is kept */
  async testGit(path: string): Promise<GitInfo> {
    return gitInfo(await this.link.call(Admin.method.testGit, { path }));
  }
  /* keeps the path of the git the program runs; empty: the one it finds */
  async setGitPath(path: string): Promise<GitInfo> {
    return gitInfo(await this.link.call(Admin.method.setGitPath, { path }));
  }
  /* downloads and installs git, and says what was done and which git runs then; before a sign-in with the start code */
  async installGit(startCode = ''): Promise<{ message: string; git: GitInfo | undefined }> {
    const done = await this.link.call(Admin.method.installGit, { startCode });
    return { message: done.message, git: done.git && gitInfo(done.git) };
  }

  /* reads what is known of every user */
  async loadUsers(): Promise<void> {
    const read = await this.link.call(Admin.method.readUsers, {});
    this.users.clear();
    for (const { userId, ...facts } of read.users) {
      this.users.set(userId, facts);
    }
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
