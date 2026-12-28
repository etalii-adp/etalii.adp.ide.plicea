/* What is wrong in a Python solution's pyproject.toml, checked on the service whenever the file changes (library-python,
   readPyproject): where it is no TOML, holds no workspace, or has a member or a dependency of the wrong form, as errors;
   a member named twice, as a warning; and a member that names a folder without a pyproject.toml, which uv refuses, as an
   error. Each is said on the line it is written on. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { isGlob, projectPathOf, readPyproject } from '../../../../../libraries/library-python/0.0.1/public';
import { ignored } from '../../../../../../core/log';

export const checks: FindingChecks = async file => {
  const read = readPyproject(file.text);
  const found: Finding[] = [...read.findings];
  if (read.fields && !read.workspace) {
    found.push({
      severity: 'warning',
      message: 'It is the pyproject.toml of one project: a solution has a [tool.uv.workspace] with its members.',
      line: 1,
      column: 1,
    });
  }
  /* a member that names one folder is read beside it, where the service checks a file of the solution; one with a *
     stands for the folders there are, which may be none yet */
  if (file.beside) {
    for (const member of (read.workspace?.members ?? []).filter(one => !isGlob(one.path))) {
      const there = await file
        .beside(`${projectPathOf(member.path)}/pyproject.toml`)
        .catch(ignored('code-python-solution/checks'));
      if (there === undefined) {
        found.push({
          severity: 'error',
          message: `The member ${member.path} has no pyproject.toml.`,
          line: member.line,
          column: 1,
        });
      }
    }
  }
  return found;
};
