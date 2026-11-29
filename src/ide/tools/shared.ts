/* What the tools of the document area share: how a tool draws, the curves of a diagram, how a tool shows what was added
   to it, and how a tool changes a document. */
import { h } from 'preact';
import { $maybe, draw } from '../../common/dom';
import { byId } from '../model';
import { openDoc } from '../open';
import { repaint } from '../repaint';
import { act, project } from '../storage';
import type { Item } from '../types';
import { Waiting } from './shared.tsx';

/* A tool draws an item into the document area. It draws it under the item's id as its key: another item starts from
   nothing, and the same item drawn again keeps what is still there, with the focus and where it was scrolled to. */
export type Tool = (area: HTMLElement, item: Item) => void;

export const curve = (x1: number, y1: number, x2: number, y2: number): string => {
  const dx = Math.max(30, Math.abs(x2 - x1) / 2);
  return `M${x1} ${y1}C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
};
/* the same, drawn from right to left */
export const curveLeft = (x1: number, y1: number, x2: number, y2: number): string => {
  const dx = Math.max(30, Math.abs(x2 - x1) / 2);
  return `M${x1} ${y1}C${x1 - dx} ${y1} ${x2 + dx} ${y2} ${x2} ${y2}`;
};

/* what a tool shows while the document of its item is on its way */
export const waiting = (area: HTMLElement, item: Item): void => draw(area, h(Waiting, { key: item.id, item }));

/* opens an item as it is now; one that is gone meanwhile is not opened */
export const openNow = (item: Item): void => {
  const now = byId(item.id);
  if (now) openDoc(now);
};
/* scrolls a tool to something it shows, no further than that takes */
export const reveal = (area: HTMLElement, selector: string): void =>
  $maybe(selector, area)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
/* What a tool does once it added something at a place of its document: it picks it and scrolls to it. The tool may have
   given way to something else by then (shows is what it draws itself in), and the document may have gone on (there says
   whether the place still holds what was added); then nothing is done. */
export function added(
  area: HTMLElement,
  shows: string,
  made: number,
  there: boolean,
  pick: (made: number) => void,
): void {
  if (made < 0 || !$maybe(shows, area) || !there) return;
  pick(made);
  reveal(area, `[data-el="${made}"]`);
}

/* The edits of the tools, one after the other, so that each starts from what the one before it left. */
let edits: Promise<unknown> = Promise.resolve();
/* A tool changes the document of an item: change gets a copy of the document as it is now and changes it, and the copy
   is written. holder is the item that holds the document when that is not the item itself, as a model holds what its
   entity types are. The Explorer and the Properties show the item as changed afterwards. */
export function edit<T>(item: Item, empty: T, change: (doc: T) => void, holder: Item = item): Promise<unknown> {
  return (edits = edits.then(async () => {
    const doc = structuredClone(project.content.doc<T>(holder) ?? empty) as T;
    change(doc);
    await act(project.content.write(holder, doc, holder === item ? undefined : item));
    repaint('explorer', 'properties');
  }));
}
