/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../kind';
import { kind, at, offered, needs } from './disk/kind';
import { starter } from './disk/starter';
import { form, unnamed } from './disk/disk';

export const tool = { kind, at, needs, offered, starter, form, unnamed } satisfies ToolShared;
