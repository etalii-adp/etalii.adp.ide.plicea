/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by
   tools.mjs. The language of C# files, served by the Roslyn language server: the calls are those ide-language makes
   for every language, and what the settings of the program and of the runtime it runs on come to is found, or offered
   to be installed, as ide-language does it for any program. The language server is started with its reports of use
   switched off, and is told the solution of the folder it opens, or else the projects in it. */
import { programNamed } from '../../../../../core/platform/programs';
import type { ToolService } from '../../../../../core/platform/service/statement';
import type { ToolListed } from '../../../../../core/platform/service/tool-service';
import {
  languageCalls,
  languageDisposed,
  languageFound,
  programFound,
  type LanguageAction,
  type LanguageSaid,
  type ProgramSaid,
} from '../../../../ide/ide-language/0.0.1/public';
import { DOTNET, DOTNET_MAJOR, ROSLYN, SETTING } from '../installable';
import { io, named } from '../tool';

/** The version in the file the language server has beside it (RoslynVersion.txt), as `5.10.0-1.26365.3`. */
export const versionOf = (written: string): string => /^\s*(\d+\.\d+\.\d+\S*)/.exec(written)?.[1] ?? '';
/** The version of the .NET runtime the language server runs on in what `dotnet --list-runtimes` writes, as
    `Microsoft.NETCore.App 10.0.16 [/usr/lib/dotnet/shared/Microsoft.NETCore.App]`: the newest of the right one. */
export const runtimeOf = (written: string): string =>
  [...written.matchAll(/^Microsoft\.NETCore\.App\s+(\d+)\.(\d+)\.(\d+)\S*/gm)]
    .filter(found => Number(found[1]) === DOTNET_MAJOR)
    .map(found => [Number(found[2]), Number(found[3])] as const)
    .sort((one, other) => other[0] - one[0] || other[1] - one[1])
    .map(([minor, patch]) => `${DOTNET_MAJOR}.${minor}.${patch}`)[0] ?? '';

const declared = { named, io };
const program: ProgramSaid = {
  tool: declared,
  command: 'roslyn-language-server',
  setting: SETTING.program,
  version: { beside: 'RoslynVersion.txt', read: versionOf },
  installable: ROSLYN,
};
const dotnet: ProgramSaid = {
  tool: declared,
  command: 'dotnet',
  setting: SETTING.dotnet,
  version: { arguments: ['--list-runtimes'], read: runtimeOf },
  installable: DOTNET,
};

/* the folders of a project that hold none of its code, and how deep a project is looked for where there is no
   solution: a language service that loads every project of a large folder would take minutes */
const SKIPPED = new Set(['bin', 'obj', 'node_modules', 'packages', 'dist', 'out', 'target']);
const DEPTH = 4;
const MOST_PROJECTS = 40;
type Listing = (folder: string) => Promise<readonly ToolListed[]>;

/** What the language server is told to open in a project's folder: the one solution in it (the first by name where
    there are more, `.slnx` before `.sln`), or else every C# project found in its folders. */
export async function opened(list: Listing): Promise<{ solution?: string; projects: string[] }> {
  const top = await list('').catch(() => []);
  const names = top.filter(one => !one.folder).map(one => one.name);
  const byName = (one: string, other: string): number => one.localeCompare(other);
  const solution =
    names.filter(name => /\.slnx$/i.test(name)).sort(byName)[0] ??
    names.filter(name => /\.sln$/i.test(name)).sort(byName)[0];
  if (solution) {
    return { solution, projects: [] };
  }
  const projects: string[] = [];
  const walk = async (folder: string, listed: readonly ToolListed[], depth: number): Promise<void> => {
    for (const one of [...listed].sort((a, b) => a.name.localeCompare(b.name))) {
      if (projects.length >= MOST_PROJECTS) {
        return;
      }
      const path = folder ? `${folder}/${one.name}` : one.name;
      if (!one.folder) {
        if (/\.csproj$/i.test(one.name)) {
          projects.push(path);
        }
      } else if (depth < DEPTH && !one.name.startsWith('.') && !SKIPPED.has(one.name)) {
        await walk(path, await list(path).catch(() => []), depth + 1);
      }
    }
  };
  await walk('', top, 0);
  return { projects };
}

