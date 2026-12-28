/* What is wrong in a Node.js solution's package.json, checked on the service whenever the file changes
   (library-nodejs, readPackageJson): where it is no JSON or no object of it, a script, a dependency or a workspace of the
   wrong form, as errors; a name npm takes no package by, a version that is no semantic version, a workspace or a
   dependency named twice, as warnings; and a workspace that names a folder without a package.json, as a warning. Each is
   said on the line it is written on. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { readPackageJson } from '../../../../../libraries/library-nodejs/0.0.1/public';
import { ignored } from '../../../../../../core/log';

export const checks: FindingChecks = async file => {
  const read = readPackageJson(file.text);
  const found: Finding[] = read.findings.map(finding => ({
    severity: finding.severity,
    message: finding.message,
    line: finding.line,
    column: finding.column,
  }));
  /* a workspace that names one folder is read beside it, where the service checks a file of the solution; one with a *
     stands for the folders there are, which may be none yet */
  if (file.beside) {
    for (const workspace of read.workspaces.filter(one => !one.path.includes('*'))) {
      const path = `${workspace.path.replace(/^\.\//, '').replace(/(?<!\/)\/+$/, '')}/package.json`;
      const there = await file.beside(path).catch(ignored('code-nodejs-solution/checks'));
      if (there === undefined) {
        found.push({
          severity: 'warning',
          message: `The workspace ${workspace.path} has no package.json.`,
          line: workspace.line,
          column: 1,
        });
      }
    }
  }
  return found;
};
