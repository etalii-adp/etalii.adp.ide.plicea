/* The hierarchy as the IDE reads it: lookup, paths on disk, and the logical and file-system views of a level. The items
   come from the solution store, which reads a level when it is held open and an item when it is named; the files of
   the File System view that are no items are made here. */
import { shortGuidOf } from '../../../storage/ids';
import * as rules from '../../../storage/rules';
import type { Query } from '../../../storage';
import { KINDS, switchedOff } from './kinds';
import { awaited } from './parts';
import { pagePortal } from './portal';
import { openedProject, pageStorage } from './storage';
import type { Item, Problem, ToolName, ViewMode } from './types';
import { FILE } from '../../../loader/system';
import { present } from '../../../platform/present';

/* the root of the project that is open */
let root: Item;
export const rootItem = (): Item => root;
/* called once the project is open */
export function bindModel(): void {
  root = openedProject().solution.root;
}

/* a file of the File System view that is no item of its own; made once per owner and name */
const files = new Map<string, Item>();
const filesById = new Map<string, Item>();

/* An item, or a file of the File System view, by its id. An item that is not here yet, such as one a document names
   in a level nobody opened, is asked for, and the page is drawn again when it is here. */
export function byId(id: string): Item | undefined {
  const item = filesById.get(id) ?? openedProject().solution.seek(id, true);
  if (!item && id) {
    awaited();
  }
  return item;
}
/* The items a search finds, as far as they are here: it is asked when nobody asked it before, and the part that is
   drawn with it is drawn again when its items are here. */
function found(query: Query): readonly Item[] {
  const items = openedProject().solution.found(query);
  if (!openedProject().solution.settled(query)) {
    awaited();
  }
  return items;
}
/* true while an item is part of the hierarchy; a file is as long as the item it belongs to is */
export const alive = (item: Item): boolean =>
  item.pseudo ? !retired.has(item) && alive(ownerOf(item)) : openedProject().solution.has(item);
/* the nearest item that is still there: the item itself, or what it was in */
export const nearest = (item: Item): Item => {
  for (let ancestor: Item | null = item; ancestor; ancestor = ancestor.parent) {
    if (alive(ancestor)) {
      return ancestor;
    }
  }
  return rootItem();
};
/* Every item of the project, wherever it is, in the order they were made; and the items a tool is for. The store
   asks for them the first time, and the page is drawn again when they are here. */
export const everyItem = (): readonly Item[] => found({});
export const ofTool = (tool: ToolName): readonly Item[] =>
  found({
    kinds: pageStorage()
      .catalogue.kindsOf(tool)
      .filter(kind => !switchedOff(kind)),
  });
/* where an item is in the hierarchy: its place among its siblings, under that of each level above it */
const placeOf = (item: Item): number[] =>
  item.parent ? [...placeOf(item.parent), item.parent.children?.indexOf(item) ?? 0] : [];
/* items in the order of the hierarchy */
export const inOrder = (items: readonly Item[]): Item[] => {
  const places = new Map(items.map(item => [item, placeOf(item)]));
  return [...items].sort((a, b) => {
    const [at, bt] = [present(places.get(a), 'places.get(a)'), present(places.get(b), 'places.get(b)')];
    for (let i = 0; i < at.length && i < bt.length; i++) {
      if (at[i] !== bt[i]) {
        return at[i] - bt[i];
      }
    }
    return at.length - bt.length;
  });
};
export const ofKind = (kind: string): Item[] => inOrder(found({ kinds: [kind] }));
/* the items of some kinds, read before a menu lists them */
export const readOfKind = (...kinds: string[]): Promise<unknown> =>
  Promise.all(kinds.map(kind => openedProject().solution.find({ kinds: [kind] })));
/* the repositories linked into the project, at whatever level */
const LINKS = { links: true };
export const linkedRepos = (): Item[] => inOrder(found(LINKS));
/* the Git tool window lists them from the first time it is drawn: they are read before that */
export const readLinkedRepos = (): Promise<unknown> => openedProject().solution.find(LINKS);

export const slug = rules.slug;
/* the files of an item that is stored as a folder of files, and the suffix of one that is stored as a single file */
const storedFiles = (item: Item): readonly string[] => {
  const stored = KINDS[item.kind].stored;
  return typeof stored === 'object' ? stored : [];
};
/* by their names in its folder: a .NET project is kept as the project file named after its folder */
export const filesOf = (item: Item): readonly string[] =>
  rules.keptNames(storedFiles(item), item.link?.called ?? disk(item));
/* true for an item that wraps the folder of its document: the folder is the item, and what else it holds is under it;
   an item of such a kind entered as a file of its level, as a project kept it before its kind wrapped the folder, is
   that file */
