/* How the files of src/ are put in folders: a folder is named for what its files are for (ADP-STRUCTURE-008), the folders
   of a tool have the same names in every tool (ADP-STRUCTURE-002), and a folder that holds many files groups them
   (ADP-STRUCTURE-006). */
import { posix } from 'node:path';

/* names that say nothing of what a folder is for, so that everything ends up in it */
const CATCH_ALL = new Set(['common', 'helper', 'helpers', 'lib', 'misc', 'shared', '_shared', 'util', 'utils']);
/* a name of another convention for a folder every tool has, and the name it has here (docs/tools.md) */
const SIDES = new Map([
  ['api', 'service'],
  ['model', 'format'],
  ['test', 'tests'],
  ['ui', 'client'],
]);
const SIDE = /^src\/tools\/.+?\/\d+\.\d+\.\d+\/([^/]+)\/|^src\/tools\/(?:external\/github|[^/]+)\/[^/]+\/([^/]+)\//;
/* the templates of a tool are files of a person's project, with the folders the makers of its frameworks ask for */
const NOT_OURS = /\/(?:templates|gen|tests)\//;
/* the files every tool names alike, and the folder of a tool they are in (docs/naming.md) */
const PLACES = new Map([
  ['agent.ts', 'service/agent'],
  ['meta.ts', 'service/agent'],
  ['calls.ts', 'service/calls'],
]);
/* a word an id of a tool says a technology with, and the one word every id says it with (docs/naming.md) */
const ONE_WORD = new Map([
  ['tscript', 'typescript'],
  ['ts', 'typescript'],
  ['js', 'nodejs'],
  ['net', 'dotnet'],
]);
const TOOL_ID = /^src\/tools\/([^/]+)\/([^/]+)\/\d+\.\d+\.\d+\//;
const OF_TOOL = /^((?:src\/tools|test\/support\/tools)\/.+?\/\d+\.\d+\.\d+)\/(.+)$/;
/** The most files of code a folder holds before they are grouped. */
export const MOST_FILES = 15;

/** What is wrong with the folders of these files, by their paths. */
export function foldersIn(paths) {
  const found = new Set();
  const held = new Map();
  for (const file of paths) {
    const [, set, id] = TOOL_ID.exec(file) ?? [];
    const other = id?.split('-').find(part => ONE_WORD.has(part));
    if (other) {
      found.add(
        `src/tools/${set}/${id}/: the id of a tool says ${ONE_WORD.get(other)}, as every id does, not ${other} (docs/naming.md)`,
      );
    }
    if (id?.startsWith('ide-') && set !== 'ide') {
      found.add(
        `src/tools/${set}/${id}/: ide- begins the id of a system tool under src/tools/ide/ alone (docs/naming.md)`,
      );
    }
    const [, tool, within] = OF_TOOL.exec(file) ?? [];
    const place = PLACES.get(posix.basename(file));
    if (tool && place && posix.dirname(within) !== place) {
      found.add(
        `${file}: ${posix.basename(file)} of a tool is in its ${place}/ folder, as in every tool; a file that is something else has another name (docs/naming.md)`,
      );
    }
    if (!/^src\/.*\.tsx?$/.test(file) || NOT_OURS.test(file)) {
      continue;
    }
    const folder = posix.dirname(file);
    held.set(folder, (held.get(folder) ?? 0) + 1);
    const parts = folder.split('/');
    const vague = parts.findIndex(part => CATCH_ALL.has(part));
    if (vague !== -1) {
      found.add(
        `${parts.slice(0, vague + 1).join('/')}/: a folder is named for what its files are for; ${parts[vague]} is the name of any file (ADP-STRUCTURE-008)`,
      );
    }
    const said = SIDE.exec(file);
    const side = said?.[1] ?? said?.[2];
    if (SIDES.has(side)) {
      found.add(
        `${file.slice(0, file.indexOf(`/${side}/`))}/${side}/: a tool has this in its ${SIDES.get(side)}/ folder, as every tool (ADP-STRUCTURE-002, docs/tools.md)`,
      );
    }
  }
  for (const [folder, count] of held) {
    if (count > MOST_FILES) {
      found.add(
        `${folder}/: it holds ${count} files of code, more than ${MOST_FILES}; group what belongs together in folders of its own (ADP-STRUCTURE-006)`,
      );
    }
  }
  return [...found];
}
