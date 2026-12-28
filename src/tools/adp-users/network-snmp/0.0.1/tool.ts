/* SNMP devices: what switches, routers, printers, power supplies and servers say of themselves over SNMP, shown as
   their interfaces, values, tables and charts, and the settings a person wants them to have, which are kept in the
   document, compared with the devices and applied to them (Peter, 2026-12-26: "a tool for it", with "undo/redo,
   collaboration and agentic capabilities"). The document holds what is wanted and never a password; what a device
   answers is asked by the tool's service, which speaks the protocol itself (service/protocol/). */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'network-snmp',
  formerly: ['snmp'],
  label: 'SNMP devices',
  icon: 'server',
  colour: 'teal',
  stored: '.adp',
  tool: 'network-snmp',
  word: 'Designer',
  files: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 569.5;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
/* what it reaches beyond the project's files: the devices a person enters, over UDP */
export const io = { anyHost: true } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'run',
  about: 'Watch switches, routers and servers over SNMP, and change their configuration.',
  keywords: ['SNMP', 'network', 'monitoring', 'switch', 'router', 'MIB', 'configuration'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): online it shows the values a document keeps, since a browser
   cannot send a datagram */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk and what a new item starts with taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
