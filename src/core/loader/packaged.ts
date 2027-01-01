/* The tools of every set as the build ships them, as packages (etalii.adp spec 116, part I, T043, T044; Peter,
   2026-12-14): the build puts them beside the pages (tools/packages/, scripts/tool-index.mjs), with index.js, which says
   which there are, of which set, with what each package's tool.json and settings schema say. The program, the online
   version's worker and the shared view of a collaboration load each package's service side as a version a project runs
   in place of a tool is (src/core/service/workspace/tools/tool-loading.ts), and make each set of them by the type of each kind
   (setOfPackages), so that none of them carries the code of a tool; each of them gives the sets (its tools-given.ts).
   The unit tests and the programs they build make the sets the same way of the tools' folders (sourcedSet).
   The administration portal's tools and the base's are loaded at the version Plicea comes with, and a project runs no
   other version of them. */
import { COMES_WITH, needsMissing, type ToolPackage } from './package-said';
import { faceOwner, lendFaces, lendFor, setOfPackages } from './loaded';
import type { LoadedTool, Statements } from './tool-sets';
import type { GivenTools } from './set';
import type { FolderReader } from '../platform/disk';
import type { ToolWork, WorkerSource } from '../platform/service/tool-work';
import { present } from '../platform/present';
import { joined } from '../platform/texts/joined';

/* where the packages are, among the files the pages are served with */
export const PACKAGES = 'tools/packages';
/* the module that says which packages there are */
export const PACKAGE_INDEX = 'index.js';
/* the module that says what a page knows of each before it loads it (src/core/loader/client/page-packages.ts) */
export const PAGE_INDEX = 'page.js';

/* what index.js holds (scripts/tool-index.mjs) */
export interface PackageIndex {
  readonly tools: ReadonlyArray<{
    readonly tool: string;
    readonly package: string;
    /* its set, as its folder below src/tools/ */
    readonly set: string;
    readonly settingsSchema?: string;
    /* a tool of the user portal that is no system tool, which an installed Plicea takes from a folder of its own and
       which is taken out of it by removing its package's folder (takenFrom) */
    readonly removable?: boolean;
  }>;
  readonly commonSchemas?: readonly string[];
  /* what the tool.json of each package says, by the folder of its package */
  readonly said: Readonly<Record<string, ToolPackage>>;
  /* the settings schemas, by their path */
  readonly schemas: Readonly<Record<string, object>>;
}

/* Which tools an installed Plicea runs, where it takes the tools that can be taken out of it from a folder of its own
   (Peter, 2026-12-21; src/desktop/after-pack.mjs, src/service/adp-workspace.ts): every tool that cannot be taken out,
   and of those that can, each whose package's folder is there (`there`, by its folder below PACKAGES, as `tool@0.0.1/`).
   A tool that cannot run without a tool that was taken out is left out with it. Answers the tools that run, by their
   folders, and what was left out, in words. */
export function takenFrom(
  index: Pick<PackageIndex, 'tools' | 'said'>,
  there: (packageFolder: string) => boolean,
): { runs: ReadonlySet<string>; left: readonly string[] } {
  const left: string[] = [];
  const runs = new Set(index.tools.filter(one => !one.removable || there(one.package)).map(one => one.tool));
  for (const one of index.tools) {
    if (!runs.has(one.tool)) {
      left.push(`${one.tool} was taken out of the folder of Plicea's tools, so it does not run.`);
    }
  }
  for (let more = true; more;) {
    more = false;
    for (const one of index.tools) {
      const lacks = runs.has(one.tool)
        ? (index.said[one.package]?.needs ?? []).find(need => !need.optional && !runs.has(need.tool))
        : undefined;
      if (lacks) {
        runs.delete(one.tool);
        left.push(
          `${one.tool} does not run without ${lacks.tool}, which was taken out of the folder of Plicea's tools.`,
        );
        more = true;
      }
    }
  }
  return { runs, left };
}

/* what the service side of a package holds (scripts/tool-package.mjs) */
export type ServiceSide = Partial<Omit<LoadedTool, 'package' | 'shared'>> & {
  tool?: LoadedTool['shared'];
  /* the public faces it offers other tools, by the name they import them by */
  faces?: Readonly<Record<string, object>>;
};

/* how a tool answers the services of the storage contract, with what the program hands it (StoreHost of
   src/core/platform/service/store-host.ts, which only the program and the worker know: the shared view serves nothing) */
type Serve<Host = never> = (host: Host) => void;

