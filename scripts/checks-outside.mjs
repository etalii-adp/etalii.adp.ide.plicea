/* One module for each way out of Plicea (ADP-BOUNDARY-008): the core reaches the file system through src/core/files.ts,
   the network through src/core/network.ts and what a browser keeps through src/core/browser-kept.ts, and nothing else
   does so itself. A tool reaches them through ide-io (checks-boundary.mjs), and a page through the storage
   (checks-storage.mjs, keptIn). */
import { RELAY, behind, foundAt, importedIn, inCode, isForm, reachedBy, CLONE_WORKER } from './checks-shared.mjs';

/* each way out, by the module that has it */
const WAYS = {
  'src/core/files.ts': { what: 'the file system', used: /\bfrom '(?:node:)?fs(?:\/promises)?'/g },
  'src/core/network.ts': {
    what: 'the network',
    used: /(?<![.\w])fetch(?=\()|\bnew (?:WebSocket|EventSource|XMLHttpRequest)\b/g,
  },
  'src/core/browser-kept.ts': {
    what: 'what a browser keeps',
    used: /(?<!['.\w])(?:localStorage|sessionStorage|indexedDB)\b(?!['\w])/g,
  },
};
/* the modules that are the ways out themselves */
export const isWayOut = file => file in WAYS;
/* a fetch that a module writes of its own, or imports, is no request over HTTP: git's fetch, and that of the stores */
const DECLARED = /(?:\b(?:function|async|private|public|protected|get)\s+|^ {2})$/;
const OWN_FETCH = /import\s+(?:type\s+)?\{[^}]*\bfetch\b[^}]*\}\s+from|\bconst fetch = /;
const isOwnFetch = (text, m) =>
  m[0] === 'fetch' && (OWN_FETCH.test(text) || DECLARED.test(text.slice(text.lastIndexOf('\n', m.index) + 1, m.index)));

const isPageCode = file => file.startsWith('src/core/client/');
const moduleOf = (file, named) => reachedBy(file, named).replace(/\.ts$/, '') + '.ts';

/* the modules that stand for those of Node where the program runs in the worker of a page */
const SHIMS = CLONE_WORKER + 'shims/';
/* what a module of the core uses of the outside itself, and a page that takes a way out past the storage */
export function outsideIn({ file, text }) {
  if (
    isWayOut(file) ||
    file.startsWith(SHIMS) ||
    file.startsWith(RELAY) ||
    file.startsWith('src/tools/') ||
    /* the form of a project on disk imports nothing of Node at all, which checks-form.mjs says */
    isForm(file) ||
    !inCode(file)
  ) {
    return [];
  }
  /* a page goes through the storage, which checks-storage.mjs says of the network and of what a browser keeps */
  const isPage = !behind(file) && !file.startsWith(CLONE_WORKER);
  const used = Object.entries(WAYS)
    .filter(([way]) => !isPage || way === 'src/core/files.ts')
    .flatMap(([way, { what, used }]) =>
      [...text.matchAll(used)]
        .filter(m => !isOwnFetch(text, m))
        .map(m => foundAt(file, text, m.index, `reaches ${what} itself; the core does so through ${way} alone`)),
    );
  const past = importedIn(text)
    .filter(({ named }) => isPage && isPageCode(file) && named.startsWith('.') && isWayOut(moduleOf(file, named)))
    .map(({ index, named }) => foundAt(file, text, index, `a page imports ${named}; pages read through storage/index`));
  return [...used, ...past];
}
