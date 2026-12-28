/* What the tests of the network clients hand a call in the place of the program: a document, what is kept, and ide-io's
   real ways to the network, which reach the servers the tests start on this computer. */
import type { ToolCall, ToolCalls } from '../../../../../core/platform/service/tool-call';
import type { ToolDeclaring, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { callsOf } from '../../../../ide/ide-io/0.0.1/service/calls-of';
import type { NetDocument } from '../document';
import type { Answer } from '../format/answer';

/** The host a call is handed in a test. */
export function clientHost(document: () => NetDocument): ToolServiceHost & { readonly pushed: string[] } {
  const kept = new Map<string, string>();
  const pushed: string[] = [];
  return {
    item: 'item',
    project: 'project',
    account: 'someone',
    secret: () => Promise.resolve(undefined),
    setting: () => Promise.resolve(undefined),
    settingOf: () => Promise.resolve(undefined),
    kept: name => Promise.resolve(kept.get(name) ?? null),
    keep: (name, text) => {
      kept.set(name, text);
      return Promise.resolve();
    },
    forget: name => {
      kept.delete(name);
      return Promise.resolve();
    },
    push: topic => {
      pushed.push(topic);
    },
    pushed,
    offered: { ownComputer: true, online: false, processes: true, network: true },
    io: (tool: ToolDeclaring) => callsOf(tool) as ReturnType<ToolServiceHost['io']>,
    document: () => Promise.resolve(JSON.stringify(document())),
  };
}
/** Makes a call by its name. */
export const made = async <R = Answer>(
  calls: ToolCalls,
  name: string,
  args: Record<string, unknown>,
  host: ToolServiceHost,
): Promise<R> => (await (calls[name] as ToolCall).run(args, host)) as R;
/** A document of one request, called r. */
export const one = (request: Record<string, unknown>, more: Partial<NetDocument> = {}): NetDocument => ({
  client: 1,
  ...more,
  requests: [{ id: 'r', name: 'A request', ...request }],
});
