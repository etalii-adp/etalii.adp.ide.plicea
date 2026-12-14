/* The tools of the user portal as the build ships them, as packages (etalii.adp spec 116, part I, T043, T044): the
   build puts them beside the pages (tools/packages/, scripts/tool-index.mjs), with index.js, which says which there are
   with what each package's tool.json and settings schema say. The program, the online version's worker and the shared
   view of a collaboration load each package's service side as a version a project runs in place of a tool is
   (src/core/service/workspace/tool-loading.ts), and make the user portal's set of them as its gatherers would
   (setOfPackages); each of them gives the sets with the other sets it is made with (its tools-given.ts). */
import {
  faceOwner,
  lendFaces,
  lendFor,
  setOfPackages,
  type LoadedTool,
  type Statements,
  type ToolPackage,
} from './loaded';
import type { ToolSet } from './set';
import type { FolderReader } from './disk';

/* where the packages are, among the files the pages are served with */
export const PACKAGES = 'tools/packages';
/* the module that says which packages there are */
export const PACKAGE_INDEX = 'index.js';
/* the module that says what a page knows of each before it loads it (src/tools/_client/page-packages.ts) */
export const PAGE_INDEX = 'page.js';

/* what index.js holds (scripts/tool-index.mjs) */
export interface PackageIndex {
  readonly tools: readonly { readonly tool: string; readonly package: string; readonly settingsSchema?: string }[];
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

/* Runs a module of the packages by its path below PACKAGES: the program from the files it serves, a page and the
   online version's worker from the site. */
export type PackageModule = (path: string) => Promise<unknown>;

/* Loads the user portal's tools from their packages: its set, what each tool says of itself, which a project that runs
   a version of a tool of its own takes the others of, and the readers of its folders. A package that cannot be read
   stops the start: it is part of Plicea. The modules a package's service side takes of Plicea are lent first
   (lendModules). */
export async function packagedSet(
  module: PackageModule,
): Promise<{ set: ToolSet; statements: Statements; readers: Readonly<Record<string, FolderReader<unknown>>> }> {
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
    index.tools.map(async (one): Promise<LoadedTool> => {
      const made = await sides.get(one.tool)!();
      if (!made.tool) throw new Error(`The service of ${one.tool} says no tool`);
      return {
        package: index.said[one.package]!,
        shared: made.tool,
        ...(made.service ? { service: made.service } : {}),
        ...(made.reads ? { reads: made.reads } : {}),
        ...(made.reader ? { reader: made.reader } : {}),
      };
    }),
  );
  return setOfPackages(loaded, {
    common: (index.commonSchemas ?? []).map(schemaOf),
    of: index.tools.flatMap(one => (one.settingsSchema ? [schemaOf(one.settingsSchema)] : [])),
  });
}
