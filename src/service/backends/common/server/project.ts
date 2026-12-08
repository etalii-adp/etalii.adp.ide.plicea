/* What the calls on a project share: finding items, the names things have on disk, what git says of an item, telling
   what changed, and the steps that can be taken back. */
import { clone, create, toBinary, type DescMessage, type MessageShape } from '@bufbuild/protobuf';
import { Refused } from '../../../../storage/backend';
import type { Kind } from '../../../../storage/gen/adp/storage/v1/catalogue_pb';
import { emptyDocument, stampDocument, writeDocument } from '../../../disk/document';
import { folderFormOf } from '../../../disk/folder';
import type { FolderForm } from '../../../../tools/disk';
import { ContentChangesSchema, DocumentSchema, type Document } from '../../../../storage/gen/adp/storage/v1/content_pb';
import {
  ChangedFileSchema,
  ChangeGroupSchema,
  ChangeState,
  GitSnapshotSchema,
  ItemGitSchema,
  RefKind,
  type GitRoot,
  type GitSnapshot,
  type ItemGit,
} from '../../../../storage/gen/adp/storage/v1/git_pb';
import {
  HistoryEntrySchema,
  HistorySnapshotSchema,
  type HistorySnapshot,
} from '../../../../storage/gen/adp/storage/v1/history_pb';
import { KeptProjectSchema } from '../../../../storage/gen/adp/storage/v1/kept_pb';
import {
  LevelSchema,
  LevelsSnapshotSchema,
  ViewMode,
  type Level,
} from '../../../../storage/gen/adp/storage/v1/levels_pb';
import type { Item } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import { StatusSnapshotSchema } from '../../../../storage/gen/adp/storage/v1/status_pb';
import * as rules from '../../../../storage/rules';
import type { Call, ProjectState, World } from './core';
import { headOf, refOf, without } from './graph';
import type { Example } from './seed';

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
  rules.linkOf(
    item,
    one => parentOf(state, one),
    one => !!one.link,
  );
export const readOnly = (state: ProjectState, item: Item): Item | undefined => linkOf(state, parentOf(state, item));
export function writable(state: ProjectState, item: Item): void {
  const from = readOnly(state, item);
  if (from) throw new Refused('read-only', `Read-only, from ${from.name} @ ${from.link!.ref}`);
}

/* an item as the rules of the hierarchy read it */
const elementOf = (world: World, item: Item): rules.Element => {
  const kind = kindOf(world, item);
  return {
    name: item.name,
    file: item.file,
    folder: item.container,
    kept: { suffix: kind.storedSuffix, files: kind.storedFiles, inside: kind.storedInside },
    repository: item.link?.repository,
    root: item.link?.root,
  };
};
/* the name an item has on disk, and where it is */
export const disk = (world: World, item: Item): string => rules.diskOf(elementOf(world, item));
export const pathOf = (world: World, state: ProjectState, item: Item): string =>
  rules.pathOf(item, {
    parentOf: one => parentOf(state, one),
    read: one => elementOf(world, one),
    root: () => state.kept.solution!.path,
    rootIn: () => state.kept.solution!.root,
  });
/* the folder form of a kind whose document is written to the files of its folder, its .adp among them (a web page);
   none for any other kind */
export const folderOf = (kind: Kind): FolderForm<unknown> | undefined => folderFormOf(kind.type);
/* the files an item is stored in, as they show among the changes */
export const filesOf = (world: World, state: ProjectState, item: Item): string[] => {
  const kind = kindOf(world, item);
  const parent = parentOf(state, item);
  if (kind.storedInside) return parent ? [kindOf(world, parent).storedFiles[0] ?? rules.SETTINGS_FILE] : [];
  /* a kind kept as the files of a folder is written to its .adp as well, from the same document (project-format.md,
     section 12) */
  if (kind.storedFiles.length)
    return folderOf(kind) ? [...kind.storedFiles, rules.SETTINGS_FILE] : [...kind.storedFiles];
  return item.container ? [rules.SETTINGS_FILE] : [disk(world, item)];
};
/* a kind's label as it reads inside a sentence */
export const inSentence = (kind: Kind): string => rules.inSentence(kind.label);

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
export const viewOf = (state: ProjectState, item: Item | undefined): ViewMode =>
  rules.inherited(
    item,
    one => parentOf(state, one),
    one => levelOf(state, one.id)?.view || undefined,
    ViewMode.LOGICAL,
  );
