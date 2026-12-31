/* What is wrong in a Directory.Packages.props, checked on the service whenever the file changes (library-dotnet,
   readPackagesProps): where it is no well-formed XML or its root is no Project, a package without an id or a version or
   with its version said twice, as errors; a PackageReference, which belongs in a project, and versions that hold for
   nothing because nobody turned central package management on, as warnings. Each is said on the line it is written on.
   What is wrong between a project and this file is said of the project (the .NET project's checks). */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { PACKAGES_PROPS, readPackagesProps } from '../../../../../libraries/library-dotnet/0.0.1/public';
import { ignored } from '../../../../../../core/log';

/* whether a Directory.Build.props beside the file turns central package management on, as some keep it there */
const TURNED_ON = /<ManagePackageVersionsCentrally>\s*true\s*</i;

export const checks: FindingChecks = async file => {
  const props = readPackagesProps(file.text);
  const found: Finding[] = props.findings.map(one => ({ ...one }));
  if (props.document.root?.local !== 'Project' || props.managed === true) {
    return found;
  }
  const build =
    props.managed === undefined
      ? await file.beside?.('Directory.Build.props').catch(ignored('code-dotnet-packages/checks'))
      : '';
  if (!TURNED_ON.test(build ?? '')) {
    found.push({
      severity: 'warning',
      message: `Its versions hold for no project: ManagePackageVersionsCentrally is not true in ${PACKAGES_PROPS}. Turn it on in the designer.`,
      line: props.document.root.line,
      column: props.document.root.column,
    });
  }
  return found;
};
