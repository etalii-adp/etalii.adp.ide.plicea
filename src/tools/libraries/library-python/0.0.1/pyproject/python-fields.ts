/* The fields of a pyproject.toml that can be edited, and a dependency as it writes one. */
import type { Requirement } from '../requirement';

/** The document of a pyproject.toml as the Python tools read it: the text of the file. */
export interface PyprojectBox {
  text: string;
}
/** Something wrong with the file, on the line and column it is written on, from 1. */
export interface PyprojectFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
}

/** The fields of a project a designer and the agent set, as the file calls them. */
export const FIELDS = ['name', 'version', 'description', 'requires-python', 'readme', 'license'] as const;
export type PythonField = (typeof FIELDS)[number];
/** What the project says of its fields: the value of each it has as a text. */
export type PythonFields = Readonly<Partial<Record<PythonField, string>>>;

/** What a dependency is needed for: run, an extra a person asks for (extra:plot), or a group of those who work on it
    (group:dev). */
export type PythonUse = 'run' | `extra:${string}` | `group:${string}`;
/** Where a dependency comes from when an index does not have it (tool.uv.sources). */
export const SOURCES = ['index', 'workspace', 'path', 'git', 'address'] as const;
export type PythonSource = (typeof SOURCES)[number];

/** A package the project depends on. */
export interface PythonDependency extends Requirement {
  readonly use: PythonUse;
  readonly source: PythonSource;
  /* the folder, the repository or the address it comes from, where the source is one of those */
  readonly from: string;
  /* the text it is written as */
  readonly text: string;
  readonly line: number;
}
/** A program the project installs: the name it is started by, and the function it calls, as atlas.cli:main. */
export interface PythonScript {
  readonly name: string;
  readonly target: string;
  /* whether it opens windows of its own (gui-scripts), so that Windows shows no console beside it */
  readonly windowed: boolean;
  readonly line: number;
}
