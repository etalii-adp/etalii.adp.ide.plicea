/* The levels of the settings of the Settings dialog, in a storage in the page (layers.proto): the workspace's level is
   kept with the workspace, and the project's with the project, as the rest of what is kept of it is. A storage in the
   page of the user portal has no host instance of its own, so that level sets nothing there. The administration
   portal of the showcase sets the host instance and nothing else: it keeps it with its one project, the data folder. */
import { create } from '@bufbuild/protobuf';
import { Refused } from '../../../../storage/backend';
import {
  Layer,
  Layers,
  LayersSnapshotSchema,
  type LayersSnapshot,
} from '../../../../storage/gen/adp/storage/v1/layers_pb';
import { HOST_LOCKED } from '../../../../storage/stores/layers';
import type { Call, ProjectState, World } from '../../../common/core';

/* the revision of what is told of the levels: one for every project, as a change of a workspace is one of each */
let revision = 0;

/* the workspace a project is in, where it is in one */
const workspaceOf = (world: World, state: ProjectState) => {
  const id = world.projects.projects.find(project => project.id === state.id)?.workspaceId;
  return world.projects.workspaces.find(workspace => workspace.id === id);
};

/* the levels at the administration portal: the host instance alone */
const ADMIN_LOCKED = 'Set by the people of the user portal, not here.';
function adminSnapshotOf(state: ProjectState): LayersSnapshot {
  return create(LayersSnapshotSchema, {
    revision,
    host: { ...state.kept.settings },
    hostWhere: 'this page, for the host instance of the showcase',
    hostLocked: '',
    workspaceLocked: ADMIN_LOCKED,
    projectLocked: ADMIN_LOCKED,
  });
}

function snapshotOf(world: World, state: ProjectState): LayersSnapshot {
  if (world.seed.admin) return adminSnapshotOf(state);
  const workspace = workspaceOf(world, state);
  return create(LayersSnapshotSchema, {
    revision,
    host: {},
    workspace: { ...workspace?.settings },
    project: { ...state.kept.settings },
    hostWhere: 'this page, which has no host instance of its own',
    hostLocked: HOST_LOCKED,
    workspaceWhere: workspace ? `the workspace "${workspace.name}" in this browser` : '',
    projectWhere: 'the project in this browser',
    workspaceLocked: workspace ? '' : 'This project is in no workspace.',
    projectLocked: '',
  });
}

/* a value as it is set: JSON text, or nothing to take it away */
function checked(value: string): string {
  if (!value) return value;
  try {
    JSON.parse(value);
  } catch {
    throw new Refused('invalid', 'A setting is set as JSON text.');
  }
  return value;
}

export function serveLayers(world: World): void {
  world.on(Layers.method.read, state => snapshotOf(world, state));
  world.on(Layers.method.set, (state, request, call: Call) => {
    if (!request.key) throw new Refused('invalid', 'A setting is named by its key.');
    const value = checked(request.value);
    let into: { [key: string]: string };
    if (world.seed.admin) {
      if (request.layer !== Layer.HOST) throw new Refused('read-only', ADMIN_LOCKED);
      into = state.kept.settings;
    } else if (request.layer === Layer.PROJECT) into = state.kept.settings;
    else if (request.layer === Layer.WORKSPACE) {
      const workspace = workspaceOf(world, state);
      if (!workspace) throw new Refused('read-only', 'This project is in no workspace.');
      into = workspace.settings;
    } else
      throw new Refused(
        'read-only',
        request.layer === Layer.HOST ? HOST_LOCKED : 'Your own settings are set as yours.',
      );
    if (value) into[request.key] = value;
    else delete into[request.key];
    revision++;
    world.server.changed.add(state.id);
    world.server.emit('Layers', state.id, revision, call, LayersSnapshotSchema, snapshotOf(world, state));
    return {};
  });
}
