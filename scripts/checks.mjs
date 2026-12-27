/* What the build refuses before it builds: a page that reaches past the storage boundary, a page that imports from the
   program, a name of the example data anywhere but in the examples and its YAML files, a script that draws without a
   template, a template that holds state, a module of the form of a project on disk that leans on where it runs, and
   a page that imports the reader of HTML, a file of the administration portal that is a page of the user portal's
   or a copy of one, a tool that reaches into the page past its interface, and a declaration of a tool that the
   storage reads and that imports something of a page, the relay to GitHub that imports anything of Plicea's, and the
   worker of a clone that imports something of the IDE's window. */

import { readdir, readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { readText } from './files.mjs';
import { parse } from 'yaml';
import { exampleData, exampleNamed } from './example.mjs';
import { versionless, versionOf } from './tool-needs.mjs';
import { textOrder } from './order.mjs';
import { ofTypes, statementsIn } from './statements.mjs';
import { longIn } from './checks-long.mjs';
import { singleUsesIn } from './checks-single.mjs';

const src = 'src/core';
/* the code of Plicea: its core, its tools, and the program that is started (src/service/) */
const SERVICE = 'src/service/';
const inCode = file => file.startsWith('src/core/') || file.startsWith('src/tools/') || file.startsWith(SERVICE);
const storage = 'src/core/storage/';
/* The tools are in src/tools/: a set of them in src/tools/<set>/, a tool in src/tools/<set>/<tool>/. What the page
   alone reads is in a client/ folder, what the service alone reads in a service/ folder, and what both read beside
   them: a tool's form on disk (disk/) and the shape of its document (document.ts). The contracts every tool goes by
   are no tool's, and are in the core (src/core/platform/, src/core/loader/). */
const tools = 'src/tools/';
/* the tools' files that are behind the storage: of the service, and of the form of a project on disk */
const BACKEND_TOOL =
  /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\/((disk|service)\/|kind\.ts$)|^src\/core\/(platform\/(service\/|(disk|git-state)(\.ts)?$)|loader\/(service\/|(readers|set)(\.ts)?$))/;
const isBackendTool = file => BACKEND_TOOL.test(file);
/* the check that a value is there instead of `!` (ADP-SAFETY-006), a value of no known type as a text, a record without
   one of its keys, and the shapes of what an .adp file holds: every part of the code may use them */
const PLAIN_HELPERS = ['present', 'as-text', 'drop', 'adp-file'].map(name => 'src/core/platform/' + name);
/* the contracts of the catalogue every tool and the page go by */
const CATALOGUE_CONTRACT =
  /^src\/core\/(platform\/(kind|formerly|starting|order|client\/[\w-]+)|loader\/client\/[\w-]+)(\.ts)?$/;
/* What every tool goes by, which is no tool: the platform, what a tool declares itself with and is handed
   (src/core/platform/), and the loader, which finds the tools, loads them and gives them to the page and the service
   (src/core/loader/). They were src/tools' own files until they moved into the core, and the rules hold them as they
   held them there. */
const PLATFORM = 'src/core/platform/';
const LOADER = 'src/core/loader/';
const isContract = file => file.startsWith(PLATFORM) || file.startsWith(LOADER);
/* what is behind the storage, the service: the backends, the form of a project on disk, the tools' files of the
   service and the program */
const service = 'src/core/service/';
/* git, in every way Plicea has it (src/core/git/): the program's git on a computer (program/), the same rows answered
   in a browser (browser/), and
   the differences and merges of texts all of them and the pages share (diff/), which holds nothing of where it runs */
const git = 'src/core/git/';
const gitDiff = git + 'diff/';
const GIT_BROWSER = git + 'browser/';
/* where a row of git is run and what it wrote is read */
const GIT_READ = new Set([git + 'program/run.ts', git + 'program/answers.ts']);
const behind = file =>
  file.startsWith(storage) ||
  file.startsWith(service) ||
  file.startsWith(git) ||
  file.startsWith('src/core/disk/') ||
  file.startsWith(SERVICE) ||
  isBackendTool(file);
/* pages of their own that a tool writes as files, copied unchanged from where they are made: their scripts run in the
   page a person opens from the file, never in Plicea's, so what they draw is no template's */
const OWN_PAGES = new Set(['src/tools/adp-users/knowledge-causal-loop-visualization/client/flow-page/template.ts']);
const example = 'src/core/service/example/';
/* what the build writes: the code of the contract, and the example data as its YAML files have it */
const written = [storage + 'gen/', example + 'gen/'];

/* the tests of one tool, in the tests/ folder of its folder (src/tools/<set>/<tool>/tests/): they are no part of the
   pages, the storage or the program, and are held to none of their rules, as the tests of test/ are not */
const TOOL_TESTS = /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\/tests$/;

/* A tool's files are in the folder of its version (Peter, 2026-12-20): src/tools/<set>/<tool>/<version>/. The rules
   here are about a tool and its parts, whatever its version, so they read every file by where it is without that
   folder, src/tools/<set>/<tool>/..., and every relative import as it reads from there (versionless); what they find
   is said of the file where it really is. Nothing else here knows of versions. */
export { versionless };
const SPECIFIER = /(['"])(\.{1,2}\/[^'"\s]*)\1/g;
/* The texts with the version folders of tools taken out of every path and import, so that a check reads the tree as
   if each tool had one version; with the path each plain one stands for. */
export function versionlessTexts(texts) {
  const plain = {};
  const real = new Map();
  for (const [file, text] of Object.entries(texts)) {
    const at = versionless(file);
    real.set(at, file);
    plain[at] = text.replace(SPECIFIER, (whole, quote, named) => {
      const reached = versionless(posix.join(posix.dirname(file), named));
      let from = posix.relative(posix.dirname(at), reached);
      if (!from.startsWith('.')) {
        from = './' + from;
      }
      /* only a path that led through a version changes: every other text between quotes is left as it is */
      const same = posix.join(posix.dirname(at), named) === reached;
      return same ? whole : quote + from + (named.endsWith('/') ? '/' : '') + quote;
    });
  }
  return { texts: plain, real };
}

async function files(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = dir + '/' + entry.name;
    if (entry.isDirectory()) {
      if (!TOOL_TESTS.test(versionless(path))) {
        found.push(...(await files(path)));
      }
    } else if (/\.(tsx?|html|css)$/.test(entry.name)) {
      found.push(path);
    }
  }
  return found;
}
/* a source without its comments, with every line still on its own line number */
const bare = text =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' '))
    .replace(/<!--[\s\S]*?-->/g, c => c.replace(/[^\n]/g, ' '));
const lineOf = (text, at) => text.slice(0, at).split('\n').length;

/* What only the storage may use: what a browser keeps, and every way of reaching a network or another tab. A WebSocket
   that a sentence speaks of, as the name of the WebSocket Client does, is no use of one. */
