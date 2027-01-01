/* What a file may import, by where it is and where the import leads (checks.mjs). Every rule is of one import: when it
   is broken, and what is said of it. A new rule is a line of RULES. */
import {
  CLONE_WORKER,
  CONTRACT,
  HTML_READERS,
  PLAIN_HELPERS,
  RELAY,
  SYMBOLS,
  TOOL_SIDE,
  disk,
  foundAt,
  git,
  importedIn,
  inCode,
  inToolFolder,
  isBackendTool,
  isProgram,
  isTool,
  isToolFolder,
  reachedBy,
} from './checks-shared.mjs';

/* The administration portal is drawn by what the user portal is drawn by (spec 101, SC-008): what both use is in a
   folder both read (src/core/client/portal/), and the portal's own folder holds what is its own. So nothing there imports from a page of the user
   portal, and no file there has the text of a file elsewhere, its comments and its blank space aside. */
export const admin = 'src/core/client/admin/';
const USER_PAGES = [
  'src/core/client/ide/',
  'src/core/client/projects/',
  'src/core/client/login/',
  'src/core/client/wizard/',
];

/* what the page may import of the tools: the contracts of the catalogue */
const GATHERER = /^src\/core\/(platform|loader)\/|^src\/tools\/[\w-]+(\.ts)?$/;
/* What is made of the tools' folders while a bundle is made (scripts/tools.mjs, plicea:tools and the rest), and who
   may import it (etalii.adp spec 110, FR-020, contracts/checks.md "Gatherers"; Peter, 2026-12-15): the modules that
   give an entry point its tools (their tools-given.ts, tools-packaged.ts, page-tools-given.ts), which hand them to the
   shared code (src/core/loader/set.ts). Every other module reads the sets as it is given them, so that a set it was not made
   with is no import of it. A type is no import of a module. */
const MADE = 'plicea:';
/* Plicea's own sources as texts (scripts/plicea-sources.mjs): no set of tools, and what the Tool builder's worker reads */
const SOURCES = 'plicea:sources';
export const GIVES_TOOLS =
  /^src\/core\/(service\/workspace\/tools|service\/workspace\/checks\/worker|client\/worker|client\/portal|client\/collaborate)\/tools-given\.ts$|^src\/core\/service\/workspace\/tools\/tools-packaged\.ts$|^src\/core\/client\/portal\/(tools-loaded|page-tools-given)\.ts$|^src\/core\/client\/(ide|admin|collaborate)\/main\.ts$/;
/* whether the statement an import is in takes types alone */
const typesOnly = (text, at) => {
  const before = '\n' + text.slice(0, at);
  const start = Math.max(before.lastIndexOf('\nimport '), before.lastIndexOf('\nexport '));
  return /^\n(import|export)\s+type\b/.test(before.slice(start, start + 20));
};
/* a tool's own tests (src/tools/<set>/<tool>/tests/) use the shared tests' helpers through test/support/ alone
   (etalii.adp spec 110, FR-030, contracts/checks.md "Tests"), so that a shared test can change without a tool's */
const TOOL_TEST = /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\/tests\//;
/* A tool's public face (etalii.adp spec 110, FR-027, contracts/checks.md "Public face"): another tool imports of it only
   its public.ts, what both sides may use, and its client/public.ts and service/public.ts, what only a page or only the
   service may use, and its disk/public.ts, what the form of a project on disk may use (a system tool's, etalii.adp
   spec 116, part D), so that what a tool keeps to itself can change without another tool's changing. What several tools
   share is a tool of its own, without a kind (library-geo, library-graph-query), which they need and use through its
   public face as any other; no folder of a set starts with _ (sharedFoldersIn). */
const TOOL_OF = /^src\/tools\/(external\/github|[\w-]+)\/([\w-]+)\//;
const toolOf = file => {
  const m = TOOL_OF.exec(file);
  return m && !m[1].startsWith('_') && !(m[1] === 'base' && m[2] === 'library-designers')
    ? { set: m[1], folder: m[2] }
    : undefined;
};
/* The generic designers (etalii.adp spec 110, FR-024, src/tools/base/library-designers/<name>/): building blocks no set owns, which
   every tool and the page's own text editor may import, and which reach the page through the tool contract alone and
   import no tool. */
const DESIGNERS = 'src/tools/base/library-designers/';
const PUBLIC_FACE = /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\/((client|service|disk)\/)?public(\.ts)?$/;
/* The protocol of a collaboration (spec 102): what the IDE's collaboration (src/tools/ide/ide-collaboration/) offers
   the tools, and collaborate's page side drives through it (etalii.adp spec 116, part C), but its connection
   (channel.ts), which the page loads and hands it (etalii.adp spec 113) */
