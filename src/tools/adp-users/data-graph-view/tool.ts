/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../kind';
import { kind, at, needs, libraries } from './kind';
import { starter } from './disk/starter';

export const tool = { kind, at, needs, starter, libraries } satisfies ToolShared;
