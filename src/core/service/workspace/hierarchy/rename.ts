/* Renames an item of the hierarchy, with its files. */
import * as text from '../files/text';
import {
  type Worked,
  bytesAt,
  entryOf,
  filesOf,
  invalid,
  ownSheetOf,
  sheetOf,
  stamped,
  untouched,
  written,
} from './sheets';
import type { DiskProject } from '../project';
import type { Node } from '../nodes';
import { nameFree, own, suffixOf } from './add';
import { keptName, slug } from '../../../storage/rules/names-and-paths';
import { newDiskName, refusedIn } from '../../../disk/names';
import { join, settingsPath } from '../../../disk/errors';
import type { Step } from '../files/write';
import { present } from '../../../platform/present';
import { newFolderOf, starterOf } from '../../making/starters';
import { keptAs } from '../create';

/* a name as it was typed, refused where it is none an element has */
export function named(given: string): string {
  const name = given.trim();
  if (!name) {
    throw invalid('A name is required.');
  }
  if (/[\\/:*?"<>|]/.test(name)) {
    throw invalid('A name cannot contain \\ / : * ? " < > |');
  }
  return name;
}

/* Another name for an element (Peter, 2026-12-15): the name its .adp keeps, in its entry, in the .adp of its own folder
   or in the file that is an .adp of its own, and its file or folder keeps the name it has on disk; Rename File gives
   that another (renameFile). An element that was just made and is named for the first time (first) takes a name on
   disk made from its new name too, and a new document that is still what its kind starts one with starts with it.
   A folder that says its name nowhere but in its name on disk is renamed on disk all the same. Nothing where the name
   is the one it has. */
export async function rename(
  disk: DiskProject,
  node: Node,
  given: string,
  first = false,
): Promise<Worked<Record<string, never>> | undefined> {
  const name = named(given);
  const { found, parent } = own(node);
  untouched(disk, ...filesOf(node));
  if (parent) {
    await nameFree(disk, parent, name, node);
  }
  if (name === found.name) {
    return undefined;
  }
  const kept = found.own ?? found.adp ?? !found.folder;

  let disked = found.disk;
  /* in a project whose folders other things name, a name is changed and its file or folder stays where it is */
  if (parent && !disk.as.managed && (first || !kept)) {
    const suffix = suffixOf(disk, node);
    const others = (await disk.names(parent.path)).filter(other => other !== found.disk);
    if (found.disk === slug(found.name) + suffix) {
      disked = newDiskName(name, suffix, others);
    } else if (found.disk === found.name + suffix) {
      /* its name on disk is its name as it is written: the new one has to be a name a folder can hold */
      disked = name + suffix;
      const refused = refusedIn(disked, others);
      if (refused) {
        throw invalid(refused);
      }
    }
  }
  const path = parent ? join(parent.path, disked) : '';
  const steps: Step[] = [];
  if (disked !== found.disk) {
    steps.push({ do: 'rename', from: node.path, to: path }, ...wrappedRenamed(disk, node, path, disked));
  }
  if (found.own) {
    /* a folder says its name in its own .adp */
    const own = await ownSheetOf(disk, node);
    own.settings.name = name;
    steps.push(...written(own, settingsPath(path)));
    if (first) {
      steps.push(...(await restartedFolder(disk, node, found.name, name, path)));
    }
  }
  /* and so does a file that is an .adp of its own */
  if (found.adp) {
    steps.push(...(await stamped(disk, node, { name }, path)));
  } else if (first && !found.own && !found.folder) {
    steps.push(...(await restarted(disk, node, found.name, name, path)));
  }
  if (parent) {
    const sheet = await sheetOf(disk, parent);
    const entry = present(entryOf(sheet, node), 'entryOf(sheet, node)');
    if (found.folder) {
      entry.folder = disked;
    } else if (found.adp) {
      entry.file = disked;
    } else {
      [entry.name, entry.file] = [name, disked];
    }
    steps.push(...written(sheet));
  }
  return { label: `Rename ${found.name} to ${name}`, steps, answer: {} };
}

/* the files a folder that was renamed holds and is kept as, where they are named after it (a .NET project's project
   file): renamed with it, so that it is still kept as them */
export function wrappedRenamed(disk: DiskProject, node: Node, path: string, now: string): Step[] {
  /* what a link leads to keeps its files' names, whatever the link is called */
  const files = node.found.folder && !disk.isLink(node) ? (disk.kind(node)?.storedFiles ?? []) : [];
  return files
    .filter(file => file.startsWith('*'))
    .map(file => ({
      do: 'rename' as const,
      from: join(path, keptName(file, node.found.disk)),
      to: join(path, keptName(file, now)),
    }));
}

/* A new document that is still what its kind starts one with, as a Markdown document's heading of its name, starts
   with its new name: it was given the name it was made with only until it was named. */
async function restarted(disk: DiskProject, node: Node, was: string, name: string, path: string): Promise<Step[]> {
  const kind = disk.kind(node);
  if (!kind || kind.binary || starterOf(kind.name, was) === undefined) {
    return [];
  }
  const bytes = await bytesAt(disk, node.path);
  if (!bytes) {
    return [];
  }
  /* the example a person starts with, or the empty one the agent starts with */
  const now = Buffer.from(bytes).toString('utf8');
  const empty = [false, true].find(each => now === keptAs(kind.name, starterOf(kind.name, was, each) ?? ''));
  if (empty === undefined) {
    return [];
  }
  const after = keptAs(kind.name, starterOf(kind.name, name, empty) ?? '');
  return [{ do: 'write', path, bytes: text.saved(bytes, after, path), base: text.versionOf(bytes) }];
}

/* the files of a new folder that name it and are still what it started with, with its new name, likewise */
async function restartedFolder(
  disk: DiskProject,
  node: Node,
  was: string,
  name: string,
  path: string,
): Promise<Step[]> {
  const kind = disk.kind(node)?.name ?? '';
  const before = newFolderOf(kind, was)?.files ?? {};
  const steps: Step[] = [];
  for (const [file, after] of Object.entries(newFolderOf(kind, name)?.files ?? {})) {
    const starts = before[file];
    const bytes = starts === undefined || starts === after ? undefined : await bytesAt(disk, join(node.path, file));
    if (bytes && Buffer.from(bytes).toString('utf8') === starts) {
      const at = join(path, file);
      steps.push({ do: 'write', path: at, bytes: text.saved(bytes, after, at), base: text.versionOf(bytes) });
    }
  }
  return steps;
}
