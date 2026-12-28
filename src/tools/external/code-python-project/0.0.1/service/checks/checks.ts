/* What is wrong in a Python project's pyproject.toml, checked on the service whenever the file changes (library-python,
   readPyproject): where it is no TOML, describes no project, or has a field, a dependency or a program of the wrong form,
   as errors; and a dependency from a folder without a pyproject.toml or a setup.py, or a readme that is not there, both
   of which stop an install, as errors. Each is said on the line it is written on. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { projectPathOf, readPyproject } from '../../../../../libraries/library-python/0.0.1/public';
import { ignored } from '../../../../../../core/log';

export const checks: FindingChecks = async file => {
  const read = readPyproject(file.text);
  const found: Finding[] = [...read.findings];
  const { beside } = file;
  if (!beside) {
    return found;
  }
  const isThere = async (path: string): Promise<boolean> =>
    (await beside(path).catch(ignored('code-python-project/checks'))) !== undefined;
  for (const one of read.dependencies.filter(dependency => dependency.source === 'path')) {
    const folder = projectPathOf(one.from);
    /* a file is an archive of a package (a wheel), which is taken as it is */
    const archive = /\.(?:whl|tar\.gz|zip)$/i.test(folder);
    if (!archive && !(await isThere(`${folder}/pyproject.toml`)) && !(await isThere(`${folder}/setup.py`))) {
      found.push({
        severity: 'error',
        message: `${one.name} is looked for in ${one.from}, which has no pyproject.toml.`,
        line: one.line,
        column: 1,
      });
    }
  }
  const readme = read.fields?.readme;
  if (readme && !(await isThere(readme))) {
    found.push({
      severity: 'error',
      message: `Its readme ${readme} is not there.`,
      line: read.readmeLine,
      column: 1,
    });
  }
  return found;
};
