/* Designer: analysis views. */
import { h } from 'preact';
import { draw } from '../../common/dom';
import { project } from '../storage';
import type { DashboardDocument } from '../types';
import { Dashboard } from './dashboard.tsx';
import { waiting, type Tool } from './shared';

export const dashboardTool: Tool = (area, item) => {
  const doc = project.content.doc<DashboardDocument>(item);
  if (doc === undefined) {
    waiting(area, item);
    return;
  }
  draw(area, h(Dashboard, { key: item.id, item, doc }));
};
