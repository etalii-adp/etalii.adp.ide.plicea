/* The fields of a Cargo.toml that can be edited, and a dependency as it writes one. */

/** The document of a Cargo.toml as the Rust tools read it: the text of the file. */
export interface CargoBox {
  text: string;
}
/** Something wrong with the file, on the line and column it is written on, from 1. */
export interface CargoFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
}

/** The fields of a package a designer and the agent set, as the file calls them. */
export const FIELDS = ['name', 'version', 'edition', 'rust-version', 'description', 'license', 'repository'] as const;
export type CargoField = (typeof FIELDS)[number];
/** Those a workspace gives its crates (workspace.package): every one but the name. */
export const SHARED_FIELDS = FIELDS.filter(one => one !== 'name');
/** The editions of Rust, the latest first (https://doc.rust-lang.org/edition-guide). */
export const EDITIONS = ['2024', '2021', '2018', '2015'] as const;
/** The dependency resolvers of a workspace, the latest first. */
export const RESOLVERS = ['3', '2', '1'] as const;

/** What the package or the workspace says of its fields: the value of each it has. */
export type CargoFields = Readonly<Partial<Record<CargoField, string>>>;

/** What a dependency is needed for: to run, to test, or to build. */
export const USES = ['run', 'test', 'build'] as const;
export type CargoUse = (typeof USES)[number];
export const TABLES: Readonly<Record<CargoUse, string>> = {
  run: 'dependencies',
  test: 'dev-dependencies',
  build: 'build-dependencies',
};
/** A crate the package depends on. */
export interface CargoDependency {
  readonly name: string;
  readonly use: CargoUse;
  /* the platform it is needed on alone (target.'cfg(windows)'), where it is one of a platform */
  readonly platform?: string;
  /* where it comes from: the versions that fit, a folder, a git repository, or the workspace's own dependencies */
  readonly version: string;
  readonly path: string;
  readonly git: string;
  readonly inherited: boolean;
  readonly optional: boolean;
  readonly features: readonly string[];
  readonly line: number;
}
