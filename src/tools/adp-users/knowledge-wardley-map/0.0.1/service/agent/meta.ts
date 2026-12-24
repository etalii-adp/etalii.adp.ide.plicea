/* What each function of the Wardley map's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_components: {
    title: 'Add components to a Wardley map',
    effect: { does: 'adds' },
    when: 'Use it to draw a map or to add to one, with what each component needs, in one call.',
    examples: [
      {
        components: [
          { name: 'Customer', visibility: 0.95, evolution: 0.5, user: true, needs: ['Cup of tea'] },
          { name: 'Cup of tea', visibility: 0.8, evolution: 0.6, needs: ['Hot water'] },
          { name: 'Hot water', visibility: 0.5, evolution: 0.85 },
        ],
      },
    ],
  },
  change_component: {
    title: 'Change a component of a Wardley map',
    effect: { does: 'changes' },
    when: 'Use it to rename a component, to move it on the map, or to say where it is evolving to.',
  },
  remove_component: { title: 'Remove a component from a Wardley map', effect: { does: 'removes' } },
  add_need: { title: 'Join two components of a Wardley map', effect: { does: 'adds' } },
  remove_need: { title: 'Take a need off a Wardley map', effect: { does: 'removes' } },
};