const KEPT =
  /\b(localStorage|sessionStorage|indexedDB|(?<!\ba )WebSocket(?! Client\b)|BroadcastChannel|EventSource|XMLHttpRequest)\b|(?<![.\w])fetch\(|navigator\.(locks|storage|sendBeacon)/g;
/* The modules of the storage a page may import: the stores, what is kept in this browser, the making of ids, and what
   a page and the storage both go by: the rules of the hierarchy, and small things done to a text. */
/* what the kit alone reads of the storage besides: what the changelists and a push of every backend share, and a
   refusal, which it hands the tools that draw git's windows (etalii.adp spec 113) */
/* what the page sides of the IDE's git and commit read of the storage besides what is open (GIT_PAGE) */
const GIT_READS = new Set(['storage/changes', 'storage/backend']);
const OPEN = new Set([
  'storage',
  'storage/index',
  'storage/local',
  'storage/ids',
  'storage/rules',
  'storage/text',
  /* what a remote may be called and where it may go, and the addresses of the hosting services (spec 106) */
  'storage/remotes',
  /* a collaboration of a drawing, which the page hosts and draws (spec 102); its connection is loaded by the page */
  'storage/collaborate/host',
  'storage/collaborate/link',
  'storage/collaborate/protocol',
  'storage/collaborate/channel',
  'storage/collaborate/wire',
  'storage/collaborate/guest',
  /* the kinds it shares and how (a drawing, a mind map), and the shape of a shared document */
  'platform/service/sharing',
  'storage/collaborate/patch',
  /* the canvas of an area or a group as a shared document, which the page reads from its levels and writes to them */
  'storage/collaborate/canvas',
  /* what the checks found, as the page of a host names it for its guests */
  'storage/collaborate/findings',
]);
/* A part of an open module in the folder of its name (storage/rules/names-and-paths) is as open as the module. */
const opens = named =>
  OPEN.has(named) || (/^storage\/.+\//.test(named) && OPEN.has(named.slice(0, named.lastIndexOf('/'))));

/* The composition roots of the pages, the one place each that reaches behind the storage (modularity analysis F1):
   client/common/connect.ts picks the backend a visit uses, from the names of the backends, and loads it when the
   page connects; client/collaborate/shared-view.ts hands the shared view of a collaboration its own backend. They
   sit with the pages, above the storage and the service, so that the storage imports nothing of the service. */
const COMPOSES = new Map([
  ['src/core/client/common/connect.ts', new Set(['storage/backend', 'service/backends/names'])],
  [
    'src/core/client/collaborate/shared-view.ts',
    new Set(['service/backends/guest', 'service/backends/guest/scope', 'service/backends/worker']),
  ],
]);

/* the names the example data gives its projects, its people and its items, read from the examples and its YAML
   files */
export async function exampleNames() {
  const [{ workspace }, { people, settings }] = await Promise.all([exampleData(), exampleNamed()]);
  const names = new Set([...workspace.projects.map(p => p.name), workspace.user.name, ...people]);
  /* an item is named by the .adp of its folder, or by the entry of its file in the .adp of the folder it is in */
  for (const text of Object.values(settings)) {
    const read = parse(text, { uniqueKeys: false }) ?? {};
    for (const named of [read, ...(read.children ?? [])]) {
      if (named.name) {
        names.add(named.name);
      }
    }
  }
  /* a name of one common word says nothing about where it came from */
  return [...names].filter(n => /\s/.test(n));
}

const pattern = names =>
  new RegExp(
    '(?<![\\w-])(' +
      names
        .map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .sort((a, b) => b.length - a.length)
        .join('|') +
      ')(?![\\w-])',
    'g',
  );

/* What a script draws is in the template file beside it. A script that sets the HTML of an element itself draws without
   one. */
const DRAWN = /\.(innerHTML|outerHTML|insertAdjacentHTML)\b/g;
/* A template says what something looks like, and asks for what a click does through what it is handed. It holds no
   state and changes none: not the state of the page, not the storage, not what is open or drawn. */
const HELD = /^(?:.*\/)?(state|storage|open)$/;

/* The window's state and the parts that show it (etalii.adp spec 109, contracts/window-state.md): a part is drawn
   again when what it read changed, so nothing names a part to have it drawn, and the state is kept by the one effect
   of state.ts. The parts are registered by the shell; a lookup that waits for the storage says so to parts.ts. */
const PARTS = 'src/core/client/common/ide/parts.ts';
const PARTS_OPEN = new Set([PARTS, 'src/core/client/common/ide/shell.ts', 'src/core/client/common/ide/model.ts']);
const STATE = 'src/core/client/common/ide/state.ts';
const REPAINT = /(?<![\w.'"])(repaint\w*)\s*\(|import\s*\{[^}]*\b(repaint\w*)\b[^}]*\}\s*from/g;
const IMPORTS = /import\s*(?:type\s*)?\{([^}]*)\}\s*from\s+'(\.[^']*)'/g;
const reachedFrom = (file, named) => posix.join(posix.dirname(file), named).replace(/(\.tsx?)?$/, '.ts');
/* a function handed to part: from its name to the end of its body, by its braces */
const PART_DRAW = /\b(?:part|shown)\(\s*'[^']*'\s*,(?:\s*\[[^\]]*\]\s*,)?\s*\(\)\s*=>\s*\{/g;
const STATE_WRITE = /\bstate\.\w+\s*=(?!=)|\b(?:update|updateState|changes)\s*\(/;
function bodyAt(text, open) {
  let depth = 0;
  for (let at = open; at < text.length; at++) {
    if (text[at] === '{') {
      depth++;
    } else if (text[at] === '}' && --depth === 0) {
      return text.slice(open, at + 1);
    }
  }
  return text.slice(open);
}
function partFindings(file, text) {
  const found = [];
  if (!file.startsWith('src/core/client/') && !file.startsWith(tools)) {
    return found;
  }
  if (file !== PARTS) {
    for (const m of text.matchAll(REPAINT)) {
      found.push(
        `${file}:${lineOf(text, m.index)}: ${m[1] ?? m[2]} names a part to draw; a part is drawn again when what it read changed (contracts/window-state.md)`,
      );
    }
  }
  for (const m of text.matchAll(IMPORTS)) {
    const reached = reachedFrom(file, m[2]);
    if (reached === PARTS && !PARTS_OPEN.has(file)) {
      found.push(`${file}:${lineOf(text, m.index)}: parts.ts is imported outside the modules that register a part`);
    }
    if (reached === STATE && /(^|,)\s*keep\s*(,|$)/.test(m[1])) {
      found.push(
        `${file}:${lineOf(text, m.index)}: keep is imported from state.ts; the window's state is kept by its one effect`,
      );
    }
  }
  for (const m of text.matchAll(PART_DRAW)) {
    const body = bodyAt(text, m.index + m[0].length - 1);
    const write = body.match(STATE_WRITE);
    if (write) {
      found.push(
        `${file}:${lineOf(text, m.index + m[0].length - 1 + (write.index ?? 0))}: a part changes the window's state while it draws: ${write[0].trim()}`,
      );
    }
  }
  return found;
}

/* The form of a project on disk is read and written by the program on a computer and by the program in a worker
   of a page alike, so its modules know neither: they import each other, the rules and the ids both sides go by, and the reader
   of YAML. Nothing of Node, of a browser's page or of a backend. The shape of a document that is kept in the form
   itself (a knowledge table) is the shape its tool has, so that one may be imported, as a type and as nothing else.

   One module of the form reads HTML, with a parser that is for Node (spec 099, research R4): it alone imports the
   parser, the program and the build import it, and no page does, so that no page's bundle holds the parser. */
const disk = 'src/core/disk/';
/* A tool provides the form of its documents in the disk/ folder of its folder
   (src/tools/<set>/<tool>/disk/), with the contract it implements (src/core/platform/disk.ts), and its kind beside it
   (src/tools/<set>/<tool>/kind.ts); the tool's statement (its tool.ts) names it: that is of the form too, and imports
   what the form's own modules import, and the modules of the form. */
const TOOL_DISK = /^src\/tools\/(?:external\/github|[\w-]+)\/([\w-]+\/disk\/|[\w-]+\/(tool|kind)\.ts$)/;
const DISK_CONTRACT = 'src/core/platform/disk';
const isForm = file => file.startsWith(disk) || TOOL_DISK.test(file);
/* a module of the form, as an import names it: one of src/core/disk/, of a tool's disk/ folder, or its kind */
const FORM_MODULE =
  /^(src\/core\/disk\/[\w-]+|src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\/(disk\/[\w-]+|tool|kind))$/;
/* the packages a form may use: the reader of YAML, and @etalii/lark, which parses a grammar of a tool's file and knows
   neither Node nor a page either */
const FORM = /^(\.\/[\w-]+|\.\.\/(rules|ids)|yaml|@etalii\/lark)$/;
/* what a tool declares of itself (its kind, and its starter in its disk/ folder) goes by the contracts of the catalogue
   (src/core/platform/kind.ts, formerly.ts, starting.ts and client/), the sets and the system tools (src/core/loader/set.ts, system.ts) and the shape of the tool's document (src/tools/<set>/<tool>/document.ts),
   which hold nothing of Node or of a page either */
const CATALOGUE =
  /^(src\/core\/platform\/(kind|formerly|starting|client\/[\w-]+)|src\/core\/loader\/(system|set|documents|entry-keys|client\/[\w-]+)|src\/tools\/(base\/library-designers\/[\w-]+\/document|(?:external\/github\/)?[\w-]+\/[\w-]+\/document))$/;
const HTML_READER = 'src/tools/adp-users/web-page/disk/html';
/* and what hands it on to the program */
const HTML_READERS = [HTML_READER, 'src/core/loader/readers'];
const HTML_PARSER = 'parse5';
const SHAPES = /\bimport\s+type\s+\{[^}]*\}\s+from\s+'(\.\.\/)+(core\/)?(storage\/)?documents'/g;
/* the face of the IDE's hierarchy that the forms are written with (etalii.adp spec 116, part D), which re-exports the
   shapes of the documents as types alone */
const HIERARCHY_FORM = 'src/tools/ide/ide-hierarchy/disk/public.ts';
/* what a module of the form may import: a package and a module of the form, or a module the form goes by */
function formMay(file, named) {
  if (!named.startsWith('.')) {
    return FORM.test(named);
  }
  const reached = posix.join(posix.dirname(file), named).replace(/\.ts$/, '');
  return (
    FORM_MODULE.test(reached) ||
    reached === DISK_CONTRACT ||
    CATALOGUE.test(reached) ||
    reached === storage + 'rules' ||
    reached.startsWith(storage + 'rules/') ||
    reached === storage + 'ids' ||
    /* the one way every id is made (a ShortGuid), with which a starter names what it holds */
    reached === 'src/core/platform/ids' ||
    PLAIN_HELPERS.includes(reached) ||
    /* the one order names are kept in where they are written */
    reached === 'src/core/platform/order' ||
    /* the shapes of the documents, types alone, which the IDE's hierarchy hands the forms (etalii.adp spec 116) */
    (file === HIERARCHY_FORM && reached === storage + 'documents') ||
    reached === SYMBOLS + 'colours' ||
    reached === 'src/core/symbols'
  );
}
const IMPORTED = /(?:from|import)\s+'([^']+)'|(?:import|require)\(\s*'([^']+)'\s*\)/g;

/* The program on a person's computer is built from src/core/service/workspace/, behind the storage like the backends,
   and started by src/service/ (its entry point, its arguments, its HTTP server and its log). It imports what the pages
   are made of; a page imports nothing of it, so that no page holds what reads a disk or keeps an account (research
   R15). The program itself is no page, so what holds a page is not asked of it. */
const program = 'src/core/service/workspace';
/* the program's git, its Git store, and the runner that answers git's rows in the worker of a clone are the program's
   too */
/* the port is the program's too: what git is asked, by whatever answers it (etalii.adp spec 109) */
const PROGRAM_GIT = [git + 'program', git + 'browser', git + 'port', git + 'port.ts'];
/* and so is the Git store, which the git-storage tool serves, with what the program hands what tools serve
   (etalii.adp spec 113) */
const GIT_STORE = tools + 'base/git-storage/service';
/* and so is what links items of documents, which the ide-links tool serves with the program's documents */
const LINKS_STORE = tools + 'ide/ide-links/service';
/* and the faces of the IDE's git and of its files, processes and network that the Git store reaches git and the disk
   through (etalii.adp spec 116, part E) */
const PROGRAM_FACES = [tools + 'ide/ide-git/service', tools + 'ide/ide-io/service'];
const STORE_TOOLS = [GIT_STORE, LINKS_STORE, PLATFORM + 'service/store-host.ts', ...PROGRAM_FACES];
/* and so is what makes and reads the example archive, which the build and the worker do and no page (spec 109) */
const EXAMPLE_ARCHIVE = ['src/core/service/examples-archive.ts', 'src/core/service/examples-history.ts'];
const programs = [program, SERVICE.slice(0, -1), ...PROGRAM_GIT, ...STORE_TOOLS, ...EXAMPLE_ARCHIVE];
const isProgram = file => programs.some(folder => file === folder || file.startsWith(folder + '/'));
/* One server answers the storage contract (etalii.adp spec 109, FR-026, contracts/backends.md): a call of it is
   answered where the program registers it, in the program's stores and its Git store, and nowhere else. A backend
   carries calls there; it answers none itself. */
const ANSWERS = /\.on\(\s*([A-Z]\w*)\.method\.(\w+)/g;
const answersCalls = file =>
  file.startsWith(program + '/') || file.startsWith(GIT_STORE + '/') || file.startsWith(LINKS_STORE + '/');

/* The administration portal is drawn by what the user portal is drawn by (spec 101, SC-008): what both use is in a
   common folder, and the portal's own folder holds what is its own. So nothing there imports from a page of the user
   portal, and no file there has the text of a file elsewhere, its comments and its blank space aside. */
const admin = 'src/core/client/admin/';
const USER_PAGES = [
  'src/core/client/ide/',
  'src/core/client/projects/',
  'src/core/client/login/',
  'src/core/client/wizard/',
];
/* a text that short is the same as another by chance */
const LEAST = 200;
const said = text => bare(text).replace(/\s+/g, ' ').trim();
/* the files of the administration portal that are a copy, from every file by its path and its text */
export function copiesIn(texts) {
  const found = [];
  const elsewhere = new Map();
  for (const [file, text] of Object.entries(texts)) {
    if (!file.startsWith(admin)) {
      elsewhere.set(said(text), file);
    }
  }
  for (const [file, text] of Object.entries(texts)) {
    const same = file.startsWith(admin) && said(text).length >= LEAST && elsewhere.get(said(text));
    if (same) {
      found.push(`${file}: the text of ${same}, comments aside; what both portals use is in a common folder`);
    }
  }
  return found;
}

/* The contract between the page and its tools (src/core/client/contract/contract.ts), held in both directions. A tool's folder
   is handed the host where the page calls it (what it asks of the page), and imports src/core/client/common/tool/kit (what it is
   built from, holding nothing of the window) and src/core/client/contract/ (the types of both), the contracts of the
   catalogue (src/core/platform/, src/core/loader/), the folders of tools, and packages: nothing else of the page. The
   page reaches a tool only through the tool sets as it makes them of the packages (src/core/loader/client/page-tools.ts),
   or, in the tests, of the tools' folders while they are bundled (plicea:page-tools). What kit and host import, to the end, holds nothing of the window (toolSideIn). */
const TOOL_SIDE = 'src/core/client/common/tool/';
/* the tools' files of the page: all of src/tools/ that is not behind the storage */
const isTool = file => isToolFolder(file) && !isBackendTool(file);
/* the files of the tools, of the page and of the service */
const isToolFolder = file => file.startsWith(tools) || isContract(file);
/* The relay to GitHub's git service (spec 105) is deployed on its own: it imports nothing of the pages or the
   program. The worker that holds a clone in the browser runs the program's service, not the IDE's window: it imports
   the program, which no page does, and nothing of src/core/client/common/ide/ or of a tool's folder. */
const RELAY = 'src/collaboration-relay/';
const CLONE_WORKER = 'src/core/client/worker/';
/* what the worker holds of the storage: the one end of the wire's connection over a port, the first window and the
   words of the example it starts on, and the example archive it starts on (spec 109) */
const WORKER_READS = new Set([
  /* the shapes of what a tool's call asks of a network, which the worker answers with what a browser has (web-io.ts) */
  'platform/service/tool-service',
  'service/examples-archive',
  'service/backends/worker/port-socket',
  /* and what borrows the workers of the tools from its pages (spec 124) */
  'service/backends/worker/lent',
  'service/example/gen/hosting',
  'service/example/gen/projects',
  'service/example/gen/parts',
  'service/example/gen/window',
  'service/example/others',
  'storage/gen/adp/storage/v1/workbench_pb',
]);
/* the folders of the tools themselves, as against the contracts every tool and the page's catalogue go by
   (src/core/platform/kind.ts, src/core/platform/starting.ts, src/core/platform/client/, src/core/loader/client/) */
const inToolFolder = file => isToolFolder(file) && !CATALOGUE_CONTRACT.test(file);
/* what the page may import of the tools: the contracts of the catalogue */
const GATHERER = /^src\/core\/(platform|loader)\/|^src\/tools\/[\w-]+(\.ts)?$/;
/* What is made of the tools' folders while a bundle is made (scripts/tools.mjs, plicea:tools and the rest), and who
   may import it (etalii.adp spec 110, FR-020, contracts/checks.md "Gatherers"; Peter, 2026-12-15): the modules that
   give an entry point its tools (their tools-given.ts, tools-packaged.ts, page-tools-given.ts), which hand them to the
   shared code (src/core/loader/set.ts). Every other module reads the sets as it is given them, so that a set it was not made
   with is no import of it. A type is no import of a module. */
const MADE = 'plicea:';
const GIVES_TOOLS =
  /^src\/core\/(service\/workspace|client\/worker|client\/common|client\/collaborate)\/tools-given\.ts$|^src\/core\/service\/workspace\/tools-packaged\.ts$|^src\/core\/client\/common\/(tools-loaded|page-tools-given)\.ts$|^src\/core\/client\/(ide|admin|collaborate)\/main\.ts$/;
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
/* The symbols of the IDE (src/tools/ide/ide-symbols/): a system tool, which the page, the kit, the generic designers
   draw with as the tools do, since a menu, the title bar and the Explorer draw icons before any tool
   is gathered. It is the one tool the page imports directly; a designer imports only its public face; and of the page it reads the arithmetic of a text (an icon's circles) besides the kit. */
const SYMBOLS = 'src/tools/ide/ide-symbols/';
const SYMBOLS_READ = /^src\/core\/(storage\/text|client\/common\/symbols)(\.ts)?$/;
/* The page sides of the IDE's git and commit (src/tools/ide/ide-git/, ide-commit/): system tools, which read what the
   storage says of changes, refusals, remotes and times as the kit did, since the kit no longer lends a tool the storage (etalii.adp spec 116, part G) */
const GIT_PAGE = /^src\/tools\/ide\/ide-(git|commit)\/client\//;
const GIT_PAGE_READ = /^src\/core\/storage\/(text|remotes|changes|backend)(\.ts)?$/;
const symbolsFace = reached => reached.startsWith(SYMBOLS) && PUBLIC_FACE.test(reached);
/* The tool kit takes the page's primitives (elements, dragging, keys, popups) from page-base alone, the one module of
   the page a tool draws with (etalii.adp spec 116, FR-020, part G) */
const KIT = 'src/core/client/common/tool/kit.ts';
const PAGE_PRIMITIVE = /^src\/core\/client\/common\/(dom|drag|keys|popups)(\/[\w-]+)?(\.tsx?)?$/;
/* what a tool may import of the page: the kit, and the contract */
const TOOL_SIDE_OPEN = /^src\/core\/client\/(common\/tool\/kit|contract\/[\w-]+)(\.ts)?$/;
/* The host (etalii.adp spec 110, FR-032, contracts/checks.md "Host"): the page hands it to a tool where it calls one,
   so no module of a tool, of a designer or of the tools' kit holds one to be imported, and the page's own, tool-host.ts,
   is imported by the page alone */
const TOOL_HOST = 'src/core/client/common/ide/tool-host';
const HOLDS_HOST = /^export (?:const|let|var|function) (?:host|toolHost)\b/m;
/* the contract and its vocabulary are defined here and implemented by the page, so they import nothing of the page,
   not even its types (the second architecture review, recommendation 4) */
const CONTRACT = /^src\/core\/client\/contract\/[\w-]+(\.ts)?$/;

/* what is wrong with one file, by its path from here and its text; names are the names of the example data */
export function findingsIn(file, source, names) {
  const found = [];
  const text = bare(source);
  if ((isToolFolder(file) || file.startsWith(TOOL_SIDE) || CONTRACT.test(file)) && HOLDS_HOST.test(text)) {
    found.push(
      `${file}:${lineOf(text, text.search(HOLDS_HOST))}: holds a host for others to import; the page hands its host to a tool where it calls one`,
    );
  }
  for (const m of text.matchAll(IMPORTED)) {
    const named = m[1] ?? m[2];
    const reached = named.startsWith('.') ? posix.join(posix.dirname(file), named) : '';
    if (!file.startsWith(CLONE_WORKER) && !isProgram(file) && isProgram(reached)) {
      found.push(`${file}:${lineOf(text, m.index)}: a page imports ${named}, which is the program's; no page holds it`);
    }
    if (file.startsWith(admin) && USER_PAGES.some(page => (reached + '/').startsWith(page))) {
      found.push(
        `${file}:${lineOf(text, m.index)}: the administration portal imports ${named}, a page of the user portal; what both use is in a common folder`,
      );
    }
    if (
      isTool(file) &&
      named.startsWith('.') &&
      !isToolFolder(reached) &&
      !TOOL_SIDE_OPEN.test(reached) &&
      !(file.startsWith(SYMBOLS) && SYMBOLS_READ.test(reached)) &&
      !(GIT_PAGE.test(file) && GIT_PAGE_READ.test(reached)) &&
      !(file.startsWith(COLLABORATE_PAGE) && COLLABORATE_PROTOCOL.test(reached.replace(/\.tsx?$/, '')))
    ) {
      found.push(
        `${file}:${lineOf(text, m.index)}: a tool imports ${named}; a tool reaches the page through the host it is handed, and src/core/client/common/tool/kit and src/core/client/contract/`,
      );
    }
    if (file === KIT && PAGE_PRIMITIVE.test(reached)) {
      found.push(
        `${file}:${lineOf(text, m.index)}: the kit imports ${named}; it hands the tools the page's primitives through page-base alone`,
      );
    }
    if (reached.replace(/\.ts$/, '') === TOOL_HOST && !file.startsWith('src/core/client/')) {
      found.push(
        `${file}:${lineOf(text, m.index)}: imports ${named}, the page's host; the page hands it to a tool where it calls one`,
      );
    }
    if (named.startsWith(MADE) && inCode(file) && !GIVES_TOOLS.test(file) && !typesOnly(text, m.index)) {
      found.push(
        `${file}:${lineOf(text, m.index)}: imports ${named}, which is made of the tools' folders; the shared code reads the sets it is given (src/core/loader/set.ts), and only a module that gives an entry point its tools imports it (its tools-given.ts)`,
      );
    }
    if (TOOL_TEST.test(file) && reached.startsWith('test/') && !reached.startsWith('test/support/')) {
      found.push(
        `${file}:${lineOf(text, m.index)}: a test of a tool imports ${named}; a tool's tests use the shared tests' helpers through test/support/ alone`,
      );
    }
    const from = toolOf(file);
    const to = toolOf(reached + '/');
    if (from && to && (from.set !== to.set || from.folder !== to.folder) && !PUBLIC_FACE.test(reached)) {
      found.push(
        `${file}:${lineOf(text, m.index)}: imports ${named}, a file another tool keeps to itself; a tool uses another through its public.ts (or client/public.ts, service/public.ts), and what several share is a tool of its own`,
      );
    }
    if (file.startsWith(DESIGNERS) && to && !symbolsFace(reached)) {
      found.push(
        `${file}:${lineOf(text, m.index)}: a designer imports ${named}, of a tool; a designer is what tools are built from, and imports none of them`,
      );
    }
    /* the form of a project on disk (src/core/disk/, etalii.adp spec 110, FR-034, contracts/checks.md "Form on disk") is
       read by the page's storage, the program, the worker of a clone and the tools' forms on disk, and itself knows
       none of them: no page and no tool's page side imports it, and it imports nothing of the service, as the rule of the
       form's own imports holds (formMay) */
    if (
      reached.startsWith(disk) &&
      !file.startsWith(disk) &&
      ((file.startsWith('src/core/client/') && !file.startsWith(CLONE_WORKER)) || isTool(file))
    ) {
      found.push(
        `${file}:${lineOf(text, m.index)}: imports ${named}, the form of a project on disk; the page reaches it through the storage, and a tool through its disk/ folder`,
      );
    }
    if (CONTRACT.test(file) && reached.startsWith('src/core/client/') && !CONTRACT.test(reached)) {
      found.push(
        `${file}:${lineOf(text, m.index)}: the contract imports ${named}, of the page; its types are its own (src/core/client/contract/types.ts) and the page implements them`,
      );
    }
    if (
      !isToolFolder(file) &&
      !isProgram(file) &&
      inCode(file) &&
      isToolFolder(reached) &&
      !GATHERER.test(reached) &&
      !reached.startsWith(DESIGNERS) &&
      !reached.startsWith(SYMBOLS)
    ) {
      found.push(
        `${file}:${lineOf(text, m.index)}: the page imports ${named}, a file of a tool; the page reaches a tool through the sets it is given and the tools it loads (src/core/loader/set.ts, src/core/loader/client/page-tools.ts)`,
      );
    }
    if (file.startsWith(RELAY) && named.startsWith('.') && !reached.startsWith(RELAY)) {
      found.push(
        `${file}:${lineOf(text, m.index)}: the relay imports ${named}; it is deployed on its own and holds nothing of Plicea's`,
      );
    }
    if (
      (file.startsWith(CLONE_WORKER) || file.startsWith(git)) &&
      !PLAIN_HELPERS.includes(reached) &&
      (reached.startsWith('src/core/client/common/ide/') || (inToolFolder(reached) && !isBackendTool(reached)))
    ) {
      found.push(
        `${file}:${lineOf(text, m.index)}: ${file.startsWith(git) ? 'git' : 'the worker of a clone'} imports ${named}; it runs the program's service, not the IDE's window`,
      );
    }
    /* the worker of a clone is the program, which reads the web pages of its folders as on a computer */
    if (
      HTML_READERS.includes(reached.replace(/\.ts$/, '')) &&
      !HTML_READERS.slice(1).includes(file.replace(/\.ts$/, '')) &&
      !file.startsWith(CLONE_WORKER) &&
      !isProgram(file)
    ) {
      found.push(
        `${file}:${lineOf(text, m.index)}: a page imports ${named}, which reads HTML with a parser for Node; no page holds it`,
      );
    }
  }
  /* the worker of a clone is no page: it keeps the clone in the browser's database itself, and of the storage it holds
     the one end of the wire's connection over a port */
  const worker = file.startsWith(CLONE_WORKER);
  if (!behind(file) && !file.startsWith(RELAY)) {
    if (!worker) {
      for (const m of text.matchAll(KEPT)) {
        found.push(`${file}:${lineOf(text, m.index)}: ${m[0].replace('(', '')} is used outside ${storage}`);
      }
    }
    for (const m of text.matchAll(/from\s+'(\.[^']*)'/g)) {
      const reached = posix.join(posix.dirname(file), m[1]).replace(/\.tsx?$/, '');
      if (
        !reached.startsWith(storage.slice(0, -1)) &&
        !reached.startsWith(service) &&
        !(reached.startsWith(git) && !reached.startsWith(gitDiff)) &&
        !isBackendTool(reached)
      ) {
        continue;
      }
      const named = reached.startsWith(src + '/') ? reached.slice(src.length + 1) : reached;
      if (
        !opens(named) &&
        !COMPOSES.get(file)?.has(named) &&
        !(/^src\/tools\/ide\/ide-(git|commit)\/client\//.test(file) && GIT_READS.has(named)) &&
        !(isTool(file) && isBackendTool(reached)) &&
        !(worker && WORKER_READS.has(named)) &&
        !(worker && isProgram(reached)) &&
        !(GIVES_TOOLS.test(file) && reached === 'src/core/loader/set')
      ) {
        found.push(`${file}:${lineOf(text, m.index)}: a page imports ${named}; pages read through storage/index`);
      }
    }
  }
  /* What git writes is read in two files alone (etalii.adp spec 109, contracts/git-questions.md): a row of the table is
     run and its text read in src/core/git/program/run.ts and answers.ts, and whoever is elsewhere asks a question of the
     port and is handed what it is. */
  if (!GIT_READ.has(file)) {
    for (const m of text.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s+'([^']*)'/g)) {
      const reached = m[2].startsWith('.') ? posix.join(posix.dirname(file), m[2]).replace(/\.ts$/, '') : m[2];
      if (!GIT_READ.has(reached + '.ts')) {
        continue;
      }
      const read = m[1].split(',').map(
        name =>
          name
            .replace(/^\s*type\s+/, '')
            .trim()
            .split(/(?<!\s)\s+as\s+/)[0],
      );
      const wrong = read.find(name => name === 'runGit' || name === 'Ran' || /^parse[A-Z]/.test(name));
      if (wrong) {
        found.push(
          `${file}:${lineOf(text, m.index)}: ${wrong} is imported outside ${git}program/run.ts and answers.ts; git is asked through the port (${git}port.ts), which hands on what it said as what it is`,
        );
      }
    }
  }
  /* isomorphic-git answers in the browser's git alone, and in the worker that clones for it */
  if (!file.startsWith(GIT_BROWSER) && !file.startsWith(CLONE_WORKER) && !file.startsWith(RELAY)) {
    for (const m of text.matchAll(/from\s+'isomorphic-git(?:\/[^']*)?'/g)) {
      found.push(
        `${file}:${lineOf(text, m.index)}: isomorphic-git is imported outside ${GIT_BROWSER} and the worker of the clone`,
      );
    }
  }
  /* the browser's git knows the program's git by its types and its refusal alone: it runs nothing and reads no text */
  if (file.startsWith(GIT_BROWSER)) {
    for (const m of text.matchAll(/import\s*(type\s*)?\{([^}]*)\}\s*from\s+'\.\.\/program\/[^']*'/g)) {
      if (m[1]) {
        continue;
      }
      const wrong = m[2]
        .split(',')
        .map(name => name.trim())
        .find(name => name && !name.startsWith('type ') && name !== 'GitRefused');
      if (wrong) {
        found.push(
          `${file}:${lineOf(text, m.index)}: the browser's git imports ${wrong} of the program's git; it may know its types and GitRefused`,
        );
      }
    }
  }
  if (isForm(file) || file === DISK_CONTRACT + '.ts') {
    for (const m of text.replace(SHAPES, shape => shape.replace(/[^\n]/g, ' ')).matchAll(IMPORTED)) {
      if (!formMay(file, m[1] ?? m[2]) && !(file === HTML_READER + '.ts' && (m[1] ?? m[2]) === HTML_PARSER)) {
        found.push(
          `${file}:${lineOf(text, m.index)}: the form of a project on disk imports ${m[1] ?? m[2]}; it knows neither Node nor a page`,
        );
      }
    }
  }
  if (inCode(file) && !answersCalls(file)) {
    for (const m of text.matchAll(ANSWERS)) {
      found.push(
        `${file}:${lineOf(text, m.index)}: ${m[1]}.${m[2]} is answered here; one server answers the storage contract, the program's (src/core/service/workspace/)`,
      );
    }
  }
  if (file.endsWith('.ts') && !behind(file) && !OWN_PAGES.has(file)) {
    for (const m of text.matchAll(DRAWN)) {
      found.push(`${file}:${lineOf(text, m.index)}: a script sets ${m[1]}; what it draws belongs in its template file`);
    }
  }
  if (file.endsWith('.tsx')) {
    for (const one of statementsIn(text)) {
      const held = one.word === 'import' && !ofTypes(one) && HELD.exec(one.module);
      if (held) {
        found.push(
          `${file}:${lineOf(text, one.index)}: a template imports ${held[1]}; it is handed what it shows and what it can ask for`,
        );
      }
    }
  }
  found.push(...partFindings(file, text));
  if (names.length && !written.some(dir => file.startsWith(dir))) {
    for (const m of text.matchAll(pattern(names))) {
      found.push(
        `${file}:${lineOf(text, m.index)}: "${m[0]}" is a name of the example data, outside examples/ and the YAML files of ${example}`,
      );
    }
  }
  return found;
}

