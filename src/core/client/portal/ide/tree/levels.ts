/* Which levels of the hierarchy the window holds open. The storage sends the children of a level when it is held open,
   and tells what changes among them for as long as it is: the Explorer holds the rows that are open, and the document
   area the level it shows, the levels its cards show the first items of, and the levels the open tabs are in. After a
   part was drawn the levels are held that it needs now, and the ones it no longer needs are let go. */
import { ownerOf, rootItem } from '../model';
import { levelOf } from '../open';
import { state } from '../state';
import { openedProject } from '../storage';
import type { Item } from '../types';
import { viewOf } from '../documents/views';

const EXPLORER = { holds: 'the rows that are open' };
const DOCUMENTS = { holds: 'what the document area shows' };

/* the rows that are open and show: an open row under a closed one shows nothing */
function rows(): Set<Item> {
  const levels = new Set<Item>();
  const look = (item: Item): void => {
    if (!item.children || !state.expanded.has(item.id)) {
      return;
    }
    levels.add(item);
    item.children.forEach(look);
  };
  look(rootItem());
  return levels;
}
function documents(): Set<Item> {
  const levels = new Set<Item>();
  /* a tab says the name of its item, and closes when the item is gone: both are told to who holds its level */
  for (const tab of state.tabs) {
    const item = ownerOf(tab);
    if (item.parent) {
      levels.add(item.parent);
    }
  }
  const shown = ownerOf(state.document);
  if (shown.children) {
    levels.add(shown);
  }
  if (viewOf(state.document) === 'canvas') {
    const level = levelOf(shown);
    levels.add(level);
    /* a card of a level shows how many items it holds and the first of them */
    for (const child of level.children ?? []) {
      if (child.children) {
        levels.add(child);
      }
    }
  }
  return levels;
}

/* holds what is needed and is not held, lets go of the rest, and gives what is being read */
function hold(holder: object, needed: Set<Item>): Array<Promise<boolean>> {
  for (const level of openedProject().solution.heldBy(holder)) {
    if (!needed.has(level)) {
      openedProject().solution.collapse(level, holder);
    }
  }
  return [...needed]
    .filter(level => !openedProject().solution.held(level, holder))
    .map(level =>
      openedProject()
        .solution.expand(level, holder)
        .catch(() => false),
    );
}
const held = (): Array<Promise<boolean>> => [...hold(EXPLORER, rows()), ...hold(DOCUMENTS, documents())];
/* after a part was drawn: what it shows now is held; the children that arrive are a change of the hierarchy, which
   draws the parts that read it again */
export function holdLevels(): void {
  void Promise.all([...hold(EXPLORER, rows()), ...hold(DOCUMENTS, documents())]);
}
/* when the page starts: everything the window shows is read before it is drawn, level under level */
export async function readLevels(): Promise<void> {
  for (let reading = held(); reading.length; reading = held()) {
    await Promise.all(reading);
  }
  /* the rows the window had open were read with the project, and are the Explorer's from here on */
  openedProject().solution.release(openedProject().workbench);
}
