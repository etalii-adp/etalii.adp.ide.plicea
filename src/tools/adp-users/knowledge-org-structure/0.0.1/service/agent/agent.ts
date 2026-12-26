/* What the organization structure offers the agent a person set (src/core/platform/service/agent.ts): the chart in words,
   its units as the hierarchy they make with the lines beside it, and the functions that add, change, move and take away
   its units and lines, as a person does them on the canvas. A unit is named by its id, or by its name where no other
   unit has that name; a line by its id, or by the two units it joins. Every unit and line a function answers has an
   id, so that the agent can name it by its id afterwards and a chart that is shared changes that one. What a function
   is given is checked before anything changes, and a mistake is answered in words. Nothing here reads a disk. */
import { type Doc, describe } from './describe';
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { form } from '../../disk/disk';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { meta } from './meta';

const isDocument = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Doc).units) &&
  Array.isArray((value as Doc).lines);

export const agent: AgentForm<Doc> = {
  name: 'organization_structure',
  about:
    'An organization structure is an org chart: units, each under the unit it belongs to, so that together they make one hierarchy or several. A unit is of the structure (organization, division, department, team), of the people (position, person) or logical (function, committee, project), which groups people and units across the structure. Beside the hierarchy, lines join units: a dotted line of reporting, a membership of a logical unit, or working together. The chart lays itself out; there are no places to set. Read a chart before you change it. Name a unit by its id where you can.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : { units: [], lines: [] };
    if (!isDocument(doc)) {
      throw new Error('An organization structure has units and the lines between them.');
    }
    return doc as Doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
