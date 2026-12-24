/* What the test folder note says of itself to the service (src/core/platform/service/statement.ts, ToolService). */
import type { ToolService } from '../../../../../../src/core/platform/service/statement';
import { folderChecks } from './checks/folder';

export const tool = { folderChecks } satisfies ToolService;
