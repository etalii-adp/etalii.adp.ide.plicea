/* The items a level shows, with the files that are no items of their own. */
import * as rules from '../../../../storage/rules';
import type { Item } from '../types';
import {
  documentPath,
  embedded,
  everyItem,
  fileAt,
  filesOf,
  keepsFile,
  keepsFileById,
  modeOf,
  ownerOf,
  path,
  retires,
  revives,
  rootItem,
  showAll,
  storedAsFiles,
} from '../model';
import { FILE } from '../../../../loader/system';
import { shortGuidOf } from '../../../../storage/ids';
import { openedProject } from '../storage';
import { KINDS } from '../kinds';
import { nth, present } from '../../../../platform/present';

export const asFile = (item: Item): boolean => !!item.parent && modeOf(item.parent) === 'files';
export const crumbsOf = (item: Item): Item[] => {
  const crumbs: Item[] = [];
  for (let ancestor: Item | null = item; ancestor; ancestor = ancestor.parent) {
    crumbs.unshift(ancestor);
  }
  return crumbs;
};
export const inside = (item: Item, container: Item): boolean => {
  for (let ancestor: Item | null = item; ancestor; ancestor = ancestor.parent) {
    if (ancestor === container) {
      return true;
    }
  }
  return false;
};

/* a file of the File System view that holds no text */
export const binary = (item: Item): boolean => !!item.pseudo && /\.(dll|pdb|exe|pyc)$/.test(item.name);
export const fileOf = (item: Item): string => (item.parent?.pseudo ? fileOf(item.parent) + '/' + item.name : item.name);

/* a file under an item or under a folder of files; whether git ignores it is what a person said of it, or else what its
   place says */
const pseudoFile = (parent: Item, name: string, ignored = false): Item => {
  const key = parent.id + name;
  let file = fileAt(key);
  if (!file) {
    const entries: Item[] = [];
    file = {
      pseudo: true,
      name,
      kind: FILE,
      parent,
      id: shortGuidOf('file/' + parent.id + '/' + name),
      get ignored(): boolean {
        return openedProject().git.ignores(ownerOf(this), fileOf(this)) ?? ignored;
      },
      get entries(): Item[] | undefined {
        return entries.length ? entries : undefined;
      },
    };
    keepsFile(key, file);
    keepsFileById(file.id, file);
    folders.set(file, entries);
  }
  return file;
};
/* A tab of the document area that is no item and no file: what a tool shows of the repository, such as the difference
   of a file. It is made once per key, and what says what it is, such as "Difference". */
const tabs = new Map<string, Item>();
const tabWhat = new WeakMap<Item, string>();
export const retireTab = (tab: Item): void => {
  retires(tab);
};
export const reviveTab = (tab: Item): void => {
  revives(tab);
};
/* The item that stands for a tab that shows no item of the project, such as a diff, made once for each key. */
export function tabItem(key: string, name: string, what: string, icon = 'diff'): Item {
  let tab = tabs.get(key);
  if (!tab) {
    tab = {
      pseudo: true,
      name,
      kind: FILE,
      parent: rootItem(),
      id: shortGuidOf('tab/' + key),
      icon,
      ignored: false,
    };
    tabs.set(key, tab);
    keepsFileById(tab.id, tab);
    tabWhat.set(tab, what);
  }
  return tab;
}
/* what a tab that is no item and no file is, or nothing for an item or a file */
export const tabOf = (item: Item): string | undefined => tabWhat.get(item);
/* what the tab of a tool window that shows as a document is (window-documents.ts) */
export const WINDOW_TAB = 'Tool window';
export const isWindowTab = (item: Item): boolean => tabOf(item) === WINDOW_TAB;
/* true for what opens as a text in the editor: a file that is no folder and holds text, and an item of a kind that is
   edited as text */
export const asText = (item: Item): boolean =>
  item.pseudo
    ? !item.entries && !binary(item) && !tabOf(item)
    : present(KINDS[item.kind], 'KINDS[item.kind]').tool === 'code';
/* a file in the folder of an item, as the File System view shows it */
export const fileUnder = (owner: Item, name: string): Item => pseudoFile(owner, name);
/* the files of an item that is kept as a folder of files: the ones its kind names, the ones beside them, and its
   settings */
