/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../kind';
import { kind, at, needs } from './disk/tools-kind';

export const tool = { kind, at, needs } satisfies ToolShared;
