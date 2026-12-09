/* The contents list of a container. */
import { h } from 'preact';
import { draw } from '../../dom';
import { acceptsOf } from '../kinds';
import { filesIn } from '../model';
import { pick } from '../open';
import { repaint } from '../repaint';
import { state, update } from '../state';
import { act, project } from '../storage';
import { kindEntries, kindOf, offerFor, offers } from '../toolbox';
import type { Item } from '../types';
import { Contents } from './contents.tsx';
import { openNow, reveal, type Tool } from './shared';

/* adds an item of a kind to a container and selects it: its row is marked in the list */
async function add(area: HTMLElement, item: Item, entry: string): Promise<void> {
  const made = await act(project.solution.add(item, kindOf(entry)));
  if (!made) return;
  update('expanded', set => void set.add(item.id));
  pick(made.item);
  repaint('editor');
  reveal(area, `tr[data-id="${made.item.id}"]`);
}

/* an item's child items, what a folder of the File System view holds, or the files an item is kept as */
export const contentsTool: Tool = (area, item) => {
  if (item.children && !item.pseudo)
    offers(
      offerFor(item, 'Contents', 'the list', [{ title: 'Items', entries: kindEntries(acceptsOf(item)) }], entry =>
        add(area, item, entry),
      ),
    );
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
