/* What the BIM model offers the agent a person set (src/core/platform/service/agent.ts): the building in words, each
   part with the id the functions take, and the functions that change it as the plan, the Toolbox, the Properties and
   the menus of the page do, through the same edits (../../format/edits/edits.ts). Each change answers what it made and what is
   wrong in the model afterwards. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { modelOf } from '../../format/file';
import { modelSaid } from '../../format/words';
import { adding } from './adding-functions';
import { changing } from './changing-functions';
import { metas } from './meta';
import { sharing } from './property-functions';

/** What the tool offers the agent: the model in words, and what it can change of it. */
export const agent: AgentForm<string> = {
  name: 'bim_model',
  about:
    'A building information model in an IFC file: walls with doors and windows, slabs, roofs, columns, beams, stairs, rooms and furniture on storeys, with types, materials and property sets. It is parametric: a measure of an element or a type is a number, or a formula over the parameters of the project, and follows them. Lengths are meters, angles degrees against the clock, x to the right and y up on the plan. Make parameters and types first where measures repeat, then storeys, walls, their doors and windows, and the rest.',
  read: text => text,
  write: text => text,
  unread: doc => modelOf(doc).faults.find(one => one.severity === 'error')?.message,
  describe: text => modelSaid(modelOf(text)),
  functions: withMeta([...adding, ...changing, ...sharing], metas),
};
