/* Draws the Explorer: its rows, renaming in place and dragging. */
import type { ExplorerActions, Naming, Place, TreeLine } from '../explorer-shared';
import type { Item } from '../../types';
import {
  expand,
  expanded,
  itemOf,
  match,
  mine,
  movable,
  partOf,
  placeAt,
  placeable,
  rowHeight,
  takes,
  tree,
} from '../explorer';
import { state } from '../../state';
import { $, $$, $maybe, clamp, draw } from '../../../dom';
import { sharing, sharingShown } from '../../sharing';
import { lookingAt } from '../../following';
import { byId, everyItem, rootItem } from '../../model';
import { holdsShown, shownChildren } from '../../model/shown-items';
import { levelOf, openDoc, pick } from '../../open';
import { type MenuEntry, menu } from '../../../dialogs/popups';
import { body, panelElements } from '../../window/docks';
import { h } from 'preact';
import { Explorer, ExplorerButtons } from '../explorer.tsx';
import { holdLevels } from '../levels';
import { openedProject } from '../../storage';
import { reason } from '../../../dialogs/reason';
import { pagePortal } from '../../window/portal';
import { gitPart } from '../../window/given-parts';
import { shellMenu } from './shell-menu';
import { newEntries } from './new-entries';

/* the rows the tree has, as they were last worked out, and which of them are drawn where it is not all of them */
let shown: TreeLine[] = [];
let drawn: { first: number; last: number } | null = null;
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
function dropOf(id: string, y: number): { place: Place; to: Item; before?: Item | undefined } | null {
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
  if (!beside) {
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

/* the menu of an item as this page has it: the shell's, or what the page makes of it (portal.ts) */
export const contextMenu = (item: Item): MenuEntry[] => pagePortal().itemMenu?.(item, ofTools(item)) ?? ofTools(item);
/* the shell's menu of an item, without its Git entries where no tool holds git's window (page-parts.ts) */
const ofTools = (item: Item): MenuEntry[] =>
  gitPart()
    ? shellMenu(item)
    : shellMenu(item).filter(
        entry => typeof entry !== 'object' || !entry || !('label' in entry) || entry.label !== 'Git',
      );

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
