/* Git: the branch of the project's repository and how far it is from its upstream, what is not committed, the
   changelists, the shelf, the log, and what git says of each item. The log is read in parts, kept to what the page
   asks for: the newest part whenever a branch moved or it is kept to something else, and the next one when that is
   asked for. The shelf is read with the state, and again after whatever changes it here. */
import {
  ChangeState,
  Git,
  GitSnapshotSchema,
  Operation,
  RefKind,
  ResetMode,
  UpdateHow,
  type CommitFile,
  type GitCommit,
  type GitSnapshot,
} from '../gen/adp/storage/v1/git_pb';
import { REMOTE_LIMIT_MS } from '../backend';
import { FILES_AT_ONCE } from '../changes';
import type { Link, ProjectCall } from '../link';
import type {
  Between,
  Change,
  Changelist,
  CheckoutWay,
  Commit,
  CommitDetails,
  Compared,
  Conflict,
  Done,
  FileDifference,
  FileNamed,
  FileOf,
  GitRef,
  GitRemote,
  Item,
  LineBy,
  LinkedRepository,
  LogFilter,
  Outgoing,
  ResetWay,
  Shelved,
  UpdateInfo,
  UpdateWay,
  Vcs,
  Writable,
} from '../views';
import type { SolutionStore } from './solution';
import { present } from '../../platform/present';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../rules';

const VCS: Partial<Record<ChangeState, Vcs>> = {
  [ChangeState.MODIFIED]: 'M',
  [ChangeState.ADDED]: 'A',
  [ChangeState.DELETED]: 'D',
  [ChangeState.RENAMED]: 'R',
  [ChangeState.UNVERSIONED]: 'U',
  [ChangeState.CONFLICTED]: 'C',
};
const vcs = (state: ChangeState): Vcs | undefined => VCS[state];
const kinds: Record<number, GitRef['kind']> = {
  [RefKind.LOCAL]: 'local',
  [RefKind.REMOTE]: 'remote',
  [RefKind.TAG]: 'tag',
};
const HOW: Record<UpdateWay, UpdateHow> = {
  merge: UpdateHow.MERGE,
  rebase: UpdateHow.REBASE,
  reset: UpdateHow.RESET,
};
const MODES: Record<ResetWay, ResetMode> = {
  soft: ResetMode.SOFT,
  mixed: ResetMode.MIXED,
  hard: ResetMode.HARD,
};
const OPERATIONS: Partial<Record<Operation, string>> = {
  [Operation.MERGE]: 'Merging',
  [Operation.REBASE]: 'Rebasing',
  [Operation.CHERRY_PICK]: 'Cherry-picking',
  [Operation.REVERT]: 'Reverting',
};

/* what the project's own repository is called beside those of its links */
const OWN_NAME = 'This repository';
/* what shows in place of what git says until it said it */
const READING = 'Reading what git says of the project';

/* What git says of a project: the branch, the changes and the changelists, the remotes, the log, and whether git is
   there. */
export class GitStore {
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
  private operationRoot = '';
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
  private said: readonly string[] = [];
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
  private ignored = new Map<string, boolean>();

  private last: GitSnapshot | undefined;
  private log: readonly GitCommit[] = [];
  /* what the log that is here was read for: where every branch and tag is */
  private logOf = '';
  /* what the log is kept to, what its next part is asked with, and how often it was read from its start: a part that
     arrives for a log that was read anew since is not this log's */
  private kept: LogFilter & { root: string; every: boolean } = {
    root: '',
    every: false,
    branch: '',
    author: '',
    text: '',
    days: 0,
  };
  private next = '';
  private asked = 0;
  /* the last reading of the log from its start */
  private newest: Promise<void> = Promise.resolve();
  private further: Promise<void> | null = null;

  private readonly call: ProjectCall;
  private readonly reading: ProjectCall;
  /* what has git talk to the remote, which takes as long as the remote and the network do */
  private readonly remote: ProjectCall;
  /* reads it again */
  readonly load: () => Promise<void>;
  /* reads it the first time for a page that is drawn meanwhile: what this reads, the log with it, is nothing a page
     waits for that waits for its items (Link.idle) */
  readonly loadBeside: () => Promise<void>;
  private beside: Array<Promise<void>> | null = null;

