/* The entries of the menus of the Explorer: new files, Git, notes and what a tool adds. */
import type { FileOf, Item, KindName } from '../types';
import { disk, filesOf, lockedWhy, onDisk, ownerOf, storedAsFiles } from '../model';
import { act, openedProject, pageStorage } from '../storage';
import { state, update } from '../state';
import { openDoc } from '../open';
import { askName, diskName, rename } from '../explorer';
import { asText, fileOf, tabOf } from '../model/shown-items';
import { PREVIEW_FILE, SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../../storage/rules/names-and-paths';
import type { MenuEntry } from '../../popups';
import { openIn } from '../app';
import { failed } from '../failed';
import { KINDS, acceptsOf, inSentence, notHereWhy } from '../kinds';
import { annotate, gitFile } from '../tools/code';
import { diffLocal, diffWithLocal } from '../tools/diff';
import { KEYS } from '../../keys/default-keys';
import { gitPart } from '../given-parts';
import { noteFor } from '../notes/free-place';
import { showAsCard, showAsNote } from '../notes/press-note';
import { pagePortal } from '../portal';
import { toolHost } from '../tool-host';
import { present } from '../../../../platform/present';
import { offersSaveAs, saveAs, unsavable } from '../save-as';

/* why nothing goes in a level, in words, or nothing where something can */
const readBy = (level: Item): string | null =>
  level.link && !level.link.editable ? 'Read-only, from a linked repository' : lockedWhy(level);

/* adds an item of a kind under a parent, opens it and starts naming it */
async function add(parent: Item, kind: KindName): Promise<void> {
  const made = await act(openedProject().solution.add(parent, kind));
  if (!made) {
    return;
  }
  update('expanded', set => void set.add(parent.id));
  openDoc(made.item);
  rename(made.item);
}
/* New > File of the File System view: an empty file in the folder of an item, or in a folder of files, opened once it
   is there */
export function newFile(owner: Item, folder = ''): void {
  askName('New File', '', 'Add', name => {
    void act(openedProject().solution.addFile(owner, name, folder)).then(done => {
      if (!done) {
        return;
      }
      update('expanded', set => void set.add(owner.id));
    });
  });
}
/* where New > File of a file of the File System view puts the new one: in the folder it is, or that it is in */
export const folderFor = (item: Item): { owner: Item; folder: string } => {
  const owner = ownerOf(item);
  const folder = item.entries ? item : item.parent?.pseudo ? item.parent : null;
  return { owner, folder: folder ? fileOf(folder) : '' };
};
/* why a file of the File System view keeps its name: Plicea keeps it, or it is what its item is kept as */
export const keptName = (item: Item): string | null =>
  [SETTINGS_FILE, USER_SETTINGS_FILE, PREVIEW_FILE].includes(item.name) && !item.parent?.pseudo
    ? `${item.name} is kept by Plicea`
    : !item.parent?.pseudo && !item.entries && filesOf(ownerOf(item)).includes(item.name)
      ? `${ownerOf(item).name} is kept as this file`
      : null;
/* Open In, where the page runs in the desktop app: what is wrong is said in the Problems */
export const openInOf = (item: Item): MenuEntry[] =>
  tabOf(item)
    ? []
    : openIn(onDisk(item), why => {
        failed(why, undefined, item);
      });

export const changed = (item: Item): boolean => !!item.vcs || (item.children ?? []).some(changed);
/* the changed files of an item and of everything under it that git tracks, as a rollback is told of them; or, of
   other changes that are handed in, the files git does not track */
export function changedFiles(item: Item, changes = openedProject().git.changes): FileOf[] {
  const within = (one: Item | null): boolean => !!one && (one === item || within(one.parent));
  return changes.flatMap(change =>
    within(change.item) ? change.files.map(file => ({ item: change.item, file: file.file, vcs: file.vcs })) : [],
  );
}

/* whether a kind is kept as a file of one whole name (package.json), as src/core/disk/names.ts wholeName says */
const isWholeName = (stored: string): boolean => /^[^.@]/.test(stored) && !stored.includes('/');
/* why a level takes no more of a kind kept as a file of one whole name: an item of a kind kept as that file is in it
   already, and a level holds one file of a name */
function wholeTaken(level: Item, kind: KindName): string | null {
  const stored = present(KINDS[kind], 'KINDS[kind]').stored;
  if (typeof stored !== 'string' || !isWholeName(stored)) {
    return null;
  }
  return (level.children ?? []).some(child => !child.pseudo && KINDS[child.kind]?.stored === stored)
    ? `${level.name} holds a ${stored} already: add it in a folder of its own`
    : null;
}

/* the kinds of item a level takes, as the entries of a menu, each of which adds one to it */
export const newEntries = (level: Item): MenuEntry[] =>
  acceptsOf(level).map(kind => ({
    label: present(KINDS[kind], 'KINDS[kind]').label,
    icon: present(KINDS[kind], 'KINDS[kind]').icon,
    disabled: notHereWhy(kind) ?? wholeTaken(level, kind),
    action: () => void add(level, kind),
  }));

/* What git shows of an item or a file: its difference where it is one file, beside what is checked out and beside a
   branch or a tag, its history, and the commits of its lines where it opens as text. An item that holds items, or is kept as a
   folder of files, has the history of its folder. */
export function gitOfFile(item: Item): MenuEntry[] {
  const [file, name] = [gitFile(item), item.pseudo ? item.name : disk(item)];
  const one = item.pseudo ? !item.entries : !item.children && !storedAsFiles(item);
  /* a branch or a tag the file is compared with: the file as that one has it, beside the file as it is on disk */
  const beside = (tag: boolean): MenuEntry[] =>
    openedProject()
      .git.refs.filter(ref => (ref.kind === 'tag') === tag)
      .map(ref => ({
        label: ref.name,
        icon: tag ? 'tagi' : 'branch',
        action: () => {
          diffWithLocal(file, name, ref.name, ref.name);
        },
      }));
  const [branches, tags] = [beside(false), beside(true)];
  return [
    one && {
      label: 'Show Diff',
      shortcut: KEYS.diff,
      icon: 'diff',
      action: () => {
        diffLocal(file, name);
      },
    },
    { label: 'Show History', icon: 'clock', action: () => gitPart()?.history(file, name) },
    one && {
      label: 'Annotate with Git Blame',
      disabled: asText(item) ? null : 'This file does not open as text',
      action: () => {
        openDoc(item, 'editor');
        annotate(item);
      },
    },
    one && {
      label: 'Compare with Branch or Tag',
      submenu: [branches, tags.length && branches.length ? ('-' as const) : null, tags].flat(),
    },
  ];
}
/* Show as Note or Show as Card, for an item of a kind that can show as a note on the canvas of its level; the level
   keeps which one in its .adp, for everyone */
export function noteEntries(item: Item): MenuEntry[] {
  const level = item.parent;
  if (!level?.children || level.pseudo || !KINDS[item.kind]?.notes || item.pseudo) {
    return [];
  }
  const why = readBy(level);
  return noteFor(level, item)
    ? [
        {
          label: 'Show as Card',
          icon: present(KINDS[item.kind], 'KINDS[item.kind]').icon,
          disabled: why,
          action: () => void showAsCard(item),
        },
      ]
    : [{ label: 'Show as Note', icon: 'note', disabled: why, action: () => void showAsNote(item) }];
}
/* the entry Collaborate of an item whose tool collaborates, where the page offers it */

/* Add Tool and Remove Tool of an item: the tools that add ways to its kind only where they were added, each kept in
   the item's .adp under tools */
export function toolEntries(item: Item, why: string | null): MenuEntry[] {
  const addable = pagePortal().views.addableTo?.(item) ?? [];
  if (!addable.length) {
    return [];
  }
  const has = item.tools ?? [];
  const set = (tools: readonly string[]): void => void act(openedProject().solution.setTools(item, tools));
  const adding = addable.filter(one => !has.includes(one.tool));
  const added = addable.filter(one => has.includes(one.tool));
  const entries: MenuEntry[] = [];
  if (adding.length) {
    entries.push({
      label: 'Add Tool',
      icon: 'plus',
      disabled: why,
      submenu: adding.map(one => ({
        label: one.label,
        icon: 'toolbox',
        action: () => {
          set([...has, one.tool]);
        },
      })),
    });
  }
  if (added.length) {
    entries.push({
      label: 'Remove Tool',
      icon: 'trash',
      disabled: why,
      submenu: added.map(one => ({
        label: one.label,
        icon: 'toolbox',
        action: () => {
          set(has.filter(tool => tool !== one.tool));
        },
      })),
    });
  }
  return entries;
}

/* The entry that shares an item with guests. */
export function collaborateEntry(item: Item): MenuEntry[] {
  const entry = toolHost.collaboration.offer(item);
  return entry ? [entry] : [];
}
/* The entries that make a plain folder of the File System view into an element that holds items, one for each kind
   that adds nothing to its folder but holds items (a group): its .adp is written in the folder, which keeps its name
   and its files. Only a folder right under a level can be; one in such a folder waits for that one first. */
export function convertEntries(folder: Item): MenuEntry[] {
  if (!folder.entries || tabOf(folder)) {
    return [];
  }
  const level = present(folder.parent, 'folder.parent');
  const why = folder.ignored
    ? 'Git ignores this folder'
    : level.pseudo
      ? 'Convert the folder it is in first'
      : !level.children
        ? 'The files of this folder belong to its item'
        : readBy(level);
  return Object.values(pageStorage().catalogue.kinds)
    .filter(kind => kind.inherits)
    .map(kind => ({
      label: 'Convert to ' + kind.label,
      icon: kind.icon,
      disabled:
        why ?? (acceptsOf(level).includes(kind.name) ? null : `${level.name} does not take ${inSentence(kind.name)}`),
      action: () => void convert(level, folder, kind.name),
    }));
}
/* makes a plain folder of a level into an element of a kind, and opens that in the place of the folder */
async function convert(level: Item, folder: Item, kind: KindName): Promise<void> {
  const made = await act(openedProject().solution.add(level, kind, folder.name));
  if (!made) {
    return;
  }
  state.tabs = state.tabs.filter(tab => tab !== folder);
  update('expanded', set => void set.add(level.id));
  update('expanded', set => void set.add(made.item.id));
  openDoc(made.item);
}
/* The entries that make a plain file of the File System view into an element of a kind that adopts files, one for each
   such kind whose ending its name has, or whose one name it is (Directory.Packages.props): the file stays as it is, and
   its level gets an entry for it. A file with such an
   ending is an element by itself where its level takes the kind, so these are the files of a level that does not take
   it; the entry makes it one all the same. Only a file right under a level can be. Such a file may be an element
   already by a shorter ending, as a plans.speckit.yaml is a YAML file of a level that takes YAML files and no Spec
   Kit: it is offered the kinds whose ending is longer than that of the kind it is. */
export function adoptEntries(file: Item): MenuEntry[] {
  if (file.entries || tabOf(file)) {
    return [];
  }
  const level = file.parent;
  if (!level) {
    return [];
  }
  const name = diskName(file);
  const endingIn = (kind: { stored?: unknown; also?: readonly string[] | undefined }): number =>
    typeof kind.stored === 'string'
      ? Math.max(
          0,
          ...[kind.stored, ...(kind.also ?? [])]
            .filter(ending => name.endsWith(ending) && name !== ending)
            .map(ending => ending.length),
        )
      : 0;
  const own = file.pseudo ? 0 : endingIn(pageStorage().catalogue.kinds[file.kind] ?? {});
  if (!file.pseudo && !own) {
    return [];
  }
  const kinds = Object.values(pageStorage().catalogue.kinds).filter(
    kind =>
      kind.adopts &&
      typeof kind.stored === 'string' &&
      kind.stored !== '@' &&
      (isWholeName(kind.stored) ? file.pseudo && name === kind.stored : endingIn(kind) > own),
  );
  if (!kinds.length) {
    return [];
  }
  const why = file.ignored
    ? 'Git ignores this file'
    : level.pseudo
      ? 'Convert the folder it is in first'
      : !level.children
        ? 'The files of this folder belong to its item'
        : readBy(level);
  return kinds.map(kind => ({
    label: 'Add as ' + kind.label,
    icon: kind.icon,
    disabled: why,
    action: () => void adopt(level, file, kind.name),
  }));
}
/* makes a plain file of a level into an element of a kind, and opens that */
async function adopt(level: Item, file: Item, kind: KindName): Promise<void> {
  const made = await act(openedProject().solution.add(level, kind, '', diskName(file)));
  if (!made) {
    return;
  }
  state.tabs = state.tabs.filter(tab => tab !== file);
  update('expanded', set => void set.add(level.id));
  openDoc(made.item);
}
/* Save As, where the page runs in a browser: a file saved to the computer as it is, a folder with all it holds */
export const saveAsEntry = (item: Item): MenuEntry[] =>
  offersSaveAs() && !tabOf(item)
    ? [
        {
          label: 'Save As',
          disabled: unsavable(item),
          action: () => void saveAs(item),
        },
      ]
    : [];
