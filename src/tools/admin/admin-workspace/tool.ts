/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../kind';
import { at, kind, needs } from './kind';

export const tool = { kind, at, needs } satisfies ToolShared;
