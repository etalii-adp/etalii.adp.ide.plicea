/* The picture of a repository at a moment of its history, and what happens in it: its folders and files, the people who
   work on it, and what they do to the files. It knows nothing of the page: the player (client/stage.ts) tells it what
   the commits changed and how much time went by, and it is drawn from what it holds (client/drawn.ts). */
import { Forces, packed, planted, radiusOf, type Placed } from './layout';
import { typeOfFile, type Change, type Commit, type SizedFile, type Touched } from './history';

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
const STROKE = 0.9;
const GLOW = 3.2;
const STAYS = 5;
/* of a commit of very many files only some strokes are drawn; every file changes all the same */
const STROKES = 60;
const STROKES_AT_ONCE = 700;
const PEOPLE_AT_ONCE = 80;
/* how long the folders may be moved at once before they are shown, where the whole picture is another, in ms */
const SETTLE = 350;

/* Everything that is drawn at one moment of the history: the folders, files, people and the strokes between them. */
export class Scene {
  readonly root = new Folder('', undefined);
  readonly folders = new Map<string, Folder>([['', this.root]]);
  readonly files = new Map<string, File>();
  readonly people = new Map<string, Person>();
  strokes: Stroke[] = [];
  /* the files that were taken away and are still seen going */
  readonly leaving = new Set<File>();
  /* the commit that was played last, and the files of it */
  latest: Commit | undefined;
  latestFiles: File[] = [];
  private readonly forces = new Forces();
  private order: Folder[] = [this.root];
  private ordered = true;

  get moving(): boolean {
    return this.forces.moving;
  }
  /* the folders, each after the one it is in */
  get placed(): readonly Folder[] {
    if (!this.ordered) {
      this.order = [...this.folders.values()];
      this.ordered = true;
    }
    return this.order;
  }

  /* the folder of a path, made where it is not there: a new one comes out of the one it is in */
  private folderOf(path: string): Folder {
    const there = this.folders.get(path);
    if (there) {
      return there;
    }
    const cut = path.lastIndexOf('/');
    const parent = this.folderOf(cut < 0 ? '' : path.slice(0, cut));
    const made = new Folder(path, parent);
    const away = parent.parent ? Math.atan2(parent.y - parent.parent.y, parent.x - parent.parent.x) : 0;
    const angle = away + (parent.folders.size % 2 ? 1 : -1) * Math.ceil(parent.folders.size / 2) * 0.8;
    const far = parent.room * 0.8 + 6;
    made.x = parent.x + Math.cos(angle) * far;
    made.y = parent.y + Math.sin(angle) * far;
    parent.folders.add(made);
    this.folders.set(path, made);
    this.ordered = false;
    this.forces.warm(0.45);
    return made;
  }
  private add(path: string, size: number): File {
    const cut = path.lastIndexOf('/');
    const folder = this.folderOf(cut < 0 ? '' : path.slice(0, cut));
    const file = new File(path, folder, size);
    folder.files.add(file);
    folder.unpacked = true;
    this.files.set(path, file);
    return file;
  }
  private resize(file: File, size: number): void {
    /* a size that is not known leaves the one that was */
    if (size && size !== file.size) {
      file.size = size;
      file.radius = radiusOf(size);
      file.folder.unpacked = true;
    }
  }
  private remove(file: File): void {
    file.gone = true;
    file.radius = 0;
    this.files.delete(file.path);
    file.folder.files.delete(file);
    file.folder.unpacked = true;
    this.leaving.add(file);
    this.prune(file.folder);
  }
  /* a folder nothing is in any more is gone, and so is the one it was in where that is empty then */
  private prune(folder: Folder): void {
    if (!folder.parent || folder.files.size || folder.folders.size) {
      return;
    }
    folder.parent.folders.delete(folder);
    this.folders.delete(folder.path);
    this.ordered = false;
    this.forces.warm(0.25);
    this.prune(folder.parent);
  }

  /** Puts these files in the place of those there are, at once: what stays keeps its place. */
  hold(files: readonly SizedFile[]): void {
    const were = this.folders.size;
    const kept = new Set(files.map(file => file.path));
    for (const file of [...this.files.values()]) {
      if (!kept.has(file.path)) {
        this.remove(file);
      }
    }
    this.leaving.clear();
    let made = 0;
    for (const { path, size } of files) {
      const there = this.files.get(path);
      if (there) {
        this.resize(there, size);
      } else {
        this.add(path, size);
        made++;
      }
    }
    this.pack();
    for (const file of this.files.values()) {
      file.dx = file.toX;
      file.dy = file.toY;
      file.drawn = file.radius;
    }
    /* mostly another picture: planted anew and moved until it is about still, so that it does not unfold for seconds */
    if (made > files.length / 2 || this.folders.size > were * 1.5) {
      planted(this.root, one => [...one.folders]);
      this.forces.warm(1);
      this.settle();
    }
  }
  /** Moves the folders for as long as may be waited for. */
  settle(ms = SETTLE): void {
    const until = Date.now() + ms;
    while (this.forces.moving && Date.now() < until) {
      this.forces.step(this.placed, undefined, true);
    }
  }
  /** Takes everyone away, as where another moment is gone to. */
  clearPeople(): void {
    this.people.clear();
    this.strokes = [];
    this.latest = undefined;
    this.latestFiles = [];
    for (const file of this.files.values()) {
      file.heat = 0;
      file.by = undefined;
      file.touchedBy = undefined;
      file.changes = 0;
      file.last = undefined;
    }
    for (const folder of this.folders.values()) {
      folder.heat = 0;
    }
  }

