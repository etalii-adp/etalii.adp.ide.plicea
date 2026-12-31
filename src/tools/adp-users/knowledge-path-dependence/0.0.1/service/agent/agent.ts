/* What the path dependency graph offers the agent a person set (src/core/platform/service/agent.ts): the graph in words,
   with where the main path goes and why the other doors stay shut, and the functions that add, change, move and take
   away its parts, as a person does them on the canvas; and one that tries values and changes nothing. A step and a
   thing that gives gravity are named by their id, or by their name where no other has that name; a path by its id, its
   name, or the two steps it joins. Every argument is checked before anything changes, and a mistake is answered in
   words. Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { isPathDocument } from '../collaborate/objects';
import { type Doc, describe } from './describe';
import { functions } from './functions';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'path_dependency_graph',
  about:
    'A path dependency graph shows why something went the way it did, and where it could still go. Its steps are what happened or could happen; a path leads from one step to another and has a door. What happened at the door is a fact a person states: taken (it became the main path), opened, ajar (opened a little), shut (never opened), untried (nobody tried it) or unknown (not known yet, as for the future). Gravity is what holds everybody on the path from a step on: habits, skills, investments, standards, laws. Each has a strength from 0 to 100, and they add up along the path. A path has a pull (0 to 100, how strongly it draws by itself) and a distance (0 to 100, how far it departs from what is there: nothing at 0, everything at 100). Against a path works the gravity at the step it begins, times its distance; it opens where its pull is at least that. The main path takes the way with the largest margin at every step. The tool works that out, never set it: change the values, and the main path turns by itself. Read a graph before you change it. For something that happened, values under which the main path is the one that was taken explain it; where they differ, say so rather than bend them. Say which values are your estimate. Do not present a future path as a prediction or as the best one: say what it would take, and leave the choice to people.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : newEmptyFile();
    if (!isPathDocument(doc)) {
      throw new Error('A path dependency graph has steps, ways between them and gravity.');
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
