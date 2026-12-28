/* A Jupyter notebook, shown, edited, checked and run as JupyterLab does it (etalii.adp spec 123, Peter, 2026-12-19): one
   .ipynb file of nbformat, its cells of code, Markdown and raw text in one column with the outputs their last run
   saved, checked against nbformat's own schema whenever it changes, and run with Python in the page or with a
   Jupyter's kernels. In the family Science, beside the math tools (specs 121, 122). It takes the place of the notebook
   editor of the analysis tools, whose items it reads as its own. */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'science-computation-jupyter-notebook',
  formerly: ['jupyter-notebook', 'analysis-notebook'],
  label: 'Jupyter notebook editor',
  icon: 'notebook',
  colour: 'orange',
  stored: '.ipynb',
  tool: 'science-computation-jupyter-notebook',
  word: 'Editor',
  files: true,
  text: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: beside the math of the Science */
export const at = 462;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-markdown', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-designers', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-jupyter', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'science',
  about: 'Combine code, text and results in one notebook.',
  keywords: ['Jupyter', 'Python', 'data science', 'notebook', 'analysis', 'ipynb', 'computation'],
  usual: true,
} as const satisfies ToolDiscovery;

/* what it reaches beyond its documents (ide-io): Jupyter on this computer, which it starts and speaks with at the loopback
   alone (FR-045), and the Jupyter server at the address a person gave in its settings (FR-047) */
export const io = { commands: ['jupyter'], loopback: true, anyHost: true } as const satisfies ToolIo;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
