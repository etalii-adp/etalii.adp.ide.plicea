/* What each function of the .NET project's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  set_property: {
    title: 'Set a property of a .NET project',
    effect: { does: 'changes', repeatable: true },
    examples: [
      { name: 'TargetFramework', value: 'net10.0' },
      { name: 'Nullable', value: 'enable' },
    ],
  },
  add_package: {
    title: 'Add a NuGet package to a .NET project',
    effect: { does: 'adds' },
    examples: [{ package: 'Serilog', version: '4.2.0' }],
  },
  set_package_version: { title: 'Set the version of a NuGet package', effect: { does: 'changes', repeatable: true } },
  remove_package: { title: 'Remove a NuGet package from a .NET project', effect: { does: 'removes' } },
  add_project_reference: {
    title: 'Reference another .NET project',
    effect: { does: 'adds' },
    when: 'Use it where this project uses the code of another project of the solution, as an application that uses a library.',
  },
  remove_project_reference: { title: 'Remove a reference to another .NET project', effect: { does: 'removes' } },
};
