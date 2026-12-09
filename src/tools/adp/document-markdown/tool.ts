/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../kind';
import { kind, at, needs } from './disk/kind';
import { starter } from './disk/starter';
import { wizard } from './disk/wizard';

export const tool = { kind, at, needs, starter, wizard } satisfies ToolShared;