export const wrapsFolder = (item: Item): boolean =>
  !item.pseudo && !!item.children && rules.wrapsFolder(storedFiles(item));
/* where the file of an item is: the item's own, or the document a folder it wraps is kept as */
export const documentPath = (item: Item): string =>
  wrapsFolder(item) ? path(item) + '/' + filesOf(item)[0] : path(item);
export const suffixOf = (item: Item): string => {
  const stored = KINDS[item.kind].stored;
  return typeof stored === 'string' ? stored : '';
};
/* kept as the files of a folder; an item of a kind that wraps its folder entered as one file of its level is that file */
export const storedAsFiles = (item: Item): boolean =>
  typeof KINDS[item.kind].stored === 'object' && (!!item.children || !rules.wrapsFolder(storedFiles(item)));
/* stored inside its parent's file */
export const embedded = (item: Item): boolean => KINDS[item.kind].stored === '@';
/* a pure container, with no tool of its own */
export const isBox = (item: Item): boolean => !!item.children && !KINDS[item.kind].tool;
/* an item as the rules of the hierarchy read it */
const elementOf = (item: Item): rules.Element => ({
  name: item.name,
  file: item.file,
  folder: !!item.children,
  kept: { suffix: embedded(item) ? '' : suffixOf(item), files: storedFiles(item), inside: embedded(item) },
  /* what a link reads as it is checked out is named by where the link is, as every file of the project is */
  repository: item.link?.editable ? undefined : item.link?.repo,
  root: item.link?.root,
});
const parentOf = (item: Item): Item | null => item.parent;
/* the name an item has on disk: the one it was given, or one made from its name */
export const disk = (item: Item): string => rules.diskOf(elementOf(item));
/* the repository of a link in words, and where in it the linked project is */
export const repositoryOf = (link: NonNullable<Item['link']>): string =>
  link.repo === rules.OWN_REPOSITORY ? 'This repository' : link.repo;
/* what a link that names no branch or tag reads: the folder as it is checked out */
export const AS_CHECKED_OUT = 'As it is checked out';
/* What a link can follow: the branches and the tags of its repository, with the one it follows now where that is
   none of them, as for a link that cannot be followed. A link that follows none reads the folder as it is. */
export const refsOf = (item: Item): string[] => {
  const { ref = '', refs = [] } = item.link ?? {};
  return refs.includes(ref) ? [...refs] : [ref, ...refs];
};
/* a link by its name and the branch or the tag it follows, as what is read through it says where it is from */
export const fromLink = (link: Item): string => link.name + (link.link?.ref ? ' @ ' + link.link.ref : '');
/* the linked repository an item is, or is in */
export const linkedIn = (item: Item | null): Item | null => rules.linkOf(item, parentOf, one => !!one.link) ?? null;
/* the linked repository an item is, or is in, whose items are only read: one that follows a branch or a tag */
export const linkOf = (item: Item | null): Item | null =>
  rules.linkOf(item, parentOf, one => !!one.link && !one.link.editable) ?? null;
/* the linked repository that makes an item read-only: one it is in, not one it is itself */
export const readOnlyBy = (item: Item): Item | null => linkOf(item.parent);
/* where an item is on disk; a file of the File System view is in the folder of what it is under */
export const path = (item: Item): string =>
  item.pseudo
    ? path(present(item.parent, 'item.parent')) + '/' + item.name
    : rules.pathOf(item, {
        parentOf,
        read: elementOf,
        root: () => openedProject().solution.path,
        rootIn: () => openedProject().solution.folder,
      });
/* the folder of the repository the files of an item are in: the project's own, or that of a link that is read as it is
   checked out */
const repositoryAt = (item: Item | null): string => {
  const link = checkedOutAt(item);
  if (link?.link) {
    return rules.tidied(repositoryAt(link.parent) + '/' + link.link.repo);
  }
  const { path: whole, folder } = openedProject().solution;
  return folder && whole.endsWith('/' + folder) ? whole.slice(0, -folder.length - 1) : whole;
};
const checkedOutAt = (item: Item | null): Item | null =>
  rules.linkOf(item, parentOf, one => !!one.link?.editable) ?? null;
/* Where the file or the folder of an item really is, to be told and to be opened elsewhere. Under a link that is read
   as it is checked out that is the folder the link leads to; everything else is where its path says. */
