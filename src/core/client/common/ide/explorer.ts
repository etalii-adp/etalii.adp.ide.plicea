/* The Explorer: the tree, its two views, rename, add, delete, the icon picker and the context menu. A level's view is
   set from its context menu (View As) or in the Properties. */
import { h } from 'preact';
import { $, $$, $maybe, clamp, draw, raise, redraw } from '../dom';
import { reason } from '../reason';
import { closePopup, copy, dialog, menu, place, toast, type MenuEntry } from '../popups';
import { PREVIEW_FILE, SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../storage/rules';
import { iconColours, IconPicker } from '../symbols';
import { body, panelElements, show } from './docks';
import { Explorer, ExplorerButtons, FileName, LinkRepository, MoveItem } from './explorer.tsx';
import type { ExplorerActions, Naming, Place, TreeLine } from './explorer-shared';
import { acceptsPick } from './accepts';
import { offersSaveAs, saveAs, unsavable } from './save-as';
import { gitPart, linksPart } from './given-parts';
import { openIn } from './app';
import { failed } from './failed';
import type { FileOf } from './types';
import { KEYS } from '../keys';
import { openInRightSplit } from './splits';
import { acceptsOf, iconColour, inSentence, KINDS, notHereWhy } from './kinds';
import { holdLevels } from './levels';
import { noteFor, showAsCard, showAsNote } from './notes';
import {
  AS_CHECKED_OUT,
  asFile,
  asText,
  byId,
  crumbsOf,
  disk,
  everyItem,
  fileOf,
  filesOf,
  holdsShown,
  inOrder,
  inside,
  isBox,
  linkOf,
  onDisk,
  shownChildren,
  unwritable,
  modeOf,
  ownerOf,
  path,
  lockedWhy,
  refsOf,
  rootItem,
  showAll,
  storedAsFiles,
  tabOf,
} from './model';
import { levelOf, openDoc, pick, reveal } from './open';
import { pagePortal } from './portal';
import { toolHost } from './tool-host';
import { sharing, sharingShown } from './sharing';
import { lookingAt } from './following';
import { viewsOf } from './views';
import { own, settle, state, update } from './state';
import { act, inTurn, openedProject, refused, pageStorage } from './storage';
import { annotate, gitFile } from './tools/code';
import { diffLocal, diffWithLocal } from './tools/diff';
import type { Item, KindName, ViewMode } from './types';
import { present } from '../../../platform/present';

/* what this module keeps for itself and draws from; the part that draws it reads it */
const mine = own();

const match = (item: Item): boolean =>
  item.name.toLowerCase().includes(state.search) || shownChildren(item).some(match);
const expanded = (item: Item): boolean => state.expanded.has(item.id);
const expand = (item: Item, on = !expanded(item)): void => {
  if (on) {
    update('expanded', set => void set.add(item.id));
  } else {
    update('expanded', set => void set.delete(item.id));
  }
};
const itemOf = (row: HTMLElement): Item => byId(present(row.dataset.id, 'row.dataset.id')) ?? rootItem();
const tree = (): HTMLElement => $('#tree');

/* A tree of more rows than this is drawn as the rows that are in view and some beyond them, and the others as it is
   scrolled to them (SC-013): ten thousand rows take seconds to draw, and nobody sees more than a screen of them. A
   smaller tree is drawn whole, as it always was. */
const DRAWN_WHOLE = 500;
const BEYOND = 40;
const STEP = 20;
/* the rows the tree has, as they were last worked out, and which of them are drawn where it is not all of them */
let shown: TreeLine[] = [];
let drawn: { first: number; last: number } | null = null;
const rowHeight = (): number =>
  Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--row')) || 24;
/* the rows to draw of a tree of so many: those in view, and some before and after them */
function partOf(count: number): { first: number; last: number } | null {
  if (count <= DRAWN_WHOLE) {
    return null;
  }
  const element = $maybe('#tree');
  const [height, top, tall] = [rowHeight(), element?.scrollTop ?? 0, element?.clientHeight || innerHeight];
  return {
    first: Math.max(0, Math.floor((top / height - BEYOND) / STEP) * STEP),
    last: Math.min(count, Math.ceil(((top + tall) / height + BEYOND) / STEP) * STEP),
  };
}
/* brings the row of an item into view in a tree that is not drawn whole, where it may not be drawn yet */
function showRow(item: Item | null): void {
  const at = drawn ? shown.findIndex(line => line.item === item) : -1;
  if (at < 0) {
    return;
  }
  const [element, height] = [tree(), rowHeight()];
  if (at * height < element.scrollTop) {
    element.scrollTop = at * height;
  } else if ((at + 1) * height > element.scrollTop + element.clientHeight) {
    element.scrollTop = (at + 1) * height - element.clientHeight;
  }
  paint();
}
/* brings the selected row into view */
function showSelected(): void {
  showRow(state.selected);
  $maybe('#tree .sel')?.scrollIntoView({ block: 'nearest' });
}

/* the item whose name is being typed in the tree, the name as far as it was typed, and why the storage refused it when
   it did */
let named: Item | null = null;
let draft = '';
let refusal: string | null = null;

/* what a click, a key and the search field do in the Explorer */
const on: ExplorerActions = {
  shared: item => (item.pseudo ? 0 : sharing().sharedBy(item)),
  looking: lookingAt,
  search: text => {
    state.search = text.trim().toLowerCase();
    mine.changed();
  },
  click: (id, twisty) => {
    const item = byId(id) ?? rootItem();
    if (twisty && holdsShown(item)) {
      expand(item);
      mine.changed();
      return;
    }
    if (state.selected === item && holdsShown(item)) {
      expand(item);
    }
    openDoc(item);
  },
  menu: (id, x, y) => {
    const item = byId(id) ?? rootItem();
    if (state.selected !== item) {
      pick(item);
    }
    menu(contextMenu(item), x, y);
  },
  keys: {
    commands: () => contextMenu(state.selected),
    /* the arrows go to another row, and open or close one; the commands are those of the selected item's menu */
    keys: event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      const treeElement = tree();
      const rows = $$('.row', treeElement);
      /* where the tree is not drawn whole, the row before or after is the one of the tree, drawn or not */
      const i = drawn
        ? shown.findIndex(line => line.item === state.selected)
        : rows.findIndex(row => row.classList.contains('sel'));
      const item = state.selected;
      const moveTo = (j: number) => {
        const row = drawn ? undefined : rows[clamp(j, 0, rows.length - 1)];
        const to = drawn ? shown[clamp(j, 0, shown.length - 1)]?.item : row && itemOf(row);
        if (to) {
          openDoc(to);
        }
        showSelected();
        treeElement.focus();
      };
      if (event.key === 'ArrowDown') {
        moveTo(i + 1);
      } else if (event.key === 'ArrowUp') {
        moveTo(i - 1);
      } else if (event.key === 'ArrowRight' && holdsShown(item)) {
        expand(item, true);
        mine.changed();
      } else if (event.key === 'ArrowLeft' && expanded(item) && holdsShown(item)) {
        expand(item, false);
        mine.changed();
      } else if (event.key === 'ArrowLeft' && item.parent) {
        openDoc(item.parent);
      } else {
        return false;
      }
      return true;
    },
  },
  drag: id => {
    const item = byId(id);
    dragged = item && movable(item) ? item : null;
    return !!dragged;
  },
  over: (id, y) => dropOf(id, y)?.place ?? null,
  drop: (id, y) => {
    const [item, drop] = [dragged, dropOf(id, y)];
    dragged = null;
    if (item && drop) {
      void placeAt(item, drop.to, drop.before);
    }
  },
  scroll: () => {
    const part = drawn && partOf(shown.length);
    if (part && drawn && (part.first !== drawn.first || part.last !== drawn.last)) {
      paint();
    }
  },
};
/* the item that is being dragged to another level, or to another place in its own */
let dragged: Item | null = null;

