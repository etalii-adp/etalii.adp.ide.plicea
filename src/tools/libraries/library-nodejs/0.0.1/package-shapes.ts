/* What a package.json is read into: its scripts, its dependencies and its workspace. */

/** The document of a package.json as the Node.js tools read it: the text of the file. */
export interface PackageBox {
  text: string;
}

/** Something wrong with the file, on the line and column it is written on, from 1. */
export interface PackageFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
}
/** A script of the package, as npm run starts it. */
export interface PackageScript {
  readonly name: string;
  readonly command: string;
  readonly line: number;
}
/** What the package depends on: a package of npm by its name, with the versions that fit. */
export interface PackageDependency {
  readonly name: string;
  readonly range: string;
  /* true where only its development needs it (devDependencies) */
  readonly dev: boolean;
  readonly line: number;
}
/** A folder of the workspaces, as written: a path from the file's folder, which may end in a * for every folder in it. */
export interface PackageWorkspace {
  readonly path: string;
  readonly line: number;
}
/** What a package.json holds. */
export interface PackageJson {
  /* whether it was read as an object of JSON; nothing else holds where it was not */
  readonly read: boolean;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly private: boolean;
  /* module or commonjs, as its type says; commonjs where it says nothing */
  readonly type: string;
  readonly workspaces: readonly PackageWorkspace[];
  readonly scripts: readonly PackageScript[];
  readonly dependencies: readonly PackageDependency[];
  readonly findings: readonly PackageFinding[];
}

/* A value of JSON with where it is written, as the reader below makes it. */
export interface Placed {
  readonly value: unknown;
  readonly line: number;
  readonly column: number;
  /* the keys of an object, each with where its key is written and its value */
  readonly keys?: ReadonlyMap<string, { readonly line: number; readonly column: number; readonly value: Placed }>;
  readonly items?: readonly Placed[];
}
/* Said where a package.json is not JSON. */
export class JsonFault extends Error {
  readonly offset: number;
  constructor(message: string, offset: number) {
    super(message);
    this.offset = offset;
  }
}
