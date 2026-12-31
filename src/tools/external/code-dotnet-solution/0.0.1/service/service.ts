/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { dotnetCalls } from '../../../../libraries/library-dotnet/0.0.1/public';
import { tool as declared } from '../tool';
import { form as collaborate } from './collaborate/collaborate';
import { checks } from './checks/checks';
import { agent } from './agent/agent';

/* building and testing the solution, and running and debugging a project of it with the dotnet CLI, as its page and the
   agent ask; the debugger is the one the settings of the .NET project name */
const calls = dotnetCalls(declared, { solution: true, debuggerOf: 'code-dotnet-project' });

export const tool = { collaborate, checks, agent, calls } satisfies ToolService;