/* The storage reads what a tool declares of itself (its kind, the shape of its document, what a new item starts with)
   in a page and in the program alike, so a declaration that the storage reaches imports nothing of a
   page: nothing of src/core/client/common/ and no Preact, its types aside, which are gone once it is built. Each is followed from
   the storage through every file it reaches in a tool's folder. */
const PAGE_ONLY = /^(preact)(\/|$)/;
const TYPE_ONLY = /^\s*(import|export)\s+type\b/;
function resolvedIn(texts, from, named) {
  if (!named.startsWith('.')) {
    return undefined;
  }
  const path = posix.join(posix.dirname(from), named);
  return [path, path + '.ts', path + '.tsx', path + '/index.ts'].find(candidate => candidate in texts);
}
/* Where a declaration of a tool, which the storage reads, imports something of a page, followed through its imports. */
export function declarationsIn(texts) {
  const found = [];
  const seen = new Set();
  const queue = [];
  const follow = (from, text, onEach) => {
    for (const line of bare(text).split('\n')) {
      if (TYPE_ONLY.test(line)) {
        continue;
      }
      for (const m of line.matchAll(IMPORTED)) {
        onEach(m[1] ?? m[2], resolvedIn(texts, from, m[1] ?? m[2]));
      }
    }
  };
  for (const [file, text] of Object.entries(texts)) {
    if (behind(file)) {
      follow(file, text, (_named, to) => {
        if (to && inToolFolder(to) && !seen.has(to)) {
          seen.add(to);
          queue.push([to, file]);
        }
      });
    }
  }
  while (queue.length) {
    const [file, via] = queue.shift();
    follow(file, texts[file], (named, to) => {
      const reached = named.startsWith('.') ? posix.join(posix.dirname(file), named) : named;
      if (reached.startsWith('src/core/client/common/') || PAGE_ONLY.test(named)) {
        found.push(
          `${file}: the storage reads it (through ${via}), and it imports ${named}, which is of a page; a declaration of a tool imports nothing of a page`,
        );
      } else if (to && isToolFolder(to) && !seen.has(to)) {
        seen.add(to);
        queue.push([to, via]);
      }
    });
  }
  return found;
}

