/* The log, the commits and the changes of a repository. */
import type {
  Commit,
  CommitDetails,
  Conflict,
  FileDifference,
  FileNamed,
  FileOf,
  Item,
  LogFilter,
} from '../../../views';
import { FILES_AT_ONCE } from '../../../changes';
import { Git } from '../../../gen/adp/storage/v1/git_pb';
import { present } from '../../../../platform/present';
import { HOW, MODES, changed, fileRef, named, sent, vcs } from '../git-names';
import type { Between, Compared, LineBy, ResetWay, UpdateWay } from '../../../views/git';
import type { Done } from '../../../views/documents';
import { GitState } from './git-state';

/** The log, the commits and the changes of a repository. */
export abstract class GitChanges extends GitState {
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
  /* Reads the log from its start; a log that cannot be read, as of a branch that is no longer there, is empty. Where it
     is asked for anew meanwhile, it is here once that later reading is. */
  protected readLog(): Promise<void> {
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
}