export const filesIn = (item: Item): Item[] => [
  ...filesOf(item).map(name => pseudoFile(item, name)),
  ...pseudoFiles(item, item.files ?? [], false),
  pseudoFile(item, rules.SETTINGS_FILE),
];
/* what each folder of files holds */
const folders = new WeakMap<Item, Item[]>();
/* the files of an owner by their paths; a path with folders in it, such as bin/Debug/app.dll, gives a folder that holds
   the rest */
const pseudoFiles = (owner: Item, paths: readonly string[], ignored: boolean): Item[] => {
  const top: Item[] = [];
  for (const path of paths) {
    const cut = path.indexOf('/');
    const file = pseudoFile(owner, cut < 0 ? path : path.slice(0, cut), ignored);
    if (!top.includes(file)) {
      top.push(file);
    }
    if (cut >= 0) {
      const inner = nth(pseudoFiles(file, [path.slice(cut + 1)], ignored), 0);
      const entries = present(folders.get(file), 'folders.get(file)');
      if (!entries.includes(inner)) {
        entries.push(inner);
      }
    }
  }
  return top;
};

/* true for an item that holds items which are not read yet */
export const unread = (item: Item): boolean => !!item.children && (item.childCount ?? 0) > item.children.length;
/* true for an item the Explorer shows something under, also while its children are not read yet */
export const holdsShown = (item: Item): boolean => shownChildren(item).length > 0 || unread(item);

/* what the Explorer shows under an item, in the view its level has */
export function shownChildren(item: Item): Item[] {
  if (item.pseudo) {
    return [...(item.entries ?? [])];
  }
  const asFiles = item.children ? modeOf(item) === 'files' : asFile(item);
  if (!asFiles) {
    return item.children ? [...item.children] : [];
  }
  const shown = (item.children ?? []).filter(child => !embedded(child));
  if (storedAsFiles(item)) {
    shown.push(...filesOf(item).map(name => pseudoFile(item, name)));
  }
  if (item.files) {
    shown.push(...pseudoFiles(item, item.files, false));
  }
  if (item.children || storedAsFiles(item)) {
    shown.push(pseudoFile(item, rules.SETTINGS_FILE));
    if (showAll(item)) {
      if (item.ignoredFiles) {
        shown.push(...pseudoFiles(item, item.ignoredFiles, true));
      }
      shown.push(pseudoFile(item, rules.USER_SETTINGS_FILE, true));
      if (storedAsFiles(item)) {
        shown.push(pseudoFile(item, rules.PREVIEW_FILE, true));
      }
    }
  }
  return shown;
}

/* the item whose file a relative address in the document of another leads to (spec 107, FR-016): read from the folder
   of that document's file, or from the project's root folder where it begins with a slash; nothing for an address of
   the web or a mark in the same document */
/* the relative address of one item's file as seen from the folder of another's, as byPath reads it back */
export const addressOf = (from: Item, to: Item): string => {
  const here = documentPath(from).split('/').slice(0, -1);
  const there = documentPath(to).split('/');
  let same = 0;
  while (same < here.length && same < there.length - 1 && here[same] === there[same]) {
    same++;
  }
  return [...here.slice(same).map(() => '..'), ...there.slice(same)].join('/');
};
export const byPath = (from: Item, address: string): Item | undefined => {
  if (/^[a-z][a-z0-9+.-]*:/i.test(address) || address.startsWith('//') || address.startsWith('#')) {
    return undefined;
  }
  let plain: string;
  try {
    plain = decodeURIComponent(nth(address.split(/[?#]/), 0));
  } catch {
    return undefined;
  }
  if (!plain) {
    return undefined;
  }
  const at = plain.startsWith('/') ? path(rootItem()).split('/') : documentPath(from).split('/').slice(0, -1);
  for (const part of plain.split('/')) {
    if (part === '..') {
      at.pop();
    } else if (part && part !== '.') {
      at.push(part);
    }
  }
  const wanted = at.join('/');
  const is = (one: Item): boolean =>
    one !== from && !one.pseudo && (path(one) === wanted || documentPath(one) === wanted);
  /* the hierarchy as it is drawn first, which holds every item of a level that was opened; every item of the project
     is asked for the first time a link is followed and is here a moment later */
  return inHierarchy(rootItem(), is) ?? everyItem().find(is);
};
const inHierarchy = (item: Item, is: (one: Item) => boolean): Item | undefined => {
  if (is(item)) {
    return item;
  }
  for (const child of item.children ?? []) {
    const found = inHierarchy(child, is);
    if (found) {
      return found;
    }
  }
  return undefined;
};