/* What src/core/client/common/tool/ imports, to the end, leaving types aside: none of the modules the window's state is kept in
   or reached through, and not the page's side of the contract. A part of the kit that held state of the window, or
   reached it past the host, would be a second way between a tool and the page. The modules of the contract import
   types alone. */
const WINDOW =
  /^src\/core\/client\/common\/(ide\/(state|storage|repaint|open|model|toolbox|edits|kinds|portal|tool-host|shell|views|document-area|docks)|popups|pages)(\/[\w-]+)?(\.tsx?)?$|^src\/core\/storage\/index\.ts$/;
/* Where the tool kit (src/core/client/common/tool/) reaches, through its imports and leaving types aside, a module
   that keeps the window's state. */
export function toolSideIn(texts) {
  const found = [];
  for (const start of Object.keys(texts).filter(file => file.startsWith(TOOL_SIDE) || CONTRACT.test(file))) {
    const seen = new Map([[start, [start]]]);
    const queue = [start];
    while (queue.length) {
      const file = queue.shift();
      for (const one of statementsIn(bare(texts[file]))) {
        {
          if (ofTypes(one)) {
            continue;
          }
          const named = one.module;
          if (CONTRACT.test(start) && file === start) {
            found.push(`${start}: imports ${named}; it imports types alone, and the page provides what it stands for`);
          }
          const to = resolvedIn(texts, file, named);
          if (!to || seen.has(to)) {
            continue;
          }
          seen.set(to, [...seen.get(file), to]);
          if (WINDOW.test(to)) {
            found.push(
              `${start}: reaches ${to}, which keeps the window's state (${seen.get(to).join(' > ')}); the kit holds nothing of the window, and what a tool asks of it goes through the host`,
            );
          } else {
            queue.push(to);
          }
        }
      }
    }
  }
  return found;
}