  constructor(
    private readonly link: Link,
    projectId: string,
    private readonly solution: SolutionStore,
  ) {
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
    solution.onArrived(() => this.last && this.take(this.last));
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
  private async each(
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
  /* Keeps the log to a branch, an author, a text and the last days, and reads its newest part. Gives nothing where
     the log is kept to that already. */
  keepLogTo(filter: LogFilter): Promise<void> | null {
    const { kept } = this;
    if (
      (filter.root ?? '') === kept.root &&
      !!filter.every === kept.every &&
      filter.branch === kept.branch &&
      filter.author === kept.author &&
      filter.text === kept.text &&
      filter.days === kept.days
    ) {
      return null;
    }
    this.kept = { ...filter, root: filter.root ?? '', every: !!filter.every };
    const read = this.readLog();
    this.link.busy(read);
    return read;
  }
  /* reads the next part of the log, where it has one; asked again meanwhile, it is the one reading */
  moreLog(): Promise<void> {
    if (!this.next) {
      return Promise.resolve();
    }
    this.further ??= this.readOn().finally(() => (this.further = null));
    return this.further;
  }
  /* a commit by itself, with the items its files are of, as far as they are here or can be asked for; root names the
     linked repository it is of, where it is of one */
  async readCommit(hash: string, most = FILES_AT_ONCE, root = ''): Promise<CommitDetails> {
    const found = await this.reading(Git.method.readCommit, { hash, root });
    /* the items of the first files only: a commit can have every file of a large project, whose items nobody asked
       for yet */
    const files = found.files.slice(0, most);
    for (const file of files) {
      this.solution.seek(file.itemId);
    }
    await this.link.idle();
    const commit = present(found.commit, 'found.commit');
    return {
      hash: commit.hash,
      parents: commit.parents,
      message: found.fullMessage,
      author: commit.author,
      email: commit.authorEmail,
      committer: commit.committer,
      at: new Date(commit.at),
      files: files.map(file => ({
        ...changed(file),
        was: file.previousPath,
        item: this.solution.byId(file.itemId),
      })),
      fileCount: found.files.length,
      branches: found.branches,
    };
  }
  /* both texts of a file, between two commits or between a commit and the file as it is on disk */
  async diff(file: FileNamed, between: Between = {}): Promise<FileDifference> {
    const found = await this.reading(Git.method.diff, {
      root: between.root ?? this.rootOf(file),
      file: fileRef(file),
      from: between.from ?? '',
      to: between.to ?? '',
      previousPath: between.was ?? '',
    });
    return {
      before: found.beforeMissing ? null : found.before,
      after: found.afterMissing ? null : found.after,
      notText: found.notText,
    };
  }
  /* the commits of what is checked out that changed a file, the newest first, a part at a time: `next` asks for the
     part after this one, and is empty where there is none */
  async fileHistory(file: FileNamed, after = ''): Promise<{ commits: Commit[]; next: string }> {
    const part = await this.reading(Git.method.fileHistory, { root: this.rootOf(file), file: fileRef(file), after });
    return { commits: part.commits.map(commit => this.listed(commit)), next: part.next };
  }
  /* each line of a file as it was committed last, with the commit that last changed it */
  async annotate(file: FileNamed): Promise<LineBy[]> {
    const found = await this.reading(Git.method.annotate, { root: this.rootOf(file), file: fileRef(file) });
    return found.lines.map(line => ({
      hash: line.hash,
      author: line.author,
      at: new Date(line.at),
      message: line.message,
    }));
  }
  /* applies the change of a commit on top of what is checked out, or takes it back, as a commit of its own; the local
     changes are set aside on the shelf meanwhile */
  cherryPick(hash: string): Promise<Done> {
    return this.shelved(this.call(Git.method.cherryPick, { hash }));
  }
  revert(hash: string): Promise<Done> {
    return this.shelved(this.call(Git.method.revert, { hash }));
  }
  /* has the branch that is checked out be at a commit; hard gives up every change that is not committed */
  reset(hash: string, how: ResetWay): Promise<Done> {
    return this.call(Git.method.reset, { hash, mode: MODES[how] });
  }
  async compare(ref: string): Promise<Compared> {
    const found = await this.reading(Git.method.compare, { ref });
    return { theirs: found.theirs.map(sent), ours: found.ours.map(sent), files: found.files.map(changed) };
  }
  /* Sends the branch that is checked out to the one it follows. force writes over what the remote has, unless
     somebody pushed there since the last fetch. */
  /* where the repository has no remote yet, define names the one the push adds first and the branch then follows */
  /* in the online version, credential is the visitor's token for this push and whether this browser remembers it */
  push(
    force = false,
    define?: { name: string; address: string },
    credential?: { token: string; remember: boolean },
    root = '',
  ): Promise<Done> {
    return this.remote(Git.method.push, {
      root,
      forceWithLease: force,
      define,
      credential: credential?.token ?? '',
      remember: credential?.remember ?? false,
    });
  }
  /* Takes in what the upstream branch has, after asking the remote: merged, rebased, or with the branch reset to it.
     What came in is kept as updateInfo. The shelf is read again, as an update sets the local changes aside on it.
     With the project's own repository its linked ones are updated; root names a linked one that is updated alone,
     which is read where its branch stands now, with nothing merged or rebased. */
  async update(how: UpdateWay, root = ''): Promise<Done> {
    try {
      const done = await this.remote(Git.method.update, { how: HOW[how], root });
      if (done.commits.length) {
        this.updateInfo = {
          at: new Date(),
          commits: done.commits.map(commit => ({
            hash: commit.hash,
            message: commit.message,
            author: commit.author,
            at: new Date(commit.at),
          })),
          files: done.files.map(file => ({ path: file.path, vcs: vcs(file.state) ?? 'M' })),
        };
      }
      return done;
    } finally {
      await this.loadShelf();
    }
  }
  forgetUpdate(): void {
    this.updateInfo = null;
  }
  fetch(): Promise<Done> {
    return this.remote(Git.method.fetch, {});
  }
  /* takes the changes of the named files back; deleteAdded says that a file that was added and never committed is
     deleted, where it otherwise stays as a file git does not track */
  rollback(files: readonly FileOf[], deleteAdded = false): Promise<Done> {
    return this.each(files, (root, own) => this.call(Git.method.rollback, { root, files: own, deleteAdded }));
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
  private async shelved(done: Promise<Done>): Promise<Done> {
    try {
      return await done;
    } finally {
      await this.loadShelf();
    }
  }
  /* sets the changes of the named files aside under a name, and takes them out of the files */
  shelve(files: readonly FileOf[], name: string): Promise<Done> {
    return this.shelved(this.each(files, (root, own) => this.call(Git.method.shelve, { root, files: own, name })));
  }
  /* Brings a shelved change back: all of its files, or the ones of the paths that are named, into a changelist, or
     into the active one where none is named. remove takes the files that came back off the shelf. */
  unshelve(id: string, paths: readonly string[], changelist: string, remove: boolean): Promise<Done> {
    return this.shelved(this.call(Git.method.unshelve, { id, paths: [...paths], changelist, remove }));
  }
  /* lists a shelved change as deleted, and deletes one that is listed so for good */
  dropShelved(id: string): Promise<Done> {
    return this.shelved(this.call(Git.method.dropShelved, { id }));
  }
  restoreShelved(id: string): Promise<Done> {
    return this.shelved(this.call(Git.method.restoreShelved, { id }));
  }
  /* the files git has in conflict, each by the item it is of */
  get conflicts(): readonly FileOf[] {
    return this.changes.flatMap(change =>
      change.files.filter(file => file.vcs === 'C').map(file => ({ item: change.item, file: file.file })),
    );
  }
  /* the sides of a file in conflict */
  async conflict(file: FileNamed): Promise<Conflict> {
    const found = await this.reading(Git.method.conflict, { root: this.rootOf(file), file: fileRef(file) });
    return {
      yours: found.yoursMissing ? null : found.yours,
      base: found.baseMissing ? null : found.base,
      theirs: found.theirsMissing ? null : found.theirs,
      result: found.result,
      notText: found.notText,
    };
  }
  /* writes the text a file in conflict is resolved to, and has git know it as resolved */
  resolve(file: FileNamed, text: string): Promise<Done> {
    return this.call(Git.method.resolve, { root: this.rootOf(file), file: fileRef(file), text });
  }
  /* resolves files in conflict as one side has them: the person's own, or the other */
  acceptYours(files: readonly FileOf[]): Promise<Done> {
    return this.each(files, (root, own) => this.call(Git.method.acceptYours, { root, files: own }));
  }
  acceptTheirs(files: readonly FileOf[]): Promise<Done> {
    return this.each(files, (root, own) => this.call(Git.method.acceptTheirs, { root, files: own }));
  }
  /* What the repository is in the middle of goes on, which it does not while a file is in conflict, or is given up,
     which leaves everything as it was before it. */
  continueOperation(): Promise<Done> {
    return this.call(Git.method.continue, { root: this.operationRoot });
  }
  abortOperation(): Promise<Done> {
    return this.call(Git.method.abort, { root: this.operationRoot });
  }
  setIgnored(owner: Item, path: string, ignored: boolean): Promise<Done> {
    return this.call(Git.method.setIgnored, { ownerId: owner.id, path, ignored });
  }
  addChangelist(name: string, active: boolean): Promise<Done> {
    return this.call(Git.method.addChangelist, { name, active });
  }
  renameChangelist(id: string, name: string): Promise<Done> {
    return this.call(Git.method.renameChangelist, { id, name });
  }
  removeChangelist(id: string): Promise<Done> {
    return this.call(Git.method.removeChangelist, { id });
  }
  setActiveChangelist(id: string): Promise<Done> {
    return this.call(Git.method.setActiveChangelist, { id });
  }
  /* "Add to VCS": files git does not track are added to it, and are changes of the active changelist from then on */
  add(files: readonly FileOf[]): Promise<Done> {
    return this.each(files, (root, own) => this.call(Git.method.add, { root, files: own }));
  }
  moveToChangelist(files: readonly FileOf[], changelist: string): Promise<Done> {
    return this.call(Git.method.moveToChangelist, { files: files.map(named), changelist });
  }

  /* A commit and a change name the item they are of, wherever it is in the hierarchy: such an item is asked for where
     it is not here. What git says of every item is put on the ones that are here. */
  private take(snapshot: GitSnapshot): void {
    const item = (id: string): Item | undefined => this.solution.seek(id);
    const root = snapshot.roots[0];
    this.last = snapshot;
    this.known = true;
    this.revision = snapshot.revision;
    this.branch = root?.branch || root?.detached || '';
    this.detached = !!root && !root.branch && !!root.detached;
    this.upstream = root?.upstream ?? '';
    this.ahead = root?.ahead ?? 0;
    this.behind = root?.behind ?? 0;
    const busy = snapshot.roots.find(one => !one.readOnly && OPERATIONS[one.operation]);
    this.operation = busy ? (OPERATIONS[busy.operation] ?? '') : '';
    this.operationRoot = busy?.id ?? '';
    this.fetched = root?.fetched ?? '';
    this.unavailable = root?.unavailable ?? '';
    this.lastMessage = root?.lastMessage ?? '';
    this.said = snapshot.people;
    this.people = this.everyone();
    this.suggestedMessage = snapshot.suggestedMessage;
    this.recentMessages = snapshot.recentMessages;
    this.gitMissing = snapshot.gitMissing;
    this.changelists = snapshot.changelists.map(list => ({ id: list.id, name: list.name, active: list.active }));
    this.refs = (root?.refs ?? []).map(ref => ({
      name: ref.name,
      label: ref.label,
      kind: kinds[ref.kind] ?? 'local',
      hash: ref.hash,
      upstream: ref.upstream,
      ahead: ref.ahead,
      behind: ref.behind,
    }));
    this.recent = root?.recent ?? [];
    this.remotes = (root?.remotes ?? []).map(remoteOf);
    this.linked = snapshot.roots.slice(1).map(one => ({
      id: one.id,
      name: one.name,
      at: one.branch || one.detached,
      tag: !one.branch,
      repository: one.repository,
      editable: !one.readOnly,
      lastMessage: one.lastMessage,
      remotes: one.remotes.map(remoteOf),
      refs: one.refs.map(ref => ({
        name: ref.name,
        label: ref.label,
        kind: kinds[ref.kind] ?? 'local',
        hash: ref.hash,
        upstream: '',
        ahead: 0,
        behind: 0,
      })),
    }));
    const groups = (unversioned: boolean): Change[] =>
      snapshot.roots
        .flatMap(one => one.changes.map(group => ({ of: one.id, group })))
        .flatMap(({ of, group }) => {
          const found = item(group.itemId);
          const files = group.files
            .filter(file => (file.state === ChangeState.UNVERSIONED) === unversioned)
            .map(file => ({
              file: file.path,
              vcs: vcs(file.state) ?? 'M',
              changelist: file.changelist,
              was: file.previousPath,
            }));
          return found && files.length ? [{ root: of, item: found, files }] : [];
        });
    this.changes = groups(false);
    this.unversioned = groups(true);
    this.ignored = new Map(snapshot.ignored.map(file => [file.ownerId + '/' + file.path, file.ignored]));
    for (const live of this.solution.all() as IterableIterator<Writable<Item>>) {
      live.vcs = undefined;
      live.lastChange = undefined;
    }
    for (const tracked of snapshot.items) {
      const live = this.solution.byId(tracked.itemId) as Writable<Item> | undefined;
      if (!live) {
        continue;
      }
      live.vcs = vcs(tracked.state);
      live.lastChange = !tracked.lastAuthor
        ? undefined
        : tracked.lastDays
          ? `${tracked.lastAuthor}, ${tracked.lastDays} days ago`
          : `${tracked.lastAuthor}, today`;
    }
    /* the log is another where a branch or a tag is somewhere else than when it was read */
    const now = JSON.stringify(
      snapshot.roots.map(one => [one.id, one.branch, one.detached, one.refs.map(ref => [ref.name, ref.hash])]),
    );
    if (now !== this.logOf) {
      this.logOf = now;
      const log = this.readLog();
      if (this.beside) {
        this.beside.push(log);
      } else {
        this.link.busy(log);
      }
    } else {
      this.show();
    }
  }
  /* what the storage is asked a part of the log with: the last days start at midnight, so many days ago */
  private part(after = ''): {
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
  /* Reads the log from its start; a log that cannot be read, as of a branch that is no longer there, is empty. Where it
     is asked for anew meanwhile, it is here once that later reading is. */
  private readLog(): Promise<void> {
    return (this.newest = this.readFromStart());
  }
  private async readFromStart(): Promise<void> {
    const asked = ++this.asked;
    const part = await this.reading(Git.method.log, this.part()).catch(() => ({ commits: [], next: '' }));
    if (asked !== this.asked) {
      return this.newest;
    }
    this.log = part.commits;
    this.next = part.next;
    this.more = !!part.next;
    this.show();
  }
  private async readOn(): Promise<void> {
    const asked = this.asked;
    const part = await this.reading(Git.method.log, this.part(this.next));
    if (asked !== this.asked) {
      return;
    }
    this.log = [...this.log, ...part.commits];
    this.next = part.next;
    this.more = !!part.next;
    this.show();
  }
  /* the commits as the page reads them; an item a commit touched is asked for where it is not here */
  private show(): void {
    this.commits = this.log.map(commit => this.listed(commit));
    for (const commit of this.log) {
      if (commit.author) {
        this.authors.add(commit.author);
      }
    }
    this.people = this.everyone();
  }
  private everyone(): readonly string[] {
    return [...new Set([...this.said, ...this.authors])];
  }
  private listed(commit: GitCommit): Commit {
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
const remoteOf = ({ name, address, pushAddress, followedBy }: GitSnapshot['roots'][number]['remotes'][number]) => ({
  name,
  address,
  pushAddress,
  followedBy,
});
/* a file as the storage is asked for it: of an item, or by its path from the project's root folder */
const fileRef = (file: FileNamed): { itemId: string; path: string } =>
  'item' in file ? named(file) : { itemId: '', path: file.path };
const named = (file: FileOf): { itemId: string; path: string } => ({ itemId: file.item.id, path: file.file });
const changed = (file: CommitFile): { path: string; vcs: Vcs } => ({ path: file.path, vcs: vcs(file.state) ?? 'M' });
/* a commit with the files of the project it changed, as a list of what goes out or of what a branch has shows it */
const sent = (commit: GitCommit): Outgoing['commits'][number] => ({
  hash: commit.hash,
  message: commit.message,
  author: commit.author,
  at: new Date(commit.at),
  files: commit.files.map(changed),
});
