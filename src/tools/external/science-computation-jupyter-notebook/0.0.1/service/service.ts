/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { form as collaborate } from './collaborate/collaborate';
import { checks } from './checks/checks';
import { agent } from './agent/agent';
import { items } from './items/items';
import { calls as fileCalls } from './calls/calls';
import { kernelCalls } from './calls/kernel-calls';
import { run_cells } from './calls/agent-runs';
import { endAll } from './calls/kernels';
import { stopLocals } from './calls/servers';

/* the calls of its page: the files of the notebook's folder, and the kernels beyond the page */
const calls = { ...fileCalls, ...kernelCalls, run_cells };

export const tool = {
  collaborate,
  checks,
  agent,
  items,
  calls,
  dispose: () => {
    endAll();
    stopLocals();
  },
} satisfies ToolService;
