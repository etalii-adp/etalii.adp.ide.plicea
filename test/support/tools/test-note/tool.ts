/* What the test note says of itself to both sides (src/core/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../../../src/core/tools/kind';
import { kind, at } from './disk/tools-kind';
import { starter } from './disk/tools-starter';
import { form } from './disk/tools-disk';

export const tool = { kind, at, starter, form } satisfies ToolShared;
