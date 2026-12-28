/* What is wrong in a Rust project's Cargo.toml, checked on the service whenever the file changes (library-rust,
   readCargoToml): where it is no TOML, holds no package, or has a field, a dependency or a feature of the wrong form, as
   errors; a package that names no edition, as a warning; and a dependency by its path to a folder without a Cargo.toml,
   which cargo refuses, as an error. Each is said on the line it is written on. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { cratePathOf, readCargoToml } from '../../../../../libraries/library-rust/0.0.1/public';
import { ignored } from '../../../../../../core/log';

export const checks: FindingChecks = async file => {
  const read = readCargoToml(file.text);
  const found: Finding[] = [...read.findings];
  if (file.beside) {
    for (const one of read.dependencies.filter(dependency => dependency.path)) {
      const there = await file.beside(`${cratePathOf(one.path)}/Cargo.toml`).catch(ignored('code-rust-project/checks'));
      if (there === undefined) {
        found.push({
          severity: 'error',
          message: `${one.name} is looked for in ${one.path}, which has no Cargo.toml.`,
          line: one.line,
          column: 1,
        });
      }
    }
  }
  return found;
};
