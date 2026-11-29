/* The contents list of a container. */
import { h } from 'preact';
import { $maybe, draw } from '../../common/dom';
import { acceptsOf } from '../kinds';
import { byId } from '../model';
import { openDoc, pick } from '../open';
import { repaint } from '../repaint';
import { state } from '../state';
import { act, project } from '../storage';
import { kindEntries, kindOf, offerFor, offers } from '../toolbox';
import type { Item } from '../types';
import { Contents } from './contents.tsx';
import type { Tool } from './shared';

/* adds an item of a kind to a container and selects it: its row is marked in the list */
async function add(area: HTMLElement, item: Item, entry: string): Promise<void> {
  const made = await act(project.solution.add(item, kindOf(entry)));
  if (!made) return;
  state.expanded.add(item.id);
  pick(made.item);
  repaint('editor');
  $maybe(`tr[data-id="${made.item.id}"]`, area)?.scrollIntoView({ block: 'nearest' });
}

/* an item's child items, or what a folder of the File System view holds */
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
      name: item.name,
      rows: item.entries ?? item.children ?? [],
      selected: state.selected,
      open: row => {
        const now = byId(row.id);
        if (now) openDoc(now);
      },
    }),
  );
};
