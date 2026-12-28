/* What the causal loop diagram offers the agent a person set (src/core/platform/service/agent.ts; an experiment): the diagram
   in words, with the cycles its arrows make and what is wrong with it, and the functions that add, change and take
   away its variables, arrows and loops. A variable is named by its name, or by its id where two have one name. A
   variable that is added without a place is put where nothing is yet, near the others. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Doc, copyOf, describe, fn, inScenario, newId, scenarioAt, text } from './describe';
import { changing } from './changing';
import { addScenario, removeScenario, renameScenario, selectScenario } from '../../client/scenarios/scenario-edits';
import { nth, present } from '../../../../../../core/platform/present';
import { form } from '../../disk/disk';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { meta } from './meta';

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  ...changing.map(inScenario),
  fn(
    'add_scenario',
    'Adds a scenario of the diagram: overwrites of the values its variables hold of themselves, which the pressures and impacts of its variables overwrite. A name a scenario already has gets a number behind it. Select it to change what it overwrites.',
    { name: { type: 'string', description: 'What the scenario is called; "New scenario" where none is given.' } },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const name = text(args, 'name', true) || 'New scenario';
      addScenario(doc, name);
      const added = present(doc.scenarios?.at(-1), 'doc.scenarios?.at(-1)');
      return {
        document: doc,
        said: `Added scenario "${added.name}". Select it to change what its overwrites say.`,
        label: `Add scenario ${added.name}`,
      };
    },
  ),
  fn(
    'rename_scenario',
    'Renames a scenario; a name another scenario has gets a number behind it.',
    {
      scenario: { type: 'string', description: 'The name of a scenario, or its id.' },
      name: { type: 'string', description: 'Its new name.' },
    },
    ['scenario', 'name'],
    (before, args) => {
      const doc = copyOf(before);
      const at = scenarioAt(doc, text(args, 'scenario'));
      const scenario = nth(present(doc.scenarios, 'doc.scenarios'), at);
      const id = (scenario.id ??= newId());
      const was = scenario.name;
      renameScenario(doc, id, text(args, 'name'));
      return {
        document: doc,
        said: `Renamed scenario "${was}" to "${doc.scenarios?.find(one => one.id === id)?.name ?? was}".`,
        label: `Rename scenario ${was}`,
      };
    },
  ),
  fn(
    'remove_scenario',
    'Takes a scenario away, with its overwrites; where it was the one that is selected, None is selected.',
    { scenario: { type: 'string', description: 'The name of a scenario, or its id.' } },
    ['scenario'],
    (before, args) => {
      const doc = copyOf(before);
      const at = scenarioAt(doc, text(args, 'scenario'));
      const scenario = nth(present(doc.scenarios, 'doc.scenarios'), at);
      const id = (scenario.id ??= newId());
      removeScenario(doc, id);
      return {
        document: doc,
        said: `Took scenario "${scenario.name}" away.`,
        label: `Remove scenario ${scenario.name}`,
      };
    },
  ),
  fn(
    'select_scenario',
    'Selects the scenario that is selected: what the visualization shows, and what the pressures and impacts of its variables overwrite. "none" selects None, where the diagram\'s own values are what they are.',
    {
      scenario: {
        type: 'string',
        description: 'The name or id of a scenario, or "none" for None.',
      },
    },
    ['scenario'],
    (before, args) => {
      const doc = copyOf(before);
      const named = text(args, 'scenario');
      if (named.toLowerCase() === 'none') {
        selectScenario(doc, '');
        return {
          document: doc,
          said: "Selected None: the diagram's own values are what they are.",
          label: 'Select None',
        };
      }
      const at = scenarioAt(doc, named);
      const scenario = nth(present(doc.scenarios, 'doc.scenarios'), at);
      selectScenario(doc, (scenario.id ??= newId()));
      return {
        document: doc,
        said: `Selected scenario "${scenario.name}": what its overwrites say is what the visualization shows.`,
        label: `Select scenario ${scenario.name}`,
      };
    },
  ),
];

const isDocument = (value: unknown): value is Doc =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Doc).variables) &&
  Array.isArray((value as Doc).links) &&
  Array.isArray((value as Doc).loops);

export const agent: AgentForm<Doc> = {
  name: 'causal_loop',
  about:
    "A causal loop diagram shows what drives what: variables (quantities that go up or down), arrows between them that raise (+) or lower (-) what they lead to, sometimes late (a delay), and the loops the arrows make: reinforcing (R, an even count of - arrows) or balancing (B, an odd count). Read a diagram before you change it. Place new variables so the diagram stays readable: they are about 30 high and 90 to 250 wide, and look best 150 to 250 apart. A variable may say what is better for it (an Inspection: neutral, full, empty or middle), which its visualization colours it by. The variables that originate (only arrows out) carry an external pressure: the value they start with, from 0 to 1. Scenarios overwrite those pressures and the factor a variable's outgoing influence is multiplied with (its impact); the scenario that is selected is what the visualization shows, and where None is selected the diagram's own values are what they are. The visualization shows only the loops marked on the diagram that say which cycle they are; a cycle of the arrows that no loop marks is not shown there, so mark a loop on a cycle to show it.",
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : { variables: [], links: [], loops: [] };
    if (!isDocument(doc)) {
      throw new Error('A causal loop diagram has variables, links and loops.');
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
