/* A language of the tests (etalii.adp spec 126): a tool without a kind that serves the files whose names end in .tl,
   wherever they are in a project, without being added to an item. */
import type { ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../../src/core/platform/kind';

/* what its settings are kept under, what Settings > Tools call it, and the files it serves */
export const named = {
  name: 'test-language',
  says: 'testlanguage',
  label: 'Test language',
  serves: ['.tl'],
} as const satisfies ToolNamed;

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed) */
export const needs = [] as const satisfies readonly ToolNeed[];

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, runsOn } satisfies ToolShared;
