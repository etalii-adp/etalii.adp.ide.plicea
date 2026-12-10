/* The Visualize view of a causal loop diagram: its flow page (flow-page/page.ts), the diagram animated as flows of
   influence, in a frame of the page the tool serves (flow-page/frame.ts), with the diagram in the frame's address. It
   is made as the diagram is laid out on its canvas, and made again as it changes; Save as a page, beside the
   breadcrumbs, saves it as a page of its own, as Generate visualization does. */
import type { VNode } from 'preact';
import {
  ico,
  Nothing,
  Side,
  type DeepReadonly,
  type Item,
  type ToolHost,
} from '../../../../core/client/common/tool/kit';
import { laidOut } from '../../knowledge-causal-loop/client/public';
import type { CausalLoopDocument } from '../../knowledge-causal-loop/public';
import { FRAME_PAGE, frameHash } from './flow-page/frame';
import { flowData } from './flow-page/page';
import { visualize } from './visualize';

/* where the page the tool serves is, from a page of the program (build.mjs, tools/pages/<tool>/) */
const FRAMED = `../tools/pages/knowledge-causal-loop-visualization/${FRAME_PAGE}`;

/* the address of the frame that shows a diagram */
export function frameAddress(doc: DeepReadonly<CausalLoopDocument>, title: string): string {
  const { boxes, arrows } = laidOut(doc);
  const data = flowData(doc, {
    middles: boxes.map(box => ({ x: box.x, y: box.y })),
    sides: arrows.map(drawn => drawn?.side),
  });
  return FRAMED + frameHash(data, title.replace(/\.cld$/i, ''));
}

export const Visualized = ({
  item,
  host,
  doc,
}: {
  item: Item;
  host: ToolHost;
  doc: DeepReadonly<CausalLoopDocument> | null;
}): VNode => {
  if (!doc)
    return <Nothing says={`The causal loop diagram ${item.name} cannot be read, so it has no visualization.`} />;
  if (!doc.variables.length)
    return (
      <Nothing says="This causal loop diagram has no variables yet: add some, and the arrows between them, to visualize it." />
    );
  const address = frameAddress(doc, item.name);
  return (
    <div class="tool kv-visualized">
      <Side>
        <button
          type="button"
          class="btn kv-save"
          title="Save the visualization as a page of its own, which runs in any browser"
          onClick={() => void visualize(host, item, doc)}
        >
          {ico('download')} Save as a page
        </button>
      </Side>
      {/* a frame of its own for each state of the diagram: a frame that only its address's hash changes keeps its page */}
      <iframe key={address} class="kv-frame" src={address} title={`The visualization of ${item.name}`} />
    </div>
  );
};
