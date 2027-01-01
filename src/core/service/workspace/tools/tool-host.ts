/* What a tool's service is handed for an item of its kind (etalii.adp spec 119, part A, contracts/tool-calls.md), whoever
   makes the call: a page (tool-calls.ts) or the agent a person set (agent/tools.ts). */
import { join } from 'node:path';
import { Refused } from '../../../storage/backend';
import { allTools, userTools } from '../../../loader/set';
import { ToolChangesSchema } from '../../../storage/gen/adp/storage/v1/tools_pb';
import { stated } from '../../../platform/fields';
import { hasOwnName, type ToolKind } from '../../../platform/kind';
import { keptNameRefused } from '../../../platform/service/tool-call';
import type { ToolLoading, ToolServiceHost, ToolTrust } from '../../../platform/service/tool-service';
import type { Call } from '../../calls/core';
import type { Account } from '../accounts';
import { readThrough, type Node } from '../nodes';
import { accountSecretsFile, hostSecretsFile, secretsIn } from '../stores/secrets';
import { toolLevelsFor, toolSettingsFor } from '../stores/layers/serve-layers';
import { documentForAgent } from '../stores/content/change-for-agent';
import { documentOf } from '../stores/content';
import { saving } from '../stores/content/saving';
import { carryOut, inTurn } from '../stores/history';
import type { Opened } from '../stores/opened';
import type { Workspace } from '../stores/shared';
import { keptOf } from '../project/looked';
import { repositoryOf } from './tool-repository';
import { bytesAt } from '../hierarchy/sheets';
import { readKept, writeKept } from '../system';
import { versionOf } from '../files/text';
import { workersFor } from './tool-workers';
import { exists, parentOf, type Step } from '../files/write';
import type { BuiltTools } from '../stores/faces';
import { toolTrust } from '../trust';
import { hostsNamedIn, toolIo, toolOffer } from './tool-io';
import { mkdir, readdir, rm } from '../../../files';
import { ignored } from '../../../log';

/* who tells the pages of a change a tool's service saw */
const TOOLS: Call = { id: '', user: 'Tools' };
/* how many changes each project's pages were told, as a store's revision, whoever made the call */
const TOLD = new Map<string, number>();

/** Tells the pages of a project something under a kind and a topic, as a tool's service tells them (ToolServiceHost.push). */
export function tellPages(workspace: Workspace, projectId: string, kind: string, topic: string, body: unknown): void {
  const revision = (TOLD.get(projectId) ?? 0) + 1;
  TOLD.set(projectId, revision);
  workspace.server.emit('Tools', projectId, revision, TOOLS, ToolChangesSchema, {
    events: [{ kind, topic, body: JSON.stringify(body ?? null) }],
  });
}

/** A setting of a tool's settings, each a JSON text by its key; undefined where none is there or it is no JSON. */
export function settingIn(settings: Readonly<Record<string, string>>, key: string): string | boolean | undefined {
  const text = settings[key];
  if (text === undefined) {
    return undefined;
  }
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'string' || typeof value === 'boolean' ? value : String(value);
  } catch {
    return undefined;
  }
}

/** The folder of the program's data that holds the programs a tool fetched or made, by the name its settings are kept
    under. */
export const programsOf = (workspace: Workspace, name: string): string =>
  join(workspace.folders.data, 'tools', name.replace(/[^\w.-]/g, '_'), 'programs');

/** The tool a call is of: its folder, and the name its settings are kept under, which is its kind's, or its own where
    it has none (ToolNamed). */
export type CalledTool = Pick<ToolKind, 'name'>;

/* the most a file may hold to be read as a text for a tool */
const MOST_TEXT = 2_000_000;

