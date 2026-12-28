/* Brings the loaded tools in step with what a project chose. */
import { HOST_SETTINGS, PROJECT_SETTINGS, WORKSPACE_SETTINGS, levelIn } from '../../stores/layers';
import { join } from 'node:path';
import { placesIn, valueOf } from '../tool-places';
import { type Found, OFF_KEY, type Running, VERSION_KEY } from './tools-shared';
import {
  LATEST,
  type LoadedTool,
  type ToolVersionThere,
  chosenVersion,
  discoveryOf,
  placesOf,
} from '../../../../loader/tool-sets';
import type { ToolProblem } from '../../stores/faces';
import { textOrder } from '../../../../platform/texts/order';
import { TOOL_FOLDERS, TOOL_REPOSITORIES } from '../../../../storage/rules';
import { present } from '../../../../platform/present';
import { needsGiven, settleNeeds } from '../../../../loader/package-said';
import { LoadedTools } from './tools-loaded';

/** Brings the loaded tools in step with what a project chose. */
export abstract class FollowingTools extends LoadedTools {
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
}