export const onDisk = (item: Item): string => {
  const link = checkedOutAt(item);
  if (!link?.link) {
    return path(item);
  }
  const { root } = link.link;
  return rules.tidied(repositoryAt(link) + (root ? '/' + root : '')) + path(item).slice(path(link).length);
};
/* where an item, or a file of the File System view, is from the project's root folder; nothing for the root itself */
export const pathIn = (item: Item): string => {
  const [whole, root] = [path(item), path(rootItem())];
  return whole === root ? '' : whole.startsWith(root + '/') ? whole.slice(root.length + 1) : whole;
};
/* where the folder of a link itself is from the project's root folder: in its level, and not where it leads */
const linkAt = (item: Item): string => {
  const above = item.parent ? pathIn(item.parent) : '';
  return (above ? above + '/' : '') + rules.diskOf({ ...elementOf(item), repository: undefined });
};
/* The error of the project's files that disables an item: one that touches its file, the settings of its folder, or a
   file it is kept as. What is disabled stays visible, and is not changed until the error is gone. An element whose
   settings cannot be read is known by its folder alone, so the settings are looked for under every element: a file
   has none there. */
export const disabledBy = (item: Item): Problem | undefined => {
  if (!openedProject().status.problems.some(problem => problem.disables)) {
    return undefined;
  }
  const at = pathIn(item);
  const under = (name: string): string => (at ? at + '/' + name : name);
  /* a link that is only read is where it leads, and its own file is in the level that holds the link */
  const own = item.link ? [linkAt(item) + '/' + rules.SETTINGS_FILE] : [];
  return openedProject().status.disabling(
    item.pseudo ? [at] : [at, under(rules.SETTINGS_FILE), ...filesOf(item).map(under), ...own],
  );
};
/* why an item is not changed, in words, or nothing when it can be: a linked repository brought it, or an error
   disables it */
export const lockedWhy = (item: Item): string | null => {
  const linked = readOnlyBy(item);
  if (linked) {
    return `Read-only, from ${fromLink(linked)}`;
  }
  return disabledBy(item) ? 'Disabled by an error' : null;
};
/* Why the document of an item is not changed where the item itself can be: the storage read it as one that is not
   written, and neither a link nor an error is why. The storage says why where it shows a document and does not change
   it, as a web page of a real workspace; where it gives no reason the file itself is read-only on disk. It is said of
   a document that was read; nothing is asked for it. A document the storage shows from its text is not changed by its
   tool even where its text can be typed in. */
export const unwritable = (item: Item): string | null => {
  const held = openedProject().content.held(item);
  return held?.version && (held.readOnly || held.notWritten) && !readOnlyBy(item) && !disabledBy(item)
    ? held.notWritten || 'Read-only on disk'
    : null;
};
/* why the storage shows the document of an item and does not change it, where it gave a reason */
export const shownOnly = (item: Item): string =>
  item.pseudo ? '' : (openedProject().content.held(item)?.notWritten ?? '');
/* An item that wraps the folder of its document (a .NET project) shows every file of the folder under it, unless a
   person chose otherwise for it. A linked repository, and what is in one, starts as Logical Structure all the same, and
   so does what a guest of a collaboration sees, whose files are not the host's.
   The service has the same rule (showsFiles of core/service/workspace/stores/levels.ts). */
export const modeOf = (item: Item): ViewMode =>
  rules.inherited(
    item,
    parentOf,
    one => one.mode || (wrapsFolder(one) && !linkedIn(one) && !pagePortal().guest ? 'files' : undefined),
    'logical',
  );
export const showAll = (item: Item): boolean => rules.inherited(item, parentOf, one => one.showAll, false);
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
/* the item a file of the File System view belongs to, and the file's path from there */
export const ownerOf = (item: Item): Item => (item.pseudo ? ownerOf(present(item.parent, 'item.parent')) : item);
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
    files.set(key, file);
    filesById.set(file.id, file);
    folders.set(file, entries);
  }
  return file;
};
/* A tab of the document area that is no item and no file: what a tool shows of the repository, such as the difference
   of a file. It is made once per key, and what says what it is, such as "Difference". */
const tabs = new Map<string, Item>();
const tabWhat = new WeakMap<Item, string>();
/* the tabs that are gone for now, as the tab of a tool window that went back to the docks: what holds one lets go of it
   as it lets go of an item that was removed (state.ts settle) */
const retired = new WeakSet<Item>();
export const retireTab = (tab: Item): void => void retired.add(tab);
export const reviveTab = (tab: Item): void => void retired.delete(tab);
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
    filesById.set(tab.id, tab);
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
  item.pseudo ? !item.entries && !binary(item) && !tabOf(item) : KINDS[item.kind].tool === 'code';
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
      const inner = pseudoFiles(file, [path.slice(cut + 1)], ignored)[0];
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
  const shown = (item.children || []).filter(child => !embedded(child));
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
    plain = decodeURIComponent(address.split(/[?#]/)[0]);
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
