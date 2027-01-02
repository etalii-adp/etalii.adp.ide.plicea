/* What the Kanban board offers the agent a person set (src/core/platform/service/agent.ts): the board in words, and the
   functions that find, add, change, move, import and take away its items, and its columns and swimlanes, as a person
   does them on the board. A part is named by its id, or by its name where no other has it. Every argument is checked
   before anything changes, and a mistake is answered in words. Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { isBoard } from '../collaborate/objects';
import { type Doc, describe } from './describe';
import { entries } from './entries';
import { functions } from './functions';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'kanban_board',
  about:
    'A Kanban board shows work as items that move through columns. A column says how far an item is, as To do, Doing and Done, and may have a limit: how many items it holds at most, so that what was begun is finished before more is started. A swimlane is a row across all columns that sets apart what belongs together, as a team, a product or what is urgent; a board needs none, and an item that is in none stands below them. An item has a title and, where wanted, a description in Markdown, one person it is assigned to, tags, a color and the item of the project it leads to. The items of a place are in order, the first to be done at the top. Use a board to plan and follow work, and to say what somebody is working on. Look with find_board_items before you add something that may be there already. Move an item as its work goes on rather than add it again, and do not move more into a column than its limit without saying so. Use the tags the board has before you make up another, assign an item only to somebody who was named, and never say that something is done that nobody said was done.',
  read: text => {
    const doc: unknown = text.trim() ? form.text.read(text) : newEmptyFile();
    if (!isBoard(doc)) {
      throw new Error('The file holds no Kanban board.');
    }
    return doc;
  },
  write: (doc, was) => form.text.write(doc, was),
  describe,
  functions: withMeta([...functions, ...entries], meta),
};