/* what an entry point gives beside the sets themselves */
type NotSets = 'readers' | 'notHere' | 'places' | 'tags' | 'discoveries' | 'addedTo' | 'loaded' | 'checking';
/* the sets each folder of src/tools/ is part of: the user portal's, the administration portal's and the base */
const SET_OF: Readonly<Record<string, keyof Omit<GivenTools, NotSets>>> = {
  'adp-users': 'user',
  libraries: 'user',
  languages: 'user',
  external: 'user',
  'external/github': 'user',
  'adp-admin': 'admin',
  base: 'base',
  ide: 'base',
};

/* Where what the tools lack of the tools they cannot run without (needsMissing) is said, each in words, before the
   code of any of them runs (Peter, 2026-12-18): whoever loads the tools writes each down as an error
   (src/core/log.ts), which nothing here reaches. */
export type Lacking = (words: string) => void;
function sayNeedsMissing(tools: Parameters<typeof needsMissing>[0], lacking: Lacking | undefined): void {
  if (lacking) {
    for (const words of needsMissing(tools)) {
      lacking(words);
    }
  }
}

/* Runs a module of the packages by its path below PACKAGES: the program from the files it serves, a page and the
   online version's worker from the site. */
export type PackageModule = (path: string) => Promise<unknown>;

/* The service side of each package, by its tool, each loaded once, when it is first asked for: what it takes of what
   Plicea lends first (the shared view lends it only when a package needs it), and the public faces of other tools from
   their packages (lendFaces). */
export function packageSides(
  index: PackageIndex,
  module: PackageModule,
): ReadonlyMap<string, () => Promise<ServiceSide>> {
  const sides = new Map<string, () => Promise<ServiceSide>>();
  for (const one of index.tools) {
    const said = index.said[one.package];
    let coming: Promise<ServiceSide> | undefined;
    sides.set(one.tool, () => {
      coming ??= (async () => {
        if (!said?.service) {
          throw new Error(`${one.tool} has no code for the service`);
        }
        await lendFor(said.imports?.service);
        return (await module(`${one.package}${said.service}`)) as ServiceSide;
      })();
      return coming;
    });
  }
  return sides;
}

/* Loads the tools of every set from their packages: the sets, what each tool says of itself, which a project that runs
   a version of a tool of its own takes the others of, the readers of folders and the services of the storage contract
   the tools answer, where it serves them (serving: the program and the online version's worker, never a page). A
   package that cannot be read stops the start: it is part of Plicea. The modules a package's
   service side takes of Plicea are lent first (lendModules). */
export async function packagedSet<Host = never>(
  module: PackageModule,
  { serving = false, lacking }: { readonly serving?: boolean; readonly lacking?: Lacking } = {},
): Promise<Composed<Host>> {
  const index = ((await module(PACKAGE_INDEX)) as { default: PackageIndex }).default;
  const schemaOf = (path: string): object => {
    const schema = index.schemas[path];
    if (!schema) {
      throw new Error(`The packages have no ${path}`);
    }
    return schema;
  };
  sayNeedsMissing(
    index.tools.map(one => ({
      tool: one.tool,
      version: index.said[one.package]?.version ?? COMES_WITH,
      needs: index.said[one.package]?.needs,
    })),
    lacking,
  );
  const sides = packageSides(index, module);
  lendFaces(name => {
    const side = sides.get(faceOwner(name) ?? '');
    return side ? side().then(made => made.faces?.[name]) : undefined;
  });
  const loaded = await Promise.all(
    index.tools.map(async (one): Promise<Placed<Host>> => {
      const made = await present(sides.get(one.tool), 'sides.get(one.tool)')();
      const said = present(index.said[one.package], 'index.said[one.package]');
      let serve: Serve<Host> | undefined;
      if (serving && said.serve) {
        await lendFor(said.imports?.serve);
        ({ serve } = (await module(`${one.package}${said.serve}`)) as { serve?: Serve<Host> });
        if (!serve) {
          throw new Error(`The services of ${one.tool} serve nothing`);
        }
      }
      return {
        set: one.set,
        tool: loadedOf(
          one.tool,
          said,
          made,
          said.worker
            ? { tool: one.tool, key: `${one.tool}@${said.version}`, packaged: `${one.package}${said.worker}` }
            : undefined,
        ),
        ...(serve ? { serve } : {}),
        ...(one.settingsSchema ? { settingsSchema: schemaOf(one.settingsSchema) } : {}),
      };
    }),
  );
  return composed(loaded, (index.commonSchemas ?? []).map(schemaOf));
}