/* Where the dragged item goes when it is let go over a row, by how far down the row the pointer is (0 at its top, 1 at
   its bottom): into the level the row is, in its middle, or before or after the row among the items of its level, at
   its top or its bottom. A row that is no level has only a top half and a bottom half. Nothing where it would stay
   where it is. */
function dropOf(id: string, y: number): { place: Place; to: Item; before?: Item } | null {
  const row = byId(id);
  if (!dragged || !row) {
    return null;
  }
  const item = dragged;
  const into = row !== item.parent && takes(row, item);
  const level = row.parent;
  const beside =
    row !== item && !row.pseudo && !!level && !level.pseudo && (level === item.parent || takes(level, item));
  let place: Place = into && (!beside || (y >= 0.25 && y <= 0.75)) ? 'into' : y < 0.5 ? 'before' : 'after';
  /* below an open level is its first item: what goes there goes into it */
  if (place === 'after' && expanded(row) && shownChildren(row).length) {
    place = 'into';
  }
  if (place === 'into') {
    return into ? { place, to: row } : null;
  }
  if (!beside || !level) {
    return null;
  }
  const others = placeable(level).filter(other => other !== item);
  const at = others.indexOf(row) + (place === 'after' ? 1 : 0);
  if (level === item.parent && placeable(level).indexOf(item) === at) {
    return null;
  }
  return { place, to: level, before: others[at] };
}

