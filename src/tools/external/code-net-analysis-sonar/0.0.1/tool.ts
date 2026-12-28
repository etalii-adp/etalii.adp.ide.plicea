/* The analysis of .NET code with SonarQube (Peter, 2026-12-23): an Analysis view that a person adds to a .NET solution or
   a .NET project. Its Run button builds the code under the SonarScanner for .NET, with the tests and their code coverage
   where those are switched on, and the view shows what a SonarQube server on the person's own computer made of it: the
   findings to search and filter, heat maps of the files, the tests and their coverage, and what to do first. It has no
   kind of its own: it adds the way Analysis to those kinds (client/client.ts). What it runs, and the server it asks, are
   the person's own to set, in its settings panel (Settings > Tools). */
import type {
  ToolAddedTo,
  ToolDiscovery,
  ToolIo,
  ToolNamed,
  ToolNeed,
  ToolPlace,
  ToolShared,
} from '../../../../core/platform/kind';

/* what its settings are kept under and what the agent's functions begin with, and what Settings > Tools call it */
export const named = {
  name: 'code-net-analysis-sonar',
  formerly: ['sonar'],
  says: 'sonar',
  label: '.NET Sonar analysis',
} as const satisfies ToolNamed;

export const needs = [
  { tool: 'code-net-solution', range: '>=0.0.1 <1.0.0' },
  { tool: 'code-net-project', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-dotnet', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-console', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what its service reaches beyond the project (ide-io): the .NET SDK and the SonarScanner for .NET, a SonarQube server on
   this computer, and one elsewhere that the person's own settings name, over https */
export const io = {
  commands: ['dotnet', 'dotnet-sonarscanner'],
  loopback: true,
  configuredHosts: true,
} as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Analyse your .NET code with SonarQube, and see what to fix first.',
  keywords: ['.NET', 'C#', 'SonarQube', 'code quality', 'heat map', 'coverage', 'security'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): it builds code and asks a server on the person's computer, which
   the online version cannot */
export const runsOn = ['local'] as const satisfies readonly ToolPlace[];

/* what a person adds it to, and as what (Add Tool; src/core/platform/kind.ts, ToolAddedTo), as client/client.ts has it */
export const addedTo = {
  label: '.NET Sonar analysis',
  kinds: ['adp/code-net-solution', 'adp/code-net-project'],
} as const satisfies ToolAddedTo;

export const tool = { named, needs, io, runsOn, discovery, addedTo } satisfies ToolShared;
