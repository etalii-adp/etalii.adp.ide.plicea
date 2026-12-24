/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { debuggerFound, dotnetCalls } from '../../../../libraries/library-dotnet/0.0.1/public';
import { tool as declared } from '../tool';
import { form as collaborate } from './collaborate/collaborate';
import { checks } from './checks/checks';
import { agent } from './agent/agent';

/* building, testing and running the project with the dotnet CLI, as its page asks */
const calls = dotnetCalls(declared, { solution: false });

/* what the Debugger setting comes to on this computer, and the download of netcoredbg where it comes to nothing */
const found = { debugger: debuggerFound(declared) };

export const tool = { collaborate, checks, agent, calls, found } satisfies ToolService;