/* draws the Explorer as it is now, with the name that is being typed as far as it was typed */
function paint(): void {
  const lines: TreeLine[] = [];
  /* a search looks at every item of the project, also in the levels nobody opened: those are read for it */
  if (state.search) {
    everyItem();
  }
  const rows = (item: Item, depth: number): void => {
    const children = shownChildren(item);
    const shown = state.search ? children.filter(match) : children;
    const open = state.search ? true : expanded(item);
    lines.push({ item, depth, has: holdsShown(item), open });
    if (open) {
      shown.forEach(child => {
        rows(child, depth + 1);
      });
    }
  };
  rows(rootItem(), 0);
  const naming: Naming | null = state.renaming && {
    item: state.renaming,
    draft,
    refused: refusal,
    /* typing takes away why the name before it was refused */
    typed: text => {
      draft = text;
      if (refusal !== null) {
        refusal = null;
        paint();
      }
    },
    done: apply => void endRename(apply),
    left: () => {
      if (state.renaming) {
        void endRename(true, true);
      }
    },
  };
  shown = lines;
  drawn = partOf(lines.length);
  const height = drawn ? rowHeight() : 0;
  draw(
    body('explorer'),
    h(Explorer, {
      lines: drawn ? lines.slice(drawn.first, drawn.last) : lines,
      above: drawn ? drawn.first * height : 0,
      below: drawn ? (lines.length - drawn.last) * height : 0,
      selected: state.selected,
      naming,
      on,
    }),
  );
}

/* Draws the Explorer afresh. A name that is started shows the name the item has, with all of it selected; a name that
   is being typed stays as far as it was typed, whatever else changed in the tree. */
export function renderExplorer(): void {
  mine.read();
  sharingShown.read();
  const started = state.renaming !== named;
  if (started) {
    named = state.renaming;
    draft = state.renaming?.name ?? '';
    refusal = null;
  }
  paint();
  /* the row whose name is asked for is drawn, also the last of a thousand */
  if (started) {
    showRow(state.renaming);
  }
  holdLevels();
  const field = started ? $maybe<HTMLInputElement>('#rn') : null;
  if (field) {
    field.focus();
    field.select();
  }
}

/* sets how a level and everything under it is shown; a level that shows as its parent does keeps no setting of its
   own */
export async function setMode(level: Item, mode: ViewMode): Promise<void> {
  if (!(await act(openedProject().levels.setView(level, mode)))) {
    return;
  }
  update('expanded', set => void set.add(level.id));
}

/* Starts renaming an item in the Explorer, showing it there first. */
export function rename(item: Item): void {
  state.renaming = item;
  reveal(item);
  mine.changed();
}

/* why nothing goes in a level, in words, or nothing where something can */
const readBy = (level: Item): string | null =>
  level.link && !level.link.editable ? 'Read-only, from a linked repository' : lockedWhy(level);
/* an item that can go to another level: not the root, not a file beside the items, not what a linked repository
   brought */
export const movable = (item: Item): boolean => !item.pseudo && !!item.parent && !lockedWhy(item);
/* a level an item can go to: one that takes its kind, outside what is linked in, and not the item or what is under
   it */
const takes = (level: Item, item: Item): boolean =>
  !!level.children && !level.pseudo && !inside(level, item) && !linkOf(level) && acceptsOf(level).includes(item.kind);
/* asks where an item goes, of every level of the project that takes it, and moves it there */
export async function move(item: Item): Promise<void> {
  const levels = inOrder((await openedProject().solution.find({})).filter(level => takes(level, item)));
  dialog(
    'Move ' + item.name,
    h(MoveItem, {
      levels: levels.map((level): [string, string] => [
        level.id,
        crumbsOf(level)
          .map(crumb => crumb.name)
          .join(' / '),
      ]),
      from: item.parent?.id ?? '',
    }),
    'Move',
    form => {
      const to = byId($<HTMLSelectElement>('#mv-to', form).value);
      if (to) {
        void moveTo(item, to);
      }
    },
  );
}
/* moves an item to another level, which opens in the Explorer with the item selected in it */
async function moveTo(item: Item, to: Item): Promise<void> {
  if (to !== item.parent) {
    await placeAt(item, to);
  }
}
/* moves an item to a level, before one of its items or last, and selects it there; the order is that of the entries
   of the level's .adp, so it is kept, and every window and collaborator sees it. What the person selected while the
   move was on its way stays selected: the tree shows the move before it is answered, and a key pressed then is for
   that item. */
