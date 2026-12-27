/* The levels of the settings of the Settings dialog (layers.proto): what the host instance, the workspace and the
   project set, as the storage keeps them, told again when another window or person changed one. A person's own level
   is not here: it is kept with the identity's settings (local.ts, `values`). */
import { Layer, Layers, LayersSnapshotSchema, type LayersSnapshot } from '../gen/adp/storage/v1/layers_pb';
import type { LentImports } from '../../loader/package-said';
import type { ToolVersionThere } from '../../loader/tool-sets';
import type { ToolNeed } from '../../platform/kind';
import type { Link, ProjectCall } from '../link';
import type { Done } from '../views/documents';
import { drop } from '../../platform/drop';

/* the levels that are kept by a project's storage */
export type StoredLayer = 'host' | 'workspace' | 'project';
/* a level as the dialog shows it: what it sets, by key, as JSON text; where it is kept, in words; and why it cannot be
   written here, where it cannot */
export interface LayerValues {
  readonly values: Readonly<Record<string, string>>;
  readonly where: string;
  readonly locked: string;
}
/* how long Reload of Settings > Tools may take: building the tools of a clone again takes up to a minute on a
   computer of today */
export const RELOAD_LIMIT_MS = 10 * 60_000;
/* why a storage keeps no secrets of the agent's settings, by one that does not say otherwise (etalii.adp spec 114) */
export const SECRETS_LOCKED = 'This storage keeps no secrets: they are kept by the Plicea program on your computer.';

/* why the host instance cannot be written, by a storage that says so (layers.proto, host_locked) */
export const HOST_LOCKED = 'The host instance is set by its administrator, at the administration portal.';

/* The settings of each layer, from the host to the person's own, with where each is kept and why one is locked. */
export class LayersStore {
  host: LayerValues = { values: {}, where: '', locked: HOST_LOCKED };
  workspace: LayerValues = { values: {}, where: '', locked: 'This storage keeps no settings of a workspace.' };
  project: LayerValues = { values: {}, where: '', locked: 'This storage keeps no settings of a project.' };
  /* the keys of the secrets the host instance sets and those the person sets, never their values, and why this
     storage keeps none, where it keeps none (layers.proto) */
  secrets: { readonly host: readonly string[]; readonly user: readonly string[]; readonly locked: string } = {
    host: [],
    user: [],
    locked: SECRETS_LOCKED,
  };
  /* the versions there are of the tools of the project, and which it runs, where the program loads versions of tools
     (layers.proto, tool_versions); none where it loads none */
  toolVersions: ReadonlyArray<
    ToolVersionThere & {
      readonly loaded: boolean;
      readonly client: string;
      readonly style: string;
      /* the tools the version depends on (src/core/platform/kind.ts, ToolNeed) */
      readonly needs: readonly ToolNeed[];
      /* what its code for the pages takes of what Plicea lends, where its package says so */
      readonly clientImports?: LentImports | undefined;
      /* why the project does not run it though a level chose it, where that is so */
      readonly refused?: string | undefined;
      /* what its package holds, as a hash of its files, where the program read it */
      readonly hash?: string | undefined;
      /* what Settings > Tools call a tool without a kind, and the name the levels say it by */
      readonly label?: string | undefined;
      readonly name?: string | undefined;
    }
  > = [];
  /* the tools the project runs none of, by their folders, where the program says so (layers.proto, tools_off): switched
     off, off with a tool they cannot run without, taken out of the folder of Plicea's own tools, or of those that do not
     run where the storage does */
  toolsOff: ReadonlyArray<{ readonly tool: string; readonly takenOut: boolean; readonly notHere: boolean }> = [];
  /* where each tool can run, by its folder, as the tool says it of itself (layers.proto, tool_places) */
  toolPlaces: Readonly<Record<string, readonly string[]>> = {};
  /* the tag of each tool that has one, by its folder (layers.proto, tool_tags) */
  toolTags: Readonly<Record<string, string>> = {};
  /* what a person finds each tool by that says it, by its folder (layers.proto, tool_discoveries) */
  toolDiscoveries: Readonly<
    Record<string, { readonly purpose: string; readonly about: string; readonly keywords: readonly string[] }>
  > = {};
  private readonly call: ProjectCall;
  /* Reload may take minutes where the program builds the tools of a clone again (npm run application): its call is
     answered once that is done, not given up after the few seconds any other call may take */
  private readonly reloading: ProjectCall;
  private readonly listeners = new Set<() => void>();
  /* reads it again */
  readonly load: () => Promise<void>;

