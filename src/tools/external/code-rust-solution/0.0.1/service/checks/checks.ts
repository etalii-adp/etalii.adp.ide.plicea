/* What is wrong in a Rust solution's Cargo.toml, checked on the service whenever the file changes (library-rust,
   readCargoToml): where it is no TOML, holds no workspace, or has a member, a dependency or a field of the wrong form, as
   errors; a member named twice and a workspace without a resolver, as warnings; and a member that names a folder without
   a Cargo.toml, which cargo refuses, as an error. Each is said on the line it is written on. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { cratePathOf, isGlob, readCargoToml } from '../../../../../libraries/library-rust/0.0.1/public';
import { ignored } from '../../../../../../core/log';

export const checks: FindingChecks = async file => {
  const read = readCargoToml(file.text);
  const found: Finding[] = [...read.findings];
  if (read.package && !read.workspace) {
    found.push({
      severity: 'warning',
      message: 'It is the Cargo.toml of one crate: a solution has a [workspace] with its members.',
      line: 1,
      column: 1,
    });
  }
  /* a member that names one folder is read beside it, where the service checks a file of the solution; one with a *
     stands for the folders there are, which may be none yet */
  if (file.beside) {
    for (const member of (read.workspace?.members ?? []).filter(one => !isGlob(one.path))) {
      const there = await file
        .beside(`${cratePathOf(member.path)}/Cargo.toml`)
        .catch(ignored('code-rust-solution/checks'));
      if (there === undefined) {
        found.push({
          severity: 'error',
          message: `The member ${member.path} has no Cargo.toml.`,
          line: member.line,
          column: 1,
        });
      }
    }
  }
  return found;
};
