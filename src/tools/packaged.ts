/* The tools of every set as the build ships them, as packages (etalii.adp spec 116, part I, T043, T044; Peter,
   2026-12-14): the build puts them beside the pages (tools/packages/, scripts/tool-index.mjs), with index.js, which says
   which there are, of which set, with what each package's tool.json and settings schema say. The program, the online
   version's worker and the shared view of a collaboration load each package's service side as a version a project runs
   in place of a tool is (src/core/service/workspace/tool-loading.ts), and make each set of them as its gatherers would
   (setOfPackages), so that none of them carries the code of a tool; each of them gives the sets (its tools-given.ts).
   The administration portal's tools and the base's are loaded at the version Plicea comes with, and a project runs no
   other version of them. */
import {
  faceOwner,
  lendFaces,
  lendFor,
  setOfPackages,
  type LoadedTool,
  type Statements,
  type ToolPackage,
} from './loaded';
import type { GivenTools } from './set';
import type { FolderReader } from './disk';

/* where the packages are, among the files the pages are served with */
export const PACKAGES = 'tools/packages';
/* the module that says which packages there are */
export const PACKAGE_INDEX = 'index.js';
/* the module that says what a page knows of each before it loads it (src/tools/_client/page-packages.ts) */
export const PAGE_INDEX = 'page.js';

/* what index.js holds (scripts/tool-index.mjs) */
export interface PackageIndex {
  readonly tools: readonly {
    readonly tool: string;
    readonly package: string;
    /* its set, as its folder below src/tools/ */
    readonly set: string;
    readonly settingsSchema?: string;
  }[];
  readonly commonSchemas?: readonly string[];
  /* what the tool.json of each package says, by the folder of its package */
  readonly said: Readonly<Record<string, ToolPackage>>;
  /* the settings schemas, by their path */
  readonly schemas: Readonly<Record<string, object>>;
}

/* what the service side of a package holds (scripts/tool-package.mjs) */
export type ServiceSide = Partial<Omit<LoadedTool, 'package' | 'shared'>> & {
  tool?: LoadedTool['shared'];
  /* the public faces it offers other tools, by the name they import them by */
  faces?: Readonly<Record<string, object>>;
};

/* how a tool answers the services of the storage contract, with what the program hands it (StoreHost of
   src/tools/_service/store-host.ts, which only the program and the worker know: the shared view serves nothing) */
type Serve<Host = never> = (host: Host) => void;

/* the sets each folder of src/tools/ is part of: the user portal's, the administration portal's and the base */
const SET_OF: Readonly<Record<string, keyof Omit<GivenTools, 'readers'>>> = {
  'adp-users': 'user',
  github: 'user',
  'adp-admin': 'admin',
  base: 'base',
  ide: 'base',
};

/* Runs a module of the packages by its path below PACKAGES: the program from the files it serves, a page and the
   online version's worker from the site. */
export type PackageModule = (path: string) => Promise<unknown>;

/* Loads the tools of every set from their packages: the sets, what each tool says of itself, which a project that runs
   a version of a tool of its own takes the others of, the readers of folders and the services of the storage contract
   the tools answer, where it serves them (serving: the program and the online version's worker, never a page). A
   package that cannot be read stops the start: it is part of Plicea. The modules a package's
   service side takes of Plicea are lent first (lendModules). */
export async function packagedSet<Host = never>(
  module: PackageModule,
  { serving = false }: { readonly serving?: boolean } = {},
): Promise<{
  sets: Required<Omit<GivenTools, 'readers'>>;
  statements: Statements;
  readers: Readonly<Record<string, FolderReader<unknown>>>;
  serves: readonly Serve<Host>[];
}> {
  const index = ((await module(PACKAGE_INDEX)) as { default: PackageIndex }).default;
  const schemaOf = (path: string): object => {
    const schema = index.schemas[path];
    if (!schema) throw new Error(`The packages have no ${path}`);
    return schema;
  };
  /* the service side of each package, loaded once: what it takes of what Plicea lends first (the shared view lends it
     only when a package needs it), and the public faces of other tools from their packages (lendFaces) */
  const sides = new Map<string, () => Promise<ServiceSide>>();
  for (const one of index.tools) {
    const said = index.said[one.package];
    let coming: Promise<ServiceSide> | undefined;
    sides.set(one.tool, () => {
      coming ??= (async () => {
        if (!said?.service) throw new Error(`${one.tool} has no code for the service`);
        await lendFor(said.imports?.service);
        return (await module(`${one.package}${said.service}`)) as ServiceSide;
      })();
      return coming;
    });
  }
  lendFaces(name => {
    const side = sides.get(faceOwner(name) ?? '');
    return side ? side().then(made => made.faces?.[name]) : undefined;
  });
  const loaded = await Promise.all(
    index.tools.map(async (one): Promise<{ set: string; tool: LoadedTool; serve?: Serve<Host> }> => {
      const made = await sides.get(one.tool)!();
      const said = index.said[one.package]!;
      let serve: Serve<Host> | undefined;
      if (serving && said.serve) {
        await lendFor(said.imports?.serve);
        ({ serve } = (await module(`${one.package}${said.serve}`)) as { serve?: Serve<Host> });
        if (!serve) throw new Error(`The services of ${one.tool} serve nothing`);
      }
      if (!made.tool) throw new Error(`The service of ${one.tool} says no tool`);
      return {
        set: one.set,
        tool: {
          package: index.said[one.package]!,
          shared: made.tool,
          ...(made.service ? { service: made.service } : {}),
          ...(made.reads ? { reads: made.reads } : {}),
          ...(made.reader ? { reader: made.reader } : {}),
        },
        ...(serve ? { serve } : {}),
      };
    }),
  );
  const setOf = (one: { set: string }) => {
    const set = SET_OF[one.set];
    if (!set) throw new Error(`The packages have tools of ${one.set}, which is no set of Plicea`);
    return set;
  };
  const made = (set: 'user' | 'admin' | 'base') =>
    setOfPackages(
      loaded.filter(one => setOf(one) === set).map(one => one.tool),
      {
        /* the schemas the settings schemas of the tools are made of, which the user portal's set holds */
        common: set === 'user' ? (index.commonSchemas ?? []).map(schemaOf) : [],
        of: index.tools.flatMap(one =>
          one.settingsSchema && setOf(one) === set ? [schemaOf(one.settingsSchema)] : [],
        ),
      },
    );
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
