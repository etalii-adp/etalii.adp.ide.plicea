/* The levels of the settings of the Settings dialog in the program (layers.proto). Each is a YAML file of its keys:
   the host instance's in the settings folder, which its administrator writes at the administration portal
   (serveHostLayer) and a page of the user portal only reads; the workspace's
   in the data folder; and the project's in the project's root folder, beside its .adp, so that it is committed and
   shared as the project is. A person's own level is kept with the identity's settings. */
import { join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import { Refused } from '../../../storage/backend';
import type { Call } from '../../common/core';
import { Layer, Layers, LayersSnapshotSchema } from '../../../storage/gen/adp/storage/v1/layers_pb';
import { HOST_LOCKED, SECRETS_LOCKED } from '../../../storage/stores/layers';
import { levelledValueRefused, locationsIn, notSettableWhy, settableAt, type AgentLevel } from '../../../storage/rules';
import { readKept, writeKept } from '../system';
import type { Account } from '../accounts';
import { ownValues } from './identity';
import type { Opened } from './faces';
import {
  accountSecretsFile,
  agentSettingsFrom,
  hostSecretsFile,
  keepSecret,
  secretNamesIn,
  secretsIn,
  type AgentHeld,
} from './secrets';
import { accountOf, type Workspace } from './shared';
import { textOrder } from '../../../platform/order';
import { present } from '../../../platform/present';
import { toolDiscoveries, toolPlaces, toolsNotHere, toolTags } from '../../../loader/set';

/* the names of the files the levels are kept in */
export const HOST_SETTINGS = 'host-settings.yaml';
export const WORKSPACE_SETTINGS = 'workspace-settings.yaml';
export const PROJECT_SETTINGS = 'adp-settings.yaml';

/* A level as its file has it: each key with the JSON text of its value. A file that cannot be read sets nothing. */
export async function levelIn(file: string): Promise<Record<string, string>> {
  const text = await readKept(file);
  if (!text) {
    return {};
  }
  let kept: unknown;
  try {
    kept = parse(text);
  } catch {
    return {};
  }
  if (!kept || typeof kept !== 'object' || Array.isArray(kept)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(kept as Record<string, unknown>).flatMap(([key, value]) =>
      value === undefined || value === null ? [] : [[key, JSON.stringify(value)]],
    ),
  );
}
/* The settings of the tools of a project (toolSettings.<kind>.<key>) as its project's, its workspace's and its host
   instance's levels say them, the most specific holding, each a JSON text by its key: what the checks of the tools are
   given (src/core/platform/service/statement.ts). A person's own level is not among them, so that everyone in a project is
   told the same of its files. */
export async function toolSettingsIn(workspace: Workspace, projectFolder: string): Promise<Record<string, string>> {
  const [host, kept, project] = await Promise.all([
    levelIn(join(workspace.folders.settings, HOST_SETTINGS)),
    levelIn(join(workspace.folders.data, WORKSPACE_SETTINGS)),
    levelIn(join(projectFolder, PROJECT_SETTINGS)),
  ]);
  return Object.fromEntries(
    Object.entries({ ...host, ...kept, ...project }).filter(([key]) => key.startsWith(TOOL_SETTINGS_KEY)),
  );
}
const TOOL_SETTINGS_KEY = 'toolSettings.';
/* a project takes the settings of its tools as its levels say them now, and its files of a kind whose settings are
   other ones are checked again */
async function followToolSettings(workspace: Workspace, project: Opened): Promise<void> {
  if (project.disk.useToolSettings(await toolSettingsIn(workspace, project.disk.folder))) {
    await workspace.opened.changed(project.disk.id, []);
  }
}
/* writes a level as its file, one key a line where it can, in the order of the keys */
async function writeLevel(file: string, level: Record<string, string>): Promise<void> {
  const kept = Object.fromEntries(
    Object.keys(level)
      .sort(textOrder)
      .map(key => [key, JSON.parse(level[key]) as unknown]),
  );
  await writeKept(
    file,
    `# The settings of Plicea at this level, by key (the Settings dialog writes them).\n${stringify(kept)}`,
  );
}

/* the last change of each level's file that was asked for, by its path */
const changing = new Map<string, Promise<void>>();
/* Changes a level's file: change is handed the level as it is and answers it as it is to be, or nothing to leave it. The
   changes of one file wait for each other, as those of the several settings the Settings dialog sets at one OK do: each
   reads the file as the one before it wrote it, so none is lost. */
function changeLevel(
  file: string,
  change: (level: Record<string, string>) => Record<string, string> | undefined,
): Promise<void> {
  const run = async (): Promise<void> => {
    const next = change(await levelIn(file));
    if (next) {
      await writeLevel(file, next);
    }
  };
  const mine = (changing.get(file) ?? Promise.resolve()).then(run, run);
  changing.set(file, mine);
  const done = (): void => {
    if (changing.get(file) === mine) {
      changing.delete(file);
    }
  };
  mine.then(done, done);
  return mine;
}
/* a level with a setting set, or taken away where its value is empty */
const withSetting = (level: Record<string, string>, key: string, value: string): Record<string, string> => {
  const { [key]: _was, ...others } = level;
  return value ? { ...others, [key]: value } : others;
};

/* Lists a folder first in a setting of places of a level's file (toolLocations.folders), where the level does not
   list it yet: the folder of the tools an installed Plicea keeps (tool-loading.ts, listOwn). */
export async function listFolderIn(file: string, key: string, folder: string): Promise<void> {
  await changeLevel(file, level => {
    const text = level[key] === undefined ? '' : (JSON.parse(level[key]) as unknown);
    const lines = typeof text === 'string' ? locationsIn(text) : [];
    return lines.some(line => resolve(line) === resolve(folder))
      ? undefined
      : { ...level, [key]: JSON.stringify([folder, ...lines].join('\n')) };
  });
}

/* A setting as it is asked to be set at a level: named by its key, and set as JSON text or taken away with nothing. A
   setting of the agent is set only at the levels it allows, a secret never as a setting, and only as its check allows
   (etalii.adp spec 114, FR-024, FR-025); taking one away is always allowed, so a hand-edited file can be cleaned. */
function checked(key: string, value: string, level: AgentLevel): void {
  if (!key) {
    throw new Refused('invalid', 'A setting is named by its key.');
  }
  if (!value) {
    return;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Refused('invalid', 'A setting is set as JSON text.');
  }
  if (!settableAt(key, level)) {
    throw new Refused('read-only', notSettableWhy(key, level));
  }
  const refused = levelledValueRefused(key, parsed);
  if (refused) {
    throw new Refused('invalid', refused);
  }
}
/* a secret as it is asked to be set at a level: a secret of the agent, at a level that may keep it */
function secretChecked(key: string, level: AgentLevel): void {
  if (!settableAt(key, level)) {
    throw new Refused('read-only', notSettableWhy(key, level));
  }
}

/* The levels at the administration portal (spec 101): the host instance alone, which its administrator sets for every
   person of the user portal, in the file the user portal reads it from. The workspace and the project are the people's
   of the user portal, and are neither shown nor written here. Every call there is the administrator's. */
export function serveHostLayer(server: Workspace['server'], file: string, settingsFolder: string): void {
  const LOCKED = 'Set by the people of the user portal, not here.';
  const secrets = hostSecretsFile(settingsFolder);
  let revision = 0;
  const snapshotOf = async () => ({
    revision,
    host: await levelIn(file),
    hostSecrets: await secretNamesIn(secrets),
    hostWhere: `${HOST_SETTINGS} in the settings folder of the program, read by the user portal`,
    hostLocked: '',
    workspaceLocked: LOCKED,
    projectLocked: LOCKED,
  });
  server.on(Layers.method.read, () => snapshotOf(), true);
  server.on(Layers.method.set, async (request, call) => {
    if (request.layer !== Layer.HOST) {
      throw new Refused('read-only', LOCKED);
    }
    checked(request.key, request.value, 'host');
    await changeLevel(file, level => withSetting(level, request.key, request.value));
    const snapshot = await snapshotOf();
    snapshot.revision = ++revision;
    server.emit('Layers', request.projectId, revision, call, LayersSnapshotSchema, snapshot);
    return {};
  });
  server.on(Layers.method.setSecret, async (request, call) => {
    if (request.layer !== Layer.HOST) {
      throw new Refused('read-only', LOCKED);
    }
    secretChecked(request.key, 'host');
    await keepSecret(secrets, request.key, request.value);
    const snapshot = await snapshotOf();
    snapshot.revision = ++revision;
    server.emit('Layers', request.projectId, revision, call, LayersSnapshotSchema, snapshot);
    return {};
  });
}

/* What holds of every setting of the agent for an account in a project of the program: the four levels as their files
   and the account's own settings keep them, and the secrets of the host instance and of the account (etalii.adp spec
   114, FR-021). The part of the program that reaches the agent reads it here, and nothing else does. */
export async function agentSettingsOf(
  workspace: Workspace,
  account: Account,
  project: Opened,
): Promise<Record<string, AgentHeld>> {
  const at = filesOf(workspace, project);
  return agentSettingsFrom(
    {
      host: await levelIn(at.host),
      user: await ownValues(workspace, account),
      workspace: await levelIn(at.workspace),
      project: await levelIn(at.project),
    },
    {
      host: await secretsIn(hostSecretsFile(workspace.folders.settings)),
      user: await secretsIn(accountSecretsFile(workspace.folders.settings, account)),
    },
  );
}
/* What holds of a tool's own settings for an account in a project (etalii.adp spec 119, contracts/tool-calls.md), each a
   JSON text by its key, the kind's prefix taken off: of toolSettings.<kind>.<key> the most specific of the host
   instance's, the person's own, the workspace's and the project's levels, and of toolOwn.<kind>.<key>, which only a
   person or the host instance sets, the person's before the host instance's. What a tool's call is given, for the person
   who asks; never a secret. */
export async function toolSettingsFor(
  workspace: Workspace,
  account: Account,
  project: Opened,
  kind: string,
): Promise<Record<string, string>> {
  const at = filesOf(workspace, project);
  const [host, user, kept, own] = await Promise.all([
    levelIn(at.host),
    ownValues(workspace, account),
    levelIn(at.workspace),
    levelIn(at.project),
  ]);
  const settings = `${TOOL_SETTINGS_KEY}${kind}.`;
  const owned = `toolOwn.${kind}.`;
  const held: Record<string, string> = {};
  for (const level of [host, user, kept, own]) {
    for (const [key, value] of Object.entries(level)) {
      if (key.startsWith(settings)) {
        held[key.slice(settings.length)] = value;
      }
    }
  }
  for (const level of [host, user]) {
    for (const [key, value] of Object.entries(level)) {
      if (key.startsWith(owned)) {
        held[key.slice(owned.length)] = value;
      }
    }
  }
  return held;
}
/* What a tool without a kind is told of its levels for an account in a project, beside its settings (toolSettingsFor):
   whether a level switched it off (tools.<name> on Settings > Tools, the most specific level that sets it), and what
   its settings that only a person or the host instance sets hold (toolOwn.<name>.<key>), whose https addresses ide-io
   lets it ask where it declares configuredHosts. */
export async function toolLevelsFor(
  workspace: Workspace,
  account: Account,
  project: Opened,
  name: string,
): Promise<{ readonly on: boolean; readonly own: readonly string[] }> {
  const at = filesOf(workspace, project);
  const [host, user, kept, own] = await Promise.all([
    levelIn(at.host),
    ownValues(workspace, account),
    levelIn(at.workspace),
    levelIn(at.project),
  ]);
  let on = true;
  for (const level of [host, user, kept, own]) {
    const text = level[`tools.${name}`];
    if (text !== undefined) {
      on = text !== 'false';
    }
  }
  const owned = `toolOwn.${name}.`;
  const values = [host, user].flatMap(level =>
    Object.entries(level)
      .filter(([key]) => key.startsWith(owned))
      .map(([, value]) => value),
  );
  return { on, own: values };
}
/* the files the levels of a project are kept in */
const filesOf = (workspace: Workspace, project: Opened) => ({
  host: join(workspace.folders.settings, HOST_SETTINGS),
  workspace: join(workspace.folders.data, WORKSPACE_SETTINGS),
  project: join(project.disk.folder, PROJECT_SETTINGS),
});

/* Has the workspace's server answer the calls of Layers: the settings of the host, the workspace, the project and
   the person, layer by layer. */
export function serveLayers(workspace: Workspace): void {
  const { server } = workspace;
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);
  const files = (project: Opened) => filesOf(workspace, project);
  let revision = 0;
  const snapshotOf = async (project: Opened, account: Account) => {
    const at = files(project);
    return {
      /* the online version runs in a browser, which keeps no secret (FR-016): it says so, and keeps none */
      ...(workspace.inBrowser
        ? { secretsLocked: SECRETS_LOCKED }
        : {
            hostSecrets: await secretNamesIn(hostSecretsFile(workspace.folders.settings)),
            userSecrets: await secretNamesIn(accountSecretsFile(workspace.folders.settings, account)),
          }),
      revision,
      host: await levelIn(at.host),
      workspace: await levelIn(at.workspace),
      project: await levelIn(at.project),
      hostWhere: `${HOST_SETTINGS} in the settings folder of the program`,
      hostLocked: HOST_LOCKED,
      workspaceWhere: `${WORKSPACE_SETTINGS} in the data folder of the program`,
      projectWhere: `${PROJECT_SETTINGS} in the root folder of the project, committed with it`,
      /* the versions there are of its tools, and which it runs (tool-loading.ts); none where the program loads none */
      toolVersions: (workspace.tools?.versionsOf(project.disk.id) ?? []).map(one => ({
        ...one,
        needs: one.needs.map(({ tool, range, optional }) => ({ tool, range, optional: !!optional })),
      })),
      /* the tools it runs none of, and which of them were taken out of the folder of Plicea's own tools, and which do
         not run where this service does */
      toolsOff: [...new Set([...(workspace.tools?.offOf(project.disk.id) ?? []), ...toolsNotHere()])].map(tool => ({
        tool,
        takenOut: !!workspace.tools?.takenOutOf(project.disk.id).includes(tool),
        notHere: toolsNotHere().includes(tool),
      })),
      /* where each tool can run, a version that was loaded as it says itself */
      toolPlaces: Object.entries({
        ...toolPlaces(),
        ...Object.fromEntries(
          (workspace.tools?.versionsOf(project.disk.id) ?? []).flatMap(one =>
            one.loaded && one.runsOn ? [[one.tool, one.runsOn]] : [],
          ),
        ),
      }).map(([tool, runsOn]) => ({ tool, runsOn: [...runsOn] })),
      /* the tag of each tool that has one, a version that was loaded as it says itself: it may have none any more */
      toolTags: Object.fromEntries(
        Object.entries({
          ...toolTags(),
          ...Object.fromEntries(
            (workspace.tools?.versionsOf(project.disk.id) ?? []).flatMap(one =>
              one.loaded && one.runsOn ? [[one.tool, one.tag ?? '']] : [],
            ),
          ),
        }).filter(([, tag]) => tag),
      ),
      /* what a person finds each tool by, a version that was loaded as it says itself */
      toolDiscoveries: Object.fromEntries(
        Object.entries({
          ...toolDiscoveries(),
          ...Object.fromEntries(
            (workspace.tools?.versionsOf(project.disk.id) ?? []).flatMap(one =>
              one.loaded && one.runsOn ? [[one.tool, one.discovery]] : [],
            ),
          ),
        }).flatMap(([tool, said]) => (said ? [[tool, { ...said, keywords: [...said.keywords] }]] : [])),
      ),
    };
  };
  /* Tells every connection of a project what holds now, each as its account reads it: after the versions of tools it
     runs changed, or a level changed what they are. */
  const tellAll = async (project: Opened, call: Call): Promise<void> => {
    const accounts = new Set<string>();
    server.connections(connection => {
      if (connection.account) {
        accounts.add(connection.account);
      }
    });
    const told = new Map<string, Awaited<ReturnType<typeof snapshotOf>>>();
    for (const id of accounts) {
      const account = workspace.accounts.byId(id);
      if (account) {
        told.set(id, { ...(await snapshotOf(project, account)), revision: ++revision });
      }
    }
    server.emit(
      'Layers',
      project.disk.id,
      revision,
      call,
      LayersSnapshotSchema,
      connection => told.get(connection.account) ?? null,
    );
  };
  workspace.toolsChanged = projectId => {
    const opened = workspace.opened.known(projectId);
    if (opened) {
      void opened
        .then(async project => {
          await tellAll(project, { id: '', user: '' });
          /* the documents of the kinds whose tool is another now are read and checked again with the tool that runs:
             what the tool that ran found in them is no longer said, and what this one finds is */
          const turned = workspace.tools?.turnedOf(projectId) ?? new Set<string>();
          if (turned.size && project.disk.useTools(turned)) {
            await present(workspace.tools, 'workspace.tools').within(projectId, () =>
              workspace.opened.changed(projectId, []),
            );
          }
          /* what went wrong in finding them is in the project's Problems */
          await workspace.opened.tellStatus(project);
        })
        .catch(() => undefined);
    }
  };

  server.on(
    Layers.method.read,
    async (request, call) => snapshotOf(await opened(request, call), accountOf(workspace, call)),
    true,
  );
  server.on(Layers.method.set, async (request, call) => {
    const project = await opened(request, call);
    checked(request.key, request.value, request.layer === Layer.PROJECT ? 'project' : 'workspace');
    const at = files(project);
    const file = request.layer === Layer.PROJECT ? at.project : request.layer === Layer.WORKSPACE ? at.workspace : '';
    if (!file) {
      throw new Refused(
        'read-only',
        request.layer === Layer.HOST ? HOST_LOCKED : 'Your own settings are set as yours.',
      );
    }
    await changeLevel(file, level => withSetting(level, request.key, request.value));
    /* a level that changed what versions of tools the project runs, which are off, or where they are found, has them found again */
    if (workspace.tools && /^tool(Versions|Locations|s)\./.test(request.key)) {
      const tools = workspace.tools;
      await tools.follow(project.disk.id, project.disk.folder);
      /* the workspace's level holds for every project that does not say otherwise */
      if (request.layer === Layer.WORKSPACE) {
        for (const id of workspace.opened.ids().filter(one => one !== project.disk.id)) {
          void workspace.opened
            .known(id)
            ?.then(other => tools.follow(other.disk.id, other.disk.folder))
            .catch(() => undefined);
        }
      }
    }
    /* a level that changed a setting of a tool has the files of its kind checked again with it, in every project the
       level holds for */
    if (request.key.startsWith(TOOL_SETTINGS_KEY)) {
      await followToolSettings(workspace, project);
      if (request.layer === Layer.WORKSPACE) {
        for (const id of workspace.opened.ids().filter(one => one !== project.disk.id)) {
          void workspace.opened
            .known(id)
            ?.then(other => followToolSettings(workspace, other))
            .catch(() => undefined);
        }
      }
    }
    await tellAll(project, call);
    return {};
  });
  /* Reload of Settings > Tools: the places tools are found in are looked at again now, and every project is given its
     versions anew, so that a package that was added, taken away or changed there is found without a restart. Each
     project whose versions changed tells its pages (tool-loading.ts). */
  server.on(Layers.method.reloadTools, async (request, call) => {
    await opened(request, call);
    await workspace.tools?.reload(true);
    return {};
  });
  /* A person's own secret, kept for their account; the host instance's are its administrator's. What the snapshot
     tells of it is the account's own names, so only the connections of the account that set it are told again. */
  server.on(Layers.method.setSecret, async (request, call) => {
    const project = await opened(request, call);
    const account = accountOf(workspace, call);
    if (request.layer !== Layer.USER) {
      throw new Refused(
        'read-only',
        request.layer === Layer.HOST
          ? HOST_LOCKED
          : notSettableWhy(request.key, request.layer === Layer.PROJECT ? 'project' : 'workspace') ||
              'A secret is kept for you or for the host instance.',
      );
    }
    if (workspace.inBrowser) {
      throw new Refused('read-only', SECRETS_LOCKED);
    }
    secretChecked(request.key, 'user');
    await keepSecret(accountSecretsFile(workspace.folders.settings, account), request.key, request.value);
    const snapshot = await snapshotOf(project, account);
    snapshot.revision = ++revision;
    server.emit('Layers', project.disk.id, revision, call, LayersSnapshotSchema, snapshot);
    return {};
  });
}
