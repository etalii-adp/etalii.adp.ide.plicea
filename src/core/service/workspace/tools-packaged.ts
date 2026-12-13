/* The tool sets the program runs with (etalii.adp spec 110, FR-020, src/tools/set.ts), where it takes the tools of the
   user portal from their packages (etalii.adp spec 116, part I, T043): the administration portal's set and the base
   set as it comes with them, and the user portal's made of the packages the build put beside the pages
   (tools/packages/, scripts/tool-index.mjs), each loaded as a version a project runs in place of a tool is
   (tool-loading.ts). The program imports no code of a tool of the user portal: adp-workspace.ts gives the sets this
   answers before it starts. tools-given.ts gives the bundled sets, which the unit tests run with. */
import '../common/catalogue/icons-given';
import { provideTools, type GivenTools } from '../../../tools/set';
import { SET as ADMIN } from '../../../tools/adp-admin/_service/tools-set.generated';
import { SET as BASE } from '../../../tools/base/_service/tools-set.generated';
import { SERVES as ADMIN_SERVES } from '../../../tools/adp-admin/_service/tools-serve.generated';
import { SERVES as BASE_SERVES } from '../../../tools/base/_service/tools-serve.generated';
import { NAMED as ADMIN_NAMED } from '../../../tools/adp-admin/tools-statements.generated';
import { NAMED as BASE_NAMED } from '../../../tools/base/tools-statements.generated';
import { MODULES } from '../../../tools/_service/tools-modules.generated';
import {
  lendModules,
  PACKAGE_FILE,
  setOfPackages,
  type LoadedTool,
  type Statements,
  type ToolPackage,
} from '../../../tools/loaded';
import { provideStores } from './store-host';

/* where the packages are, among the files the program serves */
export const PACKAGES = 'tools/packages';

/* what the index of the packages says (scripts/tool-index.mjs) */
interface PackageIndex {
  readonly tools: readonly { readonly tool: string; readonly package: string; readonly settingsSchema?: string }[];
  readonly commonSchemas?: readonly string[];
}

/* what the service side of a package holds (scripts/tool-package.mjs) */
type ServiceSide = Partial<Omit<LoadedTool, 'package' | 'shared'>> & { tool?: LoadedTool['shared'] };

/* Loads the user portal's tools from their packages, read by their path among the files the program serves, and gives
   the sets: answers them with what each tool of the user portal says of itself, which a project that runs a version of
   a tool of its own takes the others of. A package that cannot be read stops the program: it is part of it. */
export async function packagedTools(
  fileOf: (path: string) => Buffer | undefined,
): Promise<{ tools: GivenTools; statements: Statements }> {
  const json = <T>(path: string): T => {
    const file = fileOf(`${PACKAGES}/${path}`);
    if (!file) throw new Error(`The program has no ${PACKAGES}/${path}: it was built without its tools`);
    return JSON.parse(file.toString('utf8')) as T;
  };
  const index = json<PackageIndex>('index.json');
  const loaded: LoadedTool[] = [];
  const schemas: object[] = [];
  for (const one of index.tools) {
    const said = json<ToolPackage>(`${one.package}${PACKAGE_FILE}`);
    if (!said.service) throw new Error(`${one.tool} has no code for the service`);
    const code = fileOf(`${PACKAGES}/${one.package}${said.service}`);
    if (!code) throw new Error(`The program has no service of ${one.tool}`);
    const made = (await import(`data:text/javascript;base64,${code.toString('base64')}`)) as ServiceSide;
    if (!made.tool) throw new Error(`The service of ${one.tool} says no tool`);
    loaded.push({
      package: said,
      shared: made.tool,
      ...(made.service ? { service: made.service } : {}),
      ...(made.reads ? { reads: made.reads } : {}),
      ...(made.reader ? { reader: made.reader } : {}),
    });
    if (one.settingsSchema) schemas.push(json<object>(one.settingsSchema));
  }
  const { set, statements, readers } = setOfPackages(loaded, {
    common: (index.commonSchemas ?? []).map(name => json<object>(name)),
    of: schemas,
  });
  const tools: GivenTools = { user: set, admin: ADMIN, base: BASE, readers };
  provideTools(tools);
  return { tools, statements: { ...statements, named: { ...statements.named, ...ADMIN_NAMED, ...BASE_NAMED } } };
}

/* what the service side of a package asks of Plicea's own (src/tools/loaded.ts), lent before any package is loaded */
lendModules(MODULES);
provideStores([...ADMIN_SERVES, ...BASE_SERVES]);
