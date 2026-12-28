/* The versions of tools each project runs (src/core/loader/loaded.ts): the ones Plicea comes with, and the versions the
   places tools are found in have (the settings toolLocations.folders and toolLocations.repositories), as the project
   chose them (toolVersions.<kind>). Every project has its own: a call for a project is answered with its own sets
   (Server.within, src/core/loader/set.ts useToolScope), and once its settings change, its sets are made again and its pages
   are told (the Layers snapshot), which take in the versions they are told of.

   What a project runs is what its project, workspace and host instance levels say, never a person's own: everyone who
   works in a project runs the same versions of its tools, as a collaboration needs. The places are taken from the
   workspace and the host instance alone (src/core/storage/rules.ts): a version found there is code the program runs,
   which a project's files never name. */
import { join } from 'node:path';
import { existsSync, watch } from '../../../files';
import { TOOL_FOLDERS, TOOL_REPOSITORIES } from '../../../storage/rules';
import { provideTools } from '../../../loader/set';
import { addedToWith, discoveriesWith, setWithLoaded, type LoadedTool } from '../../../loader/tool-sets';
import { compareVersions, settleNeeds } from '../../../loader/package-said';
import type { Registered } from '../../../loader/registry';
import { HOST_SETTINGS, levelIn, WORKSPACE_SETTINGS } from '../stores/layers';
import type { ToolProblem, ToolsRun } from '../stores/faces';
import { ignored } from '../../../log';
import { folderOf, placesIn } from './tool-places';
import { FollowingTools } from './tool-loading/tools-following';
import type { Found } from './tool-loading/tools-shared';

export type { ToolProblem };

/* how long a folder tools are found in is quiet before a change in it is followed */
const WATCH_QUIET = 400;

/* The tools of a project as the program runs them: loaded, watched and called in the scope of the project. */
export class ProjectTools extends FollowingTools implements ToolsRun {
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
      } catch (error) {
        /* a folder that cannot be watched is read again with Reload */ ignored('workspace/tool-loading')(error);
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
    this.due = setTimeout(() => void this.reload().catch(ignored('workspace/tool-loading')), WATCH_QUIET);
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
    this.reloading = next.catch(ignored('workspace/tool-loading'));
    return next;
  }
}
