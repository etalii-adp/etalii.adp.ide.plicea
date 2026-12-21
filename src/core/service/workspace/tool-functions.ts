/* The functions the tools without a kind offer the agent on no document (src/core/platform/service/functions.ts), as
   the agent a person set is offered them (agent/tools.ts): named after the tool, held to their parameters there, and
   handed what the tool may reach for the person the agent works for. A tool a level switched off on Settings > Tools
   offers none. Nothing here tells the agent a secret: a function is answered with what it says. */
import { userTools } from '../../loader/set';
import type { ToolFunctionHost } from '../../platform/service/functions';
import type { Account } from './accounts';
import type { AgentTool } from './agent/function';
import type { AgentFunctionMeta } from '../../platform/service/agent';
import { accountSecretsFile, hostSecretsFile, secretsIn } from './stores/secrets';
import { toolLevelsFor, toolSettingsFor } from './stores/layers';
import type { Opened } from './stores/opened';
import type { Workspace } from './stores/shared';
import { toolIo, toolOffer } from './tool-io';

/** The hosts of the https addresses a tool's own settings name, wherever in their values they stand: the endpoints a
    person listed, as a list kept as one text. */
export function hostsNamedIn(values: readonly string[]): string[] {
  const hosts = new Set<string>();
  for (const value of values) {
    let text = value;
    try {
      const parsed: unknown = JSON.parse(value);
      if (typeof parsed === 'string') {
        text = parsed;
      }
    } catch {
      /* read as it is */
    }
    for (const found of text.matchAll(/https:\/\/[^\s"'<>\\]+/g)) {
      try {
        hosts.add(new URL(found[0]).hostname);
      } catch {
        /* no address */
      }
    }
  }
  return [...hosts];
}

/** The functions of the tools without a kind, as the agent of an account in a project is offered them, each with what
    it tells the agent beside its description, which agent/tools.ts says in it (toldOf). */
export async function namedFunctionTools(
  workspace: Workspace,
  account: Account,
  project: Opened,
): Promise<Array<AgentTool & { readonly meta: AgentFunctionMeta }>> {
  const all = userTools().functions ?? [];
  const tools: Array<AgentTool & { readonly meta: AgentFunctionMeta }> = [];
  for (const one of all) {
    const levels = await toolLevelsFor(workspace, account, project, one.named.name);
    if (!levels.on) {
      continue;
    }
    const name = one.named.name;
    const host: ToolFunctionHost = {
      async setting(key) {
        const text = (await toolSettingsFor(workspace, account, project, name))[key];
        if (text === undefined) {
          return undefined;
        }
        try {
          const value: unknown = JSON.parse(text);
          return typeof value === 'string' || typeof value === 'boolean' ? value : String(value);
        } catch {
          return undefined;
        }
      },
      async secret(key) {
        const secret = `toolSecrets.${name}.${key}`;
        return (
          (await secretsIn(accountSecretsFile(workspace.folders.settings, account)))[secret] ??
          (await secretsIn(hostSecretsFile(workspace.folders.settings)))[secret]
        );
      },
      offered: toolOffer(),
      ask: (address, init) =>
        toolIo(
          { named: one.named, ...(one.io ? { io: one.io } : {}) },
          one.io?.configuredHosts ? hostsNamedIn(levels.own) : [],
        ).ask(address, init),
    };
    for (const fn of one.functions) {
      tools.push({
        name: `${name}_${fn.name}`,
        title: fn.meta.title,
        effect: fn.meta.effect,
        family: name,
        /* it reaches beyond the project where its tool asks the network */
        ...(one.io?.hosts?.length || one.io?.configuredHosts ? { openWorld: true as const } : {}),
        description: fn.description,
        meta: fn.meta,
        parameters: fn.parameters,
        run: async args => {
          const done = await fn.run(args, host);
          return { said: done.said, ...(done.step ? { step: done.step } : {}) };
        },
      });
    }
  }
  return tools;
}
