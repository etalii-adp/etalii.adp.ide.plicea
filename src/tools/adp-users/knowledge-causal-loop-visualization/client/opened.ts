/* The visualization of a causal loop diagram as the document area shows it: its flow page in a frame (opened.tsx), drawn
   again as the diagram changes. */
import { h } from 'preact';
import { draw, type Tool } from '../../../../core/client/common/tool/kit';
import type { CausalLoopDocument } from '../../knowledge-causal-loop/public';
import { Visualized } from './opened.tsx';

export const view: Tool = (area, item, host) => {
  const doc = host.hierarchy.doc<CausalLoopDocument>(item);
  if (doc === undefined) {
    host.shell.waiting(area, item);
    return;
  }
  draw(area, h(Visualized, { key: item.id, item, host, doc }));
};
