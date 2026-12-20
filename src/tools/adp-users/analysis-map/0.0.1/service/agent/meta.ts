/* What each function of the map view's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it, and examples. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_layer: {
    title: 'Add a map layer',
    effect: { does: 'adds' },
    when: 'Use it to show GeoJSON data on the map: the data item has to be in the project first, and data takes its id.',
    examples: [{ name: 'Substations', data: 'geo1', colour: 'orange', labels: true }],
  },
  change_layer: { title: 'Change a map layer', effect: { does: 'changes' } },
  move_layer: {
    title: 'Move a map layer in the order',
    effect: { does: 'changes' },
    examples: [{ layer: 'Substations', place: 1 }],
  },
  remove_layer: { title: 'Remove a map layer', effect: { does: 'removes' } },
  set_view: {
    title: 'Set where the map opens',
    effect: { does: 'changes' },
    examples: [{ longitude: 5.12, latitude: 52.09, zoom: 12 }, { shows: 'table' }],
  },
};
