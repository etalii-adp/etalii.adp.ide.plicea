/* Designer: analysis views. */
import { h } from 'preact';
import { draw } from '../../../common/dom';
import { project } from '../../../common/ide/storage';
import { Dashboard } from './tools-view.tsx';
import { waiting, type Tool } from '../../../common/ide/tools/shared';
import type { DashboardDocument } from './tools-document';

export const view: Tool = (area, item) => {
  const doc = project.content.doc<DashboardDocument>(item);
  if (doc === undefined) {
    waiting(area, item);
    return;
  }
  draw(area, h(Dashboard, { key: item.id, doc }));
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;
