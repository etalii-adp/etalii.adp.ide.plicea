/* What the checks of the build go by (checks.mjs): where the parts of Plicea are, which files are of which part, and
   how a source is read for its imports. */
import { posix } from 'node:path';
import { statementsIn } from './statements.mjs';

export const src = 'src/core';
/* the code of Plicea: its core, its tools, and the program that is started (src/service/) */
export const SERVICE = 'src/service/';
export const inCode = file => file.startsWith('src/core/') || file.startsWith('src/tools/') || file.startsWith(SERVICE);
export const storage = 'src/core/storage/';
/* The tools are in src/tools/: a set of them in src/tools/<set>/, a tool in src/tools/<set>/<tool>/. What the page
   alone reads is in a client/ folder, what the service alone reads in a service/ folder, and what both read beside
   them: a tool's form on disk (disk/) and the shape of its document (document.ts). The contracts every tool goes by
   are no tool's, and are in the core (src/core/platform/, src/core/loader/). */
export const tools = 'src/tools/';
/* the tools' files that are behind the storage: of the service, and of the form of a project on disk */
const BACKEND_TOOL =
  /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\/((disk|service)\/|kind\.ts$)|^src\/core\/(platform\/(service\/|(disk|git-state)(\.ts)?$)|loader\/(service\/|(readers|set)(\.ts)?$))/;
export const isBackendTool = file => BACKEND_TOOL.test(file);
/* the check that a value is there instead of `!` (ADP-SAFETY-006), a value of no known type as a text, a record without
   one of its keys, and the shapes of what an .adp file holds: every part of the code may use them */
export const PLAIN_HELPERS = ['present', 'texts/as-text', 'drop', 'fields', 'adp-file', 'texts/repeated'].map(
  name => 'src/core/platform/' + name,
);
/* the contracts of the catalogue every tool and the page go by */
const CATALOGUE_CONTRACT =
  /^src\/core\/(platform\/(kind|formerly|starting|texts\/order|client\/[\w-]+)|loader\/client\/[\w-]+)(\.ts)?$/;
/* What every tool goes by, which is no tool: the platform, what a tool declares itself with and is handed
   (src/core/platform/), and the loader, which finds the tools, loads them and gives them to the page and the service
   (src/core/loader/). They were src/tools' own files until they moved into the core, and the rules hold them as they
   held them there. */
const PLATFORM = 'src/core/platform/';
const LOADER = 'src/core/loader/';
const isContract = file => file.startsWith(PLATFORM) || file.startsWith(LOADER);
/* what is behind the storage, the service: the backends, the form of a project on disk, the tools' files of the
   service and the program */
export const service = 'src/core/service/';
/* git, in every way Plicea has it (src/core/git/): the program's git on a computer (program/), the same rows answered
   in a browser (browser/), and
   the differences and merges of texts all of them and the pages share (diff/), which holds nothing of where it runs */
export const git = 'src/core/git/';
export const gitDiff = git + 'diff/';
export const GIT_BROWSER = git + 'browser/';
export const behind = file =>
  file.startsWith(storage) ||
  file.startsWith(service) ||
  file.startsWith(git) ||
  file.startsWith('src/core/disk/') ||
  file.startsWith(SERVICE) ||
  isBackendTool(file);
/* what holds the example data */
export const example = 'src/core/service/example/';
/* what the build writes: the code of the contract, and the example data as its YAML files have it */
export const written = [storage + 'gen/', example + 'gen/'];

/* The form of a project on disk is read and written by the program on a computer and by the program in a worker
   of a page alike, so its modules know neither: they import each other, the rules and the ids both sides go by, and the reader
   of YAML. Nothing of Node, of a browser's page or of a backend. The shape of a document that is kept in the form
   itself (a knowledge table) is the shape its tool has, so that one may be imported, as a type and as nothing else.

   One module of the form reads HTML, with a parser that is for Node (spec 099, research R4): it alone imports the
   parser, the program and the build import it, and no page does, so that no page's bundle holds the parser. */
