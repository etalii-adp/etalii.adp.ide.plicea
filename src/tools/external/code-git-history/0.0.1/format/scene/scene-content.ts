/* The folders, files and people of the scene, and where they stand. */
import {
  File,
  Folder,
  PEOPLE_AT_ONCE,
  Person,
  SETTLE,
  STAYS,
  STROKES,
  STROKES_AT_ONCE,
  type Stroke,
  hashOf,
} from '../scene';
import type { Commit, SizedFile, Touched } from '../history';
import { Forces } from '../forces';
import { packed, planted, radiusOf } from '../layout';
import { nth } from '../../../../../../core/platform/present';

/** The folders, files and people of the scene, and where they stand. */
export abstract class SceneContent {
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
  protected readonly forces = new Forces();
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
  protected pack(): void {
    for (const folder of this.folders.values()) {
      if (!folder.unpacked) {
        continue;
      }
      folder.unpacked = false;
      const files = [...folder.files].sort((a, b) => b.radius - a.radius || (a.path < b.path ? -1 : 1));
      const { places, room } = packed(files.map(file => file.radius));
      files.forEach((file, index) => {
        [file.toX, file.toY] = nth(places, index);
      });
      if (Math.abs(room - folder.room) > 0.5) {
        this.forces.warm(Math.min(0.35, 0.1 + Math.abs(room - folder.room) / 60));
      }
      folder.room = room;
    }
  }
  /* beside the files someone worked on last, on the side that is away from the middle of the picture */
  protected aim(person: Person): void {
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
    const beside = Math.min(70, 26 + nth(files, 0).folder.room * 0.5);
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
}
