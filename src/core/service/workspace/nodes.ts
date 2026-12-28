/* What a project read from disk is made of (project.ts): its elements, what a folder element holds, what a link led
   to, what differs after folders were read again, and the words a change under a link is refused in. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import { Refused } from '../../storage/backend';
import { settingsPath, type Carried, type DiskError } from '../../disk/errors';
import type { Found } from '../../disk/level';
import type { Settings, UserSettings } from '../../platform/adp-file';
import type { LevelSchema } from '../../storage/gen/adp/storage/v1/levels_pb';
import type { ItemSchema } from '../../storage/gen/adp/storage/v1/solution_pb';
import { SETTINGS_FILE } from '../../storage/rules/names-and-paths';
import type { Followed } from './files/links';

export type ItemInit = MessageInitShape<typeof ItemSchema>;
export type LevelInit = MessageInitShape<typeof LevelSchema>;

/* the kind the .adp of a link is of, and of a project's root folder */
export { LINK_TYPE as LINK, SOLUTION_TYPE as SOLUTION } from '../../loader/system';

/* What a project is where it is not a solution of the user portal (spec 101: the data folder, which is the one
   project of the administration portal). */
export interface ProjectForm {
  /* the kind its root is of, without its version: a solution's where none is named */
  rootKind?: string;
  /* Whether a path from its root is closed to it: a folder (folder is true) that is no element and whose files are
     not read, or a file below such a folder, which is not answered, read or written. closedWords says why. */
  closed?: (path: string, folder: boolean) => boolean;
  closedWords?: string;
  /* true where its elements are added, deleted and moved by calls of its own, and a rename leaves the folder where
     it is: other things on the computer name that folder */
  managed?: boolean;
}
/* what is under a link to a branch or a tag is read, and never written */
export const READ_ONLY = 'read-only';

/* what a folder element holds, as its files give it */
export interface Held {
  settings: Settings;
  user?: UserSettings | undefined;
  children: Node[];
  /* the files beside the elements: the ones that are entered as plain files, then the others by name; one in a folder
     that is no element by its path from here */
  files: string[];
  errors: DiskError[];
  carried: Carried[];
  /* the size and the moment of the files beside the elements, where a folder was read again as a whole */
  beside?: string;
}
/* what was made of a link when it was followed */
export interface Linked {
  /* the link as its own file named it then */
  named: string;
  /* where it leads, and the .adp of that folder: the element the link shows as */
  followed?: Followed;
  settings?: Settings;
  /* the name the files its element is kept as go by where they are named after their folder ('*' in ToolKind.stored):
     that of the file that is there, since a clone has whatever name a person gave its folder */
  called?: string | undefined;
  /* why it cannot be followed, and the branches and tags of its repository where they were read all the same */
  error?: DiskError;
  refs?: string[];
  /* true where what it leads to is another by now, and it is to be followed anew */
  stale?: boolean;
}
/* an element of the project */
export interface Node {
  id: string;
  /* where it is, from the project's root folder; empty for the root */
  path: string;
  parent?: Node;
  found: Found;
  /* what it holds, once its level was read */
  held?: Held | undefined;
  /* what is wrong with its own file, once that was read: a conflict, or a document that is not text */
  wrong?: DiskError | undefined;
  /* true for a link in the file system that leads out of the project: it is listed, and never read */
  out?: boolean;
  /* the size and the moment of its file when that was read */
  seen?: string | undefined;
  /* the item as it was last made of this, to tell what changed */
  made?: string;
  /* of a link: where it leads, once it was followed */
  linked?: Linked | undefined;
  /* the link an element is read through, for one that is in a linked project */
  via?: Node | undefined;
}
/* what differs after folders were read again */
export interface Differences {
  /* the elements that are new or read differently, and the ones that are gone, of which only the top is named */
  upserted: Node[];
  removed: Node[];
  /* the elements whose own file may hold other text now */
  stale: Node[];
  /* true where a file beside the elements changed, which no id names */
  files: boolean;
  /* true where the settings of a level, or what is wrong, may be another */
  levels: boolean;
  errors: boolean;
}

/* the deepest element whose level was read and whose folder holds a path */
export function levelAt(root: Node, path: string): Node {
  let node = root;
  const parts = path.split('/');
  for (let depth = 1; depth < parts.length; depth++) {
    const to = parts.slice(0, depth).join('/');
    const next = node.held?.children.find(child => child.path === to && child.held);
    if (!next) {
      break;
    }
    node = next;
  }
  return node;
}
/* The link that makes an element, or what a link holds, read-only: the one it is read through, unless that reads a
   folder as it is checked out, which is the person's own to change (links.ts). A link that is read from a branch or a
   tag has none under it that is. */
export const readThrough = (link: Node | undefined): Node | undefined =>
  link && !link.linked?.followed?.editable ? link : undefined;
/* true for a link whose level is that of the folder it leads to, and is changed there */
export const leadsToOwn = (node: Node): boolean => !!node.linked?.followed?.editable;
/* The tools a person added to an element, by their types: a file's are in its entry, a folder's in its own .adp, and a
   link has those of what it leads to beside its own. */
export const toolsAdded = ({ found, linked }: Node): string[] => [
  ...new Set([...(linked?.settings?.tools ?? []), ...((found.folder ? found.own?.tools : found.tools) ?? [])]),
];
/* The path of the .adp that holds the level of an element. A link and the folder it leads to have one each: that of
   the link is at the link, as every element's is, and that of the folder is named through it, <link>/./.adp. */
export const levelPath = (node: Node): string =>
  leadsToOwn(node) ? `${node.path}/./${SETTINGS_FILE}` : settingsPath(node.path);
/* the refusal of a change to what is read through a link, in the words the Properties have for it */
export const readOnly = (link: Node): Refused => {
  const ref = link.found.own?.link?.ref;
  return new Refused(READ_ONLY, `Read-only, from ${link.found.name}${ref ? ` @ ${ref}` : ''}`);
};
