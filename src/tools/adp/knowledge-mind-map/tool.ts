/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../kind';
import { kind, at, offered } from './disk/kind';
import { starter } from './disk/starter';

export const tool = { kind, at, offered, starter } satisfies ToolShared;