async function placeAt(item: Item, to: Item, before?: Item): Promise<void> {
  const { selected } = state;
  if (!(await act(openedProject().solution.move(item, to, before)))) {
    return;
  }
  settle();
  if (state.selected === selected) {
    pick(item);
  }
}
/* the items of a level that have a place in its order: not the files beside them */
const placeable = (level: Item): Item[] => (level.children ?? []).filter(child => !child.pseudo);
/* Why an item cannot go one place up (-1) or down (1) in its level, or null where it can */
function stepRefused(item: Item, by: -1 | 1): string | null {
  if (!item.parent) {
    return 'The project root stays';
  }
  const why = lockedWhy(item);
  if (why || item.pseudo) {
    return why ?? 'A file has no place of its own';
  }
  const all = placeable(item.parent);
  const at = all.indexOf(item);
  if (by < 0 && at <= 0) {
    return `First in ${item.parent.name}`;
  }
  if (by > 0 && at >= all.length - 1) {
    return `Last in ${item.parent.name}`;
  }
  return null;
}
/* gives an item the place before (-1) or after (1) the item beside it in its level */
export async function moveBy(item: Item, by: -1 | 1): Promise<void> {
  if (stepRefused(item, by) !== null || !item.parent) {
    return;
  }
  const all = placeable(item.parent);
  const at = all.indexOf(item);
  await placeAt(item, item.parent, by < 0 ? all[at - 1] : all[at + 2]);
}
/* true while a new name is on its way to the storage */
let renaming = false;
/* ends the renaming in the tree: the storage takes the name, or says why it cannot be given, and that shows under the
   row */
async function endRename(apply: boolean, blur = false): Promise<void> {
  const item = state.renaming;
  const field = $maybe<HTMLInputElement>('#rn');
  if (!item || !field || renaming) {
    return;
  }
  if (apply) {
    renaming = true;
    try {
      await openedProject().solution.rename(item, field.value.trim());
    } catch (error) {
      const why = reason(error);
      if (blur || !field.isConnected) {
        state.renaming = null;
        mine.changed();
        return;
      }
      refusal = why;
      paint();
      return;
    } finally {
      renaming = false;
    }
  }
  state.renaming = null;
  tree().focus();
}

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
/* deletes an item with what is under it: its tabs close, and its parent shows where it was open or selected */
async function remove(item: Item): Promise<void> {
  const parent = item.parent;
  if (!parent) {
    return;
  }
  let done;
  try {
    done = await openedProject().solution.remove(item);
  } catch (error) {
    refused(error);
    return;
  }
  const undo = done.undo;
  state.tabs = state.tabs.filter(tab => !inside(tab, item));
  if (inside(state.document, item) || inside(state.selected, item)) {
    openDoc(parent);
  }
  /* Undo takes the delete back while it is the last change, and opens the item again */
  toast(done.message, 'Undo', () => {
    inTurn(() => openedProject().history.undo(undo)).then(() => {
      settle();
      openDoc(item);
    }, refused);
  });
}

/* the icon picker, at a point: every icon of the library by category, with search and a choice of one category or
   domain, and under them the colours an icon is drawn in */
