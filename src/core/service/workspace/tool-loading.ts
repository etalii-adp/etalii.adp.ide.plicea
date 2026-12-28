/* The versions of tools each project runs (src/core/loader/loaded.ts): the ones Plicea comes with, and the versions the
   places tools are found in have (the settings toolLocations.folders and toolLocations.repositories), as the project
   chose them (toolVersions.<kind>). Every project has its own: a call for a project is answered with its own sets
   (Server.within, src/core/loader/set.ts useToolScope), and once its settings change, its sets are made again and its pages
   are told (the Layers snapshot), which take in the versions they are told of.

   What a project runs is what its project, workspace and host instance levels say, never a person's own: everyone who
   works in a project runs the same versions of its tools, as a collaboration needs. The places are taken from the
   workspace and the host instance alone (src/core/storage/rules.ts): a version found there is code the program runs,
   which a project's files never name. */
import { AsyncLocalStorage } from 'node:async_hooks';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, watch, type FSWatcher } from 'node:fs';
import { mkdir, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inFolder, readBytes, readBytesNow, readText } from '../../files';
import { git } from '../../git/port';
import { levelledValueRefused, locationsIn, TOOL_FOLDERS, TOOL_REPOSITORIES } from '../../storage/rules';
import { provideTools, useToolScope, type GivenTools } from '../../loader/set';
import {
  chosenVersion,
  LATEST,
  addedToWith,
  discoveriesWith,
  discoveryOf,
  placesOf,
  setWithLoaded,
  setWithout,
  type LoadedTool,
  type Statements,
  type ToolVersionThere,
} from '../../loader/tool-sets';
import {
  compareVersions,
  COMES_WITH,
  fits,
  needSaid,
  isPreview,
  isToolName,
  isVersion,
  needsGiven,
  PACKAGE_FILE,
  packageRefused,
  settleNeeds,
  type ToolPackage,
} from '../../loader/package-said';
import { importsRefused, lendFor, lentNow, unlendFacesOf } from '../../loader/loaded';
import { filesSent } from '../../loader/sent';
import { LoadedRegistry, type Registered } from '../../loader/registry';
import { endWorkersOf } from './tool-workers';
import { BuiltFolder } from './tool-built';
import { EVERY_PLACE, type ToolKind, type ToolNeed } from '../../platform/kind';
import { HOST_SETTINGS, levelIn, listFolderIn, PROJECT_SETTINGS, WORKSPACE_SETTINGS } from './stores/layers';
import type { Folders } from './system';
import type { RunningVersion, ToolProblem, ToolsRun } from './stores/faces';
import { textOrder } from '../../platform/order';
import { VERSION } from '../version';
import { present } from '../../platform/present';

export type { ToolProblem };

/* the key of the setting that says which version of a kind's tool is used (src/core/client/common/ide/layered.ts) */
const VERSION_KEY = 'toolVersions.';
/* the key of the setting that switches a tool off, by the name of its kind or, of a tool without a kind, the name it
   is called by (Settings > Tools, src/core/client/common/ide/layered.ts TOOL_KEY) */
const OFF_KEY = 'tools.';
/* how long what a place has is taken as it was last looked at */
const LOOKED_FOR = 5 * 60_000;
/* how long a folder tools are found in is quiet before a change in it is followed */
const WATCH_QUIET = 400;
/* how deep in a folder a package is looked for */
const DEPTH = 3;

/* a version of a tool as it was found: where it is, and where its package is or is to be fetched from */
interface Found extends ToolVersionThere {
  /* the folder of its package, where it is in a folder */
  readonly folder?: string;
  /* the tag of the repository it is at, where it is in one */
  readonly tag?: string;
  /* the tools it depends on, where that is known: of a version Plicea comes with, and of a package that was read */
  readonly needs?: readonly ToolNeed[];
  /* what its package holds, as a hash of its files, where it is in a folder: a package that changed at the same
     version is another, and is loaded anew */
  readonly hash?: string | undefined;
}
/* what a project runs: its sets, the versions it runs, and what went wrong */
interface Running {
  readonly signature: string;
  /* the loaded versions it runs, by the keys they are entered in the registry with (tool@version@location) */
  readonly keys: readonly string[];
  /* the folder of the project, to give it its versions anew (reload) */
  readonly folder?: string;
  /* the tools it switched off, by their folders */
  readonly off?: readonly string[];
  /* of those, the ones taken out of the folder of Plicea's own tools */
  readonly takenOut?: readonly string[];
  readonly given?: GivenTools | undefined;
  readonly versions: readonly RunningVersion[];
  readonly problems: readonly ToolProblem[];
}

