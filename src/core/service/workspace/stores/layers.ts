/* The levels of the settings of the Settings dialog in the program (layers.proto). Each is a YAML file of its keys:
   the host instance's in the settings folder, which its administrator writes at the administration portal
   (serveHostLayer) and a page of the user portal only reads; the workspace's
   in the data folder; and the project's in the project's root folder, beside its .adp, so that it is committed and
   shared as the project is. A person's own level is kept with the identity's settings. */
import { readKept, writeKept } from '../system';
import { parse, stringify } from 'yaml';
import type { Workspace } from './shared';
import { join, resolve } from 'node:path';
import type { Opened } from './faces';
import { textOrder } from '../../../platform/texts/order';
import { levelledValueRefused, locationsIn, notSettableWhy, settableAt } from '../../../storage/rules';
import type { AgentLevel } from '../../../storage/rules/names-and-paths';
import { Refused } from '../../../storage/backend';
import { hostSecretsFile, keepSecret, secretNamesIn } from './secrets';
import { Layer, Layers, LayersSnapshotSchema } from '../../../storage/gen/adp/storage/v1/layers_pb';
import { settingsNow } from '../../../platform/formerly';
import { present } from '../../../platform/present';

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
  return settingsNow(
    Object.fromEntries(
      Object.entries(kept as Record<string, unknown>).flatMap(([key, value]) =>
        value === undefined || value === null ? [] : [[key, JSON.stringify(value)]],
      ),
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
export const TOOL_SETTINGS_KEY = 'toolSettings.';
/* a project takes the settings of its tools as its levels say them now, and its files of a kind whose settings are
   other ones are checked again */
export async function followToolSettings(workspace: Workspace, project: Opened): Promise<void> {
  if (project.disk.useToolSettings(await toolSettingsIn(workspace, project.disk.folder))) {
    await workspace.opened.changed(project.disk.id, []);
  }
}
/* writes a level as its file, one key a line where it can, in the order of the keys */
async function writeLevel(file: string, level: Record<string, string>): Promise<void> {
  const kept = Object.fromEntries(
    Object.keys(level)
      .sort(textOrder)
      .map(key => [key, JSON.parse(present(level[key], 'level[key]')) as unknown]),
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
export function changeLevel(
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
export const withSetting = (level: Record<string, string>, key: string, value: string): Record<string, string> => {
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
export function checked(key: string, value: string, level: AgentLevel): void {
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
export function secretChecked(key: string, level: AgentLevel): void {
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
