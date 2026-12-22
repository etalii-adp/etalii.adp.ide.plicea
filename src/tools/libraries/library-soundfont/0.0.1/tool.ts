/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. SoundFont is what
   a tool plays music with: the sounds of real instruments, the General MIDI bank GeneralUser GS (S. Christian Collins,
   GeneralUser GS License v2.0) played by SpessaSynth (spessasynth_core, Apache-2.0) in the page itself, loaded the first
   time a page asks (Peter's card, 2026-12-17, beside etalii.adp spec 120). It knows no format of music and has no kind:
   it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend on it as on any tool,
   and take its public faces from the version of it that runs (src/core/loader/loaded.ts, lendFaces). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'SoundFont library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The sounds of real instruments, to play music with.',
  keywords: ['library', 'music', 'sound', 'instruments', 'MIDI'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
