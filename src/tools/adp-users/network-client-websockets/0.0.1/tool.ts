/* A WebSocket client: the messages a service is sent over a WebSocket, saved with the address, the subprotocols and the
   headers, what it answers held to checks a person writes, and a connection that stays open to talk over. It is laid out, checked, shared and offered to the agent by the
   network client library; what is its own is what its protocol says of itself (protocol.ts) and how a request is
   exchanged (service/calls/exchange.ts). */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'network-client-websockets',
  formerly: ['netws'],
  label: 'WebSocket client',
  icon: 'plug',
  colour: 'teal',
  stored: '.adp',
  tool: 'network-client-websockets',
  word: 'Designer',
  files: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 566;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'library-network-client', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
/* what it reaches beyond the project's files: the addresses a person enters in its requests */
export const io = { anyHost: true } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Send messages over a WebSocket, watch what comes back, and check it.',
  keywords: ['websocket', 'API', 'realtime', 'message', 'stream', 'test'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
