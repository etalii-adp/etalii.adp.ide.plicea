/* What a level is (project-format.md, section 4): what its folder lists, the elements that gives, and the kinds a file's
   ending says it can be of. level-reading.ts reads a listing as one. */
import type { Carried, DiskError } from './errors';
import type { Read } from './pairs-of';
import type { Settings } from '../platform/adp-file';
import type { DocumentIdentity } from '../platform/adp-file';
import { toolOf as typeOf } from '../platform/kind';
import { FILE_TYPE } from '../loader/system';

/* how a kind is kept, as the catalogue says it: the type an .adp names it by, the ending of its one file, the files of
   its folder, or inside the file of its parent */
export interface KindOnDisk {
  readonly name: string;
  readonly type: string;
  readonly storedSuffix: string;
  readonly storedFiles: readonly string[];
  readonly storedInside: boolean;
  /* the other endings a file of it may have, as .ily beside .ly (etalii.adp spec 120) */
  readonly alsoSuffixes?: readonly string[];
  /* the names of the kinds an element of it can hold, where the kind decides that */
  readonly takes?: readonly string[];
}
/* one name in a folder; for a subfolder, what its own .adp read as, when it has one; for a file that is an .adp of
   its own, what it read as */
export interface Listed {
  name: string;
  folder: boolean;
  own?: Read<Settings> | undefined;
  document?: { identity: DocumentIdentity } | { error: string } | undefined;
}
/* an element of a level as its files give it */
export interface Found {
  id: string;
  name: string;
  /* its kind as its .adp names it, with its version; empty when nothing says it */
  kind: string;
  icon?: string | undefined;
  /* the colour its icon is drawn in, where that is not the colour of its kind */
  colour?: string | undefined;
  /* the keys its kind lets its entry carry (entry-keys.ts), for a file entered with its name and kind */
  keys?: Record<string, string> | undefined;
  /* the tools added to a file entered with its name and kind; a folder's are in its own settings */
  tools?: string[] | undefined;
  /* its name on disk, in the level's folder */
  disk: string;
  folder: boolean;
  /* false for what is on disk and no .adp enters: its id is made from its path and kept nowhere */
  entered: boolean;
  /* a folder element's own settings */
  own?: Settings;
  /* true for a file that is an .adp of its own: its id, name, kind, icon and colour are in it, and its entry names
     its file */
  adp?: true;
}
export interface Level {
  /* the elements, in their order: the entered ones as the .adp lists them, then folders nobody listed, then files
     nobody entered, each by name */
  items: Found[];
  /* the files beside the elements */
  files: string[];
  errors: DiskError[];
  /* which id each element carries and where, for the errors that span a project */
  carried: Carried[];
}

/* The kind of a file that is entered and is no element: it is a file beside the elements, and shows where the files
   of the folder show. That is how a file with the ending of a kind the level takes stays a plain file. */
export const PLAIN_FILE = FILE_TYPE;
export const isPlainFile = (found: { kind: string }): boolean => typeOf(found.kind) === PLAIN_FILE;

/* the kinds a file nobody entered can be of: the kinds the level takes whose ending the file has, where the longest
   ending decides. More than one is kept with one ending where each is a document that is an .adp of its own, whose
   file names its kind. */
export function kindsByEnding(
  file: string,
  kinds: readonly KindOnDisk[],
  takes?: readonly string[],
): readonly KindOnDisk[] {
  const fits = kinds.filter(kind => endingOf(file, kind) && (!takes || takes.includes(typeOf(kind.type))));
  const longest = Math.max(0, ...fits.map(kind => endingOf(file, kind).length));
  return fits.filter(kind => endingOf(file, kind).length === longest);
}
/* the ending of a kind a file's name has, its stored one or another it may have (alsoSuffixes), the longest where
   several fit; empty where none does, or the name is no more than the ending */
export function endingOf(file: string, kind: Pick<KindOnDisk, 'storedSuffix' | 'alsoSuffixes'>): string {
  if (!kind.storedSuffix) {
    return '';
  }
  const endings = [kind.storedSuffix, ...(kind.alsoSuffixes ?? [])].filter(
    ending => file.length > ending.length && file.endsWith(ending),
  );
  return endings.reduce((longest, ending) => (ending.length > longest.length ? ending : longest), '');
}
/* the kind a file nobody entered is of by its ending alone: none when no kind or more than one fits */
export function kindByEnding(
  file: string,
  kinds: readonly KindOnDisk[],
  takes?: readonly string[],
): KindOnDisk | undefined {
  const best = kindsByEnding(file, kinds, takes);
  return best.length === 1 ? best[0] : undefined;
}