/* writes, makes and takes away files of a project as one command, with the folders that are not there yet */
const writeAll = (
  workspace: Workspace,
  project: Opened,
  call: Call,
  label: string,
  texts: Readonly<Record<string, string | null>>,
): Promise<void> =>
  inTurn(project, async () => {
    const steps: Step[] = [];
    const folders = new Set<string>();
    for (const [address, written] of Object.entries(texts)) {
      const bytes = await bytesAt(project.disk, address);
      if (written === null) {
        if (bytes) {
          /* held to what a change of it is held to: a file a link brings, or that is read-only, stays */
          await saving(project, address, versionOf(bytes), '', true);
          steps.push({ do: 'remove', path: address });
        }
        continue;
      }
      const { step } = await saving(project, address, bytes ? versionOf(bytes) : '', written, true, !bytes);
      if (step) {
        steps.push(step);
        for (let folder = parentOf(address); folder && !folders.has(folder); folder = parentOf(folder)) {
          if (await exists(await project.disk.absolute(folder))) {
            break;
          }
          folders.add(folder);
        }
      }
    }
    if (steps.length) {
      const made = [...folders].sort((one, other) => one.length - other.length);
      await carryOut(workspace, project, call, label, [
        ...made.map((path): Step => ({ do: 'folder', path })),
        ...steps,
      ]);
    }
  });

/* the loading of built tools as a tool's service is handed it: nothing is loaded for a person who does not trust the
   project it was built in, since it is code that runs with that person's rights */
const loadingFor = (built: BuiltTools, projectId: string, trust: ToolTrust | undefined): ToolLoading => ({
  load: async files => {
    if ((await trust?.answered()) !== true) {
      throw new Refused('invalid', 'You have not said yet that this project may run its own code on this computer.');
    }
    return built.load(projectId, files);
  },
  unload: tool => built.unload(tool),
  loaded: () => built.loaded(projectId),
});

/** What a tool's service is handed for an item of its kind, or one it was added to, for the account that asks in a project: its own secrets
    and settings as the levels say them, its kept data, the pages to tell of a change, and ide-io's faces. The pages'
    calls are handed it (serveToolCalls), and so are the calls the agent makes (agent/tools.ts). */