/* a tool as a package's service side or a tool's folder says it is */
function loadedOf(tool: string, said: ToolPackage, made: ServiceSide, worker?: WorkerSource): LoadedTool {
  if (!made.tool) {
    throw new Error(`The service of ${tool} says no tool`);
  }
  return {
    package: said,
    shared: made.tool,
    ...(made.service ? { service: made.service } : {}),
    ...(made.reads ? { reads: made.reads } : {}),
    ...(made.reader ? { reader: made.reader } : {}),
    ...(worker ? { worker } : {}),
  };
}

/* a tool loaded, with its set (its folder below src/tools/), the services of the storage contract it answers and its
   settings schema */
interface Placed<Host> {
  readonly set: string;
  readonly tool: LoadedTool;
  readonly serve?: Serve<Host>;
  readonly settingsSchema?: object;
}
interface Composed<Host> {
  sets: Required<Omit<GivenTools, NotSets>>;
  statements: Statements;
  readers: Readonly<Record<string, FolderReader<unknown>>>;
  serves: ReadonlyArray<Serve<Host>>;
}

/* Makes each set of the tools loaded, as setOfPackages makes one, with the schemas the settings schemas of the user
   portal's tools are made of: the sets, what each tool says of itself, the readers of folders and the services of the
   storage contract the tools answer. `as` puts every tool in one set, whatever its folder. */
function composed<Host>(
  loaded: ReadonlyArray<Placed<Host>>,
  common: readonly object[],
  as?: 'user' | 'admin' | 'base',
): Composed<Host> {
  const setOf = (one: { set: string }) => {
    const set = as ?? SET_OF[one.set];
    if (!set) {
      throw new Error(`The packages have tools of ${one.set}, which is no set of Plicea`);
    }
    return set;
  };
  const made = (set: 'user' | 'admin' | 'base') => {
    const of = loaded.filter(one => setOf(one) === set);
    return setOfPackages(
      of.map(one => one.tool),
      {
        /* the schemas the settings schemas of the tools are made of, which the user portal's set holds */
        common: set === 'user' ? common : [],
        of: of.flatMap(one => (one.settingsSchema ? [one.settingsSchema] : [])),
      },
    );
  };
  const [user, admin, base] = [made('user'), made('admin'), made('base')];
  return {
    sets: { user: user.set, admin: admin.set, base: base.set },
    statements: {
      shared: user.statements.shared,
      served: user.statements.served,
      named: { ...user.statements.named, ...admin.statements.named, ...base.statements.named },
    },
    readers: { ...user.readers, ...admin.readers, ...base.readers },
    serves: loaded.flatMap(one => (one.serve ? [one.serve] : [])),
  };
}

/* A tool as the unit tests and the programs they build take it from its folder (scripts/tools.mjs, plicea:tools): its
   service side as a package's holds it, bundled from the tool's own files, the services of the storage contract it
   answers and its settings schema. */
export interface SourceTool<Host = never> {
  readonly tool: string;
  /* its set, as its folder below src/tools/ */
  readonly set: string;
  readonly side: ServiceSide;
  readonly serve?: Serve<Host>;
  /* its work beside the service, which runs in the thread of the test */
  readonly work?: () => Promise<ToolWork>;
  readonly settingsSchema?: object;
}

/* Makes the sets of the tools taken from their folders as packagedSet makes them of their packages, at the version
   Plicea comes with, and lends the public faces their service sides offer to a version of a tool that is loaded. */
export function sourcedSet<Host = never>(
  tools: ReadonlyArray<SourceTool<Host>>,
  common: readonly object[],
  { as, lacking }: { readonly as?: 'user' | 'admin' | 'base'; readonly lacking?: Lacking } = {},
): Composed<Host> {
  /* every set at once: where one set alone is made (as), the tools of the others are not among these */
  if (!as) {
    sayNeedsMissing(
      tools.map(one => ({ tool: one.tool, version: COMES_WITH, needs: one.side.tool?.needs })),
      lacking,
    );
  }
  const faces = joined(tools.map(one => one.side.faces));
  lendFaces(name => Promise.resolve(faces[name]));
  return composed(
    tools.map(one => ({
      set: one.set,
      tool: loadedOf(
        one.tool,
        {
          tool: one.tool,
          version: COMES_WITH,
          plicea: 'dev',
          ...(one.side.tool?.needs ? { needs: one.side.tool.needs } : {}),
          ...(one.side.tool ? { runsOn: one.side.tool.runsOn } : {}),
        },
        one.side,
        one.work ? { tool: one.tool, key: `${one.tool}@${COMES_WITH}`, work: one.work } : undefined,
      ),
      ...(one.serve ? { serve: one.serve } : {}),
      ...(one.settingsSchema ? { settingsSchema: one.settingsSchema } : {}),
    })),
    common,
    as,
  );
}
