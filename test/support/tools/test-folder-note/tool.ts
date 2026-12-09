/* What the test folder note says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. */
import type { ToolShared } from '../../../../src/tools/kind';
import { kind, at } from './disk/tools-kind';
import { starter } from './disk/tools-starter';
import { folder } from './disk/tools-disk';

export const tool = { kind, at, starter, folder } satisfies ToolShared;