export async function toolServiceHost(
  workspace: Workspace,
  account: Account,
  project: Opened,
  node: Node,
  kind: CalledTool,
  /* true only where a page of the person makes the call: the agent's calls answer no question a person is asked */
  byPerson = false,
  /* the call it is handed for, where it is one: what a tool writes is a command of the person who made it */
  call?: Call,
): Promise<ToolServiceHost> {
  const type = `adp/${kind.name}`;
  const keeps = userTools().added?.[type]?.keeps;
  const levels = await toolLevelsFor(workspace, account, project, kind.name);
  if (!levels.on) {
    throw new Refused('invalid', `${kind.name} is switched off on Settings > Tools.`);
  }
  const own = (prefix: string, key: string): string => `${prefix}.${kind.name}.${key}`;
  const keptFile = (keptName: string): string => {
    const refused = keptNameRefused(keptName);
    if (refused) {
      throw new Refused('invalid', refused);
    }
    return join(workspace.folders.data, 'tools', kind.name, account.id, ...keptName.split('/'));
  };
  const settingOf = async (name: string, key: string): Promise<string | boolean | undefined> =>
    settingIn(await toolSettingsFor(workspace, account, project, name), key);
  /* where the project and the item's file are, where the program runs on the folders of a computer: the folder a link
     leads to for what is under one that is read as it is checked out, where its programs run */
  const home = project.disk.homeOf(node);
  const document = documentOf(project.disk, node);
  /* a link that leads to a folder without a document of its own is that folder, and not the place the link has */
  const linked = document === undefined && home.at !== '' && home.at === node.path;
  const fixed = readThrough(node.linked?.followed ? node : node.via);
  const where = toolOffer().online
    ? undefined
    : await (linked ? Promise.resolve(home.root) : project.disk.absolute(document ?? node.path)).then(
        file => ({ ...home, file, ...(fixed ? { fixed: true } : {}) }),
        () => undefined,
      );
  const trust = where && toolTrust(workspace.folders.data, account.id, where.root, byPerson);
  return {
    ...stated({ where, trust }),
    item: node.id,
    address: node.path,
    ...(keeps ? { keeps: keptOf(node, keeps) } : {}),
    document: async () => (await documentForAgent(project, node.id)).text,
    repository: () => repositoryOf(project, node),
    project: project.disk.id,
    account: account.id,
    async secret(key) {
      const name = own('toolSecrets', key);
      return (
        (await secretsIn(accountSecretsFile(workspace.folders.settings, account)))[name] ??
        (await secretsIn(hostSecretsFile(workspace.folders.settings)))[name]
      );
    },
    setting: key => settingOf(kind.name, key),
    settingOf,
    kept: keptName => readKept(keptFile(keptName)),
    keep: (keptName, text) => writeKept(keptFile(keptName), text),
    forget: async keptName => rm(keptFile(keptName), { force: true, recursive: true }),
    push(topic, body) {
      tellPages(workspace, project.disk.id, type, topic, body);
    },
    checkAgain: () => {
      project.checks.checkAgain(node.id);
    },
    checked: waitMs => project.checks.checked(node.id, waitMs),
    found: (source, files) => {
      project.told.told(kind.name, source, files);
    },
    follows: (changed, closed) => project.told.follow(changed, closed),
    forgets: source => {
      project.told.forget(kind.name, source);
    },
    offered: toolOffer(),
    ...(toolOffer().online
      ? {}
      : {
          programs: async () => {
            const folder = programsOf(workspace, kind.name);
            await mkdir(folder, { recursive: true });
            return folder;
          },
        }),
    worker: workersFor(kind.name, project.disk.id),
    ownName: address => hasOwnName(address, userTools().kinds),
    settingsSchemas: () => allTools().flatMap(set => set.settingsSchemas ?? []),
    text: async address => {
      if (!address || address.startsWith('/') || address.split('/').includes('..')) {
        return undefined;
      }
      const bytes = await bytesAt(project.disk, address).catch(ignored('workspace/tool-host'));
      if (!bytes || bytes.length > MOST_TEXT || bytes.includes(0)) {
        return undefined;
      }
      return new TextDecoder().decode(bytes);
    },
    names: async folder => {
      if (folder.startsWith('/') || folder.split('/').includes('..')) {
        return [];
      }
      try {
        /* a folder a link leads to is read where the link leads, as its files are */
        await project.disk.absolute(folder ? `${folder}/-` : '-');
        return await readdir(await project.disk.holds(folder ? `${folder}/-` : '-'));
      } catch {
        return [];
      }
    },
    ...(call
      ? {
          rewrite: (label: string, texts: Readonly<Record<string, string>>) =>
            inTurn(project, async () => {
              const steps: Step[] = [];
              for (const [address, written] of Object.entries(texts)) {
                const bytes = await bytesAt(project.disk, address);
                if (!bytes) {
                  throw new Refused('gone', `${address} is no longer there. Nothing was written.`);
                }
                const { step } = await saving(project, address, versionOf(bytes), written, true);
                if (step) {
                  steps.push(step);
                }
              }
              if (steps.length) {
                await carryOut(workspace, project, call, label, steps);
              }
            }),
          create: (label: string, texts: Readonly<Record<string, string>>) =>
            inTurn(project, async () => {
              const steps: Step[] = [];
              for (const [address, written] of Object.entries(texts)) {
                if (await bytesAt(project.disk, address)) {
                  throw new Refused('taken', `${address} is there already. Nothing was written.`);
                }
                const { step } = await saving(project, address, '', written, true, true);
                steps.push(...(step ? [step] : []));
              }
              await carryOut(workspace, project, call, label, steps);
            }),
          write: (label: string, texts: Readonly<Record<string, string | null>>) =>
            writeAll(workspace, project, call, label, texts),
        }
      : {}),
    ...(where && toolOffer().ownComputer && workspace.tools
      ? { tools: loadingFor(workspace.tools.built, project.disk.id, trust) }
      : {}),
    /* with the hosts its own settings name, where it declares configuredHosts */
    io: tool => toolIo(tool, hostsNamedIn(levels.own)),
  };
}
