/* A Spec Kit item, as its tool reads it: the text of its .speckit.yaml file, as it is (etalii.adp spec 112). What the
   designer shows is read from the files of the Spec Kit project that file names (client/project.ts). */
import { perhaps } from '../../../../../core/platform/present';

export type SpecKitDocument = string;

/* A Spec Kit item as a collaboration shares it (spec 102, applied to etalii.adp spec 112): the text of its .speckit.yaml
   file and the texts of the files of its project, by their paths from the item's level, which the host's page reads
   and its guests' pages have of it alone. A file whose text is not shared, because it is no text or because the
   project is too large to send, is null. Both the page and the collaboration read it. */
export interface SharedSpecKit {
  text: string;
  files: Record<string, string | null>;
  /* the files the host's page cannot save, as an online version's, whose tasks nobody ticks */
  unwritable: string[];
}
/* the text a guest's page holds of a Spec Kit item that is shared: what it is, under a name no .speckit.yaml has */
const MARK = 'sharedSpecKit';
export const sharedText = (doc: SharedSpecKit): string => JSON.stringify({ [MARK]: doc });
/* a Spec Kit item as a guest's page holds it, where the text is one; undefined for the text of a .speckit.yaml */
export function sharedOfText(text: string): SharedSpecKit | undefined {
  if (!text.startsWith(`{"${MARK}"`)) {
    return undefined;
  }
  try {
    const read = (JSON.parse(text) as Record<string, unknown>)[MARK];
    return isShared(read) ? read : undefined;
  } catch {
    return undefined;
  }
}
/* Whether a value is a shared Spec Kit document. */
export function isShared(value: unknown): value is SharedSpecKit {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { text, files, unwritable } = value as Partial<SharedSpecKit>;
  return (
    typeof text === 'string' &&
    Array.isArray(unwritable) &&
    unwritable.every(one => typeof one === 'string') &&
    typeof files === 'object' &&
    perhaps<unknown>(files) !== null &&
    !Array.isArray(files) &&
    Object.values(files).every(one => one === null || typeof one === 'string')
  );
}

/* The files of a level a Spec Kit item shows: those of its project's .specify/memory/ and specs/ folders. */
export function projectFiles(root: string, paths: readonly string[]): string[] {
  const under = root ? root + '/' : '';
  return paths.filter(path => {
    if (!path.startsWith(under)) {
      return false;
    }
    const rest = path.slice(under.length);
    return rest.startsWith('.specify/memory/') || rest.startsWith('specs/');
  });
}

/* The folder an item's file names, from the level's folder: its `root`, or the folder of the file itself. A folder
   that leads out of the level is not followed. */
export function rootOf(text: string): string {
  const said = (/^root:([^#\r\n]*)/m.exec(text)?.[1] ?? '').trim();
  const plain = said.replace(/^(['"])(.*)\1$/, '$2');
  const parts: string[] = [];
  for (const part of plain.split('/')) {
    if (!part || part === '.') {
      continue;
    }
    if (part === '..') {
      return '';
    }
    parts.push(part);
  }
  return parts.join('/');
}
