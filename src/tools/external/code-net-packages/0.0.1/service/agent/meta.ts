/* What each function of the .NET Package Management's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use
   it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  list_updates: {
    title: 'List the NuGet packages with a newer version',
    effect: { does: 'reads' },
    when: 'Use it before set_package_versions, to know the newest versions and which packages have a known vulnerability.',
  },
  add_package: {
    title: 'Add the version of a NuGet package',
    effect: { does: 'adds' },
    when: 'Use it before a project references a package this file does not name yet; the project then references it without a version.',
    examples: [{ package: 'Serilog', version: '4.2.0' }],
  },
  set_package_versions: {
    title: 'Set the versions of NuGet packages',
    effect: { does: 'changes', repeatable: true },
    examples: [{ packages: [{ package: 'xunit', version: '2.9.3' }] }],
  },
  remove_package: {
    title: 'Remove the version of a NuGet package',
    effect: { does: 'removes' },
    when: 'Use it once no project references the package any more: a project that does cannot be restored without it.',
  },
  set_central_management: {
    title: 'Turn central package management on or off',
    effect: { does: 'changes', repeatable: true },
    examples: [{ managed: true, transitive_pinning: true }],
  },
};
