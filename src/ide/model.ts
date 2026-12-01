/* The hierarchy as the IDE reads it: lookup, paths on disk, and the logical and file-system views of a level. The items
   come from the solution store; the files of the File System view that are no items are made here. */
import { shortGuidOf } from '../storage/ids';
import * as rules from '../storage/rules';
import { KINDS } from './kinds';
import { project } from './storage';
import type { Item, ViewMode } from './types';

/* the root of the project that is open */
export let ROOT: Item;
/* called once the project is open */
export function bindModel(): void {
  ROOT = project.solution.root;
}

/* a file of the File System view that is no item of its own; made once per owner and name */
const files = new Map<string, Item>();
const filesById = new Map<string, Item>();

/* an item, or a file of the File System view, by its id */
export const byId = (id: string): Item | undefined => project.solution.byId(id) ?? filesById.get(id);
/* true while an item is part of the hierarchy; a file is as long as the item it belongs to is */
export const alive = (item: Item): boolean => (item.pseudo ? alive(ownerOf(item)) : project.solution.has(item));
/* the nearest item that is still there: the item itself, or what it was in */
export const nearest = (item: Item): Item => {
  for (let ancestor: Item | null = item; ancestor; ancestor = ancestor.parent) if (alive(ancestor)) return ancestor;
  return ROOT;
};
/* an ontology model by its name, as a reference to an entity type names it */
export const modelNamed = (name: string): Item | undefined =>
  [...project.solution.all()].find(item => item.name === name && KINDS[item.kind].tool === 'onto');
/* every item something holds for, in the order of the hierarchy */
const every = (holds: (item: Item) => boolean): Item[] => {
  const found: Item[] = [];
  const look = (item: Item): void => {
    if (holds(item)) found.push(item);
    item.children?.forEach(look);
  };
  look(ROOT);
  return found;
};
export const ofKind = (kind: string): Item[] => every(item => item.kind === kind);
/* the repositories linked into the project, at whatever level */
export const linkedRepos = (): Item[] => every(item => !!item.link);

export const slug = rules.slug;
/* the files of an item that is stored as a folder of files, and the suffix of one that is stored as a single file */
export const filesOf = (item: Item): readonly string[] => {
  const stored = KINDS[item.kind].stored;
  return typeof stored === 'object' ? stored : [];
};
export const suffixOf = (item: Item): string => {
  const stored = KINDS[item.kind].stored;
  return typeof stored === 'string' ? stored : '';
};
export const storedAsFiles = (item: Item): boolean => typeof KINDS[item.kind].stored === 'object';
/* stored inside its parent's file */
export const embedded = (item: Item): boolean => KINDS[item.kind].stored === '@';
/* a pure container, with no tool of its own */
export const isBox = (item: Item): boolean => !!item.children && !KINDS[item.kind].tool;
/* an item as the rules of the hierarchy read it */
const elementOf = (item: Item): rules.Element => ({
  name: item.name,
  file: item.file,
  folder: !!item.children,
  kept: { suffix: embedded(item) ? '' : suffixOf(item), files: filesOf(item), inside: embedded(item) },
  repository: item.link?.repo,
  root: item.link?.root,
});
const parentOf = (item: Item): Item | null => item.parent;
/* the name an item has on disk: the one it was given, or one made from its name */
export const disk = (item: Item): string => rules.diskOf(elementOf(item));
/* the repository of a link in words, and where in it the linked project is */
export const repositoryOf = (link: NonNullable<Item['link']>): string =>
  link.repo === rules.OWN_REPOSITORY ? 'This repository' : link.repo;
/* the linked repository an item is, or is in */
export const linkOf = (item: Item | null): Item | null => rules.linkOf(item, parentOf, one => !!one.link) ?? null;
/* the linked repository that makes an item read-only: one it is in, not one it is itself */
export const readOnlyBy = (item: Item): Item | null => linkOf(item.parent);
/* where an item is on disk; a file of the File System view is in the folder of what it is under */
export const path = (item: Item): string =>
  item.pseudo
    ? path(item.parent!) + '/' + item.name
    : rules.pathOf(item, {
        parentOf,
        read: elementOf,
        root: () => project.solution.path,
        rootIn: () => project.solution.folder,
      });
