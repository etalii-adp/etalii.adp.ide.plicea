/* The errors of a project's files (project-format.md, section 9): what is wrong, in words, and the files it disables.
   An error is found when the files are read and is gone when the same read no longer finds it; nothing keeps one.
   Nothing here reads a disk. */
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../storage/rules/names-and-paths';
import { GROUP_TYPE } from '../loader/system';
import { textOrder } from '../platform/texts/order';
import { nth } from '../platform/present';

export type ErrorCode =
  | 'duplicate-id'
  | 'id-mismatch'
  | 'gone'
  | 'unreadable-settings'
  | 'unknown-kind'
  | 'conflict'
  | 'unreadable-document'
  | 'link'
  | 'name';

export interface DiskError {
  code: ErrorCode;
  /* what is wrong, for the error panel */
  message: string;
  /* the files it touches, from the project's root; none of them is written until it is gone */
  paths: string[];
  /* the element it is about, when it is about one */
  itemId?: string | undefined;
  /* true for a file that is text and is repaired in its text, whatever its code says of other files */
  asText?: boolean;
}

/* a path from the project's root, of a folder and a name in it; the root itself is the empty path */
export const join = (folder: string, name: string): string => (folder ? `${folder}/${name}` : name);
export const settingsPath = (folder: string): string => join(folder, SETTINGS_FILE);
export const userSettingsPath = (folder: string): string => join(folder, USER_SETTINGS_FILE);

/* a settings file that cannot be read, or that the schema of its kind refuses; nothing when it is as it should be.
   check is handed the kind a file names and what it holds, and answers what its schema refuses */
export function settingsError(
  path: string,
  read: { error: string } | { settings: { kind?: string }; plain: Record<string, unknown> },
  check?: (kind: string | undefined, plain: Record<string, unknown>) => string | undefined,
  itemId?: string,
): DiskError | undefined {
  const why = 'error' in read ? read.error : check?.(read.settings.kind, read.plain);
  return why
    ? { code: 'unreadable-settings', message: `${path} cannot be read. ${why}`, paths: [path], itemId }
    : undefined;
}

/* where an id is carried: the .adp that holds it, and what the element is on disk */
export interface Carried {
  id: string;
  /* the .adp that gives the element this id */
  settings: string;
  /* the element's own file or folder */
  path: string;
  name: string;
}
/* an id that more than one element carries: one error, with every .adp that carries it and every such element */
export function duplicateIds(carried: Iterable<Carried>): DiskError[] {
  const byId = new Map<string, Carried[]>();
  for (const one of carried) {
    byId.set(one.id, [...(byId.get(one.id) ?? []), one]);
  }
  return [...byId.values()]
    .filter(same => new Set(same.map(one => one.path)).size > 1)
    .map(same => ({
      code: 'duplicate-id' as const,
      message: `${same.map(one => `"${one.name}"`).join(' and ')} carry the same id, ${nth(same, 0).id}. An id is carried by one element.`,
      paths: [...new Set(same.flatMap(one => [one.settings, one.path]))].sort(textOrder),
      itemId: nth(same, 0).id,
    }));
}

/* a kind as an .adp names it: its type and its version */
const KIND = /^(adp\/[a-z]+(?:-[a-z]+)*)@(\d+)\.(\d+)\.(\d+)$/;
const newer = (a: number[], b: number[]): boolean => {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) {
      return nth(a, i) > nth(b, i);
    }
  }
  return false;
};
/* what is wrong with the kind a file names, given the kinds the tools know by their type with its version; nothing
   when a tool knows it */
export function kindError(
  named: string,
  known: Iterable<string>,
  path: string,
  itemId?: string,
): DiskError | undefined {
  const asked = KIND.exec(named);
  const error = (message: string): DiskError => ({ code: 'unknown-kind', message, paths: [path], itemId });
  if (!asked) {
    return error(`"${named}" is not a kind: a kind reads as ${GROUP_TYPE}@0.0.1.`);
  }
  for (const type of known) {
    const has = KIND.exec(type);
    if (!has || has[1] !== asked[1]) {
      continue;
    }
    return newer(asked.slice(2).map(Number), has.slice(2).map(Number))
      ? error(`${named} is newer than the tool here, which knows ${type}.`)
      : undefined;
  }
  return error(`No tool here knows the kind ${asked[1]}.`);
}

/* whether a text holds the markers git leaves in a file it could not merge */
export function hasConflictMarkers(text: string): boolean {
  let stage = 0;
  for (const line of text.split('\n')) {
    const bare = line.replace(/\r$/, '');
    if (stage === 0 && /^<{7}( |$)/.test(bare)) {
      stage = 1;
    } else if (stage === 1 && /^={7}$/.test(bare)) {
      stage = 2;
    } else if (stage === 2 && /^>{7}( |$)/.test(bare)) {
      return true;
    }
  }
  return false;
}
export const conflictError = (path: string, itemId?: string): DiskError => ({
  code: 'conflict',
  message: `${path} holds a conflict that is not resolved.`,
  paths: [path],
  itemId,
});

/* whether an error keeps a file from being written */
export const disables = (errors: Iterable<DiskError>, path: string): DiskError | undefined => {
  for (const error of errors) {
    if (error.paths.includes(path)) {
      return error;
    }
  }
  return undefined;
};
