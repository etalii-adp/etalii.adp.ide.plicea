/* The picture of a repository at a moment of its history, and what happens in it: its folders and files, the people who
   work on it, and what they do to the files. It knows nothing of the page: the player (client/stage.ts) tells it what
   the commits changed and how much time went by, and it is drawn from what it holds (client/drawn.ts). */
import { type Placed, radiusOf } from './layout';
import { type Change, type Commit, typeOfFile } from './history';

/* A folder of the repository as it is drawn: where it stands, how it moves, and the folders and files in it. */
export class Folder implements Placed {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  pushX = 0;
  pushY = 0;
  room = 3;
  readonly folders = new Set<Folder>();
  readonly files = new Set<File>();
  /* whether its files are to be packed again */
  unpacked = true;
  /* how lately something in it changed, from 1 to 0 */
  heat = 0;
  readonly path: string;
  readonly parent: Folder | undefined;
  constructor(path: string, parent: Folder | undefined) {
    this.path = path;
    this.parent = parent;
  }
  get name(): string {
    return this.path.slice(this.path.lastIndexOf('/') + 1);
  }
}
/* A file of the repository as it is drawn: a dot beside the others of its folder, and where it is going. */
export class File {
  /* where it is from the middle of its folder, and where it is to be */
  dx = 0;
  dy = 0;
  toX = 0;
  toY = 0;
  radius = 0;
  /* how large it is drawn now, on its way to its radius, or to nothing where it was taken away */
  drawn = 0;
  gone = false;
  /* how lately it changed, from 1 to 0, and who changed it */
  heat = 0;
  by: Person | undefined;
  /* the name of who changed it last, also long ago; not known until it was read, or for one only merges changed */
  touchedBy: string | undefined;
  /* what is known of its changes: how many were seen, and the last one */
  changes = 0;
  last: Commit | undefined;
  readonly path: string;
  readonly folder: Folder;
  size: number;
  readonly type: string;
  constructor(path: string, folder: Folder, size: number) {
    this.path = path;
    this.folder = folder;
    this.size = size;
    this.type = typeOfFile(path);
    this.radius = radiusOf(size);
  }
  get name(): string {
    return this.path.slice(this.path.lastIndexOf('/') + 1);
  }
  get x(): number {
    return this.folder.x + this.dx;
  }
  get y(): number {
    return this.folder.y + this.dy;
  }
}
/* A person who made commits, flying to the files they touch. */
export class Person {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  toX = 0;
  toY = 0;
  /* how well it is seen: someone who did nothing for a while goes away */
  seen = 0;
  idle = 0;
  commits = 0;
  readonly changed: Record<Change, number> = { added: 0, modified: 0, deleted: 0 };
  last: Commit | undefined;
  /* the files it worked on last, which it is near */
  readonly at: File[] = [];
  readonly name: string;
  constructor(name: string) {
    this.name = name;
  }
}
/** What someone does to a file: a line between the two that goes out again. */
export interface Stroke {
  readonly by: Person;
  readonly file: File;
  readonly change: Change;
  /* from 1 to 0 */
  left: number;
}
export type Thing = Folder | File | Person;
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/* how long a stroke stays, a file glows, and someone who does nothing is still there, in seconds */
export const STROKE = 0.9;
export const GLOW = 3.2;
export const STAYS = 5;
/* of a commit of very many files only some strokes are drawn; every file changes all the same */
export const STROKES = 60;
export const STROKES_AT_ONCE = 700;
export const PEOPLE_AT_ONCE = 80;
/* how long the folders may be moved at once before they are shown, where the whole picture is another, in ms */
export const SETTLE = 350;

export const nothing = (): Box => ({ left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
/* How far a file stands from its folder. */
export function reach(box: Box, x: number, y: number, by: number): void {
  box.left = Math.min(box.left, x - by);
  box.top = Math.min(box.top, y - by);
  box.right = Math.max(box.right, x + by);
  box.bottom = Math.max(box.bottom, y + by);
}
/** A number that is always the same for a name, from which a person has their colour and where they come from. */
export function hashOf(name: string): number {
  let hash = 2166136261;
  for (let at = 0; at < name.length; at++) {
    hash = Math.imul(hash ^ name.charCodeAt(at), 16777619);
  }
  /* the last letters count as much as the first */
  hash ^= hash >>> 15;
  return Math.imul(hash, 2246822507) >>> 0;
}