export const disk = 'src/core/disk/';
/* A tool provides the form of its documents in the disk/ folder of its folder
   (src/tools/<set>/<tool>/disk/), with the contract it implements (src/core/platform/disk.ts), and its kind beside it
   (src/tools/<set>/<tool>/kind.ts); the tool's statement (its tool.ts) names it: that is of the form too, and imports
   what the form's own modules import, and the modules of the form. */
const TOOL_DISK = /^src\/tools\/(?:external\/github|[\w-]+)\/([\w-]+\/disk\/|[\w-]+\/(tool|kind)\.ts$)/;
export const DISK_CONTRACT = 'src/core/platform/disk';
export const isForm = file => file.startsWith(disk) || TOOL_DISK.test(file);

/* The program on a person's computer is built from src/core/service/workspace/, behind the storage like the backends,
   and started by src/service/ (its entry point, its arguments, its HTTP server and its log). It imports what the pages
   are made of; a page imports nothing of it, so that no page holds what reads a disk or keeps an account (research
   R15). The program itself is no page, so what holds a page is not asked of it. */
export const program = 'src/core/service/workspace';
/* the program's git, its Git store, and the runner that answers git's rows in the worker of a clone are the program's
   too */
/* the port is the program's too: what git is asked, by whatever answers it (etalii.adp spec 109) */
const PROGRAM_GIT = [git + 'program', git + 'browser', git + 'port', git + 'port.ts'];
/* and so is the Git store, which the git-storage tool serves, with what the program hands what tools serve
   (etalii.adp spec 113) */
export const GIT_STORE = tools + 'base/git-storage/service';
/* and so is what links items of documents, which the ide-links tool serves with the program's documents */
export const LINKS_STORE = tools + 'ide/ide-links/service';
/* and the faces of the IDE's git and of its files, processes and network that the Git store reaches git and the disk
   through (etalii.adp spec 116, part E) */
const PROGRAM_FACES = [tools + 'ide/ide-git/service', tools + 'ide/ide-io/service'];
const STORE_TOOLS = [GIT_STORE, LINKS_STORE, PLATFORM + 'service/store-host.ts', ...PROGRAM_FACES];
/* and so is what makes and reads the example archive, which the build and the worker do and no page (spec 109) */
const EXAMPLE_ARCHIVE = ['src/core/service/examples-archive.ts', 'src/core/service/examples-history.ts'];
const programs = [program, SERVICE.slice(0, -1), ...PROGRAM_GIT, ...STORE_TOOLS, ...EXAMPLE_ARCHIVE];
export const isProgram = file => programs.some(folder => file === folder || file.startsWith(folder + '/'));

/* The contract between the page and its tools (src/core/client/contract/contract.ts), held in both directions. A tool's folder
   is handed the host where the page calls it (what it asks of the page), and imports src/core/client/portal/tool/kit (what it is
   built from, holding nothing of the window) and src/core/client/contract/ (the types of both), the contracts of the
   catalogue (src/core/platform/, src/core/loader/), the folders of tools, and packages: nothing else of the page. The
   page reaches a tool only through the tool sets as it makes them of the packages (src/core/loader/client/page-tools.ts),
   or, in the tests, of the tools' folders while they are bundled (plicea:page-tools). What kit and host import, to the end, holds nothing of the window (toolSideIn). */
export const TOOL_SIDE = 'src/core/client/portal/tool/';
/* the tools' files of the page: all of src/tools/ that is not behind the storage */
export const isTool = file => isToolFolder(file) && !isBackendTool(file);
/* the files of the tools, of the page and of the service */
export const isToolFolder = file => file.startsWith(tools) || isContract(file);
/* The relay to GitHub's git service (spec 105) is deployed on its own: it imports nothing of the pages or the
   program. The worker that holds a clone in the browser runs the program's service, not the IDE's window: it imports
   the program, which no page does, and nothing of src/core/client/portal/ide/ or of a tool's folder. */
