/* What the page of the .NET Package Management asks its service (etalii.adp spec 119, tool calls): what nuget.org says
   of the packages it lists (packages), of one version of one (details) and of what a person searches (search), what the
   last restore brought along (brought), and a restore itself, with the dotnet CLI (library-dotnet's restoreCall). What
   the versions came to is kept for the person, so that the agent's list_updates can say it (kept.ts). */
import { consoleCalls } from '../../../../../ide/ide-console/0.0.1/public';
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { partsBelow, restoreCall } from '../../../../../libraries/library-dotnet/0.0.1/public';
import type { PackageDetails, PackagesFound, RestoredProject, SearchFound } from '../../model/nuget';
import { tool as declared } from '../../tool';
import { KNOWN, knownWith } from './kept';
import { briefsOf, detailsOf, searched, type Ask } from './source';
import { broughtIn } from './local';

const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});
const ID = { type: 'string', minLength: 1, maxLength: 100, description: 'The id of a NuGet package.' } as const;
const PRERELEASE = { type: 'boolean', description: 'Whether prereleases count.' } as const;

const OFFLINE =
  'Newer versions, the search and the details of a package need Plicea on your own computer: the online version asks no other site.';
const asking = (host: ToolServiceHost): Ask => {
  if (!host.offered.network) {
    throw new Error(OFFLINE);
  }
  return host.io(declared).ask;
};

const packages: ToolCall<{ ids: string[]; fresh?: boolean }, PackagesFound> = {
  title: 'Look the packages up on nuget.org',
  arguments: args(
    {
      ids: { type: 'array', items: ID, maxItems: 100, description: 'The packages, by their ids.' },
      fresh: { type: 'boolean', description: 'Whether nuget.org is asked again for what is known already.' },
    },
    ['ids'],
  ),
  async run({ ids, fresh = false }, host) {
    if (!host.offered.network) {
      return { packages: [], unknown: [], offline: OFFLINE };
    }
    const found = await briefsOf(asking(host), ids, fresh);
    await host.keep(KNOWN, knownWith(await host.kept(KNOWN), found.packages));
    return found;
  },
};
const details: ToolCall<{ id: string; version: string }, PackageDetails | null> = {
  title: 'Read the details of a package on nuget.org',
  arguments: args(
    { id: ID, version: { type: 'string', minLength: 1, maxLength: 100, description: 'A version of it.' } },
    ['id', 'version'],
  ),
  run: async ({ id, version }, host) => (await detailsOf(asking(host), id, version)) ?? null,
};
const search: ToolCall<{ text: string; prerelease?: boolean; skip?: number }, SearchFound> = {
  title: 'Search nuget.org',
  arguments: args(
    {
      text: { type: 'string', maxLength: 200, description: 'What is searched; the most used packages where empty.' },
      prerelease: PRERELEASE,
      skip: { type: 'number', description: 'How many results are left out, as those shown already.' },
    },
    ['text'],
  ),
  run: ({ text, prerelease = false, skip = 0 }, host) =>
    searched(asking(host), text, prerelease, Math.max(0, Math.round(skip))),
};
const brought: ToolCall<{ projects: string[] }, readonly RestoredProject[]> = {
  title: 'Read what the last restore brought along',
  arguments: args(
    {
      projects: {
        type: 'array',
        items: { type: 'string', minLength: 1, maxLength: 400 },
        maxItems: 500,
        description: 'The projects, by the paths of their project files from the folder of the file.',
      },
    },
    ['projects'],
  ),
  async run({ projects }, host) {
    const { where } = host;
    if (!where) {
      return projects.map(path => ({ path, restored: false, brought: [] }));
    }
    const io = host.io(declared);
    /* a slash reads on every system, so the folder keeps the separators it has */
    const folder = where.file.replace(/[\\/][^\\/]*$/, '');
    return Promise.all(
      projects.map(async (path): Promise<RestoredProject> => {
        const assets = [folder, ...partsBelow(path).slice(0, -1), 'obj', 'project.assets.json'].join('/');
        const bytes = await io.files.read(assets).catch(() => undefined);
        return bytes
          ? { path, restored: true, brought: broughtIn(new TextDecoder().decode(bytes)) }
          : { path, restored: false, brought: [] };
      }),
    );
  },
};

export const calls: ToolCalls = {
  packages,
  details,
  search,
  brought,
  restore: restoreCall(declared),
  ...consoleCalls('the packages'),
};
