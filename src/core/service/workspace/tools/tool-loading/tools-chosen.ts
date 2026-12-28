/* Which tools and versions a project has, and which of them are switched off. */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Found, Running } from './tools-shared';
import { type LoadedTool, type Statements, discoveryOf, placesOf } from '../../../../loader/tool-sets';
import { COMES_WITH, PACKAGE_FILE, type ToolPackage, needsGiven } from '../../../../loader/package-said';
import type { RunningVersion, ToolProblem } from '../../stores/faces';
import { LoadedRegistry } from '../../../../loader/registry';
import { type GivenTools, useToolScope } from '../../../../loader/set';
import { type FSWatcher, existsSync, inFolder, readBytesNow, readdir } from '../../../../files';
import { BuiltFolder } from '../tool-built';
import type { Folders } from '../../system';
import { present } from '../../../../platform/present';
import { filesSent } from '../../../../loader/sent';
import { HOST_SETTINGS, listFolderIn } from '../../stores/layers';
import { join } from 'node:path';
import { TOOL_FOLDERS } from '../../../../storage/rules';
import { hashOf } from '../tool-places';
import { spawn } from 'node:child_process';
import { VERSION } from '../../../version';
import type { ToolKind, ToolNeed } from '../../../../platform/kind';

/** Which tools and versions a project has, and which of them are switched off. */
export abstract class ChosenTools {
  abstract changing(change: () => Promise<void>): Promise<void>;
  /* the project a call is answered for, and what is done after it, as a watch of its files that was started then */
  protected readonly scope = new AsyncLocalStorage<string>();
  protected readonly running = new Map<string, Running>();
  protected readonly looked = new Map<string, { at: number; found: Found[]; problems: string[] }>();
  protected readonly loading = new Map<string, Promise<LoadedTool>>();
  /* the folders of the packages that were loaded, by tool@version, which the pages load their side of */
  protected readonly packages = new Map<string, { folder: string; package: ToolPackage }>();
  /* the tools Plicea does not come with that the program added for every project when it started (start) */
  protected added: ReadonlyArray<{ found: Found; loaded: LoadedTool }> = [];
  protected addedProblems: readonly ToolProblem[] = [];
  /* what each loaded version registered, so that a version no project runs any more is unloaded (registry.ts) */
  protected readonly registry = new LoadedRegistry();
  /* the versions a project is being given right now, by key and by how many: they are not unloaded meanwhile */
  protected readonly wanted = new Map<string, number>();
  /* the sets as the program came with them, which the tools it adds are put with anew whenever what is there changed */
  protected readonly came: GivenTools;
  /* the folders tools are found in that are watched, and the moment a change in one is followed */
  protected readonly watchers = new Map<string, FSWatcher>();
  protected due: ReturnType<typeof setTimeout> | undefined;
  protected reloading: Promise<void> = Promise.resolve();
  /* the kinds of each project whose tool is another since its documents were last read again (turnedOf) */
  protected readonly turned = new Map<string, Set<string>>();
  protected closed = false;
  /* the packages the folder of Plicea's own tools held when the program started, by their folders (tool@version) */
  protected ownAtStart: ReadonlyMap<string, string> = new Map();
  /* while Reload builds the folder of Plicea's own tools again from a clone's src/tools, what the watch sees of it is
     not followed */
  protected rebuilding = false;
  /* what went wrong when the folder of Plicea's own tools was built again last */
  protected rebuilt: readonly ToolProblem[] = [];
  /* the tools that were built in a project and put here, which run in place of any other version of them */
  readonly built: BuiltFolder;
  protected given: {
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
  protected readonly told: (projectId: string) => void;
  /* told that the tools the program added for every project are others now: the catalogue is another */
  protected readonly changed: () => void;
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
  /* The folder of Plicea's own tools is one of the folders tools are found in (Peter, 2026-12-21): the host instance
     lists it first wherever it does not list it yet, so that Settings > Tools says where the tools are. Of what it
     holds, a package of a tool Plicea runs as it comes with it is not found again as a version of its own while it is
     as it was when the program started (find); once it changed there, every project runs it in place of the one it
     came with, and once its folder is taken out, the tool is off for every project (followed). A package put in it of a
     tool that does not run is added as any folder's is. Each is followed without a restart, as any folder's is. */
  protected async listOwn(): Promise<void> {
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
  protected async takenOut(): Promise<string[]> {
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
  protected async rebuildOwn(): Promise<ToolProblem[]> {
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
  /* the versions of the tools the program added, as every project runs them */
  protected addedVersions(): RunningVersion[] {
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
  protected addedBy(): Array<{ tool: string; name: string }> {
    return this.added.map(({ found, loaded }) => ({
      tool: found.tool,
      name: loaded.shared.kind?.name ?? loaded.shared.named?.name ?? found.tool,
    }));
  }
  /* Unloads every loaded version that no project runs, none is being given and the program did not add for all: its
     tool's dispose is called and what it registered is taken back (registry.ts). Answers what failed. */
  protected async unloadUnused(also: ReadonlySet<string>, but?: string): Promise<ToolProblem[]> {
    const keep = new Set<string>([
      ...also,
      ...this.wanted.keys(),
      ...this.added.map(one => this.keyOf(one.found)),
      /* but what the project that is being given its versions ran before */
      ...[...this.running].flatMap(([projectId, one]) => (projectId === but ? [] : one.keys)),
    ]);
    return (await this.registry.retain(keep)).map(message => ({ message }));
  }
  protected keyOf(one: Pick<Found, 'tool' | 'version' | 'location' | 'hash'>): string {
    return `${one.tool}@${one.version}@${one.location}#${one.hash ?? ''}`;
  }
  /* the last time each project that is followed now was asked to be, by its id */
  protected readonly following = new Map<string, Promise<void>>();
  /* the kinds of the user portal's set as it was given, with a tool of their own */
  protected kinds(): ToolKind[] {
    return this.given.statements.shared.flatMap(one => (one.kind?.tool ? [one.kind] : []));
  }
  /* the tools a version is chosen for and that can be switched off, each by its folder and the name a level says it by:
     the tools of kinds by the names of their kinds, a tool without a kind that is called by a name of its own
     (ToolNamed) by that, and every other tool without a kind by its folder (Peter, 2026-12-21: every tool has a row) */
  protected chosenBy(): Array<{ tool: string; name: string }> {
    const kinds = this.kinds();
    const called = new Set<string>(kinds.map(kind => kind.name));
    return [
      ...kinds.map(kind => ({ tool: kind.name, name: kind.name })),
      ...Object.entries(this.given.statements.named ?? {}).flatMap(([tool, said]) =>
        !called.has(tool) && !said.kind && !said.system ? [{ tool, name: said.named?.name ?? tool }] : [],
      ),
    ];
  }
  /* what Settings > Tools call a tool without a kind, where Plicea comes with it: the label of the name it is called by,
     or its own, or else its folder; and the name the levels say it by (chosenBy). A tool of a kind is called by its
     kind. */
  protected labelOf(tool: string): { label?: string; name?: string } {
    const said = this.given.statements.named?.[tool];
    if (!said || said.kind || said.system) {
      return {};
    }
    return { label: said.named?.label ?? said.label ?? tool, name: said.named?.name ?? tool };
  }
  /* the versions Plicea comes with, one for each tool a version is chosen for, with what each needs */
  protected bundled(): Found[] {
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
  protected bundledNeeds(): Record<string, readonly ToolNeed[]> {
    return Object.fromEntries(
      Object.entries(this.given.statements.named ?? {}).map(([tool, said]) => [tool, needsGiven(said.needs)]),
    );
  }
  /* what every tool the program added needs, by its folder */
  protected addedNeeds(): Record<string, readonly ToolNeed[]> {
    return Object.fromEntries(this.added.map(({ found, loaded }) => [found.tool, this.needsOfLoaded(loaded)]));
  }
  /* what a loaded version needs: what its package says, or, of a package that says nothing, what its code says */
  protected needsOfLoaded(one: LoadedTool): readonly ToolNeed[] {
    return one.package.needs !== undefined ? needsGiven(one.package.needs) : needsGiven(one.shared.needs);
  }
}
