/* A website bookmark shows the website its .url file names (view.tsx), from the text of its file as the page has it. */
import { h } from 'preact';
import { draw, type Tool } from '../../../../core/client/common/tool/kit';
import type { BookmarkDocument } from '../document';
import { BookmarkView } from './view.tsx';

export const view: Tool = (area, item, host) => {
  const doc = host.hierarchy.doc<BookmarkDocument>(item);
  if (doc === undefined) {
    host.shell.waiting(area, item);
    return;
  }
  draw(area, h(BookmarkView, { key: item.id, text: typeof doc === 'string' ? doc : '' }));
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './view.tsx';
