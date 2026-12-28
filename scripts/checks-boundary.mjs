/* The boundary between the tools and the core, held both ways (checks.mjs). */
import { Listed, bare, foundAt, reachesIn, src, tools } from './checks-shared.mjs';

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
  /^src\/core\/client\/portal\/tool\/kit$/,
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
const RAW_WEB = /(?<![.\w])((?<!\ba )WebSocket(?! [Cc]lient\b)|XMLHttpRequest|EventSource)\b|(?<![.\w])fetch\(/g;
const crosses = file => file.startsWith(tools) && !file.startsWith(SYSTEM_TOOLS) && /\.tsx?$/.test(file);
/* what a tool uses of files, processes and the network itself: what it is, and where */
function rawIn(plain) {
  const ownFetch = /import\s+(?:type\s+)?\{[^}]*\bfetch\b[^}]*\}\s+from/.test(plain);
  return [
    ...[...plain.matchAll(RAW_IO)].map(m => ({
      index: m.index,
      what: `node:${m[1]}`,
      whose: "files, processes and the network are ide-io's",
    })),
    ...[...plain.matchAll(RAW_WEB)]
      .map(m => ({ index: m.index, what: m[1] ?? 'fetch', whose: "the network is ide-io's" }))
      .filter(({ what }) => what !== 'fetch' || !ownFetch),
  ];
}
/* Where a tool imports the core other than through its public face, or uses files, processes or the network itself,
   apart from what checks.boundary.json lists. */
export function crossingsIn(texts, allowed) {
  const crossings = new Listed(
    Object.entries(allowed)
      .filter(([name]) => name !== 'composition-root')
      .flatMap(([, group]) => group.imports),
  );
  for (const [file, text] of Object.entries(texts)) {
    if (!crosses(file)) {
      continue;
    }
    for (const { index, takes, reached } of reachesIn(file, text)) {
      if (takes && reached.startsWith(src + '/') && !CONTRACT_MODULES.some(pattern => pattern.test(reached))) {
        crossings.note(
          `${file} -> ${reached}`,
          foundAt(
            file,
            text,
            index,
            `a tool imports ${reached} of the core; it reaches it through ${faceOf(reached)} (etalii.adp spec 116, checks.boundary.json)`,
          ),
        );
      }
    }
    for (const { index, what, whose } of rawIn(bare(text))) {
      crossings.note(
        `${file} -> ${what}`,
        foundAt(file, text, index, `a tool uses ${what} itself; ${whose} (etalii.adp spec 116, FR-005)`),
      );
    }
  }
  return crossings.end(pair => `checks.boundary.json: ${pair} no longer crosses; take it off the list`);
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
  const reaches = new Listed(allowed['composition-root']?.imports ?? []);
  for (const [file, text] of Object.entries(texts)) {
    if (!file.startsWith(src + '/') || !/\.tsx?$/.test(file)) {
      continue;
    }
    for (const { index, reached } of reachesIn(file, text)) {
      if (reached.startsWith(tools) && !TOOL_CONTRACT.test(reached)) {
        reaches.note(
          `${file} -> ${reached}`,
          foundAt(
            file,
            text,
            index,
            `the core imports ${reached}, of a tool; the core is handed what it needs of a tool where its entry point starts (etalii.adp spec 116, FR-039, checks.boundary.json composition-root)`,
          ),
        );
      }
    }
  }
  return reaches.end(pair => `checks.boundary.json: ${pair} no longer goes into a tool; take it off the list`);
}
