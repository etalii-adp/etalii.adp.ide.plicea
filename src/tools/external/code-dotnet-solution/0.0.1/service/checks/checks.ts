/* What is wrong in a .NET solution file, checked on the service whenever the file changes (library-dotnet, readSlnx):
   where it is no well-formed XML or its root is no Solution, a project without a path or named twice, as errors; a
   solution folder whose name is not a path from /, one named twice or without its parent, an element the format does
   not know and a build type or platform named twice, as warnings; and a project whose file is not there, as a warning.
   Each is said on the line it is written on. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { readSlnx } from '../../../../../libraries/library-dotnet/0.0.1/public';
import { ignored } from '../../../../../../core/log';

export const checks: FindingChecks = async file => {
  const solution = readSlnx(file.text);
  const found: Finding[] = solution.findings.map(finding => ({
    severity: finding.severity,
    message: finding.message,
    line: finding.line,
    column: finding.column,
  }));
  /* a project it names is read beside it, where the service checks a file of the project */
  if (file.beside) {
    for (const project of solution.projects) {
      const there = await file.beside(project.path).catch(ignored('code-dotnet-solution/checks'));
      if (there === undefined) {
        found.push({
          severity: 'warning',
          message: `It names the project ${project.path}, which is not there.`,
          line: project.element.line,
          column: project.element.column,
        });
      }
    }
  }
  return found;
};
