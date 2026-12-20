/* Designer: analysis views. */
import { h } from 'preact';
import { Dashboard } from './view.tsx';
import type { DashboardDocument } from '../document';
import { draw, type Tool } from '../../../../../core/client/common/tool/kit';

export const view: Tool = (area, item, host) => {
  const doc = host.hierarchy.doc<DashboardDocument>(item);
  if (doc === undefined) {
    host.shell.waiting(area, item);
    return;
  }
  draw(area, h(Dashboard, { key: item.id, doc }));
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './view.tsx';