export const RELAY = 'src/collaboration-relay/';
export const CLONE_WORKER = 'src/core/client/worker/';
/* the folders of the tools themselves, as against the contracts every tool and the page's catalogue go by
   (src/core/platform/kind.ts, src/core/platform/starting.ts, src/core/platform/client/, src/core/loader/client/) */
export const inToolFolder = file => isToolFolder(file) && !CATALOGUE_CONTRACT.test(file);

/* the contract and its vocabulary are defined here and implemented by the page, so they import nothing of the page,
   not even its types (the second architecture review, recommendation 4) */
export const CONTRACT = /^src\/core\/client\/contract\/[\w-]+(\.ts)?$/;

/* The symbols of the IDE (src/tools/ide/ide-symbols/): a system tool, which the page, the kit, the generic designers
   draw with as the tools do, since a menu, the title bar and the Explorer draw icons before any tool
   is gathered. It is the one tool the page imports directly; a designer imports only its public face; and of the page it reads the arithmetic of a text (an icon's circles) besides the kit. */
export const SYMBOLS = 'src/tools/ide/ide-symbols/';

/* the modules that read HTML */
export const HTML_READER = 'src/tools/adp-users/web-page/disk/html';
/* and what hands it on to the program */
export const HTML_READERS = [HTML_READER, 'src/core/loader/readers'];
export const HTML_PARSER = 'parse5';

/* the folder of a tool */
export const OWN_FOLDER = /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\//;

/* a source without its comments, with every line still on its own line number */
export const bare = text =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' '))
    .replace(/<!--[\s\S]*?-->/g, c => c.replace(/[^\n]/g, ' '));
export const lineOf = (text, at) => text.slice(0, at).split('\n').length;
/* a finding, said of the line of a file it is on */
export const foundAt = (file, text, index, message) => `${file}:${lineOf(text, index)}: ${message}`;
/* every module a text names, whichever way it imports it, and where */
const IMPORTED = /(?:from|import)\s+'([^']+)'|(?:import|require)\(\s*'([^']+)'\s*\)/g;
export const importedIn = text => [...text.matchAll(IMPORTED)].map(m => ({ index: m.index, named: m[1] ?? m[2] }));
/* the module an import of a file names, from here; one of a package is nowhere here */
export const reachedBy = (file, named) => (named.startsWith('.') ? posix.join(posix.dirname(file), named) : '');
const withoutEnding = path => path.replace(/\.(tsx?|mjs|js)$/, '');
/* the file among the texts that an import of a file is of */
export function resolvedIn(texts, from, named) {
  const path = reachedBy(from, named);
  return path
    ? [path, path + '.ts', path + '.tsx', path + '/index.ts'].find(candidate => candidate in texts)
    : undefined;
}
/* the imports of the modules of Plicea in a file, each with the module it reaches, without its ending */
export const reachesIn = (file, text) =>
  statementsIn(bare(text))
    .filter(one => one.module.startsWith('.'))
    .map(one => ({ ...one, reached: withoutEnding(reachedBy(file, one.module)) }));

/* What a check finds beside a list of what is still allowed, which only shrinks: what is on the list is not said, and
   what is on it and is no longer found is. */
export class Listed {
  found = [];
  #listed;
  #seen = new Set();
  constructor(listed) {
    this.#listed = new Set(listed);
  }
  note(pair, message) {
    this.#seen.add(pair);
    if (!this.#listed.has(pair)) {
      this.found.push(message);
    }
  }
  /* what was found, with what is said of the pairs that are to go from the list */
  end(gone) {
    return [...this.found, ...[...this.#listed].filter(pair => !this.#seen.has(pair)).map(pair => gone(pair))];
  }
}
