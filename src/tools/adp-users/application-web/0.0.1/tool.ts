/* A web application, as the catalogue has it. A recipe of the New Project wizard brings it: no kind takes one
   unless a level says so. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'application-web',
  formerly: ['webapp'],
  label: 'Web application',
  icon: 'window',
  colour: 'teal',
  takes: ['structure-group', 'web-page', 'component-web', 'component-tscript', 'web-theme'],
  holdsFiles: true,
  holdsGroups: true,
  areas: ['Web'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 500;

/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Gather the pages, components and themes of an application for the browser.',
  keywords: ['web', 'application', 'frontend', 'website', 'browser'],
} as const satisfies ToolDiscovery;

/* what Settings > Tools tags it with (src/core/platform/kind.ts, ToolShared) */
export const tag = 'showcase';

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, tag, discovery } satisfies ToolShared;
