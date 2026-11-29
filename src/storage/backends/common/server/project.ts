/* What the calls on a project share: finding items, the names things have on disk, what git says of an item, telling
   what changed, and the steps that can be taken back. */
import { create, toBinary, type MessageInitShape } from '@bufbuild/protobuf';
import { Refused } from '../../../backend';
import type { Kind } from '../../../gen/adp/storage/v1/catalogue_pb';
import { ContentChangesSchema, type Document, type FileTextSchema } from '../../../gen/adp/storage/v1/content_pb';
import {
  ChangedFileSchema,
  ChangeGroupSchema,
  ChangeState,
  GitSnapshotSchema,
  ItemGitSchema,
  type ItemGit,
} from '../../../gen/adp/storage/v1/git_pb';
import {
  HistoryEntrySchema,
  HistorySnapshotSchema,
  type HistorySnapshot,
} from '../../../gen/adp/storage/v1/history_pb';
import { KeptProjectSchema } from '../../../gen/adp/storage/v1/kept_pb';
import { LevelSchema, LevelsSnapshotSchema, ViewMode, type Level } from '../../../gen/adp/storage/v1/levels_pb';
import { SolutionChangesSchema, type Item } from '../../../gen/adp/storage/v1/solution_pb';
import { StatusSnapshotSchema } from '../../../gen/adp/storage/v1/status_pb';
import type { Call, ProjectState, World } from './core';

/* how many steps can be taken back */
const STEPS = 60;

export const itemOf = (state: ProjectState, id: string): Item => {
  const item = state.items.get(id);
  if (!item) throw new Refused('gone', 'That item is no longer there.');
  return item;
};
export const kindOf = (world: World, item: Item): Kind => {
  const kind = world.kinds.get(item.kind);
  if (!kind) throw new Refused('unknown-kind', `There is no kind of item called ${item.kind}.`);
  return kind;
};
export const parentOf = (state: ProjectState, item: Item): Item | undefined =>
  item.parentId ? state.items.get(item.parentId) : undefined;
export const childrenOf = (state: ProjectState, item: Item): Item[] =>
  item.children.map(id => state.items.get(id)).filter((child): child is Item => !!child);
/* an item and everything under it */
export const subtree = (state: ProjectState, item: Item): Item[] => [
  item,
  ...childrenOf(state, item).flatMap(child => subtree(state, child)),
];
/* the linked repository an item is, or is in; and the one that makes it read-only: one it is in, not one it is
   itself */
export const linkOf = (state: ProjectState, item: Item | undefined): Item | undefined =>
  !item ? undefined : item.link ? item : linkOf(state, parentOf(state, item));
export const readOnly = (state: ProjectState, item: Item): Item | undefined => linkOf(state, parentOf(state, item));
export function writable(state: ProjectState, item: Item): void {
  const from = readOnly(state, item);
  if (from) throw new Refused('read-only', `Read-only, from ${from.name} @ ${from.link!.ref}`);
}

