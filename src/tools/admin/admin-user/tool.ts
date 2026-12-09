/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../kind';
import { at, kind } from './disk/tools-kind';

export const tool = { kind, at } satisfies ToolShared;
