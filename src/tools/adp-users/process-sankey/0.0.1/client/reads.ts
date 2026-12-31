/* What keeps the Sankey diagram's tool from reading a document: its header, its nodes, each with an id and a name, and
   its flows, each naming its two nodes by their ids. A value that is not one the diagram can draw, as a color it does
   not know or a column of 0, is no fault: it is read, and listed in the Problems (format/operations.ts, findingsOf). */
import {
  document,
  first,
  list,
  maybe,
  needed,
  number,
  object,
  text,
} from '../../../../../core/platform/client/reading';
import { notesOf } from '../../../../../core/platform/client/reading-notes';

const node = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    maybe(members.color, `${at}.color`, text),
    maybe(members.note, `${at}.note`, text),
    maybe(members.format, `${at}.format`, text),
    maybe(members.column, `${at}.column`, number),
    maybe(members.description, `${at}.description`, text),
    maybe(members.link, `${at}.link`, text),
  ),
);
const flow = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.from, `${at}.from`, text),
    needed(members.to, `${at}.to`, text),
    maybe(members.value, `${at}.value`, number),
    maybe(members.step, `${at}.step`, number),
    maybe(members.color, `${at}.color`, text),
    maybe(members.description, `${at}.description`, text),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.sankey, 'sankey', number),
    maybe(doc.format, 'format', text),
    maybe(doc['flow-color'], 'flow-color', text),
    maybe(doc.thickness, 'thickness', number),
    needed(doc.nodes, 'nodes', list(node)),
    needed(doc.flows, 'flows', list(flow)),
    notesOf(doc),
  ),
);