/* ---- the ways Roslyn says in a way of its own --------------------------------------------------------------------- */

/* a group of ways is a command of its editor that holds them, and a way that puts every such finding right is one that
   holds the reaches it can be asked for */
const NESTED = 'roslyn.client.nestedCodeAction';
const FIX_ALL = 'roslyn.client.fixAllCodeAction';
const REACHES: Readonly<Record<string, string>> = {
  Document: 'In this file',
  Project: 'In its project',
  Solution: 'In the solution',
};
interface RoslynSaid {
  readonly NestedCodeActions?: readonly LanguageAction[];
  readonly FixAllFlavors?: readonly string[];
}
const commandOf = (action: LanguageAction): { command?: string; arguments?: readonly RoslynSaid[] } =>
  (action.command ?? {}) as { command?: string; arguments?: readonly RoslynSaid[] };

/** The ways a way of Roslyn stands for: those of a group, or the reaches of a way that puts all of a kind right. */
export function nested(action: LanguageAction): readonly LanguageAction[] | undefined {
  const { command, arguments: said } = commandOf(action);
  if (command === NESTED) {
    return said?.[0]?.NestedCodeActions ?? [];
  }
  if (command === FIX_ALL) {
    return (said?.[0]?.FixAllFlavors ?? [])
      .filter(reach => reach in REACHES)
      .map(reach => ({ title: REACHES[reach], kind: action.kind, data: action.data, fixAll: action.title, reach }));
  }
  return undefined;
}
/** The change of a way that puts all of a kind right, in the reach it was listed with: Roslyn is asked it in a
    request of its own. */
export function change(
  action: LanguageAction,
  ask: (method: string, params: unknown) => Promise<unknown>,
): Promise<unknown> | undefined {
  if (typeof action.reach !== 'string' || typeof action.fixAll !== 'string') {
    return undefined;
  }
  return ask('codeAction/resolveFixAll', { title: action.fixAll, data: action.data, scope: action.reach }).then(
    resolved => (resolved as { edit?: unknown } | null)?.edit,
  );
}

const found = programFound(program);
const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));

export const said: LanguageSaid = {
  name: 'C#',
  endings: named.serves,
  id: () => 'csharp',
  program: {
    tool: declared,
    find: async host => {
      const one = await found(host);
      /* the runtime a setting names, as one Plicea installed, is said to the program; one of the computer it finds
         itself */
      const calls = host.io(declared);
      const runtime = await programNamed(calls, await host.setting(SETTING.dotnet), dotnet.command);
      if (runtime.command === dotnet.command) {
        if (!(await calls.locate(dotnet.command))) {
          throw new Error(
            `The Roslyn language server runs on the .NET ${DOTNET_MAJOR} runtime, and dotnet is not on this computer: Settings > Tools has the way to install it, in the row of the C# language.`,
          );
        }
        return one;
      }
      return { ...one, env: { DOTNET_ROOT: folderOf(runtime.command) } };
    },
    /* it speaks over its standard input and output, and reports nothing of its use to its publisher (FR-031) */
    arguments: ['--stdio', '--logLevel', 'Warning', '--telemetryLevel', 'off'],
    /* it loads no project by itself: it is told the solution of the folder, or else the projects in it */
    ready: async ({ tell, list, uri }) => {
      const { solution, projects } = await opened(list);
      if (solution) {
        tell('solution/open', { solution: uri(solution) });
      } else if (projects.length) {
        tell('project/open', { projects: projects.map(uri) });
      } else {
        return undefined;
      }
      /* until it read the projects it knows no reference of a file, and calls every using of it unnecessary */
      return { until: 'workspace/projectInitializationComplete' };
    },
    fixes: { nested, change },
    /* nor does the runtime it runs on, or the build it loads a project with */
    env: { DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' },
    /* it loads a project with MSBuild, which runs what the project says */
    runsCode: true,
  },
};

export const tool = {
  calls: languageCalls(said),
  found: { [SETTING.program]: languageFound(program), [SETTING.dotnet]: languageFound(dotnet) },
  dispose: () => languageDisposed(said),
} satisfies ToolService;
