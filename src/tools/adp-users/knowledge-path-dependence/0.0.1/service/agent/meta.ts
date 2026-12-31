/* What each function of the path dependency graph's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use
   it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_step: {
    title: 'Add a step to a path dependency graph',
    effect: { does: 'adds' },
    examples: [{ name: 'Rail gauge set by law', from: 'First railway', when: '1846', happened: 'taken', pull: 60 }],
  },
  change_step: { title: 'Change a step of a path dependency graph', effect: { does: 'changes' } },
  add_path: { title: 'Add a path to a path dependency graph', effect: { does: 'adds' } },
  change_path: {
    title: 'Change a path of a path dependency graph',
    effect: { does: 'changes' },
    when: 'Use it to say what happened at a door, or to change how strongly a path draws and how far it departs.',
    examples: [{ from: 'First railway', to: 'Broad gauge', happened: 'shut', pull: 45, distance: 60 }],
  },
  add_step_on_path: { title: 'Add a step on a path', effect: { does: 'adds' } },
  add_gravity: {
    title: 'Add gravity to a path dependency graph',
    effect: { does: 'adds' },
    examples: [{ name: 'Rolling stock in use', step: 'First railway', strength: 40 }],
  },
  change_gravity: { title: 'Change gravity of a path dependency graph', effect: { does: 'changes' } },
  import_graph: {
    title: 'Import into a path dependency graph',
    effect: { does: 'adds' },
    when: 'Use it rather than the single functions to fill a graph in one call, as from a history read before.',
    examples: [
      {
        steps: [
          { name: 'First railway', when: '1825' },
          { name: 'Rail gauge set by law', when: '1846' },
        ],
        paths: [{ from: 'First railway', to: 'Rail gauge set by law', happened: 'taken', pull: 60, distance: 10 }],
        gravity: [{ name: 'Rolling stock in use', step: 'First railway', strength: 40 }],
      },
    ],
  },
  try_values: {
    title: 'Try values of a path dependency graph',
    effect: { does: 'reads' },
    when: 'Use it to see where the main path would turn, before anything is changed.',
    examples: [{ gravity: [{ gravity: 'Rolling stock in use', strength: 10 }] }],
  },
  remove_element: { title: 'Remove from a path dependency graph', effect: { does: 'removes' } },
  set_layout: { title: 'Tidy a path dependency graph up', effect: { does: 'changes' } },
};
