/* What is wrong in a .NET project file, checked on the service whenever the file changes (library-dotnet, readCsproj):
   where it is no well-formed XML or its root is no Project, an item that names nothing, and no target framework, as
   errors; no Sdk, a target framework, an output type, a Nullable or an ImplicitUsings MSBuild does not know, a package
   referenced twice or with an empty version, and a project it references that is not there, as warnings. Where a
   Directory.Packages.props above it manages the versions of the packages, a package that says a version of its own and
   one whose version that file does not say are errors, as NuGet's restore says them. Each is said on the line it is
   written on. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import {
  centralFindings,
  PACKAGES_PROPS,
  readCsproj,
  readPackagesProps,
} from '../../../../../libraries/library-dotnet/0.0.1/public';
import { ignored } from '../../../../../../core/log';

type Beside = NonNullable<Parameters<FindingChecks>[0]['beside']>;

/* how many folders above a project are looked in for the file of central versions */
const MOST_ABOVE = 8;
/* the text of the Directory.Packages.props that holds for a project: the nearest at or above its folder, as MSBuild
   takes it; none where there is none in the project's files */
async function centralAbove(beside: Beside): Promise<string | undefined> {
  for (let up = 0; up <= MOST_ABOVE; up++) {
    const text = await beside('../'.repeat(up) + PACKAGES_PROPS).catch(ignored('code-dotnet-project/checks'));
    if (text !== undefined) {
      return text;
    }
  }
  return undefined;
}

export const checks: FindingChecks = async file => {
  const project = readCsproj(file.text);
  const found: Finding[] = project.findings.map(finding => ({
    severity: finding.severity,
    message: finding.message,
    line: finding.line,
    column: finding.column,
  }));
  /* a project it references is read beside it, where the service checks a file of the project */
  if (file.beside) {
    for (const reference of project.projects) {
      const there = await file.beside(reference.path).catch(ignored('code-dotnet-project/checks'));
      if (there === undefined) {
        found.push({
          severity: 'warning',
          message: `It references ${reference.path}, which is not there.`,
          line: reference.element.line,
          column: reference.element.column,
        });
      }
    }
    const central = project.packages.length ? await centralAbove(file.beside) : undefined;
    if (central !== undefined) {
      found.push(...centralFindings(project, readPackagesProps(central)));
    }
  }
  return found;
};
