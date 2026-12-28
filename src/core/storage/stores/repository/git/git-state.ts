/* What git said of a repository, with its branches, remotes and shelf. */
import { OWN_NAME, READING, named, sent, vcs } from '../git-names';
import type {
  Change,
  Changelist,
  CheckoutWay,
  GitRef,
  GitRemote,
  LinkedRepository,
  Outgoing,
  Shelved,
  UpdateInfo,
} from '../../../views/git';
import type { Commit, FileNamed, FileOf, Item, LogFilter } from '../../../views';
import { Git, type GitCommit, type GitSnapshot, GitSnapshotSchema } from '../../../gen/adp/storage/v1/git_pb';
import type { Link, ProjectCall } from '../../../link';
import type { SolutionStore } from '../../solution';
import { REMOTE_LIMIT_MS } from '../../../backend';
import type { Done } from '../../../views/documents';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../rules/names-and-paths';

/** What git said of a repository, with its branches, remotes and shelf. */
export abstract class GitState {
  protected abstract take(snapshot: GitSnapshot): void;
  revision = 0;
  /* whether git said anything yet: the page is drawn before it did (load beside the rest, storage/index.ts) */
  known = false;
  /* the branch that is checked out, or the commit where none is, as it shows */
  branch = '';
  /* true where a tag or a commit is checked out, and no branch */
  detached = false;
  upstream = '';
  /* commits not pushed, and not pulled */
  ahead = 0;
  behind = 0;
  /* what the repository is in the middle of, in a word, or nothing; and which one it is, where it is one of a link
     that is changed here */
  operation = '';
  protected operationRoot = '';
  /* when the remotes were last asked, in a few words */
  fetched = '';
  /* why git cannot be asked, where it cannot, and that it is being asked until it answered first */
  unavailable = READING;
  /* why no git can be run on the computer of the program, or why its git will not do; empty where it can */
  gitMissing = '';
  refs: readonly GitRef[] = [];
  /* where the repository goes; none where it was never told (spec 106) */
  remotes: readonly GitRemote[] = [];
  /* the repositories the links of the project read beside its own, each a root of its own (FR-041) */
  linked: readonly LinkedRepository[] = [];
  /* the branches the person checked out lately, the last first, without the one that is checked out */
  recent: readonly string[] = [];
  /* the log as far as it is read, newest first, kept to what keepLogTo said, and whether it has more */
  commits: readonly Commit[] = [];
  more = false;
  /* the people who commit to the project: who the storage says, and every author of a commit the log showed */
  people: readonly string[] = [];
  protected said: readonly string[] = [];
  private readonly authors = new Set<string>();
  /* the files that are changed, by the item they are of, and the files git does not track */
  changes: readonly Change[] = [];
  unversioned: readonly Change[] = [];
  changelists: readonly Changelist[] = [];
  /* the changes that are set aside, the newest first */
  shelf: readonly Shelved[] = [];
  /* what the last update here brought in, until it is forgotten; null where there was none */
  updateInfo: UpdateInfo | null = null;
  /* a commit message to start from, and the ones the person committed with */
  suggestedMessage = '';
  recentMessages: readonly string[] = [];
  /* the message of the commit that is checked out, which an amended commit starts from */
  lastMessage = '';
  protected ignored = new Map<string, boolean>();
  protected last: GitSnapshot | undefined;
  protected log: readonly GitCommit[] = [];
  /* what the log that is here was read for: where every branch and tag is */
  protected logOf = '';
  /* what the log is kept to, what its next part is asked with, and how often it was read from its start: a part that
     arrives for a log that was read anew since is not this log's */
  protected kept: LogFilter & { root: string; every: boolean } = {
    root: '',
    every: false,
    branch: '',
    author: '',
    text: '',
    days: 0,
  };
  protected next = '';
  protected asked = 0;
  /* the last reading of the log from its start */
  protected newest: Promise<void> = Promise.resolve();
  protected further: Promise<void> | null = null;
  protected readonly call: ProjectCall;
  protected readonly reading: ProjectCall;
  /* what has git talk to the remote, which takes as long as the remote and the network do */
  protected readonly remote: ProjectCall;
  /* reads it again */
  readonly load: () => Promise<void>;
  /* reads it the first time for a page that is drawn meanwhile: what this reads, the log with it, is nothing a page
     waits for that waits for its items (Link.idle) */
  readonly loadBeside: () => Promise<void>;
  protected beside: Array<Promise<void>> | null = null;
  protected readonly link: Link;
  protected readonly solution: SolutionStore;
  constructor(link: Link, projectId: string, solution: SolutionStore) {
    this.link = link;
    this.solution = solution;

    this.call = link.of(projectId);
    this.reading = link.of(projectId, true);
    this.remote = link.of(projectId, false, REMOTE_LIMIT_MS);
    const read = link.snapshots(
      'Git',
      projectId,
      GitSnapshotSchema,
      () => this.reading(Git.method.read),
      snapshot => {
        this.take(snapshot);
      },
    );
    this.load = async () => {
      await read();
      await this.loadShelf();
      await link.idle();
    };
    this.loadBeside = async () => {
      const logs: Array<Promise<void>> = (this.beside = []);
      try {
        await read();
        await Promise.all([this.loadShelf(), ...logs]);
      } catch (error) {
        if (!this.known) {
          this.unavailable = error instanceof Error ? error.message : String(error);
        }
        link.took('Git');
        throw error;
      } finally {
        this.beside = null;
      }
    };
    /* what git says of an item is said of the items that arrive later as well */
    solution.onArrived(() => {
      if (this.last) {
        this.take(this.last);
      }
    });
  }
  /* Whether it was said that git ignores a file beside the items, or not; undefined where nothing was said. A file in
     a folder that is ignored is ignored with it, where nothing was said of the file itself. */
  ignores(owner: Item, path: string): boolean | undefined {
    const said = this.ignored.get(owner.id + '/' + path);
    if (said !== undefined) {
      return said;
    }
    for (let cut = path.lastIndexOf('/'); cut > 0; cut = path.lastIndexOf('/', cut - 1)) {
      if (this.ignored.get(owner.id + '/' + path.slice(0, cut))) {
        return true;
      }
    }
    return undefined;
  }
  commit(message: string, files: readonly FileOf[], push: boolean, amend = false): Promise<Done> {
    return this.each(files, (root, own) => this.call(Git.method.commit, { root, message, files: own, push, amend }));
  }
  /* The repository a file is of: the project's own, by an empty text, or that of the link it is under, where the link
     reads a folder as it is checked out. The file that says where a link leads is in the level that holds the link. */
  rootOf(file: FileNamed): string {
    if (!('item' in file)) {
      return '';
    }
    let at: Item | null = file.item;
    if (at.link?.editable && (file.file === SETTINGS_FILE || file.file === USER_SETTINGS_FILE)) {
      at = at.parent;
    }
    while (at && !at.link?.editable) {
      at = at.parent;
    }
    return at?.id ?? '';
  }
  /* carries a command out in each repository the files are of, with the files of that one, one after another: a file
     is committed, set aside or rolled back in its own repository, and what each answers is said */
  protected async each(
    files: readonly FileOf[],
    run: (root: string, files: Array<ReturnType<typeof named>>) => Promise<Done>,
  ): Promise<Done> {
    const roots = [...new Set(files.map(file => this.rootOf(file)))];
    const said: string[] = [];
    for (const root of roots.length ? roots : ['']) {
      const { message } = await run(root, files.filter(file => this.rootOf(file) === root).map(named));
      if (message) {
        said.push(roots.length > 1 ? `${this.nameOf(root)}: ${message}` : message);
      }
    }
    return { message: said.join('. ') };
  }
  /* what a repository is called: that of a link by the name of the link */
  private nameOf(root: string): string {
    return this.linked.find(one => one.id === root)?.name ?? OWN_NAME;
  }
  /* what a push would send, read before it goes */
  async outgoing(root = ''): Promise<Outgoing> {
    const out = await this.reading(Git.method.outgoing, { root });
    return {
      branch: out.branch,
      remote: out.remote,
      remoteBranch: out.remoteBranch,
      newBranch: out.newBranch,
      protectedBranch: out.protectedBranch,
      commits: out.commits.map(sent),
    };
  }
  /* Makes a branch at a branch, a tag or a commit, or at what is checked out where none is named, and checks it out
     where that is asked. A branch that was deleted is restored so, at the commit it was at. */
  /* the remotes of the project's repository (spec 106), or of a linked one that is changed here */
  addRemote(name: string, address: string, root = ''): Promise<Done> {
    return this.call(Git.method.addRemote, { root, name, address });
  }
  renameRemote(from: string, to: string, root = ''): Promise<Done> {
    return this.call(Git.method.renameRemote, { root, from, to });
  }
  setRemoteAddress(name: string, address: string, root = ''): Promise<Done> {
    return this.call(Git.method.setRemoteAddress, { root, name, address });
  }
  /* the tokens the online version remembers for pushes, all of them */
  forgetCredentials(): Promise<Done> {
    return this.call(Git.method.forgetCredentials, {});
  }
  removeRemote(name: string, root = ''): Promise<Done> {
    return this.call(Git.method.removeRemote, { root, name });
  }
  createBranch(name: string, at = '', checkout = false): Promise<Done> {
    return this.call(Git.method.createBranch, { name, at, checkout });
  }
  /* Checks out a branch, or a tag or a commit with no branch. Where local changes are in the way it is refused as
     IN_THE_WAY with their names, until it is asked for as smart or as forced. A smart one uses the shelf. */
  checkout(ref: string, how: CheckoutWay = ''): Promise<Done> {
    return this.shelved(this.call(Git.method.checkout, { ref, smart: how === 'smart', force: how === 'force' }));
  }
  renameBranch(name: string, to: string): Promise<Done> {
    return this.call(Git.method.renameBranch, { name, to });
  }
  /* deletes a branch, with the commits that only it has: the answer says how many those were, and the commit the
     branch was at, where createBranch makes it again */
  deleteBranch(name: string): Promise<Done & { hash: string }> {
    return this.call(Git.method.deleteBranch, { name, unmerged: true });
  }
  /* merges a branch or a tag into the branch that is checked out, or rebases that one on it; the local changes are set
     aside on the shelf meanwhile */
  merge(ref: string): Promise<Done> {
    return this.shelved(this.call(Git.method.merge, { ref }));
  }
  rebase(ref: string): Promise<Done> {
    return this.shelved(this.call(Git.method.rebase, { ref }));
  }
  /* reads the shelf again; where git cannot be asked, or the shelf is not offered, there is none */
  async loadShelf(): Promise<void> {
    try {
      const { shelved } = await this.reading(Git.method.readShelf, {});
      this.shelf = shelved.map(one => ({
        id: one.id,
        name: one.name,
        at: new Date(one.at),
        deleted: one.deleted,
        files: one.files.map(file => ({ path: file.path, vcs: vcs(file.state) ?? 'M' })),
      }));
    } catch {
      this.shelf = [];
    }
  }
  /* what a call that changes the shelf answers, once the shelf is read again */
  protected async shelved(done: Promise<Done>): Promise<Done> {
    try {
      return await done;
    } finally {
      await this.loadShelf();
    }
  }
  /* what the storage is asked a part of the log with: the last days start at midnight, so many days ago */
  protected part(after = ''): {
    root: string;
    everyRoot: boolean;
    branch: string;
    author: string;
    text: string;
    since: string;
    after: string;
  } {
    const { root, every, branch, author, text, days } = this.kept;
    const now = new Date();
    const since = days ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).toISOString() : '';
    return { root: every ? '' : root, everyRoot: every, branch, author, text, since, after };
  }
  /* the commits as the page reads them; an item a commit touched is asked for where it is not here */
  protected show(): void {
    this.commits = this.log.map(commit => this.listed(commit));
    for (const commit of this.log) {
      if (commit.author) {
        this.authors.add(commit.author);
      }
    }
    this.people = this.everyone();
  }
  protected everyone(): readonly string[] {
    return [...new Set([...this.said, ...this.authors])];
  }
  protected listed(commit: GitCommit): Commit {
    return {
      hash: commit.hash,
      full: commit.fullHash || commit.hash,
      root: commit.root,
      lane: commit.lane,
      parents: commit.parents,
      parentLanes: commit.parentLanes,
      message: commit.message,
      author: commit.author,
      committer: commit.committer,
      at: new Date(commit.at),
      touched: commit.touched.flatMap(touched => {
        const found = this.solution.seek(touched.itemId);
        return found ? [{ item: found, vcs: vcs(touched.state) ?? 'M' }] : [];
      }),
    };
  }
}