  /** Takes in who changed files last before what was played: of those it is not known of yet. Answers whether there are
      any left. */
  touched({ people, files }: Touched): boolean {
    for (const [path, person] of files) {
      const file = this.files.get(path);
      if (file && file.touchedBy === undefined) {
        file.touchedBy = people[person];
      }
    }
    return this.untouched();
  }
  /** Whether there is a file of which it is not known who changed it last. */
  untouched(): boolean {
    for (const file of this.files.values()) {
      if (file.touchedBy === undefined) {
        return true;
      }
    }
    return false;
  }

  private personOf(name: string, near: File | undefined): Person {
    let person = this.people.get(name);
    if (!person) {
      person = new Person(name);
      this.people.set(name, person);
    }
    if (person.seen < 0.05) {
      /* someone comes in from beside what they work on */
      const angle = (hashOf(name) % 360) * (Math.PI / 180);
      const far = 90 + (near?.folder.room ?? 0);
      person.x = (near?.x ?? 0) + Math.cos(angle) * far;
      person.y = (near?.y ?? 0) + Math.sin(angle) * far;
      person.vx = person.vy = 0;
      person.at.length = 0;
    }
    return person;
  }

  /** What a commit changed, done by who wrote it. Seen, where the files are those after it already, as where a moment is
      gone to: then it is only shown who changed what last. */
  play(commit: Commit, seen = false): void {
    const touched: File[] = [];
    let person: Person | undefined;
    let strokes = 0;
    for (const { path, change, size } of commit.files) {
      let file = this.files.get(path);
      if (seen) {
        if (!file) {
          continue;
        }
      } else if (change === 'deleted') {
        if (!file) {
          continue;
        }
        this.remove(file);
      } else if (file) {
        this.resize(file, size);
      } else {
        file = this.add(path, size);
      }
      person ??= this.personOf(commit.author, file);
      person.changed[change]++;
      file.heat = 1;
      file.by = person;
      file.touchedBy = commit.author;
      file.changes++;
      file.last = commit;
      for (let folder: Folder | undefined = file.folder; folder; folder = folder.parent) {
        folder.heat = 1;
      }
      if (strokes++ < STROKES && this.strokes.length < STROKES_AT_ONCE) {
        this.strokes.push({ by: person, file, change, left: 1 });
      }
      touched.push(file);
    }
    this.latest = commit;
    if (!person) {
      return;
    }
    this.latestFiles = touched;
    person.commits++;
    person.idle = 0;
    person.last = commit;
    person.at.unshift(...touched.slice(0, 12));
    person.at.length = Math.min(person.at.length, 12);
  }

  /* packs the files of the folders where one came, went or is another size */
  private pack(): void {
    for (const folder of this.folders.values()) {
      if (!folder.unpacked) {
        continue;
      }
      folder.unpacked = false;
      const files = [...folder.files].sort((a, b) => b.radius - a.radius || (a.path < b.path ? -1 : 1));
      const { places, room } = packed(files.map(file => file.radius));
      files.forEach((file, index) => {
        [file.toX, file.toY] = places[index];
      });
      if (Math.abs(room - folder.room) > 0.5) {
        this.forces.warm(Math.min(0.35, 0.1 + Math.abs(room - folder.room) / 60));
      }
      folder.room = room;
    }
  }

