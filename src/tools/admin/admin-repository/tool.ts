/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../kind';
import { at, kind, needs } from './disk/kind';
import { form } from './disk/disk';

export const tool = { kind, at, form, needs } satisfies ToolShared;
