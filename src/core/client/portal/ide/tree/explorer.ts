/* The Explorer: the tree, its two views, rename, add, delete, the icon picker and the context menu. A level's view is
   set from its context menu (View As) or in the Properties. */
import { own, settle, state, update } from '../state';
import type { Item, ViewMode } from '../types';
import { crumbsOf, fileOf, inside, shownChildren } from '../model/shown-items';
import { byId, inOrder, linkOf, lockedWhy, ownerOf, path, rootItem } from '../model';
import { nonEmpty, nonZero, present } from '../../../../platform/present';
import { $, $maybe, raise, redraw } from '../../dom';
import { act, inTurn, openedProject, pageStorage, refused } from '../storage';
import { openDoc, pick, reveal } from '../open';
import { KINDS, acceptsOf, iconColour, inSentence } from '../kinds';
import { closePopup, dialog, place, toast } from '../../dialogs/popups';
import { h } from 'preact';
import { FileName, LinkRepository, MoveItem } from './explorer.tsx';
import { IconPicker, iconColours } from '../../symbols';

/* what this module keeps for itself and draws from; the part that draws it reads it */
export const mine = own();

export const match = (item: Item): boolean =>
  item.name.toLowerCase().includes(state.search) || shownChildren(item).some(match);
export const expanded = (item: Item): boolean => state.expanded.has(item.id);
export const expand = (item: Item, on = !expanded(item)): void => {
  if (on) {
    update('expanded', set => void set.add(item.id));
  } else {
    update('expanded', set => void set.delete(item.id));
  }
};
export const itemOf = (row: HTMLElement): Item => byId(present(row.dataset.id, 'row.dataset.id')) ?? rootItem();
export const tree = (): HTMLElement => $('#tree');

/* A tree of more rows than this is drawn as the rows that are in view and some beyond them, and the others as it is
   scrolled to them (SC-013): ten thousand rows take seconds to draw, and nobody sees more than a screen of them. A
   smaller tree is drawn whole, as it always was. */
const DRAWN_WHOLE = 500;
const BEYOND = 40;
const STEP = 20;
export const rowHeight = (): number =>
  Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--row')) || 24;
/* the rows to draw of a tree of so many: those in view, and some before and after them */
export function partOf(count: number): { first: number; last: number } | null {
  if (count <= DRAWN_WHOLE) {
    return null;
  }
  const element = $maybe('#tree');
  const [height, top, tall] = [rowHeight(), element?.scrollTop ?? 0, nonZero(element?.clientHeight) ?? innerHeight];
  return {
    first: Math.max(0, Math.floor((top / height - BEYOND) / STEP) * STEP),
    last: Math.min(count, Math.ceil(((top + tall) / height + BEYOND) / STEP) * STEP),
  };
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
/* an item that can go to another level: not the root, not a file beside the items, not what a linked repository
   brought */
export const movable = (item: Item): boolean => !item.pseudo && !!item.parent && !lockedWhy(item);
/* a level an item can go to: one that takes its kind, outside what is linked in, and not the item or what is under
   it */
export const takes = (level: Item, item: Item): boolean =>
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
export async function placeAt(item: Item, to: Item, before?: Item): Promise<void> {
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
export const placeable = (level: Item): Item[] => (level.children ?? []).filter(child => !child.pseudo);
/* Why an item cannot go one place up (-1) or down (1) in its level, or null where it can */
export function stepRefused(item: Item, by: -1 | 1): string | null {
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
/* deletes an item with what is under it: its tabs close, and its parent shows where it was open or selected */
export async function remove(item: Item): Promise<void> {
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
  const current = nonEmpty(item.icon) ?? present(KINDS[item.kind], 'KINDS[item.kind]').icon;
  const all = groups.flatMap(group => group[1]);
  const nameOf = (i: string) => (all.find(choice => choice.name === i) ?? { label: i }).label;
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
    void act(
      openedProject().solution.setColour(
        item,
        chosen === present(KINDS[item.kind], 'KINDS[item.kind]').colour ? '' : chosen,
      ),
    );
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
      ofKind: present(KINDS[item.kind], 'KINDS[item.kind]').colour,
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
export const diskName = (item: Item): string => (item.pseudo ? item.name : (path(item).split('/').pop() ?? item.name));
/* asks for another name on disk, with the part before its ending chosen, as an IDE's Rename File does */
export function askName(title: string, given: string, ok: string, then: (name: string) => void): void {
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
