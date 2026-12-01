/* Git: the branch and how far it is from its upstream, the log, the changes that are not committed, and what git says
   of each item. */
import { ChangeState, Git, GitSnapshotSchema, RefKind, type GitSnapshot } from '../gen/adp/storage/v1/git_pb';
import type { Link, ProjectCall } from '../link';
import type { Change, Commit, Done, GitRef, Item, Vcs, Writable } from '../views';
import type { SolutionStore } from './solution';

const vcs = (state: ChangeState): Vcs | undefined =>
  state === ChangeState.ADDED ? 'A' : state === ChangeState.MODIFIED ? 'M' : undefined;
const kinds: Record<number, GitRef['kind']> = {
  [RefKind.LOCAL]: 'local',
  [RefKind.REMOTE]: 'remote',
  [RefKind.TAG]: 'tag',
};

export class GitStore {
  revision = 0;
  branch = '';
  upstream = '';
  /* commits not pushed, and not pulled */
  ahead = 0;
  behind = 0;
  /* when the remotes were last asked, in a few words */
  fetched = '';
  refs: readonly GitRef[] = [];
  /* the log, newest first */
  commits: readonly Commit[] = [];
  /* the people who commit to the project */
  people: readonly string[] = [];
  changes: readonly Change[] = [];
  /* a commit message to start from */
  suggestedMessage = '';
  private ignored = new Map<string, boolean>();

  private last: GitSnapshot | undefined;

  private readonly call: ProjectCall;
  /* reads it again */
  readonly load: () => Promise<void>;

  constructor(
    link: Link,
    projectId: string,
    private readonly solution: SolutionStore,
  ) {
    this.call = link.of(projectId);
    this.load = link.snapshots(
      'Git',
      projectId,
      GitSnapshotSchema,
      () => link.of(projectId, true)(Git.method.read),
      snapshot => this.take(snapshot),
    );
    /* what git says of an item is said of the items that arrive later as well */
    solution.onArrived(() => this.last && this.take(this.last));
  }

  /* whether a person said that git ignores a file beside the items, or not; undefined where nobody said */
  ignores(owner: Item, path: string): boolean | undefined {
    return this.ignored.get(owner.id + '/' + path);
  }

  commit(message: string, files: readonly { item: Item; file: string }[], push: boolean): Promise<Done> {
    return this.call(Git.method.commit, {
      message,
      files: files.map(file => ({ itemId: file.item.id, path: file.file })),
      push,
    });
  }
  push(): Promise<Done> {
    return this.call(Git.method.push);
  }
  pull(): Promise<Done> {
    return this.call(Git.method.pull);
  }
  fetch(): Promise<Done> {
    return this.call(Git.method.fetch);
  }
  rollback(item: Item): Promise<Done> {
    return this.call(Git.method.rollback, { itemId: item.id });
  }
  setIgnored(owner: Item, path: string, ignored: boolean): Promise<Done> {
    return this.call(Git.method.setIgnored, { ownerId: owner.id, path, ignored });
  }

  /* A commit and a change name the item they are of, wherever it is in the hierarchy: such an item is asked for where
     it is not here. What git says of every item is put on the ones that are here. */
  private take(snapshot: GitSnapshot): void {
    const item = (id: string): Item | undefined => this.solution.seek(id);
    this.last = snapshot;
    this.revision = snapshot.revision;
    this.branch = snapshot.branch;
    this.upstream = snapshot.upstream;
    this.ahead = snapshot.ahead;
    this.behind = snapshot.behind;
    this.fetched = snapshot.fetched;
    this.people = snapshot.people;
    this.suggestedMessage = snapshot.suggestedMessage;
    this.refs = snapshot.refs.map(ref => ({
      name: ref.name,
      label: ref.label,
      kind: kinds[ref.kind] ?? 'local',
      hash: ref.hash,
    }));
    this.commits = snapshot.commits.map(commit => ({
      hash: commit.hash,
      lane: commit.lane,
      parents: commit.parents,
      message: commit.message,
      author: commit.author,
      when: commit.when,
      daysAgo: commit.days,
      touched: commit.touched.flatMap(touched => {
        const found = item(touched.itemId);
        return found ? [{ item: found, vcs: vcs(touched.state) ?? 'M' }] : [];
      }),
    }));
    this.changes = snapshot.changes.flatMap(group => {
      const found = item(group.itemId);
      return found && group.files.length
        ? [{ item: found, files: group.files.map(file => ({ file: file.path, vcs: vcs(file.state) ?? 'M' })) }]
        : [];
    });
    this.ignored = new Map(snapshot.ignored.map(file => [file.ownerId + '/' + file.path, file.ignored]));
    for (const live of this.solution.all() as IterableIterator<Writable<Item>>) {
      live.vcs = undefined;
      live.lastChange = undefined;
    }
    for (const tracked of snapshot.items) {
      const live = this.solution.byId(tracked.itemId) as Writable<Item> | undefined;
      if (!live) continue;
      live.vcs = vcs(tracked.state);
      live.lastChange = tracked.lastDays
        ? `${tracked.lastAuthor}, ${tracked.lastDays} days ago`
        : `${tracked.lastAuthor}, today`;
    }
  }
}
