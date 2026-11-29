/* What every example of this folder is made with: reading what its files say under a name, filling a text in, the
   hierarchy as its solution.yaml has it with an id for every item, and what git and the window know of it. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import { ChangeState, RefKind, type GitSnapshotSchema } from '../../gen/adp/storage/v1/git_pb';
import { ViewMode, type LevelSchema } from '../../gen/adp/storage/v1/levels_pb';
import type { ItemSchema } from '../../gen/adp/storage/v1/solution_pb';
import type { WorkbenchSnapshotSchema } from '../../gen/adp/storage/v1/workbench_pb';
import { gitHashOf, shortGuidOf } from '../../ids';
import { escapeHtml } from '../../text';
import type { Change, GitData, ItemData, ModelData, SolutionData, WorkbenchData } from './shape';

type ItemInit = MessageInitShape<typeof ItemSchema>;
type LevelInit = MessageInitShape<typeof LevelSchema>;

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
/* a moment some days ago at a time of day, as the contract writes a moment */
function daysAgo(days: number, time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  const at = new Date();
  at.setDate(at.getDate() - days);
  at.setHours(hours, minutes, 0, 0);
  return at.toISOString();
}

/* The hierarchy as it starts: every item with an id made from its place, so it has the same id on every load. Each
   ontology model carries its entity types as child items, so the hierarchy and the diagram show the same things. */
export interface Start {
  items: ItemInit[];
  levels: LevelInit[];
  names: Map<string, string>;
  byName: Map<string, string>;
}
export function start(solution: SolutionData, models: Record<string, ModelData> = {}): Start {
  const items: ItemInit[] = [];
  const levels: LevelInit[] = [];
  const modelled: ItemInit[] = [];
  const adopt = (from: ItemData, parentId: string, place: string): string => {
    const id = shortGuidOf(place);
    const item: ItemInit = {
      id,
      name: from.name,
      kind: from.kind,
      parentId,
      container: !!from.children,
      icon: from.icon ?? '',
      accepts: from.accepts ?? [],
      file: from.file ?? '',
      files: from.files ?? [],
      ignoredFiles: from.ignoredFiles ?? [],
    };
    if (from.link)
      item.link = {
        repository: from.link.repository,
        ref: from.link.ref,
        refs: from.link.refs,
        resolved: gitHashOf(from.link.ref + from.name),
      };
    items.push(item);
    const childData = from.children ?? [];
    const children = childData.map(child => adopt(child, id, place + '/' + child.name));
    /* a flow and a place on the canvas name a child of this level */
    const child = (name: string): string => {
      const i = childData.findIndex(child => child.name === name);
      if (i < 0) throw new Error(`solution.yaml: ${from.name} has no child ${name}`);
      return children[i];
    };
    item.children = children;
    item.flows = (from.flows ?? []).map(flow => ({ fromId: child(flow.from), toId: child(flow.to) }));
    if (from.view || from.layout || from.notes)
      levels.push({
        itemId: id,
        view:
          from.view === 'files' ? ViewMode.FILES : from.view === 'logical' ? ViewMode.LOGICAL : ViewMode.UNSPECIFIED,
        layout: (from.layout ?? []).map(place => ({ itemId: child(place.item), x: place.x, y: place.y })),
        notes: (from.notes ?? []).map((note, i) => ({
          id: shortGuidOf(`${place}/note/${i}`),
          box: { x: note.x, y: note.y, width: note.width, height: note.height },
          colour: note.colour,
          text: note.text.trimEnd(),
          author: note.author,
          addedAt: daysAgo(note.days, note.time),
        })),
      });
    if (from.kind === 'ontology') modelled.push(item);
    return id;
  };
  adopt(solution.root, '', solution.key);
  for (const model of modelled) {
    const made = (at(models, model.name!)?.entities ?? []).map((entity): ItemInit => ({
      id: entityId(model.id!, entity.name),
      name: entity.name,
      kind: 'entity',
      parentId: model.id,
      icon: entity.definedIn ? 'link' : '',
    }));
    model.container = true;
    model.accepts = ['entity'];
    model.children = made.map(item => item.id!);
    items.push(...made);
  }
  const names = new Map(items.map(item => [item.id!, item.name!]));
  const byName = new Map<string, string>();
  for (const listed of items) if (!byName.has(listed.name!)) byName.set(listed.name!, listed.id!);
  return { items, levels, names, byName };
}
export const entityId = (modelId: string, name: string): string => shortGuidOf('entity/' + modelId + '/' + name);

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
