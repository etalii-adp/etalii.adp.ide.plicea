/* What the pages of a Python project say of where a package comes from, and the change that another source makes. */

import type { PythonSource } from '../pyproject/python-fields';
import type { DependencyChange } from '../pyproject';

/* where a package may come from, with what is said of each and what its field asks for */
export const SOURCES: ReadonlyArray<readonly [Exclude<PythonSource, 'address'>, string, string]> = [
  ['index', 'PyPI', 'Its versions, as >=0.28'],
  ['workspace', 'The workspace', ''],
  ['path', 'A folder', 'Its folder, as ../atlas-readings'],
  ['git', 'A git repository', 'Its address, as https://github.com/encode/httpx'],
];

/* the name of where a package comes from */
export const sourceWords = (source: PythonSource): string =>
  SOURCES.find(([name]) => name === source)?.[1] ?? 'An address';

/* what is said of a dependency by its source: the versions of one of an index, else where it comes from */
export const changeTo = (source: PythonSource, value: string): DependencyChange =>
  source === 'index' ? { versions: value } : { source, from: value };

/* the choices of a use that has no dependency yet, whose name is typed */
export const NEW = { group: 'group', extra: 'extra' } as const;
