/* What only the storage and what is behind it may do: keep something in the browser, reach a network, read what git
   wrote and answer the calls of the contract. Each rule answers what it finds in one file (checks.mjs). */
import {
  CLONE_WORKER,
  GIT_BROWSER,
  GIT_STORE,
  LINKS_STORE,
  RELAY,
  behind,
  foundAt,
  git,
  gitDiff,
  inCode,
  isBackendTool,
  isProgram,
  isTool,
  program,
  reachedBy,
  service,
  src,
  storage,
} from './checks-shared.mjs';
import { isWayOut } from './checks-outside.mjs';
import { GIVES_TOOLS } from './checks-imports.mjs';

/* What only the storage may use: what a browser keeps, and every way of reaching a network or another tab. A WebSocket
   that a sentence speaks of, as the name of the WebSocket client does, is no use of one. */
const KEPT =
  /\b(localStorage|sessionStorage|indexedDB|(?<!\ba )WebSocket(?! [Cc]lient\b)|BroadcastChannel|EventSource|XMLHttpRequest)\b|(?<![.\w])fetch\(|navigator\.(locks|storage|sendBeacon)/g;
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
export const opens = named =>
  OPEN.has(named) || (/^storage\/.+\//.test(named) && OPEN.has(named.slice(0, named.lastIndexOf('/'))));

/* The composition roots of the pages, the one place each that reaches behind the storage (modularity analysis F1):
   client/portal/connect.ts picks the backend a visit uses, from the names of the backends, and loads it when the
   page connects; client/collaborate/shared-view.ts hands the shared view of a collaboration its own backend. They
   sit with the pages, above the storage and the service, so that the storage imports nothing of the service. */
const COMPOSES = new Map([
  ['src/core/client/portal/connect.ts', new Set(['storage/backend', 'service/backends/names'])],
  [
    'src/core/client/collaborate/shared-view.ts',
    new Set(['service/backends/guest', 'service/backends/guest/scope', 'service/backends/worker']),
  ],
]);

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

/* where a row of git is run and what it wrote is read */
const GIT_READ = new Set([git + 'program/run.ts', git + 'program/answers.ts']);

/* whether a file is a page's: neither behind the storage nor of the relay, which is deployed on its own */
const isPage = file => !behind(file) && !file.startsWith(RELAY);
/* What a browser keeps, or a way to a network, used outside the storage. The worker of a clone is no page: it keeps the
   clone in the browser's database itself, and of the storage it holds the one end of the wire's connection over a
   port. The modules that are the ways out themselves are held by checks-outside.mjs. */
export function keptIn({ file, text }) {
  return isPage(file) && !file.startsWith(CLONE_WORKER) && !isWayOut(file)
    ? [...text.matchAll(KEPT)].map(m =>
        foundAt(file, text, m.index, `${m[0].replace('(', '')} is used outside ${storage}`),
      )
    : [];
}

/* whether a module is behind the storage, where a page does not go but through what is open */
const isBehind = reached =>
  reached.startsWith(storage.slice(0, -1)) ||
  reached.startsWith(service) ||
  (reached.startsWith(git) && !reached.startsWith(gitDiff)) ||
  isBackendTool(reached);
/* which files may import which modules behind the storage, by the module's path and its name in the core */
const MAY_OPEN = [
  (_file, _reached, named) => opens(named),
  (file, _reached, named) => COMPOSES.get(file)?.has(named),
  (file, _reached, named) => /^src\/tools\/ide\/ide-(git|commit)\/client\//.test(file) && GIT_READS.has(named),
  (file, reached) => isTool(file) && isBackendTool(reached),
  (file, reached, named) => file.startsWith(CLONE_WORKER) && (WORKER_READS.has(named) || isProgram(reached)),
  (file, reached) => GIVES_TOOLS.test(file) && reached === 'src/core/loader/set',
];
/* a page that imports a module behind the storage that is not open to it */
export function openedIn({ file, text }) {
  const found = [];
  for (const m of isPage(file) ? text.matchAll(/from\s+'(\.[^']*)'/g) : []) {
    const reached = reachedBy(file, m[1]).replace(/\.tsx?$/, '');
    const named = reached.startsWith(src + '/') ? reached.slice(src.length + 1) : reached;
    if (isBehind(reached) && !MAY_OPEN.some(may => may(file, reached, named))) {
      found.push(foundAt(file, text, m.index, `a page imports ${named}; pages read through storage/index`));
    }
  }
  return found;
}

/* the names an import takes, each as the module calls it */
const takenBy = list =>
  list.split(',').map(
    name =>
      name
        .replace(/^\s*type\s+/, '')
        .trim()
        .split(/(?<!\s)\s+as\s+/)[0],
  );
/* What git writes is read in two files alone (etalii.adp spec 109, contracts/git-questions.md): a row of the table is
   run and its text read in src/core/git/program/run.ts and answers.ts, and whoever is elsewhere asks a question of the
   port and is handed what it is. */
export function gitReadsIn({ file, text }) {
  const found = [];
  for (const m of GIT_READ.has(file) ? [] : text.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s+'([^']*)'/g)) {
    const read = GIT_READ.has(reachedBy(file, m[2]).replace(/\.ts$/, '') + '.ts') ? takenBy(m[1]) : [];
    const wrong = read.find(name => name === 'runGit' || name === 'Ran' || /^parse[A-Z]/.test(name));
    if (wrong) {
      found.push(
        foundAt(
          file,
          text,
          m.index,
          `${wrong} is imported outside ${git}program/run.ts and answers.ts; git is asked through the port (${git}port.ts), which hands on what it said as what it is`,
        ),
      );
    }
  }
  return found;
}
/* isomorphic-git answers in the browser's git alone, and in the worker that clones for it */
export function isomorphicGitIn({ file, text }) {
  return [GIT_BROWSER, CLONE_WORKER, RELAY].some(folder => file.startsWith(folder))
    ? []
    : [...text.matchAll(/from\s+'isomorphic-git(?:\/[^']*)?'/g)].map(m =>
        foundAt(file, text, m.index, `isomorphic-git is imported outside ${GIT_BROWSER} and the worker of the clone`),
      );
}
/* the browser's git knows the program's git by its types and its refusal alone: it runs nothing and reads no text */
export function programGitIn({ file, text }) {
  const found = [];
  const imports = file.startsWith(GIT_BROWSER)
    ? text.matchAll(/import\s*(type\s*)?\{([^}]*)\}\s*from\s+'\.\.\/program\/[^']*'/g)
    : [];
  for (const m of imports) {
    const names = m[1] ? [] : m[2].split(',').map(name => name.trim());
    const wrong = names.find(name => name && !name.startsWith('type ') && name !== 'GitRefused');
    if (wrong) {
      found.push(
        foundAt(
          file,
          text,
          m.index,
          `the browser's git imports ${wrong} of the program's git; it may know its types and GitRefused`,
        ),
      );
    }
  }
  return found;
}

/* One server answers the storage contract (etalii.adp spec 109, FR-026, contracts/backends.md): a call of it is
   answered where the program registers it, in the program's stores and its Git store, and nowhere else. A backend
   carries calls there; it answers none itself. */
const ANSWERS = /\.on\(\s*([A-Z]\w*)\.method\.(\w+)/g;
const answersCalls = file =>
  file.startsWith(program + '/') || file.startsWith(GIT_STORE + '/') || file.startsWith(LINKS_STORE + '/');
/* a call of the contract that is answered outside the program */
export function answersIn({ file, text }) {
  return inCode(file) && !answersCalls(file)
    ? [...text.matchAll(ANSWERS)].map(m =>
        foundAt(
          file,
          text,
          m.index,
          `${m[1]}.${m[2]} is answered here; one server answers the storage contract, the program's (src/core/service/workspace/)`,
        ),
      )
    : [];
}
