/* The calls of a tool's service that the agent a person set may make too (ToolCall.agent), as functions on an item of the
   tool's kind (Peter, 2026-12-21: the agent builds, runs, tests and debugs as a person does): named after the tool's
   agent form where it has one, else its kind, as dotnet_project_debug_start, and given the item beside what the call
   takes. A tool without a kind that was added to items (../added-tools.ts) offers its own the same way, named after the
   tool, on the items it was added to. Each is held to its parameters before it runs (tools.ts, wrongArgs), and is handed what its tool may reach for
   the person the agent works for, as a call of its page is (tool-host.ts). */
import { agentFormOf } from '../../../loader/service/agents';
import { userTools } from '../../../loader/set';
import { toolOf } from '../../../platform/kind';
import type { ToolCalls, ToolServiceHost } from '../../../platform/service/tool-service';
import { Refused } from '../../../storage/backend';
import { addedToolSaid, type AddedTool } from '../added-tools';
import type { Node } from '../nodes';
import type { Opened } from '../stores/opened';
import type { CalledTool } from '../tool-host';
import type { AgentTool } from './function';
import { documentFunctionFaults } from './schemas';

/* what the agent is told of the item a function works on */
const ITEM = {
  type: 'string',
  description: 'The id of the item, as list_items gives it.',
} as const;

/* the disk of a project, as far as the functions read it */
type Disk = Pick<Opened['disk'], 'node' | 'levelsRead' | 'kind' | 'toolsOf'>;

/* a tool whose service has calls: of a kind, or added to items */
interface Calling {
  readonly type: string;
  readonly family: string;
  readonly tool: CalledTool;
  readonly calls: ToolCalls;
  /* the hosts its settings name */
  readonly configured?: readonly string[];
  /* why it does not work on an item, in words; undefined where it does */
  readonly refuses: (node: Node, call: string) => string | undefined;
}

/** The functions the calls of the tools' services make, on the items of a project's disk; hostOf hands a call what its
    tool may reach for an item, and focused is the type of the item in focus, whose tool's functions are always shown. */
export function callTools(
  disk: Disk,
  hostOf: (node: Node, tool: CalledTool, configured?: readonly string[]) => Promise<ToolServiceHost>,
  focused?: string,
  /* the agent's words for a function's description, as tools.ts says what calling it does (toldOf) */
  told: (description: string, meta: NonNullable<ToolCalls[string]['agent']>['meta']) => string = description =>
    description,
  /* the tools without a kind that answer for the items they were added to */
  added: readonly AddedTool[] = [],
): AgentTool[] {
  const typeOf = (node: Node): string => toolOf(disk.kind(node)?.type ?? '');
  const ofKinds = (Object.entries(userTools().calls ?? {}) as Array<[string, ToolCalls]>).flatMap(
    ([type, calls]): Calling[] => {
      const kind = userTools().kinds.find(one => `adp/${one.called}` === type);
      if (!kind) {
        return [];
      }
      const family = agentFormOf(type)?.name ?? kind.name;
      return [
        {
          type,
          family,
          tool: kind,
          calls,
          refuses: (node, call) =>
            typeOf(node) === type
              ? undefined
              : `"${node.found.name}" is no ${kind.label ?? kind.name}: ${family}_${call} works on one.`,
        },
      ];
    },
  );
  const ofAdded = added.map((one): Calling => ({
    type: one.type,
    family: one.name,
    tool: one,
    calls: one.calls,
    configured: one.configured,
    refuses: node => (disk.toolsOf(node).includes(one.type) ? undefined : addedToolSaid(one.type, node.found.name)),
  }));
  return [...ofKinds, ...ofAdded].flatMap(({ type, family, tool, calls, configured, refuses }) =>
    Object.entries(calls).flatMap(([callName, one]): AgentTool[] => {
      const agent = one.agent;
      if (!agent || !/^[A-Za-z0-9_]+$/.test(callName) || documentFunctionFaults(one.arguments).length) {
        return [];
      }
      return [
        {
          name: `${family}_${callName}`,
          description: told(agent.description, agent.meta),
          title: agent.meta.title,
          effect: agent.meta.effect,
          family,
          deferrable: focused !== type,
          parameters: {
            type: 'object',
            properties: { item: ITEM, ...one.arguments.properties },
            required: ['item', ...(one.arguments.required ?? [])],
          },
          run: async args => {
            const itemId = String(args.item ?? '');
            const node = disk.node(itemId) ?? (await disk.levelsRead(), disk.node(itemId));
            if (!node) {
              throw new Refused('gone', `No item has the id "${itemId}". list_items gives the ids.`);
            }
            const refused = refuses(node, callName);
            if (refused) {
              throw new Refused('invalid', refused);
            }
            const { item: _, ...rest } = args;
            const answer: unknown = await one.run(rest, await hostOf(node, tool, configured));
            return { said: agent.said(answer, rest), step: `${agent.meta.title}: ${node.found.name}` };
          },
        },
      ];
    }),
  );
}
