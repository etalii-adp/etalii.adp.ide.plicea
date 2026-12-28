import {
  type ToolHost,
  type Item,
  draw,
  type Tool,
  type DeepReadonly,
} from '../../../../../core/client/portal/tool/kit';
import { type VNode, h } from 'preact';
import type { CausalLoopDocument } from '../../../knowledge-causal-loop/0.0.1/public';
import { FRAME_PAGE, frameHash } from './flow-page/frame';
import { flowData, flowLayout } from '../format/flow-page/page';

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

/* what Visualized is drawn with (useVisualized) */
export type DrawnVisualized =
  | { stop: 0; item: Item; host?: undefined; doc?: undefined; address?: undefined }
  | { stop: 1; item?: undefined; host?: undefined; doc?: undefined; address?: undefined }
  | { stop: 2; item: Item; host: ToolHost; doc: DeepReadonly<CausalLoopDocument>; address: string };

/* what Visualized shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useVisualized({
  item,
  host,
  doc,
}: {
  item: Item;
  host: ToolHost;
  doc: DeepReadonly<CausalLoopDocument> | null;
}): DrawnVisualized {
  if (!doc) {
    return { stop: 0 as const, item };
  }
  if (!doc.variables.length) {
    return { stop: 1 as const };
  }
  const address = frameAddress(doc, item.name);
  return { stop: 2 as const, item, host, doc, address };
}
