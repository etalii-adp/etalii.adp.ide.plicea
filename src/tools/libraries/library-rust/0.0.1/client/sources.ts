/* What the pages of a Rust project say of where a crate comes from, and the change that another source makes. */
import type { CargoDependency } from '../cargo-fields';
import type { Source } from './manifest';
import type { DependencyChange } from '../cargo-toml';

/* where a dependency comes from, and what says it */
export const sourceOf = (one: CargoDependency): readonly [Source, string] =>
  one.inherited
    ? ['workspace', '']
    : one.path
      ? ['path', one.path]
      : one.git
        ? ['git', one.git]
        : ['version', one.version];

export const changeTo = (source: Source, value: string): DependencyChange =>
  source === 'workspace' ? { inherited: true } : { [source]: value };
