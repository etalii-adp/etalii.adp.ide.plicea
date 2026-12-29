/* What the tension graph offers the agent a person set (src/core/platform/service/agent.ts): the graph in words, with
   who is satisfied and who is left out and why, and the functions that add, change and take away its parts, set its
   values and keep attempts, as a person does them on the wheel; and one that tries settings and changes nothing. A
   value and a party are named by their id, or by their name where no other has that name; a wish by its party and its
   value, an influence by its two values. Every argument is checked before anything changes, and a mistake is answered
   in words. Nothing here reads a disk. */
import { type Doc, describe } from './describe';
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { form } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { isTensionDocument } from '../collaborate/objects';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'tension_graph',
  about:
    'A tension graph shows a question that has no setting everybody can live with, as a wheel. Its values (what the question is about, as the price of parking) are spokes, each set from 0 at its low end to 100 at its high end. Its parties (who has a stake), and its needs (what the situation asks and nobody speaks for), stand around it. A wish says what one party wants of one value (wants, 0 to 100), how much room it gives to both sides (0 to 50), how strong it is (1 to 5) and because of what. An influence makes a value follow from another: such a value cannot be set, it is worked out. A party is satisfied where every one of its wishes is met, strained where one is missed by less than 15, and at odds beyond that; the tool works that out, never set it. A decided value holds while the wishes pull. Attempts are settings that were kept, to compare who each leaves out. Read a graph before you change it. Where you do not know what a party wants or why, leave because out rather than make it up, and say an influence is a guess where it is. Never call a setting the best one: say who it leaves out, and leave the choice to people.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : newEmptyFile();
    if (!isTensionDocument(doc)) {
      throw new Error('A tension graph has values, parties, wishes, influences and attempts.');
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
