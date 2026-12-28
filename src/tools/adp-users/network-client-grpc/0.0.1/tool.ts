/* A gRPC client: calls of the methods of a gRPC service, saved with their messages in JSON and their metadata. What a
   message is made of is read from a .proto text or asked of the service itself (server reflection), and every answer is
   held to checks a person writes. It is laid out, checked, shared and offered to the agent by the
   network client library; what is its own is what its protocol says of itself (protocol.ts) and how a request is
   exchanged (service/calls/exchange.ts). */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'network-client-grpc',
  formerly: ['netgrpc'],
  label: 'gRPC client',
  icon: 'flow',
  colour: 'purple',
  stored: '.adp',
  tool: 'network-client-grpc',
  word: 'Designer',
  files: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 567;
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
  about: 'Call the methods of a gRPC service with messages in JSON, and check the answers.',
  keywords: ['gRPC', 'protobuf', 'API', 'RPC', 'proto', 'test'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
