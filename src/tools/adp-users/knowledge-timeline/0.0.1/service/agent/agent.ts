/* What the timeline offers the agent a person set (src/core/platform/service/agent.ts; an experiment): the timeline in words,
   its elements in the order of time with their ids, and the functions that add, change, connect, arrange and take away
   its elements, the same operations its canvas runs (client/operations.ts). An element is named by its id, or by its
   label where no other element has that label. Every element and connection a function answers has an id, so that
   the agent can name it afterwards and a timeline that is shared changes that one alone. Nothing here reads a disk. */
import { type Doc, describe } from './describe';
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { form } from '../../disk/disk';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { meta } from './meta';

const isDocument = (value: unknown): value is Doc =>
  typeof value === 'object' && value !== null && Array.isArray((value as Doc).elements);

export const agent: AgentForm<Doc> = {
  name: 'timeline',
  about:
    'A timeline shows what happens when: each element is a period from its begin to its end, or a moment where it has no end, drawn on a row a person chooses (a row is only where it is drawn, not a lane with a meaning), and a connection leads from one element to another. Times are dates (2027-03-01) or dates with a time of day (2027-03-01T14:30:00), at offset zero; both times of one element are in the same form. Read a timeline before you change it, and name an element by its id where you can.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : { timeline: 1, elements: [], connections: [] };
    if (!isDocument(doc)) {
      throw new Error('A timeline has elements.');
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
