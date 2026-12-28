/* The hierarchy as the IDE reads it: lookup, paths on disk, and the logical and file-system views of a level. The items
   come from the solution store, which reads a level when it is held open and an item when it is named; the files of
   the File System view that are no items are made here. */
import * as rules from '../../../storage/rules';
import type { Item, Problem, ToolName, ViewMode } from './types';
import { openedProject, pageStorage } from './storage';
import { awaited } from './window/parts';
import type { Query } from '../../../storage';
import { KINDS, switchedOff } from './kinds';
import { nonEmpty, nth, present } from '../../../platform/present';
import { pagePortal } from './window/portal';

/* the root of the project that is open */
let root: Item;
export const rootItem = (): Item => root;
/* called once the project is open */
export function bindModel(): void {
  root = openedProject().solution.root;
}

/* a file of the File System view that is no item of its own; made once per owner and name */
const files = new Map<string, Item>();
/* the item of a file that is open beside the project */
export const fileAt = (key: string): Item | undefined => files.get(key);
/* keeps the item of a file that is open */
export const keepsFile = (key: string, value: Item): void => void files.set(key, value);
const filesById = new Map<string, Item>();
/* keeps the item of a file by its id */
export const keepsFileById = (key: string, value: Item): void => void filesById.set(key, value);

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
        return nth(at, i) - nth(bt, i);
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
  const stored = present(KINDS[item.kind], 'KINDS[item.kind]').stored;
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
  const stored = present(KINDS[item.kind], 'KINDS[item.kind]').stored;
  return typeof stored === 'string' ? stored : '';
};
/* kept as the files of a folder; an item of a kind that wraps its folder entered as one file of its level is that file */
export const storedAsFiles = (item: Item): boolean =>
  typeof present(KINDS[item.kind], 'KINDS[item.kind]').stored === 'object' &&
  (!!item.children || !rules.wrapsFolder(storedFiles(item)));
/* stored inside its parent's file */
export const embedded = (item: Item): boolean => present(KINDS[item.kind], 'KINDS[item.kind]').stored === '@';
/* a pure container, with no tool of its own */
export const isBox = (item: Item): boolean => !!item.children && !present(KINDS[item.kind], 'KINDS[item.kind]').tool;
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
    ? (nonEmpty(held.notWritten) ?? 'Read-only on disk')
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
    one => one.mode ?? (wrapsFolder(one) && !linkedIn(one) && !pagePortal().guest ? 'files' : undefined),
    'logical',
  );
export const showAll = (item: Item): boolean => rules.inherited(item, parentOf, one => one.showAll, false);
/* the item a file of the File System view belongs to, and the file's path from there */
export const ownerOf = (item: Item): Item => (item.pseudo ? ownerOf(present(item.parent, 'item.parent')) : item);
/* the tabs that are gone for now, as the tab of a tool window that went back to the docks: what holds one lets go of it
   as it lets go of an item that was removed (state.ts settle) */
const retired = new WeakSet<Item>();
/* a tab is closed for good */
export const retires = (item: Item): void => void retired.add(item);
/* a tab is open again */
export const revives = (item: Item): boolean => retired.delete(item);
