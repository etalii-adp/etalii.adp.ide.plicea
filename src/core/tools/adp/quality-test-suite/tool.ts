/* What the tool says of itself to both sides (src/core/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../kind';
import { kind, at } from './disk/tools-kind';
import { wizard } from './disk/tools-wizard';

export const tool = { kind, at, wizard } satisfies ToolShared;
