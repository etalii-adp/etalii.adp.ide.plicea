/* What the dependency graph offers the agent a person set (src/core/platform/service/agent.ts; an experiment): the graph in
   words, its nodes with where they are and what each depends on, and the functions that add, change, move and take
   away its nodes and dependencies, as a person does them on the canvas. A node is named by its id, or by its label
   where no other node has that label; a dependency by its id, or by the two nodes it joins. Every node and dependency
   a function answers has an id, so that the agent can name it by its id afterwards and a graph that is shared changes
   that one. What a function is given is checked before anything changes, and a mistake is answered in words. Nothing
   here reads a disk. */
import { type Doc, describe } from './describe';
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { form } from '../../disk/disk';
import { current } from '../../client/operations';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { meta } from './meta';

const isDocument = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  ((Array.isArray((value as Doc).elements) && Array.isArray((value as Doc).relations)) ||
    Array.isArray((value as { nodes?: unknown }).nodes));

export const agent: AgentForm<Doc> = {
  name: 'dependency_graph',
  about:
    'A dependency graph shows what depends on what: named nodes, each placed freely across (x, its left edge) and on a row (a whole number, 0 at the top), and dependencies between them. A dependency from one node to another means the first depends on the second (it needs it first); it is drawn out of the right side of the first into the left side of the second, so what depends on something usually stands to its left. A node may say how far it is (todo, doing, blocked, done) and who looks after it. Read a graph before you change it. Name a node by its id where you can.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : { elements: [], relations: [] };
    if (!isDocument(doc)) {
      throw new Error('A dependency graph has nodes and the dependencies between them.');
    }
    return current(doc);
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
