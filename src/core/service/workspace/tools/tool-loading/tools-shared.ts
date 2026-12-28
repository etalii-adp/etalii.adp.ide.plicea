/* What the parts of this share. */
import type { ToolVersionThere } from '../../../../loader/tool-sets';
import type { ToolNeed } from '../../../../platform/kind';
import type { GivenTools } from '../../../../loader/set';
import type { RunningVersion, ToolProblem } from '../../stores/faces';

/* the key of the setting that says which version of a kind's tool is used (src/core/client/portal/ide/dialogs/layered.ts) */
export const VERSION_KEY = 'toolVersions.';

/* the key of the setting that switches a tool off, by the name of its kind or, of a tool without a kind, the name it
   is called by (Settings > Tools, src/core/client/portal/ide/dialogs/layered.ts TOOL_KEY) */
export const OFF_KEY = 'tools.';

/* how long what a place has is taken as it was last looked at */
export const LOOKED_FOR = 5 * 60_000;

/* how deep in a folder a package is looked for */
export const DEPTH = 3;

/* a version of a tool as it was found: where it is, and where its package is or is to be fetched from */
export interface Found extends ToolVersionThere {
  /* the folder of its package, where it is in a folder */
  readonly folder?: string;
  /* the tag of the repository it is at, where it is in one */
  readonly tag?: string;
  /* the tools it depends on, where that is known: of a version Plicea comes with, and of a package that was read */
  readonly needs?: readonly ToolNeed[];
  /* what its package holds, as a hash of its files, where it is in a folder: a package that changed at the same
     version is another, and is loaded anew */
  readonly hash?: string | undefined;
}

/* what a project runs: its sets, the versions it runs, and what went wrong */
export interface Running {
  readonly signature: string;
  /* the loaded versions it runs, by the keys they are entered in the registry with (tool@version@location) */
  readonly keys: readonly string[];
  /* the folder of the project, to give it its versions anew (reload) */
  readonly folder?: string;
  /* the tools it switched off, by their folders */
  readonly off?: readonly string[];
  /* of those, the ones taken out of the folder of Plicea's own tools */
  readonly takenOut?: readonly string[];
  readonly given?: GivenTools | undefined;
  readonly versions: readonly RunningVersion[];
  readonly problems: readonly ToolProblem[];
}
