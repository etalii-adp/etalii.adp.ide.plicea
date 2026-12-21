/* The calls a tool's page makes of its own service, and what its service tells the pages (etalii.adp spec 119, part A,
   contracts/tool-calls.md). A call is made for an item: the tool of the item's kind answers it, if it declares a call of
   that name, with arguments that are what the call says it takes (held as an agent function's are, wrongArgs). The tool
   is handed what it may reach for the person who asks (ToolServiceHost): its own secrets, its own settings as the levels
   say them for that person, data of its own kept in the program's data folder for that person, and the pages that show
   an item of its kind in the project, to tell of a change. Nothing here answers a secret: a tool's answer goes to a
   page, and a tool that put a key in one would put it there itself. */
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Refused } from '../../storage/backend';
import { ToolChangesSchema, Tools } from '../../storage/gen/adp/storage/v1/tools_pb';
import { userTools } from '../../loader/set';
import { keptNameRefused, type ToolServiceHost } from '../../platform/service/tool-service';
import type { Call } from '../common/core';
import { wrongArgs } from './agent/tools';
import { accountSecretsFile, hostSecretsFile, secretsIn } from './stores/secrets';
import { toolSettingsFor } from './stores/layers';
import { accountOf, type Workspace } from './stores/shared';
import { readKept, writeKept } from './system';
import { toolIo, toolOffer } from './tool-io';
import { documentOf } from './stores/content';

export { offerToolCalls } from './tool-io';

/* who tells the pages of a change a tool's service saw */
const TOOLS: Call = { id: '', user: 'Tools' };

export function serveToolCalls(workspace: Workspace): void {
  const { server } = workspace;
  /* how many changes each project's pages were told, as a store's revision */
  const told = new Map<string, number>();

  server.on(
    Tools.method.call,
    async (request, call) => {
      const account = accountOf(workspace, call);
      const project = await workspace.opened.of(call, request.projectId);
      const node = project.disk.node(request.itemId);
      if (!node) {
        throw new Refused('not-found', 'That item is no longer in the project.');
      }
      const name = project.disk.kind(node)?.name;
      const kind = name ? userTools().kinds.find(one => one.name === name) : undefined;
      if (!kind) {
        throw new Refused('invalid', 'That item is of no kind a tool answers calls for.');
      }
      const type = `adp/${kind.called}`;
      const one = userTools().calls?.[type]?.[request.name];
      if (!one) {
        throw new Refused('invalid', `The ${kind.label ?? kind.name} answers no call named ${request.name}.`);
      }
      let args: unknown;
      try {
        args = request.arguments ? JSON.parse(request.arguments) : {};
      } catch {
        throw new Refused('invalid', `The arguments of ${request.name} are no JSON.`);
      }
      if (!args || typeof args !== 'object' || Array.isArray(args)) {
        throw new Refused('invalid', `The arguments of ${request.name} are no object.`);
      }
      const wrong = wrongArgs(one.arguments, args as Record<string, unknown>);
      if (wrong) {
        throw new Refused('invalid', `${one.title}: ${wrong}.`);
      }

      const own = (prefix: string, key: string): string => `${prefix}.${kind.name}.${key}`;
      const keptFile = (keptName: string): string => {
        const refused = keptNameRefused(keptName);
        if (refused) {
          throw new Refused('invalid', refused);
        }
        return join(workspace.folders.data, 'tools', kind.called, account.id, ...keptName.split('/'));
      };
      /* where the project and the item's file are, where the program runs on the folders of a computer */
      const where = toolOffer().online
        ? undefined
        : await Promise.all([
            project.disk.absolute(''),
            project.disk.absolute(documentOf(project.disk, node) ?? node.path),
          ]).then(
            ([root, file]) => ({ root, file }),
            () => undefined,
          );
      const host: ToolServiceHost = {
        ...(where ? { where } : {}),
        item: node.id,
        project: project.disk.id,
        account: account.id,
        async secret(key) {
          const name = own('toolSecrets', key);
          return (
            (await secretsIn(accountSecretsFile(workspace.folders.settings, account)))[name] ??
            (await secretsIn(hostSecretsFile(workspace.folders.settings)))[name]
          );
        },
        async setting(key) {
          const text = (await toolSettingsFor(workspace, account, project, kind.name))[key];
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
        kept: keptName => readKept(keptFile(keptName)),
        keep: (keptName, text) => writeKept(keptFile(keptName), text),
        forget: async keptName => rm(keptFile(keptName), { force: true, recursive: true }),
        push(topic, body) {
          const revision = (told.get(project.disk.id) ?? 0) + 1;
          told.set(project.disk.id, revision);
          server.emit('Tools', project.disk.id, revision, TOOLS, ToolChangesSchema, {
            events: [{ kind: type, topic, body: JSON.stringify(body ?? null) }],
          });
        },
        offered: toolOffer(),
        io: tool => toolIo(tool),
      };
      const answer = await one.run(args as Record<string, unknown>, host);
      return { answer: JSON.stringify(answer ?? null) };
    },
    true,
  );
}