export const showsAll = (state: ProjectState, item: Item | undefined): boolean =>
  rules.inherited(
    item,
    one => parentOf(state, one),
    one => levelOf(state, one.id)?.showAll,
    false,
  );

/* the project's own repository, which is the first of its roots, and the changelist a new change is in */
export const ownRoot = (state: ProjectState): GitRoot => state.kept.git!.roots[0];
export const activeChangelist = (state: ProjectState): string =>
  state.kept.git!.changelists.find(list => list.active)?.id ?? '';
/* what git says of an item, made when it is first needed */
export const gitOf = (state: ProjectState, item: Item): ItemGit => {
  const git = state.kept.git!;
  let tracked = git.items.find(entry => entry.itemId === item.id);
  if (!tracked) {
    /* who last changed it is not kept: it follows from the id, as a stand-in for the log of a real repository */
    const h = parseInt(item.id.slice(-6), 36);
    /* a project that was made here from recipes has one commit, of today, by who made it */
    tracked =
      state.kept.made && !state.kept.example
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
/* marks an item as changed, with the file that holds the change, or with the files that are named where its change
   is in other files than the first it is kept in; an item that was added stays added */
export function mark(
  world: World,
  state: ProjectState,
  item: Item,
  as: ChangeState = ChangeState.MODIFIED,
  changed?: readonly string[],
): void {
  const tracked = gitOf(state, item);
  const root = ownRoot(state);
  if (tracked.state === ChangeState.UNSPECIFIED || as === ChangeState.ADDED) tracked.state = as;
  const files =
    changed ?? (as === ChangeState.ADDED ? filesOf(world, state, item) : filesOf(world, state, item).slice(0, 1));
  let group = root.changes.find(change => change.itemId === item.id);
  if (!group) {
    group = create(ChangeGroupSchema, { itemId: item.id });
    root.changes.push(group);
  }
  /* a file that was changed before stays in the changelist it was put in; a new change is in the active one */
  const listed = new Map(group.files.map(file => [file.path, file.changelist]));
  if (as === ChangeState.ADDED) group.files = [];
  for (const path of files)
    if (!group.files.some(file => file.path === path))
      group.files.push(
        create(ChangedFileSchema, {
          path,
          state: tracked.state,
          changelist: listed.get(path) ?? activeChangelist(state),
        }),
      );
}
/* forgets what is not committed of an item and everything under it */
export function unmark(state: ProjectState, items: Item[], forget = false): void {
  const git = state.kept.git!;
  const root = ownRoot(state);
  const ids = new Set(items.map(item => item.id));
  root.changes = root.changes.filter(change => !ids.has(change.itemId));
  if (forget) git.items = git.items.filter(item => !ids.has(item.itemId));
  else for (const tracked of git.items) if (ids.has(tracked.itemId)) tracked.state = ChangeState.UNSPECIFIED;
}

/* telling what changed, store by store; each bumps the store's revision. What changed in the hierarchy is told in
   open-levels.ts, to each connection what is in the levels it holds open. */
/* a store that is told of as a whole: its revision goes up, and what is kept of it is what is told */
function tellWhole<D extends DescMessage>(
  world: World,
  state: ProjectState,
  call: Call,
  store: string,
  schema: D,
  kept: MessageShape<D> & { revision: number },
): void {
  kept.revision++;
  world.server.changed.add(state.id);
  world.server.emit(store, state.id, kept.revision, call, schema, kept);
}
/* what is said of git as it is now: every item has a last change, made the first time it is asked for, the
   repository has the message of the commit that is checked out, and every branch says what it follows and how far it
   is from it: the one that is checked out as the repository says it, any other counted where the repository has the
   branch it follows */
export function gitNow(state: ProjectState): GitSnapshot {
  for (const item of state.items.values()) gitOf(state, item);
  const root = ownRoot(state);
  const at = headOf(state, root);
  const log = state.kept.log;
  root.lastMessage = (log.find(commit => commit.hash === at) ?? log[0])?.message ?? '';
  /* the branches that follow a branch of each remote */
  for (const remote of root.remotes)
    remote.followedBy = root.refs
      .filter(
        ref =>
          ref.kind === RefKind.LOCAL &&
          (ref.name === root.branch ? root.upstream : ref.upstream).startsWith(`${remote.name}/`),
      )
      .map(ref => ref.name);
  for (const branch of root.refs.filter(ref => ref.kind === RefKind.LOCAL)) {
    const up = refOf(root, branch.upstream);
    if (branch.name === root.branch)
      Object.assign(branch, { upstream: root.upstream, ahead: root.ahead, behind: root.behind });
    else if (up)
      Object.assign(branch, {
        upstream: up.name,
        ahead: without(log, branch.hash, up.hash).length,
        behind: without(log, up.hash, branch.hash).length,
      });
  }
  return state.kept.git!;
}
export function tellGit(world: World, state: ProjectState, call: Call): void {
  gitNow(state);
  tellWhole(world, state, call, 'Git', GitSnapshotSchema, state.kept.git!);
}
export const tellLevels = (world: World, state: ProjectState, call: Call): void =>
  tellWhole(world, state, call, 'Levels', LevelsSnapshotSchema, state.kept.levels!);
export const tellStatus = (world: World, state: ProjectState, call: Call): void =>
  tellWhole(world, state, call, 'Status', StatusSnapshotSchema, state.kept.status!);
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
    written: written.map(doc => documentNow(world, state, doc)),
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

/* the example a project was made as a copy of, when it was and the example is still here */
export const exampleOf = (world: World, state: ProjectState): Example | undefined =>
  state.kept.example ? world.seed.examples.find(example => example.id === state.kept.example) : undefined;
/* The text of an item's stored form before anything was written of it: what the seed gives for the projects it
   brought, what its example gives for a copy of one, and nothing for any other project that was made here. */
export const startText = (world: World, state: ProjectState, item: Item): string =>
  state.kept.made
    ? (exampleOf(world, state)?.document(state, item, world) ?? '')
    : world.seed.document(state, item, world);
/* A document that is an .adp of its own holds what identifies it (project-format.md, section 11). Here the item says
   what that is, so the text of such a document is given with the id, name, kind, icon and colour the item has now, whatever
   it was written with; one nothing was written of yet is a document of its kind with nothing in it. */
export const keptAsAdp = (kind: Kind): boolean => kind.storedSuffix === rules.SETTINGS_FILE;
export function textNow(world: World, item: Item, text: string): string {
  const kind = kindOf(world, item);
  if (!keptAsAdp(kind)) return text;
  const identity = {
    id: item.id,
    name: item.name,
    kind: kind.type,
    icon: item.icon || undefined,
    colour: item.colour || undefined,
  };
  return text
    ? stampDocument(text, identity)
    : writeDocument({ header: [], ...identity }, emptyDocument(identity.kind));
}
/* a document as it is told and answered: one that is an .adp of its own with what its item is now */
export function documentNow(world: World, state: ProjectState, doc: Document): Document {
  const item = state.items.get(doc.itemId);
  const text = item ? textNow(world, item, doc.text) : doc.text;
  if (text === doc.text) return doc;
  const told = clone(DocumentSchema, doc);
  told.text = text;
  return told;
}
/* the document of an item as it is kept, or as it starts where nothing was written of it */
export const documentOf = (world: World, state: ProjectState, item: Item): Document =>
  documentNow(
    world,
    state,
    state.documents.get(item.id) ?? create(DocumentSchema, { itemId: item.id, text: startText(world, state, item) }),
  );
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
  world.stepped(state, call);
  return result;
}
/* after something that cannot be taken back, such as a commit, the steps before it cannot be either */
export function sealHistory(world: World, state: ProjectState, call: Call): void {
  if (!state.steps.length && !state.undone.length) return;
  state.steps = [];
  state.undone = [];
  tellHistory(world, state, call);
}