/* The code that is no one tool's names no tool that can be taken away (etalii.adp spec 110, FR-010): outside the folder of
   a tool (src/tools/<set>/<tool>/) no kind name, tool folder or type of
   a tool that is no system tool stands in quotes or in an import, so that taking a tool's folder away leaves nothing
   that still asks for it. A kind name that is an ordinary word too (page, service, source) is refused only where it
   is compared with a kind, given as one or listed as accepted. The system tools are named in src/core/loader/system.ts, and
   what tools.mjs makes while bundling is in no file. What is still allowed is in checks.names.json, each file with the
   names it may still use and why. */
const ORDINARY = new Set([
  ...['agent', 'code', 'component', 'csharp', 'doc', 'entity', 'environment', 'page', 'python', 'release'],
  ...['service', 'source', 'theme', 'typescript', 'table', 'html', 'markdown', 'queue', 'mind', 'knowledge', 'schema'],
  ...['timeline', 'entity'],
]);
/* the tools that are no one tool's own: the generic designers a kind opens in */
const GENERIC = new Set(['form', 'flow', 'check', 'code']);
const OWN_FOLDER = /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\//;
/* The name, folder and type of every tool of every set under src/tools, as the checks of names compare them. */
export async function toolNames(root = '.') {
  const named = [];
  for (const set of await readdir(posix.join(root, tools), { withFileTypes: true })) {
    if (!set.isDirectory() || set.name.startsWith('_')) {
      continue;
    }
    /* the folders of the set, and those of a folder of tools in it (src/tools/external/github/), which has no tool.ts */
    const folders = [];
    for (const one of await readdir(posix.join(root, tools, set.name), { withFileTypes: true })) {
      if (!one.isDirectory() || one.name === 'client' || one.name === 'service' || one.name.startsWith('_')) {
        continue;
      }
      const at = posix.join(set.name, one.name);
      folders.push({ name: one.name, at });
      if (!versionOf(posix.join(root, tools, at))) {
        for (const inner of await readdir(posix.join(root, tools, at), { withFileTypes: true })) {
          if (inner.isDirectory() && !inner.name.startsWith('_')) {
            folders.push({ name: inner.name, at: posix.join(at, inner.name) });
          }
        }
      }
    }
    for (const tool of folders) {
      /* a tool without a kind (etalii.adp spec 113, FR-009) is named by its folder alone, and says on its tool.ts
         whether it is a system tool */
      const version = versionOf(posix.join(root, tools, tool.at)) ?? '';
      const own = file => readText(posix.join(root, tools, tool.at, version, file)).catch(() => undefined);
      const text = await own('tool.ts');
      if (text === undefined) {
        continue;
      }
      if (/^[ \t]*system: true,/m.test(text)) {
        continue;
      }
      const name = text.match(/^[ \t]*name: '([^']+)'/m)?.[1];
      const opens = text.match(/^[ \t]*tool: '([^']+)'/m)?.[1];
      named.push({
        name,
        folder: tool.name,
        type: `${posix.dirname(tool.at)}/${tool.name}`,
        opens: GENERIC.has(opens) ? undefined : opens,
      });
    }
  }
  return named;
}
/* Where code that is no one tool's names a tool that can be taken away, other than where checks.names.json allows
   it. */
