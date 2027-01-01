/* Finds and loads the packages of the tools of a project. */
import {
  type LoadedTool,
  addedToWith,
  codeOf,
  discoveriesWith,
  setWithLoaded,
  setWithout,
} from '../../../../loader/tool-sets';
import type { GivenTools } from '../../../../loader/set';
import { DEPTH, type Found, LOOKED_FOR } from './tools-shared';
import { basename, join, resolve, sep } from 'node:path';
import { present } from '../../../../platform/present';
import { folderOf, hashOf } from '../tool-places';
import { existsSync, inFolder, mkdir, readText, readdir, statIfThere } from '../../../../files';
import {
  COMES_WITH,
  PACKAGE_FILE,
  type ToolPackage,
  fits,
  isPreview,
  isToolName,
  isVersion,
  needSaid,
  needsGiven,
  packageRefused,
  saidNow,
} from '../../../../loader/package-said';
import { git } from '../../../../git/port';
import { EVERY_PLACE } from '../../../../platform/kind';
import { importsRefused, lendFor, lentNow, unlendFacesOf } from '../../../../loader/loaded';
import { pathToFileURL } from 'node:url';
import { endWorkersOf } from '../tool-workers';
import { createHash } from 'node:crypto';
import { ChosenTools } from './tools-chosen';

/** Finds and loads the packages of the tools of a project. */
export abstract class LoadedTools extends ChosenTools {
  protected withLoaded(loaded: readonly LoadedTool[], off: ReadonlySet<string> = new Set()): GivenTools {
    const { tools, statements } = this.given;
    return {
      ...tools,
      loaded: codeOf(loaded),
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
      (this.kinds().some(kind => kind.name === one.tool) || !!statements.named?.[one.tool]) &&
      this.ownAtStart.get(basename(present(one.folder, 'one.folder'))) === one.hash
    );
  }
  /* whether a package found is in the folder of Plicea's own tools */
  protected isOwn(one: Pick<Found, 'folder'>): boolean {
    const { own } = this.given;
    return !!own && !!one.folder && resolve(one.folder).startsWith(resolve(own) + sep);
  }
  /* what the places have, as they were last looked at where that is recent */
  protected async find(
    folders: readonly string[],
    repositories: readonly string[],
  ): Promise<{ found: Found[]; problems: string[] }> {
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
    if (!(await statIfThere(root))?.isDirectory()) {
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
  protected load(one: Found): Promise<LoadedTool> {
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
    const changing = new Set<string>(this.kinds().map(kind => kind.name));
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
    const shared = made.tool && saidNow(one.tool, made.tool);
    if (!shared || (shared.kind && shared.kind.name !== one.tool)) {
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
        kinds: shared.kind ? [shared.kind.name] : [],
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
      shared,
      ...(made.service ? { service: made.service } : {}),
      ...(made.reads ? { reads: made.reads } : {}),
      ...(read.worker ? { worker: { tool: one.tool, key, file: inFolder(folder, read.worker) } } : {}),
      code: { key, text: () => readText(file) },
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
