/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. Jupyter is
   what a notebook is run with (etalii.adp spec 123, FR-037 to FR-044): the kernel interface, the messages of the
   Jupyter messaging protocol, and Python in the page, which is Pyodide (MPL-2.0) in a worker of the page with numpy,
   pandas and matplotlib, loaded the first time a cell is run. It knows no format of a notebook and has no kind: it
   cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend on it as on any tool,
   and take its public faces from the version of it that runs (src/core/loader/loaded.ts, lendFaces). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Jupyter library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'What runs the code of a notebook: Python in the page, with numpy, pandas and matplotlib.',
  keywords: ['library', 'Jupyter', 'Python', 'kernel', 'Pyodide'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
