/* Following what a check was made of: whatever finds something in the files of a project notes each file and folder it
   looks at while it does, and a change of the project then says which of it is to be done again. Everything in Plicea
   that says what is wrong in a file follows the files this way: the checks of documents, which read files beside
   them, the checks of folders and the language services. So none of them asks by itself what a change may touch.

   A check is begun with `begin`, which forgets what it looked at before, and notes with `reads` and `lists`; a change
   is a `Changes`, and `touchedBy` answers what was made of something that changed. */

/** true for a path that is a folder, or in it at any depth; '' is the project's root folder */
export const within = (path: string, folder: string): boolean =>
  !folder || path === folder || path.startsWith(`${folder}/`);

const parentOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0));

/** The paths that changed, each from the project's root folder. One that ends in /. (and . for the root) is a folder of
    which nothing says what changed in it: everything in it may have. */
export class Changes {
  private readonly named = new Set<string>();
  private readonly whole = new Set<string>();

  constructor(paths: Iterable<string>) {
    for (const path of paths) {
      if (path === '.' || path.endsWith('/.')) {
        this.whole.add(path.slice(0, -2));
      } else {
        this.named.add(path);
      }
    }
  }
  /** Whether what is at a path may be another, or is there or gone since: it was named, or a folder above it was, as one
      that was renamed, or it is in a folder that was named as a whole. */
  touch(path: string): boolean {
    for (let at = path; ; at = parentOf(at)) {
      if (this.named.has(at) || this.whole.has(at)) {
        return true;
      }
      if (!at) {
        return false;
      }
    }
  }
  /** Whether a file or folder in a folder, at any depth, may be another, or be new or gone. What `leaves` says yes to
      does not count, and neither does the folder itself by its own name: what is new or gone in it is named too. */
  touchIn(folder: string, leaves: (path: string) => boolean = () => false): boolean {
    const counts = (path: string): boolean => within(path, folder) && !leaves(path);
    return (
      (!!folder && this.touch(parentOf(folder))) ||
      this.whole.has(folder) ||
      [...this.named].some(path => path !== folder && counts(path)) ||
      [...this.whole].some(counts)
    );
  }
}

/** Notes what one check looks at. Once the check is begun anew, what the one before it still looks at counts no more. */
export interface Following {
  /** it read a file, or looked whether there is one: also where there is none, since it may come */
  reads: (path: string) => void;
  /** it looked at everything in a folder, but for what `leaves` says yes to */
  lists: (folder: string, leaves?: (path: string) => boolean) => void;
}
interface Made {
  readonly read: Set<string>;
  readonly listed: Map<string, ((path: string) => boolean) | undefined>;
}

/** What a number of checks were made of, each by a name of its own, as the path of the file it checks. */
export class Follows {
  private readonly made = new Map<string, Made>();
  /* the checks that read a path: many read the same, and a change asks for each path once */
  private readonly readers = new Map<string, Set<string>>();

  /** A check begins: what it looked at before is forgotten, and what it looks at from now on is noted. */
  begin(name: string): Following {
    this.forget(name);
    const made: Made = { read: new Set(), listed: new Map() };
    this.made.set(name, made);
    const now = (): boolean => this.made.get(name) === made;
    return {
      reads: path => {
        if (now() && !made.read.has(path)) {
          made.read.add(path);
          this.readers.set(path, (this.readers.get(path) ?? new Set()).add(name));
        }
      },
      lists: (folder, leaves) => {
        if (now()) {
          made.listed.set(folder, leaves);
        }
      },
    };
  }
  /** What a check looked at counts no more, as where the file it is of is gone. */
  forget(name: string): void {
    for (const path of this.made.get(name)?.read ?? []) {
      const readers = this.readers.get(path);
      readers?.delete(name);
      if (!readers?.size) {
        this.readers.delete(path);
      }
    }
    this.made.delete(name);
  }
  /** Nothing any check looked at counts any more. */
  clear(): void {
    this.made.clear();
    this.readers.clear();
  }
  /** The checks that are to be made again after a change. */
  touchedBy(changes: Changes): Set<string> {
    const touched = new Set<string>();
    for (const [path, readers] of this.readers) {
      if (changes.touch(path)) {
        for (const name of readers) {
          touched.add(name);
        }
      }
    }
    for (const [name, { listed }] of this.made) {
      if (!touched.has(name) && [...listed].some(([folder, leaves]) => changes.touchIn(folder, leaves))) {
        touched.add(name);
      }
    }
    return touched;
  }
}
