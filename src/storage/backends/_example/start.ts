/* What every example is made with beside its files: reading what a file of this folder says under a name, filling a
   text in, and what git and the window know of the example. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import { ChangeState, RefKind, type GitSnapshotSchema } from '../../gen/adp/storage/v1/git_pb';
import type { WorkbenchSnapshotSchema } from '../../gen/adp/storage/v1/workbench_pb';
import { escapeHtml } from '../../text';
import type { Change, GitData, WorkbenchData } from './shape';

const stateOf: Record<Change, ChangeState> = { modified: ChangeState.MODIFIED, added: ChangeState.ADDED };
const refKindOf = { local: RefKind.LOCAL, remote: RefKind.REMOTE, tag: RefKind.TAG };

/* what a file has under a name, if it has that name itself */
export const at = <T>(under: Partial<Record<string, T>>, name: string): T | undefined =>
  Object.hasOwn(under, name) ? under[name] : undefined;
/* a text with every part between {{ and }} filled in; a part nothing is known of stays as it is. Where the text is
   HTML, what is filled in is escaped. */
export const fill = (text: string, parts: Record<string, string>, html = false): string =>
  text.replace(/\{\{(\w+)\}\}/g, (all, part: string) =>
    Object.hasOwn(parts, part) ? (html ? escapeHtml(parts[part]) : parts[part]) : all,
  );
/* what git knows of an example, where id gives the id of the item that has a name */
export const gitOf = (git: GitData, id: (name: string) => string): MessageInitShape<typeof GitSnapshotSchema> => ({
  revision: 1,
  branch: git.branch,
  upstream: git.upstream,
  ahead: git.ahead,
  behind: git.behind,
  fetched: git.fetched,
  people: git.people,
  suggestedMessage: git.suggestedMessage,
  refs: git.refs.map(ref => ({
    name: ref.name,
    label: ref.name.replace(/^origin\//, ''),
    kind: refKindOf[ref.kind],
    hash: ref.at,
  })),
  commits: git.commits.map(commit => ({
    hash: commit.hash,
    lane: commit.lane,
    parents: commit.parents,
    message: commit.message,
    author: commit.author,
    when: commit.when,
    days: commit.days,
    touched: commit.touched.map(touched => ({ itemId: id(touched.item), state: stateOf[touched.state] })),
  })),
  changes: git.changes.map(change => ({
    itemId: id(change.item),
    files: change.files.map(file => ({ path: file.path, state: stateOf[file.state] })),
  })),
  items: git.items.map(item => ({
    itemId: id(item.item),
    state: stateOf[item.state],
    lastAuthor: item.lastAuthor,
    lastDays: item.lastDays,
  })),
});
/* the window as an example opens the first time */
export const workbenchOf = (
  workbench: WorkbenchData,
  id: (name: string) => string,
): MessageInitShape<typeof WorkbenchSnapshotSchema> => ({
  selectedId: id(workbench.selected),
  documentId: id(workbench.document),
  tabIds: workbench.tabs.map(id),
  expandedIds: workbench.expanded.map(id),
});