/* a value of a level, as the JSON text a level's file holds it */
const valueOf = (level: Record<string, string>, key: string): unknown => {
  const text = level[key];
  if (text === undefined) {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
};
/* a folder as a line names it: from the person's home folder where it starts with ~ */
/* the places a key names, as the first of the levels that says them says them */
const placesIn = (levels: ReadonlyArray<Record<string, string>>, key: string): string[] => {
  for (const level of levels) {
    const value = valueOf(level, key);
    if (value !== undefined && !levelledValueRefused(key, value)) {
      return locationsIn(value);
    }
  }
  return [];
};
/* what a package holds, as a hash of the files of its folder by their names: its tool.json, its code and its styles */
async function hashOf(folder: string): Promise<string> {
  const hash = createHash('sha256');
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
  for (const entry of entries.filter(one => one.isFile()).sort((one, other) => (one.name < other.name ? -1 : 1))) {
    hash.update(entry.name + '\0');
    hash.update(await readBytes(inFolder(folder, entry.name)).catch(() => ''));
  }
  return hash.digest('hex').slice(0, 16);
}
const folderOf = (line: string): string =>
  resolve(line === '~' || /^~[\\/]/.test(line) ? homedir() + line.slice(1) : line);

/* The tools of a project as the program runs them: loaded, watched and called in the scope of the project. */
export class ProjectTools implements ToolsRun {
  /* the project a call is answered for, and what is done after it, as a watch of its files that was started then */
  private readonly scope = new AsyncLocalStorage<string>();
  private readonly running = new Map<string, Running>();
  private readonly looked = new Map<string, { at: number; found: Found[]; problems: string[] }>();
  private readonly loading = new Map<string, Promise<LoadedTool>>();
  /* the folders of the packages that were loaded, by tool@version, which the pages load their side of */
  private readonly packages = new Map<string, { folder: string; package: ToolPackage }>();
  /* the tools Plicea does not come with that the program added for every project when it started (start) */
  private added: ReadonlyArray<{ found: Found; loaded: LoadedTool }> = [];
  private addedProblems: readonly ToolProblem[] = [];
  /* what each loaded version registered, so that a version no project runs any more is unloaded (registry.ts) */
  private readonly registry = new LoadedRegistry();
  /* the versions a project is being given right now, by key and by how many: they are not unloaded meanwhile */
  private readonly wanted = new Map<string, number>();

  /* the sets as the program came with them, which the tools it adds are put with anew whenever what is there changed */
  private readonly came: GivenTools;
  /* the folders tools are found in that are watched, and the moment a change in one is followed */
  private readonly watchers = new Map<string, FSWatcher>();
  private due: ReturnType<typeof setTimeout> | undefined;
  private reloading: Promise<void> = Promise.resolve();
  /* the kinds of each project whose tool is another since its documents were last read again (turnedOf) */
  private readonly turned = new Map<string, Set<string>>();
  private closed = false;
  /* the packages the folder of Plicea's own tools held when the program started, by their folders (tool@version) */
  private ownAtStart: ReadonlyMap<string, string> = new Map();
  /* while Reload builds the folder of Plicea's own tools again from a clone's src/tools, what the watch sees of it is
     not followed */
  private rebuilding = false;
  /* what went wrong when the folder of Plicea's own tools was built again last */
  private rebuilt: readonly ToolProblem[] = [];
  /* the tools that were built in a project and put here, which run in place of any other version of them */
  readonly built: BuiltFolder;

  private given: {
    folders: Folders;
    tools: GivenTools;
    statements: Statements;
    /* the folder an installed Plicea keeps the tools in that can be taken out of it (src/service/adp-workspace.ts,
         --tools), which the program lists among the folders tools are found in */
    own?: string;
    /* the clone that folder is built from (npm run application), whose src/tools Reload builds it from again */
    from?: string;
  };
  /* told of a project whose versions changed, so that its pages are told */
  private readonly told: (projectId: string) => void;
  /* told that the tools the program added for every project are others now: the catalogue is another */
  private readonly changed: () => void;

  constructor(
    given: {
      folders: Folders;
      tools: GivenTools;
      statements: Statements;
      /* the folder an installed Plicea keeps the tools in that can be taken out of it (src/service/adp-workspace.ts,
         --tools), which the program lists among the folders tools are found in */
      own?: string;
      /* the clone that folder is built from (npm run application), whose src/tools Reload builds it from again */
      from?: string;
    },
    told: (projectId: string) => void = () => undefined,
    changed: () => void = () => undefined,
  ) {
    this.given = given;
    this.told = told;
    this.changed = changed;

    this.came = given.tools;
    this.built = new BuiltFolder(given.folders.data, this);
    useToolScope(() => {
      const projectId = this.scope.getStore();
      return projectId ? this.running.get(projectId)?.given : undefined;
    });
  }

  /* answers within the sets of a project: its own where it runs versions of its own */
  within<T>(projectId: string, run: () => T): T {
    return projectId ? this.scope.run(projectId, run) : run();
  }
  /* the versions there are of the tools of a project, each said to be the one it runs or not */
  versionsOf(projectId: string): Running['versions'] {
    return (
      this.running.get(projectId)?.versions ?? [
        ...this.bundled().map(one => ({ ...one, loaded: true, needs: one.needs ?? [], ...this.labelOf(one.tool) })),
        ...this.addedVersions(),
      ]
    );
  }
  /* The kinds of a project whose tool is another since this was last asked, by name: their documents are read and
     checked again with the tool that runs now (stores/layers.ts, toolsChanged). */
  turnedOf(projectId: string): ReadonlySet<string> {
    const kinds = this.turned.get(projectId) ?? new Set<string>();
    this.turned.delete(projectId);
    return kinds;
  }
  /* the tools a project switched off, by their folders, with those that cannot run without one of them */
  offOf(projectId: string): readonly string[] {
    return this.running.get(projectId)?.off ?? [];
  }
  /* of the tools a project runs none of, the ones taken out of the folder of Plicea's own tools */
  takenOutOf(projectId: string): readonly string[] {
    return this.running.get(projectId)?.takenOut ?? [];
  }
  /* what went wrong in finding and loading the versions a project chose, in words */
  problemsOf(projectId: string): readonly ToolProblem[] {
    return this.running.get(projectId)?.problems ?? this.addedProblems;
  }
  /* a file of a package the program loaded, by the path a page asks for it at: plicea-tools/<tool>@<version>/<file>;
     what a page runs of it, and what it sends a guest of a collaboration (src/core/loader/sent.ts) */
  fileOf(path: string): Buffer | undefined {
    const parts = /^plicea-tools\/([^/]+)\/([\w.-]+)$/.exec(path);
    const loaded = parts && this.packages.get(decodeURIComponent(present(parts[1], 'parts[1]')));
    const file = parts?.[2];
    if (!loaded || !file || ![PACKAGE_FILE, ...filesSent(loaded.package)].includes(file)) {
      return undefined;
    }
    try {
      return readBytesNow(inFolder(loaded.folder, file));
    } catch {
      return undefined;
    }
  }

  /* Adds to every project the tools Plicea does not come with that the places tools are found in have, as the
     workspace and the host instance name them, each at its newest release (etalii.adp spec 116, part I, FR-034): a
     tool is added by its package, as a version of a tool Plicea comes with is. Done as the program starts, before its
     catalogue is read, and again whenever what the places have changed (reload): a tool put in a place while the
     program runs is added then, and one taken out of it is taken away. A tool that cannot be loaded, or that needs
     what does not run, is not added, and Problems says why. The folders are watched from then on. */
  async start(): Promise<void> {
    await this.listOwn();
    await this.addFound();
  }
  /* The folder of Plicea's own tools is one of the folders tools are found in (Peter, 2026-12-21): the host instance
     lists it first wherever it does not list it yet, so that Settings > Tools says where the tools are. Of what it
     holds, a package of a tool Plicea runs as it comes with it is not found again as a version of its own while it is
     as it was when the program started (find); once it changed there, every project runs it in place of the one it
     came with, and once its folder is taken out, the tool is off for every project (followed). A package put in it of a
     tool that does not run is added as any folder's is. Each is followed without a restart, as any folder's is. */
  private async listOwn(): Promise<void> {
    const { own, folders } = this.given;
    if (!own) {
      return;
    }
    this.ownAtStart = await this.packagesIn(own);
    await listFolderIn(join(folders.settings, HOST_SETTINGS), TOOL_FOLDERS, own);
  }
  /* the packages a folder holds, one level deep, by their folders (tool@version), each with the hash of what it holds */
  private async packagesIn(folder: string): Promise<ReadonlyMap<string, string>> {
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
    const packages = new Map<string, string>();
    for (const one of entries) {
      if (one.isDirectory() && existsSync(join(folder, one.name, PACKAGE_FILE))) {
        packages.set(one.name, await hashOf(join(folder, one.name)));
      }
    }
    return packages;
  }
  /* The tools of the folder of Plicea's own tools that were taken out of it since the program started: off for every
     project, with the tools that cannot run without one of them (followed). */
  private async takenOut(): Promise<string[]> {
    const { own } = this.given;
    if (!own) {
      return [];
    }
    const now = await readdir(own).catch(() => [] as string[]);
    return [...this.ownAtStart.keys()]
      .filter(folder => !now.includes(folder) || !existsSync(join(own, folder, PACKAGE_FILE)))
      .map(folder => folder.slice(0, folder.lastIndexOf('@')));
  }
  /* Builds the folder of Plicea's own tools again from the src/tools of the clone it is built from (npm run
     application; Reload of Settings > Tools), as the build makes it (scripts/tool-index.mjs). */
  private async rebuildOwn(): Promise<ToolProblem[]> {
    const { own, from } = this.given;
    if (!own || !from) {
      return [];
    }
    this.rebuilding = true;
    try {
      const { code, words } = await new Promise<{ code: number | null; words: string }>(done => {
        let said = '';
        const child = spawn(
          process.execPath,
          [join(from, 'scripts', 'tool-index.mjs'), '--out', own, '--plicea', VERSION],
          {
            cwd: from,
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
          },
        );
        child.stdout.on('data', (chunk: Buffer) => (said += chunk.toString('utf8')));
        child.stderr.on('data', (chunk: Buffer) => (said += chunk.toString('utf8')));
        child.on('error', error => {
          done({ code: 1, words: error.message });
        });
        child.on('exit', exit => {
          done({ code: exit, words: said });
        });
      });
      return code === 0
        ? []
        : [
            {
              message: `The tools of ${join(from, 'src', 'tools')} could not be built: ${words.trim().split('\n').slice(-5).join(' ')}`,
              error: true,
            },
          ];
    } finally {
      this.rebuilding = false;
    }
  }
  /* Stops watching the folders tools are found in: nothing is followed any more. */
  close(): void {
    this.closed = true;
    clearTimeout(this.due);
    for (const watcher of this.watchers.values()) {
      watcher.close();
    }
    this.watchers.clear();
  }
  /* Watches the folders tools are found in, and no others: a package that is added, taken away or changed there is
     followed a moment later, as Reload does (reload), so that nobody needs to ask for it. A repository cannot be
     watched: it is looked at again when it was last looked at five minutes ago, or with Reload. */
  private watchPlaces(lines: readonly string[]): void {
    if (this.closed) {
      return;
    }
    const roots = new Set(lines.map(folderOf));
    for (const [root, watcher] of this.watchers) {
      if (!roots.has(root)) {
        watcher.close();
        this.watchers.delete(root);
      }
    }
    for (const root of roots) {
      if (this.watchers.has(root) || !existsSync(root)) {
        continue;
      }
      try {
        const watcher = watch(root, { recursive: true, persistent: false }, () => {
          this.changedSoon();
        });
        watcher.on('error', () => {
          watcher.close();
          this.watchers.delete(root);
        });
        this.watchers.set(root, watcher);
      } catch {
        /* a folder that cannot be watched is read again with Reload */
      }
    }
  }
  /* what BuiltHost says of it: what the watch sees meanwhile is not followed */
  async changing(change: () => Promise<void>): Promise<void> {
    this.rebuilding = true;
    try {
      await change();
    } finally {
      this.rebuilding = false;
      clearTimeout(this.due);
    }
    await this.reload();
  }
  /* follows a change in a watched folder once it has been quiet for a moment, so that a package that is being written
     is read when it is whole */
  private changedSoon(): void {
    if (this.rebuilding) {
      return;
    }
    clearTimeout(this.due);
    this.due = setTimeout(() => void this.reload().catch(() => undefined), WATCH_QUIET);
    (this.due as { unref?: () => void }).unref?.();
  }
  private async addFound(): Promise<void> {
    const { folders } = this.given;
    const host = await levelIn(join(folders.settings, HOST_SETTINGS));
    const workspace = await levelIn(join(folders.data, WORKSPACE_SETTINGS));
    const places = [...this.built.places(), ...placesIn([workspace, host], TOOL_FOLDERS)];
    this.watchPlaces(places);
    const { found, problems: notFound } = await this.find(places, placesIn([workspace, host], TOOL_REPOSITORIES));
    const problems: ToolProblem[] = [...this.rebuilt, ...notFound.map(message => ({ message }))];
    const comes = new Set([
      ...this.kinds().map(kind => kind.called),
      ...Object.keys(this.given.statements.named ?? {}),
    ]);
    const loadedOf = new Map<string, { found: Found; loaded: LoadedTool }>();
    for (const tool of new Set(found.map(one => one.tool).filter(tool => !comes.has(tool)))) {
      /* the newest release found: Plicea comes with no version of it, so none of the same number stands in its way, as
         the version Plicea comes with does in chosenVersion (a tool put back while the program runs that was not there
         when it started is at the version every tool is at; Peter, 2026-12-21) */
      const mine = found.filter(one => one.tool === tool && this.built.holds(one));
      const releases = mine.length ? mine : found.filter(one => one.tool === tool && !one.preview && one.location);
      const version = releases.reduce<Found | undefined>(
        (best, one) => (!best || compareVersions(one.version, best.version) > 0 ? one : best),
        undefined,
      );
      if (!version) {
        continue;
      }
      try {
        loadedOf.set(tool, { found: version, loaded: await this.load(version) });
      } catch (error) {
        problems.push({
          message: `${tool} ${version.version} of ${version.location} could not be added: ${(error as Error).message}`,
          error: true,
        });
      }
    }
    const settled = settleNeeds(
      this.bundledNeeds(),
      new Map(
        [...loadedOf].map(([tool, one]) => [
          tool,
          { version: one.loaded.package.version, needs: this.needsOfLoaded(one.loaded) },
        ]),
      ),
    );
    for (const tool of settled.refused) {
      loadedOf.delete(tool);
    }
    problems.push(
      ...settled.errors.map((message): ToolProblem => ({ message, error: true })),
      ...settled.warnings.map((message): ToolProblem => ({ message })),
    );
    const before = this.added;
    this.added = [...loadedOf.values()];
    this.addedProblems = problems;
    if (!this.added.length && !before.length) {
      return;
    }
    const withAdded = this.added.length
      ? {
          ...this.came,
          user: setWithLoaded(
            this.came.user,
            this.given.statements,
            this.added.map(one => one.loaded),
          ),
          /* what a person finds each by, with that of the tools Plicea comes with: the New Project wizard offers
             and proposes a tool by it alone (etalii.adp spec 127, FR-021) */
          discoveries: discoveriesWith(
            this.came.discoveries,
            this.added.map(one => one.loaded),
          ),
          addedTo: addedToWith(
            this.came.addedTo,
            this.added.map(one => one.loaded),
          ),
        }
      : this.came;
    this.given = { ...this.given, tools: withAdded };
    provideTools(withAdded);
  }
  /* the versions of the tools the program added, as every project runs them */
  private addedVersions(): RunningVersion[] {
    return this.added.map(({ found, loaded }) => ({
      tool: found.tool,
      version: found.version,
      location: found.location,
      preview: found.preview,
      loaded: true,
      needs: needsGiven(loaded.package.needs),
      runsOn: placesOf(loaded),
      ...(loaded.shared.tag ? { tag: loaded.shared.tag } : {}),
      discovery: discoveryOf(loaded.shared),
      ...(found.hash ? { hash: found.hash } : {}),
      /* a tool without a kind has its row on Settings > Tools by its label and its name (Peter, 2026-12-21) */
      ...(loaded.shared.kind
        ? {}
        : {
            label: loaded.shared.named?.label ?? loaded.shared.label ?? found.tool,
            name: loaded.shared.named?.name ?? found.tool,
          }),
      ...(loaded.package.client ? { client: loaded.package.client } : {}),
      ...(loaded.package.style ? { style: loaded.package.style } : {}),
      ...(loaded.package.imports?.client ? { clientImports: JSON.stringify(loaded.package.imports.client) } : {}),
    }));
  }
  /* the tools the program added that can be switched off, each by its folder and the name a level says it by, as
     chosenBy says those Plicea comes with: a tool put in a place while the program runs is switched off as any is */
  private addedBy(): Array<{ tool: string; name: string }> {
    return this.added.map(({ found, loaded }) => ({
      tool: found.tool,
      name: loaded.shared.kind?.name ?? loaded.shared.named?.name ?? found.tool,
    }));
  }

  /* the loaded versions that are in memory now, with what each registered: what Settings and the tests read */
  registered(): ReadonlyArray<Pick<Registered, 'tool' | 'version' | 'holds'>> {
    return [...this.registry.all().values()].map(({ tool, version, holds }) => ({ tool, version, holds }));
  }
  /* A project that is closed runs nothing any more: the versions it alone ran are unloaded. */
  async forget(projectId: string): Promise<void> {
    if (!this.running.delete(projectId)) {
      return;
    }
    await this.unloadUnused(new Set());
  }
  /* Unloads every loaded version that no project runs, none is being given and the program did not add for all: its
     tool's dispose is called and what it registered is taken back (registry.ts). Answers what failed. */
  private async unloadUnused(also: ReadonlySet<string>, but?: string): Promise<ToolProblem[]> {
    const keep = new Set<string>([
      ...also,
      ...this.wanted.keys(),
      ...this.added.map(one => this.keyOf(one.found)),
      /* but what the project that is being given its versions ran before */
      ...[...this.running].flatMap(([projectId, one]) => (projectId === but ? [] : one.keys)),
    ]);
    return (await this.registry.retain(keep)).map(message => ({ message }));
  }
  private keyOf(one: Pick<Found, 'tool' | 'version' | 'location' | 'hash'>): string {
    return `${one.tool}@${one.version}@${one.location}#${one.hash ?? ''}`;
  }
  /* Looks at the places tools are found in again, now, and gives every project its versions anew (Settings > Tools,
     Reload): a package that changed at the same version is loaded anew, the one that ran is unloaded, and the pages
     of each project whose versions changed are told. */
  reload(asked = false): Promise<void> {
    /* for every project, also where one of them asked for it: what it runs is not what the catalogue is read of */
    const next = this.scope.exit(() =>
      this.reloading.then(async () => {
        if (asked && this.given.from) {
          this.rebuilt = await this.rebuildOwn();
          clearTimeout(this.due);
        }
        this.looked.clear();
        /* also where one was built again at its version */
        const added = (): string => this.added.map(one => this.keyOf(one.found)).join('\n');
        const had = added();
        await this.addFound();
        /* before the projects follow, whose folders are read again with the kinds there are now */
        if (had !== added()) {
          this.changed();
        }
        for (const [projectId, one] of [...this.running]) {
          if (one.folder) {
            await this.follow(projectId, one.folder);
          }
        }
        /* with no project open, what was unloaded of the tools that were added is still taken back */
        await this.unloadUnused(new Set());
      }),
    );
    this.reloading = next.catch(() => undefined);
    return next;
  }

  /* Makes the sets of a project again from what its levels say now: at once where nothing it runs changed, and after
     the versions it chose were found and loaded otherwise. Its pages are told where what it runs changed. A version
     that no project runs after that is unloaded. A project is followed once at a time, so that what its levels said last
     is what it runs, also where several settings change at once. */
  follow(projectId: string, projectFolder: string): Promise<void> {
    const run = (): Promise<void> => this.followNow(projectId, projectFolder);
    const mine = (this.following.get(projectId) ?? Promise.resolve()).then(run, run);
    this.following.set(projectId, mine);
    const done = (): void => {
      if (this.following.get(projectId) === mine) {
        this.following.delete(projectId);
      }
    };
    mine.then(done, done);
    return mine;
  }
  /* the last time each project that is followed now was asked to be, by its id */
  private readonly following = new Map<string, Promise<void>>();
  private async followNow(projectId: string, projectFolder: string): Promise<void> {
    const wants: string[] = [];
    try {
      await this.followed(projectId, projectFolder, wants);
    } finally {
      for (const key of wants) {
        const left = (this.wanted.get(key) ?? 1) - 1;
        if (left > 0) {
          this.wanted.set(key, left);
        } else {
          this.wanted.delete(key);
        }
      }
    }
  }
  private async followed(projectId: string, projectFolder: string, wants: string[]): Promise<void> {
    const { folders } = this.given;
    const host = await levelIn(join(folders.settings, HOST_SETTINGS));
    const workspace = await levelIn(join(folders.data, WORKSPACE_SETTINGS));
    const project = await levelIn(join(projectFolder, PROJECT_SETTINGS));
    const choices = new Map<string, string>();
    /* the version each tool is chosen at, as a level says it: by the name of its kind, or of a tool without a kind
       by the name it is called (OSM Overpass) */
    for (const { tool, name } of this.chosenBy()) {
      const value = [project, workspace, host].map(level => valueOf(level, VERSION_KEY + name)).find(one => one);
      choices.set(tool, typeof value === 'string' ? value : LATEST);
    }
    /* the tools the project switched off, by their folders: as its project, workspace and host instance levels say,
       the first that says anything, never a person's own, so that the program does the same for everyone in it. A
       tool that cannot run without one of them is off with it, and Problems says so. */
    const offSaid = (name: string): boolean =>
      [project, workspace, host].map(level => valueOf(level, OFF_KEY + name)).find(one => one !== undefined) === false;
    const named = this.given.statements.named ?? {};
    const off = new Set<string>(
      [...this.chosenBy(), ...this.addedBy()].filter(({ name }) => offSaid(name)).map(({ tool }) => tool),
    );
    const offWith: ToolProblem[] = [];
    /* a system tool is never off: the IDE's own and the base's, which Plicea cannot run without */
    const canBeOff = (tool: string): boolean => !named[tool]?.system && !named[tool]?.kind?.system;
    const takenOut = (await this.takenOut()).filter(canBeOff).sort(textOrder);
    for (const tool of takenOut) {
      off.add(tool);
      offWith.push({ message: `${tool} was taken out of ${this.given.own}, so it is off for every project.` });
    }
    for (let more = true; more;) {
      more = false;
      for (const [tool, needs] of Object.entries({ ...this.bundledNeeds(), ...this.addedNeeds() })) {
        if (off.has(tool) || !canBeOff(tool)) {
          continue;
        }
        const lacks = needs.find(need => !need.optional && off.has(need.tool));
        if (!lacks) {
          continue;
        }
        off.add(tool);
        offWith.push({ message: `${tool} is switched off with ${lacks.tool}, which it cannot run without.` });
        more = true;
      }
    }
    const folderPlaces = [...this.built.places(), ...placesIn([workspace, host], TOOL_FOLDERS)];
    const repositoryPlaces = placesIn([workspace, host], TOOL_REPOSITORIES);
    const { found, problems: notFound } = await this.find(folderPlaces, repositoryPlaces);
    const problems: ToolProblem[] = [...this.addedProblems, ...notFound.map(message => ({ message })), ...offWith];
    const added = new Set(this.added.map(one => one.found.tool));
    const there: Found[] = [...this.bundled(), ...found.filter(one => !added.has(one.tool))];
    const chosen = new Map<string, Found>();
    for (const [tool, choice] of choices) {
      const { version: picked, missing } = chosenVersion(choice, there, tool);
      /* a package of the folder of Plicea's own tools that changed since the program started runs in place of the
         one Plicea came with at its version (listOwn) */
      const version =
        /* one that was built here runs wherever no level says which version it wants */
        (choice === LATEST && found.find(one => one.tool === tool && this.built.holds(one))) ||
        (!picked.location &&
          found.find(one => one.tool === tool && one.version === picked.version && this.isOwn(one))) ||
        picked;
      if (missing) {
        problems.push({
          message: `No version ${choice} of ${tool} is found in the places tools are found in: ${tool} ${version.version} runs.`,
        });
      }
      chosen.set(tool, version);
    }
    const bundledOf = (tool: string): Found =>
      present(
        there.find(other => other.tool === tool && !other.location),
        'there.find(other => other.tool === tool && !other.location)',
      );
    const loadedOf = new Map<string, LoadedTool>();
    /* why a chosen version is not run, by tool@version@location, said under its row of Settings › Tools */
    const refusedWhy = new Map<string, string>();
    const keyOf = (one: Pick<Found, 'tool' | 'version' | 'location' | 'hash'>): string => this.keyOf(one);
    for (const one of chosen.values()) {
      /* no version of a tool that is switched off is loaded: the one Plicea comes with stands for its kind */
      if (off.has(one.tool)) {
        chosen.set(one.tool, bundledOf(one.tool));
      }
      if (!one.location || off.has(one.tool)) {
        continue;
      }
      wants.push(keyOf(one));
      this.wanted.set(keyOf(one), (this.wanted.get(keyOf(one)) ?? 0) + 1);
      try {
        loadedOf.set(one.tool, await this.load(one));
      } catch (error) {
        const message = `${one.tool} ${one.version} of ${one.location} could not be loaded: ${(error as Error).message}`;
        problems.push({ message, error: true });
        refusedWhy.set(keyOf(one), (error as Error).message);
        chosen.set(one.tool, bundledOf(one.tool));
      }
    }
    /* what the tools need of each other, the loaded versions taken in: one that does not fit is not run */
    const settled = settleNeeds(
      this.bundledNeeds(),
      new Map(
        [...loadedOf].map(([tool, one]) => [tool, { version: one.package.version, needs: this.needsOfLoaded(one) }]),
      ),
    );
    for (const tool of settled.refused) {
      const was = present(chosen.get(tool), 'chosen.get(tool)');
      const said = settled.errors.find(message => message.startsWith(`${tool} ${was.version}`));
      refusedWhy.set(keyOf(was), said ?? `what ${tool} ${was.version} needs does not fit what runs.`);
      loadedOf.delete(tool);
      chosen.set(tool, bundledOf(tool));
    }
    problems.push(
      ...settled.errors.map((message): ToolProblem => ({ message, error: true })),
      ...settled.warnings.map((message): ToolProblem => ({ message })),
    );
    const loaded = [...loadedOf.values()];
    const signature = JSON.stringify([
      [...chosen.values()]
        .filter(one => one.location)
        .map(one => [one.tool, one.version, one.location, one.hash ?? '']),
      [...off].sort(textOrder),
    ]);
    const was = this.running.get(projectId);
    const keys = [...chosen.values()].filter(one => one.location && loadedOf.has(one.tool)).map(keyOf);
    /* what this project ran and runs no more, and no other project runs, is unloaded before its sets are made again */
    problems.push(...(await this.unloadUnused(new Set(keys), projectId)));
    const runs = (one: ToolVersionThere): boolean => {
      const running = chosen.get(one.tool);
      return !!running && running.version === one.version && running.location === one.location;
    };
    const next: Running = {
      signature,
      keys,
      folder: projectFolder,
      given: loaded.length || off.size ? this.withLoaded(loaded, off) : undefined,
      off: [...off].sort(textOrder),
      takenOut,
      versions: [
        ...this.addedVersions(),
        ...there.map(({ tool, version, location, preview, needs, hash }) => {
          const loaded = runs({ tool, version, location, preview });
          const pack = location ? this.packages.get(`${tool}@${version}`)?.package : undefined;
          return {
            tool,
            version,
            location,
            preview,
            loaded,
            ...this.labelOf(tool),
            needs: pack ? needsGiven(pack.needs) : (needs ?? []),
            ...(loaded && pack?.client ? { client: pack.client } : {}),
            ...(loaded && pack?.style ? { style: pack.style } : {}),
            ...(loaded && pack?.imports?.client ? { clientImports: JSON.stringify(pack.imports.client) } : {}),
            ...(refusedWhy.has(keyOf({ tool, version, location, hash }))
              ? { refused: refusedWhy.get(keyOf({ tool, version, location, hash })) }
              : {}),
            ...(hash ? { hash } : {}),
            ...(loaded && loadedOf.has(tool)
              ? {
                  runsOn: placesOf(present(loadedOf.get(tool), 'loadedOf.get(tool)')),
                  tag: loadedOf.get(tool)?.shared.tag,
                  discovery: discoveryOf(loadedOf.get(tool)?.shared),
                }
              : {}),
          };
        }),
      ],
      problems,
    };
    /* the kinds whose tool is another now: another version or package of it runs, or it was switched off or on */
    const ran = (of: Running | undefined): Map<string, string> =>
      new Map([
        ...(of?.versions ?? [])
          .filter(one => one.loaded)
          .map(one => [one.tool, `${one.version}@${one.location}#${one.hash ?? ''}`] as const),
        ...(of?.off ?? []).map(tool => [tool, 'off'] as const),
      ]);
    const [before, after] = [ran(was), ran(next)];
    const others = new Set([...before.keys(), ...after.keys()].filter(tool => before.get(tool) !== after.get(tool)));
    if (was && others.size) {
      const names = [
        ...this.kinds(),
        ...this.added.flatMap(one => (one.loaded.shared.kind ? [one.loaded.shared.kind] : [])),
      ]
        .filter(kind => others.has(kind.called))
        .map(kind => kind.name);
      this.turned.set(projectId, new Set([...(this.turned.get(projectId) ?? []), ...names]));
    }
    this.running.set(projectId, next);
    if (
      !was ||
      was.signature !== signature ||
      JSON.stringify(was.versions) !== JSON.stringify(next.versions) ||
      JSON.stringify(was.problems) !== JSON.stringify(problems)
    ) {
      this.told(projectId);
    }
  }

  /* the kinds of the user portal's set as it was given, with a tool of their own */
  private kinds(): ToolKind[] {
    return this.given.statements.shared.flatMap(one => (one.kind?.tool ? [one.kind] : []));
  }
  /* the tools a version is chosen for and that can be switched off, each by its folder and the name a level says it by:
     the tools of kinds by the names of their kinds, a tool without a kind that is called by a name of its own
     (ToolNamed) by that, and every other tool without a kind by its folder (Peter, 2026-12-21: every tool has a row) */
  private chosenBy(): Array<{ tool: string; name: string }> {
    const kinds = this.kinds();
    const called = new Set(kinds.map(kind => kind.called));
    return [
      ...kinds.map(kind => ({ tool: kind.called, name: kind.name })),
      ...Object.entries(this.given.statements.named ?? {}).flatMap(([tool, said]) =>
        !called.has(tool) && !said.kind && !said.system ? [{ tool, name: said.named?.name ?? tool }] : [],
      ),
    ];
  }
  /* what Settings > Tools call a tool without a kind, where Plicea comes with it: the label of the name it is called by,
     or its own, or else its folder; and the name the levels say it by (chosenBy). A tool of a kind is called by its
     kind. */
  private labelOf(tool: string): { label?: string; name?: string } {
    const said = this.given.statements.named?.[tool];
    if (!said || said.kind || said.system) {
      return {};
    }
    return { label: said.named?.label ?? said.label ?? tool, name: said.named?.name ?? tool };
  }
  /* the versions Plicea comes with, one for each tool a version is chosen for, with what each needs */
  private bundled(): Found[] {
    const named = this.given.statements.named ?? {};
    return this.chosenBy().map(({ tool }) => ({
      tool,
      version: COMES_WITH,
      location: '',
      preview: false,
      needs: needsGiven(named[tool]?.needs),
    }));
  }
  /* what every tool Plicea comes with needs, by its folder; nothing where the program was not told */
  private bundledNeeds(): Record<string, readonly ToolNeed[]> {
    return Object.fromEntries(
      Object.entries(this.given.statements.named ?? {}).map(([tool, said]) => [tool, needsGiven(said.needs)]),
    );
  }
  /* what every tool the program added needs, by its folder */
  private addedNeeds(): Record<string, readonly ToolNeed[]> {
    return Object.fromEntries(this.added.map(({ found, loaded }) => [found.tool, this.needsOfLoaded(loaded)]));
  }
  /* what a loaded version needs: what its package says, or, of a package that says nothing, what its code says */
  private needsOfLoaded(one: LoadedTool): readonly ToolNeed[] {
    return one.package.needs !== undefined ? needsGiven(one.package.needs) : needsGiven(one.shared.needs);
  }
  private withLoaded(loaded: readonly LoadedTool[], off: ReadonlySet<string> = new Set()): GivenTools {
    const { tools, statements } = this.given;
    return {
      ...tools,
      user: setWithout(setWithLoaded(tools.user, statements, loaded), statements, off),
      discoveries: discoveriesWith(tools.discoveries, loaded),
      addedTo: addedToWith(tools.addedTo, loaded),
    };
  }

  /* whether a version found is a package of the folder of Plicea's own tools of a tool Plicea runs as it comes with it,
     which is not a version of its own (listOwn) */
  private comesFromOwn(one: Pick<Found, 'tool' | 'folder' | 'hash'>): boolean {
    const { statements } = this.given;
    return (
      this.isOwn(one) &&
      (this.kinds().some(kind => kind.called === one.tool) || !!statements.named?.[one.tool]) &&
      this.ownAtStart.get(basename(present(one.folder, 'one.folder'))) === one.hash
    );
  }
  /* whether a package found is in the folder of Plicea's own tools */
  private isOwn(one: Pick<Found, 'folder'>): boolean {
    const { own } = this.given;
    return !!own && !!one.folder && resolve(one.folder).startsWith(resolve(own) + sep);
  }
  /* what the places have, as they were last looked at where that is recent */
  private async find(folders: readonly string[], repositories: readonly string[]) {
    const found: Found[] = [];
    const problems: string[] = [];
    for (const place of [
      ...folders.map(one => ({ one, folder: true })),
      ...repositories.map(one => ({ one, folder: false })),
    ]) {
      const key = `${place.folder ? 'folder' : 'repository'}:${place.one}`;
      let looked = this.looked.get(key);
      if (!looked || Date.now() - looked.at > LOOKED_FOR) {
        looked = place.folder ? await this.inFolder(place.one) : await this.inRepository(place.one);
        this.looked.set(key, looked);
      }
      found.push(
        ...looked.found.filter(
          one =>
            !this.comesFromOwn(one) && !found.some(other => other.tool === one.tool && other.version === one.version),
        ),
      );
      problems.push(...looked.problems);
    }
    return { found, problems };
  }
  /* the packages in a folder, as deep as DEPTH */
  private async inFolder(line: string): Promise<{ at: number; found: Found[]; problems: string[] }> {
    const found: Found[] = [];
    const problems: string[] = [];
    const root = folderOf(line);
    if (!(await stat(root).catch(() => null))?.isDirectory()) {
      return {
        at: Date.now(),
        found,
        problems: [`${line}, a folder tools are found in, is no folder on this computer.`],
      };
    }
    const walk = async (folder: string, depth: number): Promise<void> => {
      if (existsSync(join(folder, PACKAGE_FILE))) {
        const read = await this.packageIn(folder);
        if (typeof read === 'string') {
          problems.push(`${join(folder, PACKAGE_FILE)} is no package of a tool: ${read}`);
        } else {
          const hash = await hashOf(folder);
          if (!this.comesFromOwn({ tool: read.tool, folder, hash })) {
            found.push({
              tool: read.tool,
              version: read.version,
              location: line,
              preview: isPreview(read.version),
              folder,
              needs: needsGiven(read.needs),
              hash,
            });
          }
        }
        return;
      }
      if (depth >= DEPTH) {
        return;
      }
      for (const entry of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
        if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
          await walk(join(folder, entry.name), depth + 1);
        }
      }
    };
    await walk(root, 0);
    return { at: Date.now(), found, problems };
  }
  /* the versions a repository has: its tags <tool>@<version> */
  private async inRepository(address: string): Promise<{ at: number; found: Found[]; problems: string[] }> {
    try {
      await mkdir(this.given.folders.data, { recursive: true });
      const tags = await git().remoteTags(this.given.folders.data, address);
      const found = tags.flatMap((tag): Found[] => {
        const at = tag.lastIndexOf('@');
        const tool = tag.slice(0, at);
        const version = tag.slice(at + 1);
        return at > 0 && isToolName(tool) && isVersion(version)
          ? [{ tool, version, location: address, preview: isPreview(version), tag }]
          : [];
      });
      return { at: Date.now(), found, problems: [] };
    } catch (error) {
      return {
        at: Date.now(),
        found: [],
        problems: [`${address}, a repository tools are found in, could not be read: ${(error as Error).message}`],
      };
    }
  }
  /* what a package's tool.json says, or why it is none */
  private async packageIn(folder: string): Promise<ToolPackage | string> {
    let said: unknown;
    try {
      said = JSON.parse(await readText(inFolder(folder, PACKAGE_FILE))) as unknown;
    } catch {
      return 'It is no JSON.';
    }
    return packageRefused(said) || (said as ToolPackage);
  }

  /* a version that was found, loaded once: fetched where it is in a repository, and its service side imported */
  private load(one: Found): Promise<LoadedTool> {
    const key = this.keyOf(one);
    let going = this.loading.get(key);
    if (!going) {
      going = this.loaded(one);
      this.loading.set(key, going);
      going.catch(() => this.loading.delete(key));
    }
    return going;
  }
  private async loaded(one: Found): Promise<LoadedTool> {
    const folder = one.folder ?? (await this.fetched(one));
    const read = await this.packageIn(folder);
    if (typeof read === 'string') {
      throw new Error(read);
    }
    if (read.tool !== one.tool || read.version !== one.version) {
      throw new Error(`its ${PACKAGE_FILE} says it is ${read.tool} ${read.version}.`);
    }
    if (!read.service) {
      throw new Error('it has no code for the service.');
    }
    /* a version that says it runs in the online version alone is no version the program runs */
    if (!(read.runsOn ?? EVERY_PLACE).includes('local')) {
      throw new Error('it runs in the online version of Plicea alone.');
    }
    const file = resolve(folder, read.service);
    if (!file.startsWith(resolve(folder) + sep)) {
      throw new Error('its code is not in its folder.');
    }
    /* what it needs of a tool no project runs in another version than the one Plicea comes with, as the system tools:
       refused before its code runs where that version does not fit */
    const changing = new Set(this.kinds().map(kind => kind.called));
    for (const need of needsGiven(read.needs)) {
      if (!need.optional && !changing.has(need.tool) && !fits(need, COMES_WITH)) {
        throw new Error(`it needs ${needSaid(need)}, and ${need.tool} ${COMES_WITH} runs.`);
      }
    }
    /* what its code takes that this Plicea does not lend, the public faces of other tools taken from the packages of
       the versions of them that run (src/core/loader/loaded.ts, lendFaces): refused before the code runs */
    await lendFor(read.imports?.service);
    const missing = importsRefused(read.imports?.service, lentNow());
    if (missing) {
      throw new Error(missing);
    }
    /* a package that changed at the same version is imported by another address, so that Node loads it anew */
    const made = (await import(pathToFileURL(file).href + (one.hash ? `?h=${one.hash}` : ''))) as Partial<
      Omit<LoadedTool, 'package'>
    > & {
      tool?: LoadedTool['shared'];
    };
    /* a tool of a kind says so */
    if (!made.tool || (made.tool.kind && made.tool.kind.called !== one.tool)) {
      throw new Error(`its code is no tool ${one.tool}.`);
    }
    const held = { folder, package: read };
    this.packages.set(`${one.tool}@${one.version}`, held);
    const key = this.keyOf(one);
    const faces = Object.keys((made as { faces?: object }).faces ?? {});
    await this.registry.enter(key, {
      tool: one.tool,
      version: one.version,
      holds: {
        kinds: made.tool.kind ? [made.tool.kind.name] : [],
        faces,
        functions: (made.service?.functions ?? []).map(each => each.name),
        files: [folder],
      },
      ...(made.service?.dispose ? { dispose: made.service.dispose } : {}),
      takeBack: () => {
        /* loaded anew the next time it is chosen, its package no longer served, and its faces lent by what runs then */
        this.loading.delete(key);
        if (this.packages.get(`${one.tool}@${one.version}`) === held) {
          this.packages.delete(`${one.tool}@${one.version}`);
        }
        unlendFacesOf(new Set([one.tool]));
        endWorkersOf(key);
      },
    });
    return {
      package: read,
      shared: made.tool,
      ...(made.service ? { service: made.service } : {}),
      ...(made.reads ? { reads: made.reads } : {}),
      ...(read.worker ? { worker: { tool: one.tool, key, file: inFolder(folder, read.worker) } } : {}),
    };
  }
  /* a version of a repository, cloned at its tag into the data folder once: its package is the folder of its tool, or
     the root where the root's tool.json is that tool's */
  private async fetched(one: Found): Promise<string> {
    const place = createHash('sha256').update(one.location).digest('hex').slice(0, 16);
    const into = join(this.given.folders.data, 'tools', place, `${one.tool}@${one.version}`);
    if (!existsSync(join(into, '.git'))) {
      await mkdir(join(this.given.folders.data, 'tools', place), { recursive: true });
      await git().clone(this.given.folders.data, one.location, into, present(one.tag, 'one.tag'));
    }
    return existsSync(join(into, one.tool, PACKAGE_FILE)) ? join(into, one.tool) : into;
  }
}
