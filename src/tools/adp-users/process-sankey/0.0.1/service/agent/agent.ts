/* What the Sankey diagram offers the agent a person set (src/core/platform/service/agent.ts): the diagram in words, its
   nodes column by column with their values and the flows between them, and the functions that add, change, move and
   take away its nodes and flows and change the keys of the whole diagram, as a person does them on the canvas. A node
   is named by its id, or by its name where no other node has that name; a flow by its id, or by the two nodes it
   joins. Every node and flow a function answers has an id, so that the agent can name it by its id afterwards and a
   diagram that is shared changes that one. What a function is given is checked before anything changes, and a mistake
   is answered in words. Nothing here reads a disk. */
import { type Doc, describe } from './describe';
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { form } from '../../disk/disk';
import { VERSION } from '../../client/operations';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { meta } from './meta';

const isDocument = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Doc).nodes) &&
  Array.isArray((value as Doc).flows);

export const agent: AgentForm<Doc> = {
  name: 'sankey_diagram',
  about:
    'A Sankey diagram follows a quantity that is kept as it moves, such as money through an income statement or energy from its sources to its uses, and shows how it divides and combines: nodes, and flows from one node to another, each with a value. A bar is as tall as what passes through its node and a band as thick as its value, on one scale. The diagram lays itself out: a node is one column right of what flows into it unless it states a column, and the one thing to arrange is the order of the nodes within a column. A format such as "€{value}M" says what a value is counted in. Read a diagram before you change it. Name a node by its id where you can.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : { sankey: VERSION, nodes: [], flows: [] };
    if (!isDocument(doc)) {
      throw new Error('A Sankey diagram has nodes and the flows between them.');
    }
    return doc as Doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
