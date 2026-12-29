/* The calls of a tool's service that the agent a person set may make too (ToolCall.agent), as functions on an item of the
   tool's kind (Peter, 2026-12-21: the agent builds, runs, tests and debugs as a person does): named after the tool's
   agent form where it has one, else its kind, as dotnet_project_debug_start, and given the item beside what the call
   takes. Each is held to its parameters before it runs (tools.ts, wrongArgs), and is handed what its tool may reach for
   the person the agent works for, as a call of its page is (tool-host.ts). */
import type { KindName } from '../../../platform/shapes';
import { agentFormOf } from '../../../loader/service/agents';
import { userTools } from '../../../loader/set';
import { functionsOf, toolOf } from '../../../platform/kind';
import type { ToolCalls } from '../../../platform/service/tool-call';
import type { ToolServiceHost } from '../../../platform/service/tool-service';
import { Refused } from '../../../storage/backend';
import { toolsAdded, type Node } from '../nodes';
import type { Opened } from '../stores/opened';
import type { CalledTool } from '../tools/tool-host';
import type { AgentTool } from './function';
import { documentFunctionFaults } from './schemas';
import { asText } from '../../../platform/texts/as-text';

/* what the agent is told of the item a function works on */
const ITEM = {
  type: 'string',
  description: 'The id of the item, as list_items gives it.',
} as const;

/* the disk of a project, as far as the functions read it */
type Disk = Pick<Opened['disk'], 'node' | 'levelsRead' | 'kind' | 'at' | 'root'>;

/* the element a path of the project is, or is in, as far as the project was read: the root where it is in none */
function elementAt(disk: Disk, path: string): Node {
  for (let at = path; at; at = at.includes('/') ? at.slice(0, at.lastIndexOf('/')) : '') {
    const node = disk.at(at);
    if (node) {
      return node;
    }
  }
  return disk.root;
}

/* what the kinds of these types are called */
const kindsOf = (types: readonly string[] | undefined): string | undefined =>
  types?.map(type => userTools().kinds.find(one => `adp/${one.name}` === type)?.label ?? type).join(' or ');

/** The functions the calls of the tools' services make, on the items of a project's disk; hostOf hands a call what its
    tool may reach for an item, and shown are the types of the items in focus or at hand, whose tools' functions are always shown. */
export function callTools(
  disk: Disk,
  hostOf: (node: Node, kind: CalledTool) => Promise<ToolServiceHost>,
  shown: readonly string[] = [],
  /* the agent's words for a function's description, as tools.ts says what calling it does (toldOf) */
  told: (description: string, meta: NonNullable<ToolCalls[string]['agent']>['meta']) => string = description =>
    description,
): AgentTool[] {
  const typeOf = (node: Node): string => toolOf(disk.kind(node)?.type ?? '');
  return Object.entries<ToolCalls>(userTools().calls ?? {}).flatMap(([type, calls]) => {
    const kind = userTools().kinds.find(one => `adp/${one.name}` === type);
    /* a tool without a kind answers for the items it was added to (Item.tools), and is named after what it is called */
    const added = kind ? undefined : userTools().added?.[type];
    if (!kind && !added) {
      return [];
    }
    const tool = { name: type.replace(/^adp\//, '') as KindName };
    const named =
      agentFormOf(type)?.name ?? (added ? functionsOf(added) : type.replace(/^adp\//, '').replaceAll('-', '_'));
    const label = kind?.label ?? added?.label ?? type;
    /* one that serves files by their endings (ToolNamed.serves) answers for the project, with no item named: for the
       element the file or folder it is asked about is, or is in */
    const serves = !!added?.serves?.length;
    const answers = (node: Node): boolean =>
      serves ||
      (added ? toolsAdded(node).includes(type) || !!added.answers?.includes(typeOf(node)) : typeOf(node) === type);
    return Object.entries(calls).flatMap(([callName, one]): AgentTool[] => {
      const agent = one.agent;
      if (!agent || !/^[A-Za-z0-9_]+$/.test(callName) || documentFunctionFaults(one.arguments).length) {
        return [];
      }
      const family = agent.family ?? named;
      return [
        {
          name: `${family}_${callName}`,
          description: told(agent.description, agent.meta),
          title: agent.meta.title,
          effect: agent.meta.effect,
          family,
          ...(agent.openWorld ? { openWorld: true as const } : {}),
          deferrable: !shown.includes(type),
          parameters: serves
            ? one.arguments
            : {
                type: 'object',
                properties: { item: ITEM, ...one.arguments.properties },
                required: ['item', ...(one.arguments.required ?? [])],
              },
          run: async args => {
            const itemId = asText(args.item);
            const asked = [args.file, args.path].find(path => typeof path === 'string');
            const node = serves
              ? (await disk.levelsRead(), elementAt(disk, typeof asked === 'string' ? asked : ''))
              : (disk.node(itemId) ?? (await disk.levelsRead(), disk.node(itemId)));
            if (!node) {
              throw new Refused('gone', `No item has the id "${itemId}". list_items gives the ids.`);
            }
            if (!answers(node)) {
              throw new Refused(
                'invalid',
                added && !added.answers
                  ? `${label} is not added to "${node.found.name}": ${family}_${callName} works on an item it is added to.`
                  : `"${node.found.name}" is no ${kindsOf(added?.answers) ?? label}: ${family}_${callName} works on one.`,
              );
            }
            const { item: _, ...rest } = args;
            const host = await hostOf(node, tool);
            const answer: unknown = await one.run(rest, host);
            return {
              said: agent.saidWith ? await agent.saidWith(answer, rest, host) : agent.said(answer, rest),
              step: `${agent.meta.title}: ${typeof asked === 'string' && serves ? asked : node.found.name}`,
            };
          },
        },
      ];
    });
  });
}