const COLLABORATE_PAGE = 'src/tools/ide/ide-collaboration/';
const COLLABORATE_PROTOCOL = /^src\/core\/storage\/collaborate\/(?!channel$)[\w/-]+$/;
const SYMBOLS_READ = /^src\/core\/(storage\/text|client\/portal\/symbols)(\.ts)?$/;
/* The page sides of the IDE's git and commit (src/tools/ide/ide-git/, ide-commit/): system tools, which read what the
   storage says of changes, refusals, remotes and times as the kit did, since the kit no longer lends a tool the storage (etalii.adp spec 116, part G) */
const GIT_PAGE = /^src\/tools\/ide\/ide-(git|commit)\/client\//;
const GIT_PAGE_READ = /^src\/core\/storage\/(text|remotes|changes|backend)(\.ts)?$/;
const symbolsFace = reached => reached.startsWith(SYMBOLS) && PUBLIC_FACE.test(reached);
/* The tool kit takes the page's primitives (elements, dragging, keys, popups) from page-base alone, the one module of
   the page a tool draws with (etalii.adp spec 116, FR-020, part G) */
const KIT = 'src/core/client/portal/tool/kit.ts';
const PAGE_PRIMITIVE = /^src\/core\/client\/portal\/(dom|drag|keys|dialogs\/popups)(\/[\w-]+)?(\.tsx?)?$/;
/* what a tool may import of the page: the kit, and the contract; and the records, which know no page: a failure that is
   let go is written down there (ADP-RUNTIME-006) */
const TOOL_SIDE_OPEN = /^src\/core\/(client\/(portal\/tool\/kit|contract\/[\w-]+)|log)(\.ts)?$/;
/* The host (etalii.adp spec 110, FR-032, contracts/checks.md "Host"): the page hands it to a tool where it calls one,
   so no module of a tool, of a designer or of the tools' kit holds one to be imported, and the page's own, tool-host.ts,
   is imported by the page alone */
const TOOL_HOST = 'src/core/client/portal/ide/tool-host';
const HOLDS_HOST = /^export (?:const|let|var|function) (?:host|toolHost)\b/m;

/* a tool's page side that imports nothing it may not: the files of the tools, what is open to all of them, and what a
   system tool may read besides */
const toolMay = (file, reached) =>
  isToolFolder(reached) ||
  TOOL_SIDE_OPEN.test(reached) ||
  (file.startsWith(SYMBOLS) && SYMBOLS_READ.test(reached)) ||
  (GIT_PAGE.test(file) && GIT_PAGE_READ.test(reached)) ||
  (file.startsWith(COLLABORATE_PAGE) && COLLABORATE_PROTOCOL.test(reached.replace(/\.tsx?$/, '')));
/* whether a file is no tool's, nor the program's, which may reach the tools where they are */
const isShared = file => inCode(file) && !isToolFolder(file) && !isProgram(file);
/* the files of the tools the page reaches directly */
const pageMay = reached => GATHERER.test(reached) || reached.startsWith(DESIGNERS) || reached.startsWith(SYMBOLS);
/* whether an import leads from one tool to another */
export const between = (from, to) => from && to && (from.set !== to.set || from.folder !== to.folder);
/* whether a file is of the page itself, and not of the worker of a clone, which is the program */
const isWindow = file => file.startsWith('src/core/client/') && !file.startsWith(CLONE_WORKER);

/* The rules, in the order they are said: broken is asked of one import, with the file it is in, what it names (named),
   the module that is (reached, empty for a package) and the tools the two are of (from, to). */
