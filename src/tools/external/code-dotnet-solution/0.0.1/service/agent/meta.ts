/* What each function of the .NET solution's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use
   it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_project: {
    title: 'Add a project to a .NET solution',
    effect: { does: 'adds' },
    examples: [{ project: 'src/Atlas.Grid/Atlas.Grid.csproj', folder: '/src/' }],
  },
  remove_project: { title: 'Remove a project from a .NET solution', effect: { does: 'removes' } },
  move_project: {
    title: 'Move a project to another solution folder',
    effect: { does: 'changes', repeatable: true },
    examples: [{ project: 'tests/Atlas.Grid.Tests/Atlas.Grid.Tests.csproj', folder: '/tests/' }],
  },
  set_display_name: { title: 'Set the name a project shows by', effect: { does: 'changes', repeatable: true } },
  add_folder: { title: 'Add a solution folder', effect: { does: 'adds', repeatable: true } },
  rename_folder: { title: 'Rename a solution folder', effect: { does: 'changes' } },
  remove_folder: { title: 'Remove a solution folder', effect: { does: 'removes' } },
  set_configurations: {
    title: 'Set the build types and platforms of a .NET solution',
    effect: { does: 'changes', repeatable: true },
    when: 'Use it where the solution is built in more than Debug and Release, or for a platform other than Any CPU.',
    examples: [{ build_types: ['Debug', 'Release'], platforms: ['Any CPU', 'x64'] }],
  },
};
