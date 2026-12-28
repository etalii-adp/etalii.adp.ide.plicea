/* Git: the branch of the project's repository and how far it is from its upstream, what is not committed, the
   changelists, the shelf, the log, and what git says of each item. The log is read in parts, kept to what the page
   asks for: the newest part whenever a branch moved or it is kept to something else, and the next one when that is
   asked for. The shelf is read with the state, and again after whatever changes it here. */
import { OPERATIONS, kinds, remoteOf, vcs } from './git-names';
import type { Change } from '../../views/git';
import type { Item, Writable } from '../../views';
import { ChangeState, type GitSnapshot } from '../../gen/adp/storage/v1/git_pb';
import { nonEmpty } from '../../../platform/present';
import { GitChanges } from './git/git-changes';

/* What git says of a project: the branch, the changes and the changelists, the remotes, the log, and whether git is
   there. */
export class GitStore extends GitChanges {
  /* A commit and a change name the item they are of, wherever it is in the hierarchy: such an item is asked for where
     it is not here. What git says of every item is put on the ones that are here. */
  protected override take(snapshot: GitSnapshot): void {
    const item = (id: string): Item | undefined => this.solution.seek(id);
    const root = snapshot.roots[0];
    this.last = snapshot;
    this.known = true;
    this.revision = snapshot.revision;
    this.branch = nonEmpty(root?.branch) ?? nonEmpty(root?.detached) ?? '';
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
      const live: Writable<Item> | undefined = this.solution.byId(tracked.itemId);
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
}