export function kindNamesIn(texts, named, allowed = {}) {
  const found = [];
  const names = new Map(named.map(one => [one.name, one]));
  const folders = new Map(named.map(one => [one.folder, one]));
  const types = new Map(named.map(one => [one.type, one]));
  /* the name of what a kind opens in, where that is its own tool and no generic designer */
  const opened = new Map(named.filter(one => one.opens).map(one => [one.opens, one]));
  const asKind =
    /(?:\bkind(?:\.name)?\s*[!=]==\s*|\bkind:\s*|\b(?:kindNamed|kind)\(\s*)'([a-z-]+)'|\b(?:accepts|takes):\s*\[([^\]]*)\]/g;
  const asTool = /(?:\btool\s*[!=]==\s*|\btool:\s*|\b(?:ofTool|kindsOf)\(\s*)'([a-z-]+)'/g;
  for (const [file, raw] of Object.entries(texts)) {
    if (!/\.tsx?$/.test(file) || !inCode(file) || OWN_FOLDER.test(file) || file.includes('/gen/')) {
      continue;
    }
    const text = bare(raw);
    const may = new Set(allowed[file]?.names ?? []);
    const report = (at, what) => {
      const tool = names.get(what) ?? folders.get(what) ?? types.get(what) ?? opened.get(what);
      if (!may.has(what)) {
        found.push(
          `${file}:${lineOf(text, at)}: names ${what}, of the tool src/tools/${tool.type}, which can be taken away; what a kind does differently, its tool declares`,
        );
      }
    };
    for (const m of text.matchAll(/'([a-z][a-z-]*(?:\/[a-z][\w-]*)?)'/g)) {
      const word = m[1];
      if (types.has(word)) {
        report(m.index, word);
      } else if (names.has(word) && !ORDINARY.has(word) && !GENERIC.has(word)) {
        report(m.index, word);
      } else if (opened.has(word) && !ORDINARY.has(word) && !names.has(word)) {
        report(m.index, word);
      } else if (folders.has(word) && word.includes('-')) {
        report(m.index, word);
      }
    }
    for (const m of text.matchAll(asKind)) {
      const listed = m[1] ? [m[1]] : [...(m[2] ?? '').matchAll(/'([a-z-]+)'/g)].map(one => one[1]);
      for (const word of listed) {
        if (ORDINARY.has(word) && names.has(word)) {
          report(m.index, word);
        }
      }
    }
    for (const m of text.matchAll(asTool)) {
      if (ORDINARY.has(m[1]) && opened.has(m[1]) && !GENERIC.has(m[1])) {
        report(m.index, m[1]);
      }
    }
    for (const m of text.matchAll(/\bfrom\s+'([^']+)'|\bimport\(\s*'([^']+)'/g)) {
      const path = m[1] ?? m[2];
      if (!path.startsWith('.')) {
        continue;
      }
      const to = posix.join(posix.dirname(file), path);
      const tool = to.match(/^src\/tools\/(?:external\/github|[\w-]+)\/([\w-]+)(\/|$)/)?.[1];
      if (tool && folders.has(tool)) {
        report(m.index, folders.get(tool).folder);
      }
    }
  }
  /* and an exception that is no longer needed goes from the list, so that it only shrinks */
  for (const [file, { names: list }] of Object.entries(allowed)) {
    for (const name of list) {
      if (texts[file] === undefined || !bare(texts[file]).includes(name)) {
        found.push(`checks.names.json: ${file} no longer names ${name}; take it off the list`);
      }
    }
  }
  return found;
}

/* The layers of the code (modularity analysis F2): every folder of src/core and src/tools is in one area, and an area
   imports only areas of its own layer or below, so that the folders form no circle. From the bottom: what everything
   may use (the log, the contract's generated code), the rules and shapes a page and the storage share, git's port and
   its differences, the foundations of the tools (the platform and the loader, src/core/platform/ and src/core/loader/, the tool kit and contract of the page and the page's primitives it is built from, the
   tool-facing helpers of a collaboration, the form of a project on disk), the tools, the storage,
   git's two adapters, the Git store, the service, the pages, and the program that is started (src/service/). An
   import that goes up is refused unless checks.layers.json lists it with its reason, and an entry there that no
   longer imports goes from the list, so that the list only shrinks. Imports of types count as well: a type that goes up still ties the folders together. */
const LAYERS = [
  ['log', /^src\/core\/log\./, 0],
  ['contract', /^src\/core\/storage\/gen\//, 0],
  /* and what the symbols of the IDE hand the core (src/core/symbols.ts, etalii.adp spec 116), and the making of every
     id (src/core/platform/ids.ts), which the tools import and the storage hands on, and the check that a value is there
     and a value of no known type as a text (src/core/platform/present.ts, as-text.ts, drop.ts), which every part may use, and the reading and writing of files by a path that
     does not climb (src/core/files.ts) */
  [
    'shared',
    /^src\/core\/(symbols\.|files\.|storage\/((rules|views)[./]|(text|merge-text|ids|documents|remotes|changes|backend|listeners)\.)|platform\/(ids|present|as-text|drop|adp-file|git-state)\.)/,
    1,
  ],
  ['git-base', /^src\/core\/git\/(port\.|diff\/)/, 2],
  /* what a tool describes its sharing with, which collaborate's helpers (src/tools/base/collaborate/) are built on */
  ['collaborate-kit', /^src\/core\/storage\/collaborate\/(?!channel\.)/, 3],
  /* the shapes the page and its tools hand each other, which the kit, the page and the loader are built on */
  ['tool-contract', /^src\/core\/client\/contract\//, 3],
  ['tool-kit', /^src\/core\/client\/common\/tool\//, 3],
  /* the symbols of the IDE (src/tools/ide/ide-symbols/): the icon set, how an icon is drawn, the icon of a command of a
     menu, the colours of an icon and the icons per domain. A system tool, and below the page's primitives and the tool
     kit, which draw with it; its icon picker is a tool's view like any other */
  ['symbols', /^src\/tools\/ide\/ide-symbols\/(client\/(icons|icon|menu-icons|public)\.|service\/|colours\.)/, 2],
  /* the page's own primitives, which the tool kit is built from: elements, dragging, popups, the ADP mark and addresses */
  [
    'page-base',
    /^src\/core\/client\/common\/(dom|drag|popups|popups-shared|mark|pages|keys|symbols|page-base\/index)[./]/,
    3,
  ],
  ['disk', /^src\/core\/disk\//, 3],
  /* the Git store, which the git-storage tool serves, and what the tools serve the program */
  [
    'store-tools',
    /^src\/tools\/((?:external\/github|[\w-]+)\/[\w-]+\/service\/serve\.|base\/git-storage\/service\/|ide\/ide-(git|io)\/service\/)/,
    7,
  ],
  ['tools-framework', /^src\/core\/(platform|loader)\/|^src\/tools\/base\/library-designers\//, 3],
  ['tool', /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\//, 4],
  ['storage', /^src\/core\/storage\//, 5],
  ['git-adapters', /^src\/core\/git\/(browser|program)\//, 6],
  ['service', /^src\/core\/service\//, 8],
  ['client', /^src\/core\/client\//, 9],
  /* the program that is started: it starts the service and serves the pages, and nothing imports it */
  ['program', /^src\/service\//, 10],
];
export const layerOf = file => LAYERS.find(([, pattern]) => pattern.test(file));

/* The imports that go up a layer (LAYERS), other than those checks.layers.json lists with a reason. */
export function layersIn(texts, allowed) {
  const found = [];
  const listed = new Set(Object.values(allowed).flatMap(group => group.imports));
  const seen = new Set();
  for (const [file, text] of Object.entries(texts)) {
    const from = layerOf(file);
    if (!from || !/\.tsx?$/.test(file)) {
      continue;
    }
    for (const one of statementsIn(bare(text))) {
      if (!one.takes || !one.module.startsWith('.')) {
        continue;
      }
      const named = posix.join(posix.dirname(file), one.module).replace(/\.(tsx?|mjs|js)$/, '');
      /* a folder is imported by its index */
      const reached = [named + '.ts', named + '.tsx'].some(one => one in texts) ? named : `${named}/index`;
      const to = layerOf(reached + '.ts');
      if (!to || to[2] <= from[2]) {
        continue;
      }
      const pair = `${file} -> ${reached}`;
      seen.add(pair);
      if (!listed.has(pair)) {
        found.push(
          `${file}:${lineOf(text, one.index)}: ${from[0]} imports ${reached}, of ${to[0]}, a layer above it; the layers go one way (checks.mjs, LAYERS)`,
        );
      }
    }
  }
  for (const pair of listed) {
    if (!seen.has(pair)) {
      found.push(`checks.layers.json: ${pair} no longer goes up; take it off the list`);
    }
  }
  return found;
}

/* No two folders need each other (ADP-DEPEND-002; Peter, 2026-12-26): where the files of one folder import files of
   another, none of the other imports one of the first, types included, so that a folder can be read, tested and moved
   after what it builds on. A folder is a tool, one of the folders of the pages (src/core/client/<folder>/) or of the
   service (src/core/service/<folder>/), or any other folder of the core. A shape two folders share goes in the one
   below them, as src/core/platform/. */
const folderOf = file => {
  const tool = OWN_FOLDER.exec(file);
  if (tool) {
    return tool[0].slice(0, -1);
  }
  const parts = file.split('/');
  if (parts[1] === 'core' && parts.length > 3) {
    const deeper = (parts[2] === 'client' || parts[2] === 'service') && parts.length > 4;
    return parts.slice(0, deeper ? 4 : 3).join('/');
  }
  return parts.slice(0, 2).join('/');
};
/* The imports between two folders that import each other, said of the direction with the fewer of them. */
export function twoWayIn(texts) {
  const between = new Map();
  for (const [file, text] of Object.entries(texts)) {
    if (!/\.tsx?$/.test(file) || file.includes('/gen/')) {
      continue;
    }
    const from = folderOf(file);
    for (const one of statementsIn(bare(text))) {
      const to = one.module.startsWith('.') && resolvedIn(texts, file, one.module);
      if (!to || to.includes('/gen/') || folderOf(to) === from) {
        continue;
      }
      const pair = `${from} ${folderOf(to)}`;
      const imports = between.get(pair) ?? [];
      imports.push({ file, line: lineOf(text, one.index), to });
      between.set(pair, imports);
    }
  }
  const found = [];
  for (const [pair, imports] of between) {
    const [from, to] = pair.split(' ');
    const back = between.get(`${to} ${from}`);
    if (!back || imports.length > back.length || (imports.length === back.length && from > to)) {
      continue;
    }
    for (const one of imports) {
      found.push(
        `${one.file}:${one.line}: ${from} imports ${one.to}, and ${to} imports ${from} (${back[0].file}); a shape both use goes in a folder below them (ADP-DEPEND-002)`,
      );
    }
  }
  return found;
}

/* No two files need each other (Peter, 2026-12-13): an import, of a type as well, that leads back to the file it comes
   from, however many files it goes through, is refused, so that every file can be read, tested and moved after what it
   builds on. The composition roots are left out, which import what they compose by design: the tools a page or the
   program is given (tools-given.ts, tools-loaded.ts, tools-packaged.ts). */
const COMPOSED = /(\/tools-given|\/tools-loaded|\/tools-packaged)\.tsx?$/;
/* The cycles of static imports between the modules of src/, each as the files it goes through. */
export function cyclesIn(texts) {
  const code = Object.keys(texts).filter(file => /\.tsx?$/.test(file) && !COMPOSED.test(file));
  const known = new Set(code);
  const resolved = (file, spec) => {
    const named = posix.join(posix.dirname(file), spec).replace(/\.(mjs|js)$/, '');
    return [named, named + '.ts', named + '.tsx', named + '/index.ts'].find(one => known.has(one));
  };
  const edges = new Map(
    code.map(file => [
      file,
      [
        ...new Set(
          [...bare(texts[file]).matchAll(/(?:\bfrom\s+|\bimport\s*(?:\(\s*)?)'(\.[^']*)'/g)]
            .map(m => resolved(file, m[1]))
            .filter(Boolean),
        ),
      ],
    ]),
  );
  /* the strongly connected files, by Tarjan's walk, with a stack of its own so that a long chain cannot overflow */
  const index = new Map();
  const low = new Map();
  const stack = [];
  const onStack = new Set();
  const circles = [];
  let next = 0;
  for (const start of code) {
    if (index.has(start)) {
      continue;
    }
    const walk = [[start, 0]];
    index.set(start, next);
    low.set(start, next++);
    stack.push(start);
    onStack.add(start);
    while (walk.length) {
      const top = walk[walk.length - 1];
      const [file, at] = top;
      const out = edges.get(file);
      if (at < out.length) {
        top[1]++;
        const to = out[at];
        if (!index.has(to)) {
          index.set(to, next);
          low.set(to, next++);
          stack.push(to);
          onStack.add(to);
          walk.push([to, 0]);
        } else if (onStack.has(to)) {
          low.set(file, Math.min(low.get(file), index.get(to)));
        }
        continue;
      }
      walk.pop();
      if (walk.length) {
        const parent = walk[walk.length - 1][0];
        low.set(parent, Math.min(low.get(parent), low.get(file)));
      }
      if (low.get(file) === index.get(file)) {
        const circle = [];
        let one;
        do {
          one = stack.pop();
          onStack.delete(one);
          circle.push(one);
        } while (one !== file);
        if (circle.length > 1) {
          circles.push(circle.sort(textOrder));
        }
      }
    }
  }
  return circles.map(
    circle =>
      `${circle[0]}: ${circle.length} files import each other (${circle.join(', ')}); a shape they share goes in a file of its own that none of them imports back`,
  );
}

/* The boundary of the tools (etalii.adp spec 116): a tool that is not a system tool reaches Plicea only through the
   faces of the system tools (src/tools/ide/), on the page side and on the service side alike, so that a tool's folder
   imports nothing of src/core/ but the contract modules every tool may import: the logger, the generated contract of
   the storage, and the tool kit of the page. A crossing that is still there is listed in checks.boundary.json with its
   reason, and an entry that no longer crosses goes from the list, so that the list only shrinks. Imports of types count:
   a type a tool needs is part of the face that owns it. And no tool reads or writes a file, starts a process or
   reaches the network by itself: that is ide-io's (spec 116, FR-005). */
const SYSTEM_TOOLS = 'src/tools/ide/';
const CONTRACT_MODULES = [
  /^src\/core\/log$/,
  /^src\/core\/storage\/gen\//,
  /^src\/core\/client\/common\/tool\/kit$/,
  /^src\/core\/client\/contract\/statement$/,
  /^src\/core\/platform\//,
];
/* the face that offers what a module of the core holds, for the message of a refusal */
const FACES = [
  [/^src\/core\/storage\/collaborate\//, 'ide-collaboration'],
  [/^src\/core\/git\//, 'ide-git'],
  [/^src\/core\/disk\/settings/, 'ide-settings'],
  [/^src\/core\/disk\/repository/, 'ide-administration'],
  [/^src\/core\/(disk|storage)\//, 'ide-hierarchy'],
];
const faceOf = module => FACES.find(([pattern]) => pattern.test(module))?.[1] ?? 'the system tool that owns it';
/* what only ide-io does: the modules of Node that reach files, processes and the network, and the browser's ways to the
   network; fetch is the network's only where the file imports no fetch of its own (git's fetch is git-storage's) */
const RAW_IO = /\bfrom\s+'node:(fs|fs\/promises|child_process|net|http|https|http2|dgram|tls)'/g;
const RAW_WEB = /(?<![.\w])((?<!\ba )WebSocket(?! Client\b)|XMLHttpRequest|EventSource)\b|(?<![.\w])fetch\(/g;
const crosses = file => file.startsWith(tools) && !file.startsWith(SYSTEM_TOOLS) && /\.tsx?$/.test(file);

/* Where a tool imports the core other than through its public face, or uses files, processes or the network itself,
   apart from what checks.boundary.json lists. */
export function crossingsIn(texts, allowed) {
  const found = [];
  const listed = new Set(
    Object.entries(allowed)
      .filter(([name]) => name !== 'composition-root')
      .flatMap(([, group]) => group.imports),
  );
  const seen = new Set();
  const note = (pair, message) => {
    seen.add(pair);
    if (!listed.has(pair)) {
      found.push(message);
    }
  };
  for (const [file, text] of Object.entries(texts)) {
    if (!crosses(file)) {
      continue;
    }
    const plain = bare(text);
    for (const one of statementsIn(plain)) {
      if (!one.takes || !one.module.startsWith('.')) {
        continue;
      }
      const named = posix.join(posix.dirname(file), one.module).replace(/\.(tsx?|mjs|js)$/, '');
      if (!named.startsWith(src + '/') || CONTRACT_MODULES.some(pattern => pattern.test(named))) {
        continue;
      }
      note(
        `${file} -> ${named}`,
        `${file}:${lineOf(text, one.index)}: a tool imports ${named} of the core; it reaches it through ${faceOf(named)} (etalii.adp spec 116, checks.boundary.json)`,
      );
    }
    for (const m of plain.matchAll(RAW_IO)) {
      note(
        `${file} -> node:${m[1]}`,
        `${file}:${lineOf(text, m.index)}: a tool uses node:${m[1]} itself; files, processes and the network are ide-io's (etalii.adp spec 116, FR-005)`,
      );
    }
    const ownFetch = /import\s+(?:type\s+)?\{[^}]*\bfetch\b[^}]*\}\s+from/.test(plain);
    for (const m of plain.matchAll(RAW_WEB)) {
      const what = m[1] ?? 'fetch';
      if (what === 'fetch' && ownFetch) {
        continue;
      }
      note(
        `${file} -> ${what}`,
        `${file}:${lineOf(text, m.index)}: a tool uses ${what} itself; the network is ide-io's (etalii.adp spec 116, FR-005)`,
      );
    }
  }
  for (const pair of listed) {
    if (!seen.has(pair)) {
      found.push(`checks.boundary.json: ${pair} no longer crosses; take it off the list`);
    }
  }
  return found;
}

/* And the other way (etalii.adp spec 116, C7): the core imports no tool, system tools included. What it needs of one (the
   symbols of the IDE, the code designer's highlighting) it is handed where an entry point starts, by the modules that
   give it the tools: the composition root, each module of it listed in checks.boundary.json under composition-root with
   what it imports, a list that only shrinks. What every tool and the core go by, the contracts of the tools
   (src/core/platform/, src/core/loader/), is in the core and no tool, and the core reads it freely. So no import of
   the core goes into a tool, and no circle runs between the core and the tools. */
const TOOL_CONTRACT = /^src\/tools\/[\w.-]+$/;
/* Where the core imports the code of a tool, other than the entry points that checks.boundary.json lists, and the
   listed imports that no longer go into a tool. */
export function coreReachesIn(texts, allowed) {
  const found = [];
  const listed = new Set(allowed['composition-root']?.imports ?? []);
  const seen = new Set();
  for (const [file, text] of Object.entries(texts)) {
    if (!file.startsWith(src + '/') || !/\.tsx?$/.test(file)) {
      continue;
    }
    for (const one of statementsIn(bare(text))) {
      if (!one.module.startsWith('.')) {
        continue;
      }
      const named = posix.join(posix.dirname(file), one.module).replace(/\.(tsx?|mjs|js)$/, '');
      if (!named.startsWith(tools) || TOOL_CONTRACT.test(named)) {
        continue;
      }
      const pair = `${file} -> ${named}`;
      seen.add(pair);
      if (!listed.has(pair)) {
        found.push(
          `${file}:${lineOf(text, one.index)}: the core imports ${named}, of a tool; the core is handed what it needs of a tool where its entry point starts (etalii.adp spec 116, FR-039, checks.boundary.json composition-root)`,
        );
      }
    }
  }
  for (const pair of listed) {
    if (!seen.has(pair)) {
      found.push(`checks.boundary.json: ${pair} no longer goes into a tool; take it off the list`);
    }
  }
  return found;
}

/* Code that several tools share is a tool of its own, without a kind, which they need and borrow from as from any other
   (library-geo, library-graph-query): a library outside every tool, which no version and no package has, could not
   be consumed as a tool's code is. So no folder of a set starts with _. */
export function sharedFoldersIn(texts) {
  const found = new Set();
  for (const file of Object.keys(texts)) {
    const m = /^src\/tools\/([^_/][^/]*)\/(_[^/]+)\//.exec(file);
    if (m) {
      found.add(
        `src/tools/${m[1]}/${m[2]}/: code several tools share is a tool of its own, without a kind, which they name in their needs and import through its public face`,
      );
    }
  }
  return [...found];
}

/* No code of one tool is anywhere in src/tools but in that tool's folder (Peter, 2026-12-14): every folder of a set is
   a tool (it has a tool.ts), and the code no tool owns, the contract every tool goes by, is in the core
   (src/core/platform/, src/core/loader/) and imports no tool. Code of one tool goes in its folder, and
   code several tools share is a tool of its own (library-geo, library-markdown), which they need. */
export function outsideToolsIn(texts) {
  const found = new Set();
  const toolFolders = new Set(
    Object.keys(texts).flatMap(file => {
      const m = /^(src\/tools\/(?:external\/github|[^_/][^/]*)\/[^_/][^/]*)\/tool\.ts$/.exec(file);
      return m ? [m[1]] : [];
    }),
  );
  const ownerOf = file => /^(src\/tools\/(?:external\/github|[^_/][^/]*)\/[^_/][^/]*)\//.exec(file)?.[1];
  for (const [file, raw] of Object.entries(texts)) {
    if (!file.startsWith(tools) || !/\.tsx?$/.test(file)) {
      continue;
    }
    const owner = ownerOf(file);
    if (owner) {
      if (!toolFolders.has(owner)) {
        found.add(`${owner}/: a folder of a set is a tool, with a tool.ts`);
      }
      continue;
    }
    if (/^src\/tools\/[^_/][^/]*\/[^/]+$/.test(file)) {
      found.add(`${file}: a set holds its tools alone; code of a tool goes in its folder`);
      continue;
    }
    for (const m of bare(raw).matchAll(/\bfrom\s+'([^']+)'|\bimport\(\s*'([^']+)'/g)) {
      const path = m[1] ?? m[2];
      if (!path.startsWith('.')) {
        continue;
      }
      const to = ownerOf(posix.join(posix.dirname(file), path) + '/');
      if (to) {
        found.add(
          `${file}: imports ${to.slice(tools.length)}, of one tool; code no tool owns imports none, and code of a tool goes in its folder`,
        );
      }
    }
  }
  return [...found];
}

/* No file of src/tools/ is generated (Peter, 2026-12-15): what is made of the tools' folders, the sets the tests take,
   what a page says of the tools before it loads them and what Plicea lends a package, is made while a bundle is made
   (scripts/tools.mjs, toolSources), so that a tool is added and taken away by its folder alone and nothing names it. */
export function generatedIn(paths) {
  return paths
    .filter(file => /^(src\/tools|test\/support\/tools)\/.*\.generated\.[cm]?[jt]sx?$/.test(file))
    .map(
      file =>
        `${file}: no file of the tools is generated; what is made of their folders is made while a bundle is made (scripts/tools.mjs), and node scripts/tools.mjs takes away what an earlier one wrote`,
    );
}

/* What the TypeScript guiding principles of etalii.adp (docs/typescript-guiding-principles.md) ask that no rule of
   the linter holds, as far as Plicea already keeps it (Peter, 2026-12-21): no enum, but a union of string literals or
   an object as const (ADP-ENUM-001), and no type in braces in a @param, where the signature says it (ADP-DOC-002). */
export function guideIn(texts) {
  const found = [];
  for (const [file, text] of Object.entries(texts)) {
    /* the code buf writes from the contract (gen/) is no one's to write */
    if (!/\.tsx?$/.test(file) || file.includes('/gen/')) {
      continue;
    }
    const code = bare(text);
    for (const m of code.matchAll(/^[ \t]*(?:export\s+)?(?:declare\s+)?(?:const\s+)?enum\s+\w+/gm)) {
      found.push(
        `${file}:${lineOf(code, m.index)}: an enum; a union of string literals, or an object as const with its type, says the same in JavaScript (ADP-ENUM-001)`,
      );
    }
    for (const m of text.matchAll(/@param\s*\{/g)) {
      found.push(`${file}:${lineOf(text, m.index)}: a @param names a type; the signature says it (ADP-DOC-002)`);
    }
  }
  return found;
}

/* Runs every check of the boundaries between the core, the tools, the relay and the service, and says what each
   found. */
export async function checkBoundary() {
  const found = [];
  const names = await exampleNames();
  const read = {};
  for (const file of [
    ...(await files(src)),
    ...(await files(tools.slice(0, -1))),
    ...(await files(RELAY.slice(0, -1))),
    ...(await files(SERVICE.slice(0, -1))),
  ]) {
    read[file] = await readText(file);
  }
  const { texts, real } = versionlessTexts(read);
  /* a finding starts with the file it is about, which is said where it really is */
  const really = finding => {
    const file = /^[^\s:]+/.exec(finding)?.[0];
    return file && real.has(file) && real.get(file) !== file ? real.get(file) + finding.slice(file.length) : finding;
  };
  for (const [file, text] of Object.entries(texts)) {
    found.push(...findingsIn(file, text, names));
  }
  const allowed = JSON.parse(await readFile('scripts/checks.names.json', 'utf8').catch(() => '{}'));
  delete allowed.$comment;
  const named = kindNamesIn(texts, await toolNames(), allowed);
  const upward = JSON.parse(await readFile('scripts/checks.layers.json', 'utf8'));
  delete upward.$comment;
  const crossing = JSON.parse(await readFile('scripts/checks.boundary.json', 'utf8'));
  delete crossing.$comment;
  const single = JSON.parse(await readFile('scripts/checks.single.json', 'utf8'));
  delete single.$comment;
  const long = JSON.parse(await readFile('scripts/checks.long.json', 'utf8'));
  delete long.$comment;
  const plain = Object.fromEntries(Object.entries(texts).map(([file, text]) => [file, bare(text)]));
  return [
    ...found,
    ...copiesIn(texts),
    ...declarationsIn(texts),
    ...toolSideIn(texts),
    ...sharedFoldersIn(texts),
    ...outsideToolsIn(texts),
    ...generatedIn([...Object.keys(texts), ...(await files('test/support/tools'))]),
    ...named,
    ...layersIn(texts, upward),
    ...cyclesIn(texts),
    ...twoWayIn(texts),
    ...crossingsIn(texts, crossing),
    ...coreReachesIn(texts, crossing),
    ...singleUsesIn(plain, single),
    ...longIn(texts, long),
    ...guideIn(texts),
  ].map(really);
}

if (process.argv[1]?.endsWith('checks.mjs')) {
  const refused = await checkBoundary();
  for (const one of refused) {
    console.error(one);
  }
  process.exit(refused.length ? 1 : 0);
}