  constructor(link: Link, projectId: string) {
    this.call = link.of(projectId);
    this.reloading = link.of(projectId, false, RELOAD_LIMIT_MS);
    this.load = link.snapshots(
      'Layers',
      projectId,
      LayersSnapshotSchema,
      () => link.of(projectId, true)(Layers.method.read),
      snapshot => {
        this.take(snapshot);
      },
    );
  }

  /* told when what a level sets changed, here or elsewhere */
  onChanged(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /* Sets a setting at a level, or takes it away from there where value is undefined: the workspace or the project, or
     the host instance at the administration portal. It holds here at once, so that what is asked next has it; the
     storage's answer is what holds from then on. */
  set(layer: StoredLayer, key: string, value: unknown): Promise<Done> {
    const values = { ...this[layer].values };
    if (value === undefined) {
      drop(values, key);
    } else {
      values[key] = JSON.stringify(value);
    }
    this[layer] = { ...this[layer], values };
    for (const listener of this.listeners) {
      listener();
    }
    return this.call(Layers.method.set, {
      layer: layer === 'host' ? Layer.HOST : layer === 'workspace' ? Layer.WORKSPACE : Layer.PROJECT,
      key,
      value: value === undefined ? '' : JSON.stringify(value),
    });
  }

  /* Has the storage look at the places tools are found in again and load anew what changed there (Settings > Tools,
     Reload); the snapshot that follows says what runs. */
  reloadTools(): Promise<Done> {
    return this.reloading(Layers.method.reloadTools, {});
  }

  /* Sets a secret of the agent's settings at the host instance or for the person, or removes it where value is empty.
     That it is set holds here at once; the value goes to the storage and is never told back. */
  setSecret(layer: 'host' | 'user', key: string, value: string): Promise<Done> {
    const names = new Set(this.secrets[layer]);
    if (value) {
      names.add(key);
    } else {
      names.delete(key);
    }
    this.secrets = { ...this.secrets, [layer]: [...names] };
    for (const listener of this.listeners) {
      listener();
    }
    return this.call(Layers.method.setSecret, { layer: layer === 'host' ? Layer.HOST : Layer.USER, key, value });
  }

  private take(snapshot: LayersSnapshot): void {
    this.secrets = {
      host: [...snapshot.hostSecrets],
      user: [...snapshot.userSecrets],
      locked: snapshot.secretsLocked,
    };
    this.host = { values: { ...snapshot.host }, where: snapshot.hostWhere, locked: snapshot.hostLocked };
    this.workspace = {
      values: { ...snapshot.workspace },
      where: snapshot.workspaceWhere,
      locked: snapshot.workspaceLocked,
    };
    this.project = { values: { ...snapshot.project }, where: snapshot.projectWhere, locked: snapshot.projectLocked };
    this.toolVersions = snapshot.toolVersions.map(
      ({
        tool,
        version,
        location,
        preview,
        loaded,
        client,
        style,
        needs,
        clientImports,
        refused,
        hash,
        label,
        name,
      }) => ({
        ...(hash ? { hash } : {}),
        ...(label ? { label } : {}),
        ...(name ? { name } : {}),
        tool,
        version,
        location,
        preview,
        loaded,
        client,
        style,
        needs: needs.map(need => ({
          tool: need.tool,
          range: need.range,
          ...(need.optional ? { optional: true as const } : {}),
        })),
        ...(clientImports ? { clientImports: importsOf(clientImports) } : {}),
        ...(refused ? { refused } : {}),
      }),
    );
    this.toolsOff = snapshot.toolsOff.map(({ tool, takenOut, notHere }) => ({ tool, takenOut, notHere }));
    this.toolPlaces = Object.fromEntries(snapshot.toolPlaces.map(({ tool, runsOn }) => [tool, [...runsOn]]));
    this.toolTags = { ...snapshot.toolTags };
    this.toolDiscoveries = Object.fromEntries(
      Object.entries(snapshot.toolDiscoveries).map(([tool, { purpose, about, keywords }]) => [
        tool,
        { purpose, about, keywords: [...keywords] },
      ]),
    );
    for (const listener of this.listeners) {
      listener();
    }
  }
}

/* what a version's code for the pages takes, from the JSON text the program sends; nothing where it is not that */
function importsOf(text: string): LentImports | undefined {
  try {
    const read = JSON.parse(text) as unknown;
    return read && typeof read === 'object' && !Array.isArray(read) ? (read as LentImports) : undefined;
  } catch {
    return undefined;
  }
}
