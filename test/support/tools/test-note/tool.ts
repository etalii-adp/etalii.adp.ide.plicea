/* What the test note says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../../../src/tools/kind';
import { kind, at } from './disk/kind';
import { starter } from './disk/starter';
import { form } from './disk/disk';

export const tool = { kind, at, starter, form } satisfies ToolShared;
