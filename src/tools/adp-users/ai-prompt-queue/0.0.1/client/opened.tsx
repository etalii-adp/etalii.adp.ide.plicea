/* What the designer of a prompt queue looks like (etalii.adp spec 111): the fields of its header above its list; the
   bar with the tabs All, Prepared, Processing and Processed, how many rows show of how many, and Search; and the
   list: a header row that names the columns, the border of Type dragged to make it wider or narrower, a row for each entry with its status icon, its type on one line and its
   prompt in as many lines as it has, a line between every two rows, and what adds one at the end. Rows are selected as
   a list is everywhere, and the context menu of a row copies the prompts, sets their state and adds, moves and deletes
   entries. Every change is a splice of the file's text (queue.ts), written as one step of Undo. */
import { viewWith } from './opened';
import { QueueView } from './queue-view.tsx';
export { QueueView } from './queue-view.tsx';

/* the tool, drawn with this template */
export const view = viewWith({ QueueView });
