/* Generate visualization, for the agent: the page a person's browser saves is written beside the diagram in the project,
   as one command, which Undo takes back. */
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-service';
import { readDiagram } from '../../../../knowledge-causal-loop/0.0.1/service/public';
import { visualization } from '../../client/flow-page/page';

const generate: ToolCall<Record<string, never>, string> = {
  title: 'Generate the visualization of a causal loop diagram',
  arguments: { type: 'object', properties: {} },
  run: async (_, host) => {
    const { address, create, document } = host;
    if (address === undefined || !create || !document) {
      throw new Error('Nothing of this project can be written here.');
    }
    const cut = address.lastIndexOf('/') + 1;
    const name = address.slice(cut);
    const doc = readDiagram(await document());
    if (!doc.variables.length) {
      throw new Error(`${name} has no variables yet: add some, and the arrows between them, to visualize it.`);
    }
    const { file, page } = visualization(doc, name);
    const to = address.slice(0, cut) + file;
    await create(`Generate the visualization of ${name}`, { [to]: page });
    return to;
  },
  agent: {
    description:
      'Saves the visualization of a causal loop diagram as a web page beside it: the diagram animated as flows of influence, with its heatmap, its dynamics and its scenarios, which runs by itself in any browser. The page is of the diagram as it is now and does not follow it.',
    meta: { title: 'Generate a visualization', effect: { does: 'adds' } },
    said: to => `The visualization is saved as ${to}. Opened in a browser, it shows the loops run.`,
  },
};

export const calls = { generate } satisfies ToolCalls;