const RULES = [
  {
    broken: ({ file, reached }) => !file.startsWith(CLONE_WORKER) && !isProgram(file) && isProgram(reached),
    says: ({ named }) => `a page imports ${named}, which is the program's; no page holds it`,
  },
  {
    broken: ({ file, reached }) => file.startsWith(admin) && USER_PAGES.some(page => (reached + '/').startsWith(page)),
    says: ({ named }) =>
      `the administration portal imports ${named}, a page of the user portal; what both use is in a folder both read (src/core/client/portal/)`,
  },
  {
    broken: ({ file, named, reached }) => isTool(file) && named.startsWith('.') && !toolMay(file, reached),
    says: ({ named }) =>
      `a tool imports ${named}; a tool reaches the page through the host it is handed, and src/core/client/portal/tool/kit and src/core/client/contract/`,
  },
  {
    broken: ({ file, reached }) => file === KIT && PAGE_PRIMITIVE.test(reached),
    says: ({ named }) => `the kit imports ${named}; it hands the tools the page's primitives through page-base alone`,
  },
  {
    broken: ({ file, reached }) => reached.replace(/\.ts$/, '') === TOOL_HOST && !file.startsWith('src/core/client/'),
    says: ({ named }) => `imports ${named}, the page's host; the page hands it to a tool where it calls one`,
  },
  {
    /* Plicea's own sources as texts (scripts/plicea-sources.mjs) are no set of tools: the tool that reads them imports them */
    broken: ({ file, text, index, named }) =>
      named !== 'plicea:sources' &&
      named !== SOURCES &&
      named.startsWith(MADE) &&
      inCode(file) &&
      !GIVES_TOOLS.test(file) &&
      !typesOnly(text, index),
    says: ({ named }) =>
      `imports ${named}, which is made of the tools' folders; the shared code reads the sets it is given (src/core/loader/set.ts), and only a module that gives an entry point its tools imports it (its tools-given.ts)`,
  },
  {
    broken: ({ file, reached }) =>
      TOOL_TEST.test(file) && reached.startsWith('test/') && !reached.startsWith('test/support/'),
    says: ({ named }) =>
      `a test of a tool imports ${named}; a tool's tests use the shared tests' helpers through test/support/ alone`,
  },
  {
    broken: ({ from, to, reached }) => between(from, to) && !PUBLIC_FACE.test(reached),
    says: ({ named }) =>
      `imports ${named}, a file another tool keeps to itself; a tool uses another through its public.ts (or client/public.ts, service/public.ts), and what several share is a tool of its own`,
  },
  {
    broken: ({ file, to, reached }) => file.startsWith(DESIGNERS) && to && !symbolsFace(reached),
    says: ({ named }) =>
      `a designer imports ${named}, of a tool; a designer is what tools are built from, and imports none of them`,
  },
  {
    /* the form of a project on disk (src/core/disk/, etalii.adp spec 110, FR-034, contracts/checks.md "Form on disk")
       is read by the page's storage, the program, the worker of a clone and the tools' forms on disk, and itself knows
       none of them: no page and no tool's page side imports it, and it imports nothing of the service, as the rule of
       the form's own imports holds (checks-form.mjs) */
    broken: ({ file, reached }) =>
      reached.startsWith(disk) && !file.startsWith(disk) && (isWindow(file) || isTool(file)),
    says: ({ named }) =>
      `imports ${named}, the form of a project on disk; the page reaches it through the storage, and a tool through its disk/ folder`,
  },
  {
    broken: ({ file, reached }) =>
      CONTRACT.test(file) && reached.startsWith('src/core/client/') && !CONTRACT.test(reached),
    says: ({ named }) =>
      `the contract imports ${named}, of the page; its types are its own (src/core/client/contract/types.ts) and the page implements them`,
  },
  {
    broken: ({ file, reached }) => isShared(file) && isToolFolder(reached) && !pageMay(reached),
    says: ({ named }) =>
      `the page imports ${named}, a file of a tool; the page reaches a tool through the sets it is given and the tools it loads (src/core/loader/set.ts, src/core/loader/client/page-tools.ts)`,
  },
  {
    broken: ({ file, named, reached }) => file.startsWith(RELAY) && named.startsWith('.') && !reached.startsWith(RELAY),
    says: ({ named }) => `the relay imports ${named}; it is deployed on its own and holds nothing of Plicea's`,
  },
  {
    broken: ({ file, reached }) =>
      (file.startsWith(CLONE_WORKER) || file.startsWith(git)) &&
      !PLAIN_HELPERS.includes(reached) &&
      (reached.startsWith('src/core/client/portal/ide/') || (inToolFolder(reached) && !isBackendTool(reached))),
    says: ({ file, named }) =>
      `${file.startsWith(git) ? 'git' : 'the worker of a clone'} imports ${named}; it runs the program's service, not the IDE's window`,
  },
  {
    /* the worker of a clone is the program, which reads the web pages of its folders as on a computer */
    broken: ({ file, reached }) =>
      HTML_READERS.includes(reached.replace(/\.ts$/, '')) &&
      !HTML_READERS.slice(1).includes(file.replace(/\.ts$/, '')) &&
      !file.startsWith(CLONE_WORKER) &&
      !isProgram(file),
    says: ({ named }) => `a page imports ${named}, which reads HTML with a parser for Node; no page holds it`,
  },
];

/* the host, held by a module for others to import */
export function hostsIn({ file, text }) {
  return (isToolFolder(file) || file.startsWith(TOOL_SIDE) || CONTRACT.test(file)) && HOLDS_HOST.test(text)
    ? [
        foundAt(
          file,
          text,
          text.search(HOLDS_HOST),
          'holds a host for others to import; the page hands its host to a tool where it calls one',
        ),
      ]
    : [];
}
/* the imports of a file that break a rule */
export function importsIn({ file, text }) {
  const from = toolOf(file);
  return importedIn(text).flatMap(({ index, named }) => {
    const reached = reachedBy(file, named);
    const one = { file, text, index, named, reached, from, to: toolOf(reached + '/') };
    return RULES.filter(rule => rule.broken(one)).map(rule => foundAt(file, text, index, rule.says(one)));
  });
}
