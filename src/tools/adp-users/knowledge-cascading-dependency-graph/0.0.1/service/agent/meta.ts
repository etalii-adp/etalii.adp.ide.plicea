/* What each function of the cascading dependency graph's agent statement tells the agent beside its name, description
   and parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_element: { title: 'Add a cascading dependency graph element', effect: { does: 'adds' } },
  import_elements: {
    title: 'Import cascading dependency graph elements',
    effect: { does: 'adds' },
    when: 'Use it rather than add_element to add many elements and what they depend on in one call, as from a list read before.',
    examples: [
      {
        elements: [
          { name: 'Power supply', key: 'power', critical: true },
          { name: 'Cooling', key: 'cooling' },
          { name: 'Data centre', inputs: ['power', 'cooling'], knockout: 50, warning: 75 },
        ],
      },
    ],
  },
  change_element: {
    title: 'Change a cascading dependency graph element',
    effect: { does: 'changes' },
    when: 'Use it to rename or move an element, change its knockout or warning threshold, take its warning away, or make it critical or not.',
  },
  remove_element: { title: 'Remove a cascading dependency graph element', effect: { does: 'removes' } },
  add_dependency: { title: 'Add a cascading dependency', effect: { does: 'adds' } },
  turn_dependency: { title: 'Turn a cascading dependency round', effect: { does: 'changes', repeatable: false } },
  route_dependencies: {
    title: 'Change how cascading dependencies are drawn',
    effect: { does: 'changes' },
    when: 'Use it to draw the lines of some or all dependencies straight, as curves, angled or rounded.',
    examples: [{ route: 'curve', all: true }],
  },
  remove_dependency: { title: 'Remove a cascading dependency', effect: { does: 'removes' } },
};
