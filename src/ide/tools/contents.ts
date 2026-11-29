/* The contents list of a container. */
import { h } from 'preact';
import { $maybe, draw } from '../../common/dom';
import { acceptsOf } from '../kinds';
import { byId } from '../model';
import { openDoc, pick } from '../open';
import { repaint } from '../repaint';
import { S } from '../state';
import { act, project } from '../storage';
import { kindEntries, kindOf, offerFor, offers } from '../toolbox';
import type { Item } from '../types';
import { Contents } from './contents.tsx';
import type { Tool } from './shared';

/* adds an item of a kind to a container and selects it: its row is marked in the list */
async function add(d: HTMLElement, x: Item, entry: string): Promise<void> {
  const made = await act(project.solution.add(x, kindOf(entry)));
  if (!made) return;
  S.open.add(x.id);
  pick(made.item);
  repaint('editor');
  $maybe(`tr[data-id="${made.item.id}"]`, d)?.scrollIntoView({ block: 'nearest' });
}

/* an item's child items, or what a folder of the File System view holds */
export const rContents: Tool = (d, x) => {
  if (x.children && !x.pseudo)
    offers(
      offerFor(x, 'Contents', 'the list', [{ title: 'Items', entries: kindEntries(acceptsOf(x)) }], entry =>
        add(d, x, entry),
      ),
    );
  draw(
    d,
    h(Contents, {
      key: x.id,
      name: x.name,
      rows: x.entries ?? x.children ?? [],
      selected: S.sel,
      open: row => {
        const now = byId(row.id);
        if (now) openDoc(now);
      },
    }),
  );
};
