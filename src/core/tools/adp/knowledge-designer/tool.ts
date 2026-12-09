/* What the tool says of itself to both sides (src/core/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../kind';
import { kind, at, offered } from './disk/tools-kind';
import { starter } from './disk/tools-starter';
import { form, unnamed } from './disk/tools-disk';

export const tool = { kind, at, offered, starter, form, unnamed } satisfies ToolShared;
