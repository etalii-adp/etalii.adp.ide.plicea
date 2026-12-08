/* Designer: analysis views. */
import { h } from 'preact';
import { Dashboard } from './tools-view.tsx';
import type { DashboardDocument } from '../tools-document';
import { host } from '../../../../client/common/tool/host';
import { draw, type Tool } from '../../../../client/common/tool/kit';

export const view: Tool = (area, item) => {
  const doc = host.stores.doc<DashboardDocument>(item);
  if (doc === undefined) {
    host.documents.waiting(area, item);
    return;
  }
  draw(area, h(Dashboard, { key: item.id, doc }));
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-view.tsx';
