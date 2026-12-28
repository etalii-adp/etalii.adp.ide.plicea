/* What Switching plan says of itself (src/core/platform/kind.ts, ToolShared). The Tool builder writes this file from the
   .adpt file of the tool: change that one, and this follows. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the kind of item it is */
export const kind = {
  name: 'switchingplan',
  called: 'switching-plan',
  label: 'Switching plan',
  icon: 'checklist',
  colour: 'orange',
  stored: '.switching-plan.yaml',
  tool: 'switchingplan',
  word: 'Designer',
  files: true,
  everywhere: true,
  adopts: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue */
export const at = 9000;

/* the tools it is made with */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-properties', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by */
export const discovery = {
  purpose: 'specify',
  about: 'Writes down the steps that take a part of the grid out of service and back, in the order they are done.',
  keywords: ['switching', 'grid', 'outage', 'isolation', 'operator', 'substation'],
} as const satisfies ToolDiscovery;

/* where it runs */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { kind, at, needs, discovery, runsOn } satisfies ToolShared;
