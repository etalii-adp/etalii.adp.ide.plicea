/* The Visualize view of a causal loop diagram: its flow page (flow-page/page.ts), the diagram animated as flows of
   influence, in a frame of the page the tool serves (flow-page/frame.ts), with the diagram in the frame's address. It
   is made as the diagram is laid out on its canvas, and made again as it changes; Save as a page, beside the
   breadcrumbs, saves it as a page of its own, as Generate visualization does. */
import type { VNode } from 'preact';
import { Nothing, Side, type DeepReadonly, type Item, type ToolHost } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { CausalLoopDocument } from '../../../knowledge-causal-loop/0.0.1/public';
import { visualize } from './visualize';
import { viewWith, useVisualized } from './opened';

export const Visualized = (props: {
  item: Item;
  host: ToolHost;
  doc: DeepReadonly<CausalLoopDocument> | null;
}): VNode => {
  const shown = useVisualized(props);
  if (shown.stop === 0) {
    const { item } = shown;
    return <Nothing says={`The causal loop diagram ${item.name} cannot be read, so it has no visualization.`} />;
  }
  if (shown.stop === 1) {
    return (
      <Nothing says="This causal loop diagram has no variables yet: add some, and the arrows between them, to visualize it." />
    );
  }
  const { item, host, doc, address } = shown;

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

/* the tool, drawn with this template */
export const view = viewWith({ Visualized });
