/* The tools that were built in a project with the Tool builder and put in the Plicea that runs (Peter, 2026-12-27): their
   packages, one of each tool, in a folder of the program's data that is always among the places tools are found in
   (tool-loading.ts). A tool that is there runs in every project in place of the version Plicea comes with, until it is
   taken out again, so that a person and an agent try out what they made without a restart. */
import { existsSync } from 'node:fs';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { inFolder, writeTo } from '../../files';
import { isToolName, PACKAGE_FILE, packageRefused, type ToolPackage } from '../../loader/package-said';
import type { ToolBuilt } from '../../platform/service/tool-service';
import type { BuiltTools, RunningVersion, ToolProblem } from './stores/faces';

/* the names the files of a package have */
const FILE = /^[\w-]+\.(?:js|json|css)$/;

/** What the versions of tools do for the tools that were built (ProjectTools). */
export interface BuiltHost {
  /* does something in the folder of the built tools without following each change of it, and gives every project its
     versions anew afterwards */
  readonly changing: (change: () => Promise<void>) => Promise<void>;
  readonly versionsOf: (projectId: string) => readonly RunningVersion[];
  readonly problemsOf: (projectId: string) => readonly ToolProblem[];
}

/** The packages in the folder of built tools. */
export class BuiltFolder implements BuiltTools {
  readonly folder: string;
  private readonly host: BuiltHost;

  constructor(data: string, host: BuiltHost) {
    this.folder = join(data, 'tools', 'built');
    this.host = host;
  }

  /** The folder as a place tools are found in; none while nothing was built. */
  places(): string[] {
    return existsSync(this.folder) ? [this.folder] : [];
  }
  holds(one: { readonly folder?: string }): boolean {
    return !!one.folder && resolve(one.folder).startsWith(resolve(this.folder) + sep);
  }

  async load(projectId: string, files: Readonly<Record<string, string>>): Promise<ToolBuilt> {
    const said = JSON.parse(files[PACKAGE_FILE] ?? 'null') as unknown;
    const refused = packageRefused(said) || Object.keys(files).find(name => !FILE.test(name));
    if (refused) {
      throw new Error(`This is no package of a tool: ${refused}`);
    }
    const { tool, version } = said as ToolPackage;
    const into = join(this.folder, tool);
    await this.host.changing(async () => {
      await rm(into, { recursive: true, force: true });
      await mkdir(into, { recursive: true });
      for (const [name, text] of Object.entries(files)) {
        await writeTo(inFolder(into, name), new TextEncoder().encode(text));
      }
    });
    return this.stateOf(projectId, tool, version);
  }

  async unload(tool: string): Promise<boolean> {
    if (!isToolName(tool) || !existsSync(join(this.folder, tool))) {
      return false;
    }
    await this.host.changing(() => rm(join(this.folder, tool), { recursive: true, force: true }));
    return true;
  }

  async loaded(projectId: string): Promise<ToolBuilt[]> {
    const names = await readdir(this.folder).catch(() => []);
    return names.filter(isToolName).flatMap(tool => {
      const there = this.host
        .versionsOf(projectId)
        .find(one => one.tool === tool && resolve(one.location) === resolve(this.folder));
      return there
        ? [this.stateOf(projectId, tool, there.version)]
        : [{ tool, version: '', ...this.why(projectId, tool) }];
    });
  }

  private stateOf(projectId: string, tool: string, version: string): ToolBuilt {
    const there = this.host
      .versionsOf(projectId)
      .find(one => one.tool === tool && one.version === version && resolve(one.location) === resolve(this.folder));
    return there?.loaded
      ? { tool, version, runs: true }
      : { tool, version, ...this.why(projectId, tool, there?.refused) };
  }
  private why(projectId: string, tool: string, refused?: string): { runs: false; refused: string } {
    const problem = this.host.problemsOf(projectId).find(one => one.message.startsWith(`${tool} `));
    return {
      runs: false,
      refused:
        refused ??
        problem?.message ??
        `The project chose another version of ${tool} on Settings > Tools, or switched it off.`,
    };
  }
}
