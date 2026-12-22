/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. XML is
   what the tools that keep their files as XML read them with and change them by: a tree of elements, each with where it
   is written, and splices of the text, so that what a person or another program wrote around them stays as it was. The
   math tools (MathML, OpenMath) and the .NET tools (.slnx, .csproj) read it. It knows no format of its own and has no
   kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend on it as on any
   tool. */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'XML library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'What reads and changes XML files.',
  keywords: ['library', 'XML'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
