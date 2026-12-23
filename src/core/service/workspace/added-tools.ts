/* The tools without a kind whose ways are added to an item (ToolClient.adds, Item.tools) and that have a service of
   their own, as the Sonar analysis of a .NET solution: their calls are answered for the items they were added to, for a
   page (tool-calls.ts) and for the agent a person set (agent/tools.ts) alike. A tool that a level switched off on
   Settings > Tools answers none. */
import { userTools } from '../../loader/set';
import type { ToolCalls } from '../../platform/service/tool-service';
import type { Account } from './accounts';
import { toolLevelsFor } from './stores/layers';
import type { Opened } from './stores/opened';
import type { Workspace } from './stores/shared';
import { hostsNamedIn } from './tool-functions';
import type { CalledTool } from './tool-host';

/** A tool without a kind with calls of its own, as an account in a project has it. */
export interface AddedTool extends CalledTool {
  /* its type, as an item it was added to names it */
  readonly type: string;
  readonly label: string;
  readonly calls: ToolCalls;
  /* the hosts its own settings name, where it declares configuredHosts */
  readonly configured: readonly string[];
}

/** The added tools with calls of their own that are switched on for an account in a project. */
export async function addedToolsOn(workspace: Workspace, account: Account, project: Opened): Promise<AddedTool[]> {
  const all = await Promise.all(
    (userTools().addedCalls ?? []).map(async (one): Promise<AddedTool | undefined> => {
      const levels = await toolLevelsFor(workspace, account, project, one.named.name);
      return levels.on
        ? {
            type: `adp/${one.tool}`,
            called: one.tool,
            name: one.named.name,
            label: one.named.label,
            calls: one.calls,
            configured: one.io?.configuredHosts ? hostsNamedIn(levels.own) : [],
          }
        : undefined;
    }),
  );
  return all.filter(one => !!one);
}

/** Why an added tool answers no call for an item, in words. */
export const addedToolSaid = (type: string, item: string): string =>
  `${type.replace(/^adp\//, '')} is not added to "${item}", or is switched off: Add Tool in its context menu adds it.`;