export function iconPick(item: Item, atX: number, atY: number): void {
  closePopup();
  const { general, byDomain, all: groups, count } = pageStorage().catalogue.icons;
  const current = item.icon || KINDS[item.kind].icon;
  const all = groups.flatMap(group => group[1]);
  const nameOf = (i: string) => (all.find(choice => choice.name === i) || { label: i }).label;
  /* what was searched for, the category or domain the search is kept to, and the icon the pointer is over, by its
     label */
  let query = '';
  let only = '';
  let over: string | null = null;
  const found = () => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return groups
      .filter(([category]) => !only || category === only)
      .map(
        ([category, icons]) =>
          [category, icons.filter(icon => words.every(word => icon.keywords.includes(word)))] as const,
      )
      .filter(([, icons]) => icons.length);
  };
  /* no name gives the item the icon of its kind again */
  const choose = (icon: string): void => {
    closePopup();
    void act(openedProject().solution.setIcon(item, icon));
  };
  /* the colour of the kind is no colour of the item's own: nothing is kept of it */
  const colour = (chosen: string): void => {
    closePopup();
    if (chosen === iconColour(item)) {
      return;
    }
    void act(openedProject().solution.setColour(item, chosen === KINDS[item.kind].colour ? '' : chosen));
  };
  /* another search starts at the top of what it finds */
  const searched = (): void => {
    over = null;
    redraw(popup, view());
    $('#ip-list', popup).scrollTop = 0;
  };
  const view = () =>
    h(IconPicker, {
      name: item.name,
      kind: inSentence(item.kind),
      count,
      general,
      domains: byDomain,
      found: found(),
      current,
      colours: iconColours(),
      colour: iconColour(item),
      ofKind: KINDS[item.kind].colour,
      query,
      only,
      note: over ?? 'Current: ' + nameOf(current),
      on: {
        search: text => {
          query = text.trim();
          searched();
        },
        only: category => {
          only = category;
          searched();
        },
        over: label => {
          if (label !== over) {
            over = label;
            redraw(popup, view());
          }
        },
        first: () => {
          const first = found()[0]?.[1][0];
          if (first) {
            choose(first.name);
          }
        },
        choose,
        colour,
      },
    });
  const popup: HTMLElement = raise(view());
  place(popup, atX, atY);
  $('#ip-q', popup).focus();
}

/* links a repository from outside the project into a level; its items continue the hierarchy there */
export function linkRepo(parent: Item): void {
  const offer = openedProject().solution.suggestedLink;
  dialog('Link Repository into ' + parent.name, h(LinkRepository, { offer }), 'Link', form => {
    const value = (id: string) => $<HTMLInputElement | HTMLSelectElement>(id, form).value;
    void act(
      openedProject().solution.linkRepository(parent, {
        repository: value('#lr-u').trim(),
        root: value('#lr-f').trim(),
        name: value('#lr-n').trim(),
        ref: value('#lr-r').trim(),
      }),
    ).then(made => {
      if (!made) {
        return;
      }
      update('expanded', set => void set.add(parent.id));
      update('expanded', set => void set.add(made.item.id));
      openDoc(made.item);
    });
  });
}

/* The file of an item or a file of the File System view, as Rename File and New > File name it: the item whose folder
   it is in, and its path in that folder; nothing for the item's own file or folder. */
const placeOf = (item: Item): { owner: Item; path: string } =>
  item.pseudo ? { owner: ownerOf(item), path: fileOf(item) } : { owner: item, path: '' };
/* the name on disk of an item, or of a file of the File System view */
const diskName = (item: Item): string => (item.pseudo ? item.name : (path(item).split('/').pop() ?? item.name));
/* asks for another name on disk, with the part before its ending chosen, as an IDE's Rename File does */
function askName(title: string, given: string, ok: string, then: (name: string) => void): void {
  dialog(title, h(FileName, { name: given }), ok, form => {
    const name = $<HTMLInputElement>('#fn-n', form).value.trim();
    if (name) {
      then(name);
    }
  });
  const field = $maybe<HTMLInputElement>('#fn-n');
  const dot = given.lastIndexOf('.');
  field?.setSelectionRange(0, dot > 0 ? dot : given.length);
}
/* Rename File (Peter, 2026-12-15): another name on disk for the file or folder of an item, which keeps its name, or for
   a file or folder of the File System view */
