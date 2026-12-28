/* What a look at the files of a project found, and how much of them is looked at at once. */
import type * as text from '../files/text';
import type { Finding } from '../../../platform/service/statement';
import { userTools } from '../../../loader/set';
import type { Node } from '../nodes';
import { join } from '../../../disk/errors';
import { keptFileOf } from '../../../platform/kept-file';
import { ViewMode } from '../../../storage/gen/adp/storage/v1/levels_pb';
import { PREVIEW_FILE, SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../storage/rules/names-and-paths';

/* what a check of a tool found in a file: a sentence, or a finding with how bad it is and where (DocumentChecks) */
export type CheckFound = string | Finding;
/* how many characters of its hash a commit is named by */
export const SHORT = 7;
/* how many files of a level are looked at at the same time when the whole project is read */
export const SIDE_BY_SIDE = 32;
/* a project of more elements than this is shown before all of its files were looked at */
export const LOOKED_AT_ONCE = 2000;

/* the endings of the files the tools without a kind keep of the items they were added to (ToolNamed.keeps) */
export const keptEndings = (): string[] => [
  ...new Set(Object.values(userTools().added ?? {}).flatMap(one => (one.keeps ? [one.keeps] : []))),
];
/** The path of the file a tool keeps of an element: in the folder of one that is a folder, and beside any other. */
export const keptOf = (node: Pick<Node, 'path' | 'found'>, ending: string): string =>
  node.found.folder
    ? join(node.path, keptFileOf(undefined, ending))
    : join(node.path.split('/').slice(0, -1).join('/'), keptFileOf(node.path.split('/').pop(), ending));

export const VIEW = { files: ViewMode.FILES, logical: ViewMode.LOGICAL } as const;
/* the files a folder has for itself, which are never listed beside its elements */
export const OWN: ReadonlySet<string> = new Set([SETTINGS_FILE, USER_SETTINGS_FILE, PREVIEW_FILE]);

/* what a look at an element's own file gave: what the system says of it, and what it holds where that is asked */
export interface Looked {
  seen: string;
  read?: ReturnType<typeof text.read>;
  /* the start of a file that is no text by its kind (ToolKind.binary) */
  start?: Uint8Array;
}
/* how much of such a file is looked at: a picture says what it is and how large well within it */
export const LOOKED_AT = 1024 * 1024;

/* the folders filesEnding does not look in, and the most files it answers */
export const UNSEARCHED: ReadonlySet<string> = new Set(['.git', 'node_modules']);
export const MOST_FOUND = 1000;
