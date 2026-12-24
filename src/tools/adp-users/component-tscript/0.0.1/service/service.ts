/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { form as collaborate } from './collaborate/collaborate';
import { calls } from './calls/calls';
import { folderChecks } from './checks/folder';

export const tool = { collaborate, folderChecks, calls } satisfies ToolService;