  /** Lets time go by, in seconds: the movement always, and what fades only while the history plays. */
  step(seconds: number, playing: boolean): void {
    this.pack();
    this.forces.step(this.placed, seconds);
    const near = 1 - Math.exp(-seconds * 6);
    for (const file of this.files.values()) {
      file.dx += (file.toX - file.dx) * near;
      file.dy += (file.toY - file.dy) * near;
      file.drawn += (file.radius - file.drawn) * near;
      if (playing && file.heat) {
        file.heat = Math.max(0, file.heat - seconds / GLOW);
      }
    }
    for (const file of this.leaving) {
      file.drawn -= file.drawn * (1 - Math.exp(-seconds * 3.5));
      file.heat = Math.max(0, file.heat - seconds / GLOW);
      if (file.drawn < 0.3) {
        this.leaving.delete(file);
      }
    }
    if (playing) {
      for (const folder of this.folders.values()) {
        folder.heat = Math.max(0, folder.heat - seconds / GLOW);
      }
      for (const stroke of this.strokes) {
        stroke.left -= seconds / STROKE;
      }
      this.strokes = this.strokes.filter(stroke => stroke.left > 0);
    }
    this.fly(seconds, playing);
  }
  private fly(seconds: number, playing: boolean): void {
    const here = this.shown();
    for (const person of here) {
      if (playing) {
        person.idle += seconds;
      }
      const going = person.idle > STAYS;
      person.seen += ((going ? 0 : 1) - person.seen) * (1 - Math.exp(-seconds * (going ? 1.5 : 6)));
      this.aim(person);
    }
    /* people keep apart, so that each is seen */
    for (let one = 0; one < here.length; one++) {
      for (let other = one + 1; other < here.length; other++) {
        const [a, b] = [here[one], here[other]];
        const dx = a.toX - b.toX || (one - other) * 0.01;
        const dy = a.toY - b.toY || 0.01;
        const far = Math.hypot(dx, dy);
        if (far < 46) {
          const out = (46 - far) / far / 2;
          a.toX += dx * out;
          a.toY += dy * out;
          b.toX -= dx * out;
          b.toY -= dy * out;
        }
      }
    }
    /* a spring that hardly swings: someone flies to where they work and slows down there */
    const steps = Math.max(1, Math.ceil(seconds / 0.02));
    const part = seconds / steps;
    for (const person of here) {
      for (let step = 0; step < steps; step++) {
        person.vx += ((person.toX - person.x) * 26 - person.vx * 8.5) * part;
        person.vy += ((person.toY - person.y) * 26 - person.vy * 8.5) * part;
        person.x += person.vx * part;
        person.y += person.vy * part;
      }
    }
  }
  /* beside the files someone worked on last, on the side that is away from the middle of the picture */
  private aim(person: Person): void {
    const files = person.at.filter(file => !file.gone || this.leaving.has(file));
    if (!files.length) {
      return;
    }
    let [x, y, weight] = [0, 0, 0];
    files.forEach((file, index) => {
      const heavy = 1 / (1 + index);
      x += file.x * heavy;
      y += file.y * heavy;
      weight += heavy;
    });
    x /= weight;
    y /= weight;
    const far = Math.hypot(x, y) || 1;
    const beside = Math.min(70, 26 + files[0].folder.room * 0.5);
    person.toX = x + (x / far) * beside;
    person.toY = y + (y / far) * beside;
  }
  /** The people who are seen now, who did something last first; the others are only counted. */
  shown(): Person[] {
    return [...this.people.values()]
      .filter(person => person.seen > 0.02 || person.idle <= STAYS)
      .sort((a, b) => a.idle - b.idle)
      .slice(0, PEOPLE_AT_ONCE);
  }

  /** The room everything takes. */
  all(): Box {
    const box = nothing();
    for (const folder of this.folders.values()) {
      reach(box, folder.x, folder.y, folder.room);
    }
    return box;
  }
  /** The room of what is happening: the people who work now, and the files they work on. */
  busy(): Box | undefined {
    const box = nothing();
    for (const person of this.shown()) {
      if (person.idle > 2.5) {
        continue;
      }
      reach(box, person.x, person.y, 20);
      for (const file of person.at) {
        if (file.heat > 0.35) {
          reach(box, file.x, file.y, file.radius + 6);
        }
      }
    }
    return box.left < box.right ? box : this.newest();
  }
  /** The room of the last commit: its files, and who wrote it. */
  newest(): Box | undefined {
    const box = nothing();
    for (const file of this.latestFiles) {
      reach(box, file.x, file.y, Math.max(file.radius, 4) + 6);
    }
    const by = this.latestFiles[0]?.by;
    if (by) {
      reach(box, by.x, by.y, 20);
    }
    return box.left < box.right ? box : undefined;
  }
  /** The room around someone, with the files they worked on last. */
  around(person: Person): Box {
    const box = nothing();
    reach(box, person.x, person.y, 60);
    for (const file of person.at.slice(0, 8)) {
      reach(box, file.x, file.y, file.radius + 6);
    }
    return box;
  }

  /** What is at a place, with so much more around it that counts as it: someone, else a file, else a folder. */
  at(x: number, y: number, slack: number): Thing | undefined {
    const person = this.shown().find(one => one.seen > 0.3 && Math.hypot(one.x - x, one.y - y) < slack * 3.5);
    if (person) {
      return person;
    }
    let [nearest, far]: [Thing | undefined, number] = [undefined, slack];
    for (const folder of this.folders.values()) {
      const [dx, dy] = [x - folder.x, y - folder.y];
      const reach = folder.room + slack;
      if (dx * dx + dy * dy > reach * reach) {
        continue;
      }
      for (const file of folder.files) {
        const beyond = Math.hypot(file.x - x, file.y - y) - file.drawn;
        if (beyond < far) {
          [nearest, far] = [file, beyond];
        }
      }
      if (!nearest && dx * dx + dy * dy < slack * slack * 2) {
        nearest = folder;
      }
    }
    return nearest;
  }
}

const nothing = (): Box => ({ left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
function reach(box: Box, x: number, y: number, by: number): void {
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