export const modeOf = (item: Item): ViewMode =>
  rules.inherited(item, parentOf, one => one.mode || undefined, 'logical');
export const showAll = (item: Item): boolean => rules.inherited(item, parentOf, one => one.showAll, false);
export const asFile = (item: Item): boolean => !!item.parent && modeOf(item.parent) === 'files';
export const crumbsOf = (item: Item): Item[] => {
  const crumbs: Item[] = [];
  for (let ancestor: Item | null = item; ancestor; ancestor = ancestor.parent) crumbs.unshift(ancestor);
  return crumbs;
};
export const inside = (item: Item, container: Item): boolean => {
  for (let ancestor: Item | null = item; ancestor; ancestor = ancestor.parent) if (ancestor === container) return true;
  return false;
};

/* a file of the File System view that holds no text */
export const binary = (item: Item): boolean => !!item.pseudo && /\.(dll|pdb|exe|pyc)$/.test(item.name);
/* the item a file of the File System view belongs to, and the file's path from there */
export const ownerOf = (item: Item): Item => (item.pseudo ? ownerOf(item.parent!) : item);
export const fileOf = (item: Item): string => (item.parent?.pseudo ? fileOf(item.parent) + '/' + item.name : item.name);

/* a file under an item or under a folder of files; whether git ignores it is what a person said of it, or else what its
   place says */
const pseudoFile = (parent: Item, name: string, ignored = false): Item => {
  const key = parent.id + name;
  let file = files.get(key);
  if (!file) {
    const entries: Item[] = [];
    file = {
      pseudo: true,
      name,
      kind: 'file',
      parent,
      id: shortGuidOf('file/' + parent.id + '/' + name),
      get ignored(): boolean {
        return project.git.ignores(ownerOf(this), fileOf(this)) ?? ignored;
      },
      get entries(): Item[] | undefined {
        return entries.length ? entries : undefined;
      },
    };
    files.set(key, file);
    filesById.set(file.id, file);
    folders.set(file, entries);
  }
  return file;
};
/* what each folder of files holds */
const folders = new WeakMap<Item, Item[]>();
/* the files of an owner by their paths; a path with folders in it, such as bin/Debug/app.dll, gives a folder that holds
   the rest */
const pseudoFiles = (owner: Item, paths: readonly string[], ignored: boolean): Item[] => {
  const top: Item[] = [];
  for (const path of paths) {
    const cut = path.indexOf('/');
    const file = pseudoFile(owner, cut < 0 ? path : path.slice(0, cut), ignored);
    if (!top.includes(file)) top.push(file);
    if (cut >= 0) {
      const inner = pseudoFiles(file, [path.slice(cut + 1)], ignored)[0];
      const entries = folders.get(file)!;
      if (!entries.includes(inner)) entries.push(inner);
    }
  }
  return top;
};

/* what the Explorer shows under an item, in the view its level has */
export function shownChildren(item: Item): Item[] {
  if (item.pseudo) return [...(item.entries ?? [])];
  const asFiles = item.children ? modeOf(item) === 'files' : asFile(item);
  if (!asFiles) return item.children ? [...item.children] : [];
  const shown = (item.children || []).filter(child => !embedded(child));
  if (storedAsFiles(item)) shown.push(...filesOf(item).map(name => pseudoFile(item, name)));
  if (item.files) shown.push(...pseudoFiles(item, item.files, false));
  if (item.children || storedAsFiles(item)) {
    shown.push(pseudoFile(item, rules.SETTINGS_FILE));
    if (showAll(item)) {
      if (item.ignoredFiles) shown.push(...pseudoFiles(item, item.ignoredFiles, true));
      shown.push(pseudoFile(item, rules.USER_SETTINGS_FILE, true));
      if (storedAsFiles(item)) shown.push(pseudoFile(item, rules.PREVIEW_FILE, true));
    }
  }
  return shown;
}
