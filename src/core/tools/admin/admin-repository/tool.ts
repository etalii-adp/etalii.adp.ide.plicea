/* What the tool says of itself to both sides (src/core/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../kind';
import { at, kind } from './disk/tools-kind';
import { form } from './disk/tools-disk';

export const tool = { kind, at, form } satisfies ToolShared;