export function renameFile(item: Item): void {
  const { owner, path: at } = placeOf(item);
  askName('Rename File', diskName(item), 'Rename', name => {
    void act(openedProject().solution.renameFile(owner, name, at));
  });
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
const folderFor = (item: Item): { owner: Item; folder: string } => {
  const owner = ownerOf(item);
  const folder = item.entries ? item : item.parent?.pseudo ? item.parent : null;
  return { owner, folder: folder ? fileOf(folder) : '' };
};
/* why a file of the File System view keeps its name: Plicea keeps it, or it is what its item is kept as */
const keptName = (item: Item): string | null =>
  [SETTINGS_FILE, USER_SETTINGS_FILE, PREVIEW_FILE].includes(item.name) && !item.parent?.pseudo
    ? `${item.name} is kept by Plicea`
    : !item.parent?.pseudo && !item.entries && filesOf(ownerOf(item)).includes(item.name)
      ? `${ownerOf(item).name} is kept as this file`
      : null;
/* Open In, where the page runs in the desktop app: what is wrong is said in the Problems */
const openInOf = (item: Item): MenuEntry[] =>
  tabOf(item)
    ? []
    : openIn(onDisk(item), why => {
        failed(why, undefined, item);
      });

const changed = (item: Item): boolean => !!item.vcs || (item.children || []).some(changed);
/* the changed files of an item and of everything under it that git tracks, as a rollback is told of them; or, of
   other changes that are handed in, the files git does not track */
function changedFiles(item: Item, changes = openedProject().git.changes): FileOf[] {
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
  const stored = KINDS[kind].stored;
  if (typeof stored !== 'string' || !isWholeName(stored)) {
    return null;
  }
  return (level.children ?? []).some(child => !child.pseudo && KINDS[child.kind]?.stored === stored)
    ? `${level.name} holds a ${stored} already: add it in a folder of its own`
    : null;
}

/* the kinds of item a level takes, as the entries of a menu, each of which adds one to it */
const newEntries = (level: Item): MenuEntry[] =>
  acceptsOf(level).map(kind => ({
    label: KINDS[kind].label,
    icon: KINDS[kind].icon,
    disabled: notHereWhy(kind) ?? wholeTaken(level, kind),
    action: () => void add(level, kind),
  }));

/* What git shows of an item or a file: its difference where it is one file, beside what is checked out and beside a
   branch or a tag, its history, and the commits of its lines where it opens as text. An item that holds items, or is kept as a
   folder of files, has the history of its folder. */
function gitOfFile(item: Item): MenuEntry[] {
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
function noteEntries(item: Item): MenuEntry[] {
  const level = item.parent;
  if (!level?.children || level.pseudo || !KINDS[item.kind]?.notes || item.pseudo) {
    return [];
  }
  const why = readBy(level);
  return noteFor(level, item)
    ? [
        {
          label: 'Show as Card',
          icon: KINDS[item.kind].icon,
          disabled: why,
          action: () => void showAsCard(item),
        },
      ]
    : [{ label: 'Show as Note', icon: 'note', disabled: why, action: () => void showAsNote(item) }];
}
/* the entry Collaborate of an item whose tool collaborates, where the page offers it */

/* Add Tool and Remove Tool of an item: the tools that add ways to its kind only where they were added, each kept in
   the item's .adp under tools */
function toolEntries(item: Item, why: string | null): MenuEntry[] {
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

function collaborateEntry(item: Item): MenuEntry[] {
  const entry = toolHost.collaboration.offer(item);
  return entry ? [entry] : [];
}
/* The entries that make a plain folder of the File System view into an element that holds items, one for each kind
   that adds nothing to its folder but holds items (a group): its .adp is written in the folder, which keeps its name
   and its files. Only a folder right under a level can be; one in such a folder waits for that one first. */
function convertEntries(folder: Item): MenuEntry[] {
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
function adoptEntries(file: Item): MenuEntry[] {
  if (file.entries || tabOf(file)) {
    return [];
  }
  const level = file.parent;
  if (!level) {
    return [];
  }
  const name = diskName(file);
  const endingIn = (kind: { stored?: unknown; also?: readonly string[] }): number =>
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
/* the context menu of an item: what it offers depends on the item */
/* opens the item in the group right of the active one, as IntelliJ's Open in Right Split (splits.ts) */
function rightSplitEntry(item: Item): MenuEntry[] {
  return pagePortal().guest
    ? []
    : [
        {
          label: 'Open in Right Split',
          shortcut: KEYS.openInRightSplit,
          action: () => {
            openInRightSplit(item);
          },
        },
      ];
}

/* the menu of an item as this page has it: the shell's, or what the page makes of it (portal.ts) */
export const contextMenu = (item: Item): MenuEntry[] => pagePortal().itemMenu?.(item, ofTools(item)) ?? ofTools(item);
/* the shell's menu of an item, without its Git entries where no tool holds git's window (page-parts.ts) */
const ofTools = (item: Item): MenuEntry[] =>
  gitPart()
    ? shellMenu(item)
    : shellMenu(item).filter(
        entry => typeof entry !== 'object' || !entry || !('label' in entry) || entry.label !== 'Git',
      );
function shellMenu(item: Item): MenuEntry[] {
  if (item.pseudo) {
    const at = folderFor(item);
    const locked = lockedWhy(item);
    return [
      /* a file of the File System view, or a folder of files, as an IDE's project view has them (Peter, 2026-12-15) */
      !tabOf(item) && {
        label: 'New',
        icon: 'plus',
        disabled: locked,
        submenu: [
          {
            label: 'File',
            icon: 'file',
            action: () => {
              newFile(at.owner, at.folder);
            },
          },
        ],
      },
      {
        label: 'Open',
        shortcut: KEYS.open,
        action: () => {
          openDoc(item);
        },
      },
      ...rightSplitEntry(item),
      ...openInOf(item),
      ...convertEntries(item),
      ...adoptEntries(item),
      '-',
      !tabOf(item) && {
        label: 'Rename File',
        disabled: locked ?? keptName(item),
        action: () => {
          renameFile(item);
        },
      },
      {
        label: 'Git',
        icon: 'branch',
        submenu: [
          ...gitOfFile(item),
          {
            label: item.ignored ? 'Remove from .gitignore' : 'Add to .gitignore',
            disabled: item.name === SETTINGS_FILE ? '.adp files are always committed' : null,
            action: () => {
              openedProject().git.setIgnored(ownerOf(item), fileOf(item), !item.ignored).catch(refused);
            },
          },
        ],
      },
      {
        label: 'Copy Path',
        action: () => {
          copy(onDisk(item));
        },
      },
      ...saveAsEntry(item),
    ];
  }
  const box = !!item.children;
  const pure = isBox(item);
  const why = lockedWhy(item);
  const mode = box ? modeOf(item) : null;
  const link = item.link;
  /* a row of the File System view: a level shown as its files, or what such a level holds (Peter, 2026-12-15) */
  const asFiles = (box && mode === 'files') || asFile(item);
  return [
    box && {
      label: 'New',
      icon: 'plus',
      disabled: why,
      /* in the File System view a level takes a plain file too, above the tools it takes */
      submenu:
        mode === 'files'
          ? [
              {
                label: 'File',
                icon: 'file',
                action: () => {
                  newFile(item);
                },
              },
              '-' as const,
              ...newEntries(item),
            ]
          : newEntries(item),
    },
    {
      label: 'Open',
      shortcut: KEYS.open,
      icon: pure ? 'canvas' : 'edit',
      action: () => {
        openDoc(item);
      },
    },
    ...rightSplitEntry(item),
    ...(asFiles ? openInOf(item) : []),
    ...adoptEntries(item),
    /* a level opens as the table of what it holds; what shows as no canvas itself is shown in the canvas of its
       level */
    {
      label: pure ? 'Open as Table' : 'Show in Canvas',
      icon: pure ? 'table' : 'canvas',
      action: () => {
        if (pure) {
          openDoc(item, 'table');
          return;
        }
        if (viewsOf(item).includes('canvas')) {
          openDoc(item, 'canvas');
          return;
        }
        openDoc(levelOf(item), 'canvas');
        pick(item);
      },
    },
    /* a Markdown document shows on the canvas of its level as its card or as a note whose text is its file */
    ...noteEntries(item),
    /* sharing it with others, an area or a group with what is under it, where the page offers it (spec 102) */
    ...collaborateEntry(item),
    /* what the tool of its kind offers of its own, and the tools that add ways to it, as Generate visualization of a
       causal loop diagram */
    ...(pagePortal().views.menuOf?.(item.kind)(item, toolHost) ?? []),
    /* the tools a person adds to this item, as .NET XUnit Tests to a folder, a solution or a project, and takes away */
    ...toolEntries(item, why),
    '-',
    {
      label: 'Rename',
      shortcut: KEYS.rename,
      disabled: why,
      action: () => {
        rename(item);
      },
    },
    /* the document itself is linked with items of other documents, where the page offers linking (ide-links): they
       take its id, and its name and theirs stay the same */
    item !== rootItem() && !link && linksPart()?.entry(item, '@', why),
    /* the name the item keeps is its .adp's; its file or folder is given another name here (Peter, 2026-12-15) */
    {
      label: 'Rename File',
      disabled:
        item === rootItem()
          ? 'The folder of the project is renamed outside Plicea'
          : link
            ? 'The folder of a link is where its repository is'
            : why,
      action: () => {
        renameFile(item);
      },
    },
    {
      label: 'Move',
      shortcut: KEYS.move,
      disabled: item === rootItem() ? 'The project root stays' : why,
      action: () => void move(item),
    },
    /* another place in its own level, the order its .adp keeps */
    {
      label: 'Move Up',
      shortcut: KEYS.moveUp,
      disabled: stepRefused(item, -1),
      action: () => void moveBy(item, -1),
    },
    {
      label: 'Move Down',
      shortcut: KEYS.moveDown,
      disabled: stepRefused(item, 1),
      action: () => void moveBy(item, 1),
    },
    {
      label: 'Change Icon',
      disabled: why,
      action: () => {
        const rect = $maybe(`.row[data-id="${item.id}"]`)?.getBoundingClientRect();
        iconPick(item, rect ? rect.left + 40 : 200, rect ? rect.bottom : 200);
      },
    },
    /* what a person may add to a level, where it is the project's own to change (etalii.adp spec 110) */
    box && {
      label: 'Accepted Tools',
      disabled: why ?? (linkOf(item) ? `Read-only, from ${item.name}` : unwritable(item)),
      action: () => {
        const rect = $maybe(`.row[data-id="${item.id}"]`)?.getBoundingClientRect();
        acceptsPick(item, rect ? rect.left + 40 : 200, rect ? rect.bottom : 200);
      },
    },
    {
      label: 'Delete',
      shortcut: KEYS.remove,
      disabled: item === rootItem() ? 'The project root stays' : why,
      action: () => void remove(item),
    },
    '-',
    box && {
      label: 'View As',
      icon: 'eye',
      submenu: [
        { label: 'Logical Structure', checked: mode === 'logical', action: () => void setMode(item, 'logical') },
        { label: 'File System', checked: mode === 'files', action: () => void setMode(item, 'files') },
        '-',
        {
          label: 'Show All Files',
          checked: mode === 'files' && showAll(item),
          disabled: mode !== 'files' ? 'File System view only' : null,
          action: () => {
            openedProject().levels.setShowAll(item, !showAll(item)).catch(refused);
          },
        },
      ],
    },
    link && {
      label: 'Switch Branch or Tag',
      icon: 'branch',
      submenu: refsOf(item).map(ref => ({
        label: ref || AS_CHECKED_OUT,
        checked: ref === link.ref,
        action: () => {
          void act(openedProject().solution.setRef(item, ref));
        },
      })),
    },
    link && {
      label: 'Update from Remote',
      icon: 'fetch',
      action: () => void act(openedProject().solution.updateLink(item)),
    },
    link && { label: 'Unlink Repository', action: () => void remove(item) },
    pure &&
      !link && {
        label: 'Link Repository',
        icon: 'link',
        disabled: why,
        action: () => {
          linkRepo(item);
        },
      },
    '-',
    {
      label: 'Git',
      icon: 'branch',
      submenu: [
        {
          /* no key of its own: Ctrl+K is the IDE's Commit of the active changelist (Git menu), wherever the focus is */
          label: 'Commit',
          disabled: changed(item) || changedFiles(item).length ? null : 'No local changes',
          action: () =>
            gitPart()?.commit([...changedFiles(item), ...changedFiles(item, openedProject().git.unversioned)]),
        },
        ...gitOfFile(item),
        {
          label: 'Rollback',
          shortcut: KEYS.rollback,
          disabled: changedFiles(item).length ? null : 'No local changes',
          action: () => gitPart()?.rollback(changedFiles(item)),
        },
      ],
    },
    box && {
      label: `Find in ${item.name}`,
      shortcut: KEYS.find,
      icon: 'search',
      action: () => {
        show('explorer');
        const field = $<HTMLInputElement>('#ex-q');
        field.placeholder = 'Search in ' + item.name;
        field.focus();
      },
    },
    ...saveAsEntry(item),
    {
      label: 'Copy',
      submenu: [
        {
          label: 'Name',
          action: () => {
            copy(item.name);
          },
        },
        {
          label: 'Path on Disk',
          action: () => {
            copy(onDisk(item));
          },
        },
        {
          label: 'ID',
          action: () => {
            copy(item.id);
          },
        },
      ],
    },
    '-',
    {
      label: 'Properties',
      shortcut: KEYS.properties,
      icon: 'props',
      action: () => {
        pick(item);
        show('properties');
      },
    },
  ];
}

/* the menu File > New Item offers: what the level of the selection takes */
export const newItemMenu = (): MenuEntry[] => newEntries(levelOf(state.selected));

/* draws what the Explorer adds to the header of its tool window */
export function mountExplorer(): void {
  draw(
    $('[data-pa]', panelElements.explorer),
    h(ExplorerButtons, {
      locate: () => {
        pick(state.document);
        showSelected();
      },
      collapse: () => {
        state.expanded = new Set([rootItem().id]);
        mine.changed();
      },
    }),
  );
}
