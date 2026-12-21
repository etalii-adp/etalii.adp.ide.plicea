/* What the tools of the user portal offer the agent a person set (src/core/platform/service/agent.ts), by the type of their
   kind. Read when they are asked for, never while a module loads. */
import { userTools } from '../set';
import type { AgentForm } from '../../platform/service/agent';
import { toolOf } from '../../platform/kind';

/* what a kind offers the agent, by its type with or without a version; none for a kind that offers nothing */
export function agentFormOf(type: string | undefined): AgentForm<unknown> | undefined {
  const all = userTools().agents ?? {};
  const bare = toolOf(type ?? '');
  return Object.hasOwn(all, bare) ? all[bare] : undefined;
}

/* every kind that offers the agent something, by its type */
export const agentForms = (): ReadonlyArray<readonly [string, AgentForm<unknown>]> =>
  Object.entries(userTools().agents ?? {});
