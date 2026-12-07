/* The levels of the settings of the Settings dialog in the program (layers.proto). Each is a YAML file of its keys:
   the host instance's in the settings folder, which its administrator writes at the administration portal
   (serveHostLayer) and a page of the user portal only reads; the workspace's
   in the data folder; and the project's in the project's root folder, beside its .adp, so that it is committed and
   shared as the project is. A person's own level is kept with the identity's settings. */
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { Refused } from '../../src/storage/backend';
import type { Call } from '../../src/storage/backends/common/server/core';
import { Layer, Layers, LayersSnapshotSchema } from '../../src/storage/gen/adp/storage/v1/layers_pb';
import { HOST_LOCKED } from '../../src/storage/stores/layers';
import { readKept, writeKept } from '../system';
import type { Opened } from './opened';
import type { Workspace } from './shared';

/* the names of the files the levels are kept in */
export const HOST_SETTINGS = 'host-settings.yaml';
export const WORKSPACE_SETTINGS = 'workspace-settings.yaml';
export const PROJECT_SETTINGS = 'adp-settings.yaml';

/* A level as its file has it: each key with the JSON text of its value. A file that cannot be read sets nothing. */
async function levelIn(file: string): Promise<Record<string, string>> {
  const text = await readKept(file);
  if (!text) return {};
  let kept: unknown;
  try {
    kept = parse(text);
  } catch {
    return {};
  }
  if (!kept || typeof kept !== 'object' || Array.isArray(kept)) return {};
  return Object.fromEntries(
    Object.entries(kept as Record<string, unknown>).flatMap(([key, value]) =>
      value === undefined || value === null ? [] : [[key, JSON.stringify(value)]],
    ),
  );
}
/* writes a level as its file, one key a line where it can, in the order of the keys */
async function writeLevel(file: string, level: Record<string, string>): Promise<void> {
  const kept = Object.fromEntries(
    Object.keys(level)
      .sort()
      .map(key => [key, JSON.parse(level[key]) as unknown]),
  );
  await writeKept(
    file,
    `# The settings of Plicea at this level, by key (the Settings dialog writes them).\n${stringify(kept)}`,
  );
}

/* a setting as it is asked to be set: named by its key, and set as JSON text or taken away with nothing */
function checked(key: string, value: string): void {
  if (!key) throw new Refused('invalid', 'A setting is named by its key.');
  if (value)
    try {
      JSON.parse(value);
    } catch {
      throw new Refused('invalid', 'A setting is set as JSON text.');
    }
}

/* The levels at the administration portal (spec 101): the host instance alone, which its administrator sets for every
   person of the user portal, in the file the user portal reads it from. The workspace and the project are the people's
   of the user portal, and are neither shown nor written here. Every call there is the administrator's. */
export function serveHostLayer(server: Workspace['server'], file: string): void {
  const LOCKED = 'Set by the people of the user portal, not here.';
  let revision = 0;
  const snapshotOf = async () => ({
    revision,
    host: await levelIn(file),
    hostWhere: `${HOST_SETTINGS} in the settings folder of the program, read by the user portal`,
    hostLocked: '',
    workspaceLocked: LOCKED,
    projectLocked: LOCKED,
  });
  server.on(Layers.method.read, () => snapshotOf(), true);
  server.on(Layers.method.set, async (request, call) => {
    checked(request.key, request.value);
    if (request.layer !== Layer.HOST) throw new Refused('read-only', LOCKED);
    const level = await levelIn(file);
    if (request.value) level[request.key] = request.value;
    else delete level[request.key];
    await writeLevel(file, level);
    const snapshot = await snapshotOf();
    snapshot.revision = ++revision;
    server.emit('Layers', request.projectId, revision, call, LayersSnapshotSchema, snapshot);
    return {};
  });
}

export function serveLayers(workspace: Workspace): void {
  const { server } = workspace;
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);
  const files = (project: Opened) => ({
    host: join(workspace.folders.settings, HOST_SETTINGS),
    workspace: join(workspace.folders.data, WORKSPACE_SETTINGS),
    project: join(project.disk.folder, PROJECT_SETTINGS),
  });
  let revision = 0;
  const snapshotOf = async (project: Opened) => {
    const at = files(project);
    return {
      revision,
      host: await levelIn(at.host),
      workspace: await levelIn(at.workspace),
      project: await levelIn(at.project),
      hostWhere: `${HOST_SETTINGS} in the settings folder of the program`,
      hostLocked: HOST_LOCKED,
      workspaceWhere: `${WORKSPACE_SETTINGS} in the data folder of the program`,
      projectWhere: `${PROJECT_SETTINGS} in the root folder of the project, committed with it`,
    };
  };

  server.on(Layers.method.read, async (request, call) => snapshotOf(await opened(request, call)), true);
  server.on(Layers.method.set, async (request, call) => {
    const project = await opened(request, call);
    checked(request.key, request.value);
    const at = files(project);
    const file = request.layer === Layer.PROJECT ? at.project : request.layer === Layer.WORKSPACE ? at.workspace : '';
    if (!file)
      throw new Refused(
        'read-only',
        request.layer === Layer.HOST ? HOST_LOCKED : 'Your own settings are set as yours.',
      );
    const level = await levelIn(file);
    if (request.value) level[request.key] = request.value;
    else delete level[request.key];
    await writeLevel(file, level);
    const snapshot = await snapshotOf(project);
    snapshot.revision = ++revision;
    server.emit('Layers', project.disk.id, revision, call, LayersSnapshotSchema, snapshot);
    return {};
  });
}
