import type { ToolHost } from '../../../../core/client/common/tool/kit';
import type { Item } from '../../../../core/client/common/tool/kit';
import { type VNode, h } from 'preact';
import { draw, type Tool, type DeepReadonly } from '../../../../core/client/common/tool/kit';
import type { CausalLoopDocument } from '../../knowledge-causal-loop/public';
import { FRAME_PAGE, frameHash } from './flow-page/frame';
import { flowData, flowLayout } from './flow-page/page';

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith =
  ({
    Visualized,
  }: {
    Visualized: (props: { item: Item; host: ToolHost; doc: DeepReadonly<CausalLoopDocument> | null }) => VNode;
  }): Tool =>
  (area, item, host) => {
    const doc = host.hierarchy.doc<CausalLoopDocument>(item);
    if (doc === undefined) {
      host.shell.waiting(area, item);
      return;
    }
    draw(area, h(Visualized, { key: item.id, item, host, doc }));
  };

/* where the page the tool serves is, from a page of the program (build.mjs, tools/pages/<tool>/) */
const FRAMED = `../tools/pages/knowledge-causal-loop-visualization/${FRAME_PAGE}`;

/* the address of the frame that shows a diagram */
export function frameAddress(doc: DeepReadonly<CausalLoopDocument>, title: string): string {
  const data = flowData(doc, flowLayout(doc));
  return FRAMED + frameHash(data, title.replace(/\.cld$/i, ''));
}
