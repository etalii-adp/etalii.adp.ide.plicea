/* A UDP client: the datagrams a service is sent, as text or as bytes, and those it answers, held to checks a person
   writes. UDP says of no datagram that it arrived, so that no answer in time is an answer too. It is laid out, checked, shared and offered to the agent by the
   network client library; what is its own is what its protocol says of itself (protocol.ts) and how a request is
   exchanged (service/calls/exchange.ts). */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'network-client-udp',
  formerly: ['netudp'],
  label: 'UDP client',
  icon: 'chip',
  colour: 'green',
  stored: '.adp',
  tool: 'network-client-udp',
  word: 'Designer',
  files: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 569;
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
  about: 'Send datagrams to a UDP service such as DNS, and check what it answers.',
  keywords: ['UDP', 'datagram', 'socket', 'DNS', 'port', 'test'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