export const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
/* the name an item has on disk: the one it was given, or one made from its name */
export const disk = (world: World, item: Item): string => {
  const kind = kindOf(world, item);
  return (
    item.file || (item.container || kind.storedFiles.length ? slug(item.name) : slug(item.name) + kind.storedSuffix)
  );
};
export const pathOf = (world: World, state: ProjectState, item: Item): string => {
  const parent = parentOf(state, item);
  if (!parent) return state.kept.solution!.path;
  if (kindOf(world, item).storedInside)
    return pathOf(world, state, parent) + '/' + (kindOf(world, parent).storedFiles[0] ?? '') + '#' + item.name;
  if (item.link) return '../shared/' + item.link.repository.split('/').pop()!.replace('.git', '');
  return pathOf(world, state, parent) + '/' + disk(world, item);
};
/* the files an item is stored in, as they show among the changes */
export const filesOf = (world: World, state: ProjectState, item: Item): string[] => {
  const kind = kindOf(world, item);
  const parent = parentOf(state, item);
  if (kind.storedInside) return parent ? [kindOf(world, parent).storedFiles[0] ?? '.adp'] : [];
  if (kind.storedFiles.length) return [...kind.storedFiles];
  return item.container ? ['.adp'] : [disk(world, item)];
};
/* a kind's label as it reads inside a sentence: without its capital, unless it starts with a name */
export const inSentence = (kind: Kind): string =>
  /^(AI|C#|Python|TypeScript) /.test(kind.label) ? kind.label : kind.label[0].toLowerCase() + kind.label.slice(1);

/* the settings of a level, made when it gets its first one */
export const levelOf = (state: ProjectState, id: string, make = false): Level | undefined => {
  const levels = state.kept.levels!.levels;
  let level = levels.find(level => level.itemId === id);
  if (!level && make) {
    level = create(LevelSchema, { itemId: id });
    levels.push(level);
  }
  return level;
};
/* how a level shows: its own setting, or that of the level above */
export const viewOf = (state: ProjectState, item: Item | undefined): ViewMode => {
  if (!item) return ViewMode.LOGICAL;
  const own = levelOf(state, item.id)?.view;
  return own ? own : viewOf(state, parentOf(state, item));
};
export const showsAll = (state: ProjectState, item: Item | undefined): boolean =>
  !item ? false : (levelOf(state, item.id)?.showAll ?? showsAll(state, parentOf(state, item)));

/* what git says of an item, made when it is first needed */
export const gitOf = (state: ProjectState, item: Item): ItemGit => {
  const git = state.kept.git!;
  let tracked = git.items.find(entry => entry.itemId === item.id);
  if (!tracked) {
    /* who last changed it is not kept: it follows from the id, as a stand-in for the log of a real repository */
    const h = parseInt(item.id.slice(-6), 36);
    /* a project that was made here has one commit, of today, by who made it */
    tracked = state.kept.made
      ? create(ItemGitSchema, { itemId: item.id, lastAuthor: git.people[0] ?? '' })
      : create(ItemGitSchema, {
          itemId: item.id,
          lastAuthor: git.people[h % Math.min(4, git.people.length || 1)] ?? '',
          lastDays: (h % 9) + 2,
        });
    git.items.push(tracked);
  }
  return tracked;
};
/* marks an item as changed, with the file that holds the change; an item that was added stays added */
export function mark(world: World, state: ProjectState, item: Item, as: ChangeState = ChangeState.MODIFIED): void {
  const tracked = gitOf(state, item);
  const git = state.kept.git!;
  if (tracked.state === ChangeState.UNSPECIFIED || as === ChangeState.ADDED) tracked.state = as;
  const files = as === ChangeState.ADDED ? filesOf(world, state, item) : filesOf(world, state, item).slice(0, 1);
  let group = git.changes.find(change => change.itemId === item.id);
  if (!group) {
    group = create(ChangeGroupSchema, { itemId: item.id });
    git.changes.push(group);
  }
  if (as === ChangeState.ADDED) group.files = [];
  for (const path of files)
    if (!group.files.some(file => file.path === path))
      group.files.push(create(ChangedFileSchema, { path, state: tracked.state }));
}
/* forgets what is not committed of an item and everything under it */
export function unmark(state: ProjectState, items: Item[], forget = false): void {
  const git = state.kept.git!;
  const ids = new Set(items.map(item => item.id));
  git.changes = git.changes.filter(change => !ids.has(change.itemId));
  if (forget) git.items = git.items.filter(item => !ids.has(item.itemId));
  else for (const tracked of git.items) if (ids.has(tracked.itemId)) tracked.state = ChangeState.UNSPECIFIED;
}

/* telling what changed, store by store; each bumps the store's revision */
export function tellSolution(
  world: World,
  state: ProjectState,
  call: Call,
  upserted: Item[],
  removed: string[] = [],
): void {
  const solution = state.kept.solution!;
  solution.revision++;
  world.server.changed.add(state.id);
  world.server.emit('Solution', state.id, solution.revision, call, SolutionChangesSchema, { upserted, removed });
}
export function tellGit(world: World, state: ProjectState, call: Call): void {
  const git = state.kept.git!;
  for (const item of state.items.values()) gitOf(state, item);
  git.revision++;
  world.server.changed.add(state.id);
  world.server.emit('Git', state.id, git.revision, call, GitSnapshotSchema, git);
}
export function tellLevels(world: World, state: ProjectState, call: Call): void {
  const levels = state.kept.levels!;
  levels.revision++;
  world.server.changed.add(state.id);
  world.server.emit('Levels', state.id, levels.revision, call, LevelsSnapshotSchema, levels);
}
export function tellStatus(world: World, state: ProjectState, call: Call): void {
  const status = state.kept.status!;
  status.revision++;
  world.server.changed.add(state.id);
  world.server.emit('Status', state.id, status.revision, call, StatusSnapshotSchema, status);
}
/* documents that were written, and the items whose document may read differently now; without either, every document
   may */
export function tellContent(
  world: World,
  state: ProjectState,
  call: Call,
  written: Document[] = [],
  stale: string[] = [],
): void {
  state.kept.contentRevision++;
  world.server.changed.add(state.id);
  world.server.emit('Content', state.id, state.kept.contentRevision, call, ContentChangesSchema, {
    written,
    stale,
    allStale: !written.length && !stale.length,
  });
}

export const historyOf = (state: ProjectState): HistorySnapshot =>
  create(HistorySnapshotSchema, {
    revision: state.historyRevision,
    entries: [...state.steps.map(step => step.entry), ...[...state.undone].reverse().map(step => step.entry)],
    undoLabel: state.steps.at(-1)?.entry.label ?? '',
    redoLabel: state.undone.at(-1)?.entry.label ?? '',
  });
export function tellHistory(world: World, state: ProjectState, call: Call): void {
  state.historyRevision++;
  world.server.emit('History', state.id, state.historyRevision, call, HistorySnapshotSchema, historyOf(state));
}

/* The text of an item's stored form before anything was written of it, and of a file beside the items: what the seed
   gives for the projects it brought, and nothing for a project that was made here. */
export const startText = (world: World, state: ProjectState, item: Item): string =>
  state.kept.made ? '' : world.seed.document(state, item, world);
export const startFile = (
  world: World,
  state: ProjectState,
  owner: Item,
  path: string,
): MessageInitShape<typeof FileTextSchema> =>
  state.kept.made
    ? { text: `# ${path}\nitem: ${owner.id}\nname: "${owner.name}"\nkind: ${kindOf(world, owner).type}`, holds: '' }
    : world.seed.file(state, owner, path, world);

/* the project as it is now, without the window's own state and the conversations with the agent: what a step puts
   back */
export const picture = (state: ProjectState): Uint8Array =>
  toBinary(KeptProjectSchema, create(KeptProjectSchema, { ...state.kept, workbench: undefined, agent: undefined }));

/* carries out a command that can be taken back: the project as it was is kept with a few words on what the command
   did */
export function step<T>(world: World, state: ProjectState, call: Call, label: string, run: () => T): T {
  const before = picture(state);
  const result = run();
  state.steps.push({ entry: create(HistoryEntrySchema, { id: call.id, label, user: call.user }), before });
  if (state.steps.length > STEPS) state.steps.shift();
  state.undone = [];
  tellHistory(world, state, call);
  return result;
}
/* after something that cannot be taken back, such as a commit, the steps before it cannot be either */
export function sealHistory(world: World, state: ProjectState, call: Call): void {
  if (!state.steps.length && !state.undone.length) return;
  state.steps = [];
  state.undone = [];
  tellHistory(world, state, call);
}
