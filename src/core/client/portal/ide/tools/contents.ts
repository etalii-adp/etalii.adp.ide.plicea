/* The contents list of a container. */
import { h } from 'preact';
import { draw } from '../../dom';
import { acceptsOf, addable } from '../kinds';
import { filesIn } from '../model/shown-items';
import { pick } from '../open';
import { state, toolChanged, update } from '../state';
import { act, openedProject } from '../storage';
import { toolboxPart } from '../window/given-parts';
import type { Item } from '../types';
import { Contents } from './contents.tsx';
import { openNow, reveal, type PageTool } from './tool-parts';

/* adds an item of a kind to a container and selects it: its row is marked in the list */
async function add(area: HTMLElement, item: Item, entry: string): Promise<void> {
  const made = await act(openedProject().solution.add(item, toolboxPart().kindOf(entry)));
  if (!made) {
    return;
  }
  update('expanded', set => void set.add(item.id));
  pick(made.item);
  toolChanged();
  reveal(area, `tr[data-id="${made.item.id}"]`);
}

/* an item's child items, what a folder of the File System view holds, or the files an item is kept as */
export const contentsTool: PageTool = (area, item) => {
  if (item.children && !item.pseudo) {
    toolboxPart().show(
      toolboxPart().offerFor(
        item,
        'Contents',
        'the list',
        [{ title: 'Items', entries: toolboxPart().kindEntries(addable(acceptsOf(item))) }],
        entry => add(area, item, entry),
      ),
    );
  }
  draw(
    area,
    h(Contents, {
      key: item.id,
      rows: item.entries ?? item.children ?? filesIn(item),
      selected: state.selected,
      open: openNow,
    }),
  );
};
