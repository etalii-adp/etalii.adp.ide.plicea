/* A project file of .NET in the SDK style (.csproj, and the .fsproj and .vbproj of the other languages, which share
   it), as MSBuild reads it and the property pages of Visual Studio and Rider change it: a Project that names its Sdk
   (Microsoft.NET.Sdk, Microsoft.NET.Sdk.Web, ...), PropertyGroups of properties (TargetFramework, OutputType, Nullable,
   ...), and ItemGroups of items: the NuGet packages it references (PackageReference), the projects it references
   (ProjectReference) and the frameworks (FrameworkReference). What else it holds (targets, imports, items of other
   kinds, conditions) is kept in the text as it is.

   A property is read from the PropertyGroups that have no Condition, the last one written winning as in MSBuild; those
   under a Condition are listed apart, with it, and never changed here. Every change is a splice of the text (edit.ts),
   so the file stays what it was, for Visual Studio, Rider, the dotnet CLI and a person reading its diff, but for what was
   changed. */
import {
  type XmlDocument,
  type XmlElement,
  attributeOf,
  elementsOf,
  readXml,
  textOf,
} from '../../library-xml/0.0.1/public';
import { present } from '../../../../core/platform/present';
import { slashed } from './slnx';

/** A property as the project file writes it: its value, the element it is written in, and its condition where its
    PropertyGroup or itself has one. */
export interface MsProperty {
  readonly name: string;
  readonly value: string;
  readonly element: XmlElement;
  readonly condition?: string;
}
/** A NuGet package the project references: its id, its version where the project says one (else Central Package
    Management or a Directory.Packages.props says it), the version it takes instead of the central one where it says so
    (VersionOverride), and whether it is no dependency of what uses the project (PrivateAssets all, as an analyzer). */
export interface MsPackage {
  readonly name: string;
  readonly version?: string;
  readonly versionOverride?: string;
  readonly element: XmlElement;
  readonly privateAssets?: string;
}
/** A project the project references, by the path of its project file from the project's folder. */
export interface MsProjectReference {
  readonly path: string;
  readonly element: XmlElement;
}
export interface MsFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
}
export interface MsProject {
  readonly document: XmlDocument;
  readonly sdk?: string;
  /* the properties that hold, by their names, from the PropertyGroups without a Condition */
  readonly properties: ReadonlyMap<string, MsProperty>;
  /* those under a condition, as Debug or Release sets them */
  readonly conditional: readonly MsProperty[];
  readonly packages: readonly MsPackage[];
  readonly projects: readonly MsProjectReference[];
  readonly frameworks: readonly string[];
  readonly findings: readonly MsFinding[];
}

const where = (element: XmlElement) => ({ line: element.line, column: element.column });

/** A project file read from its text. A text that is no well-formed XML, or whose root is no Project, has nothing read
    of it and says so. */
export function readCsproj(text: string): MsProject {
  const document = readXml(text);
  const properties = new Map<string, MsProperty>();
  const conditional: MsProperty[] = [];
  const packages: MsPackage[] = [];
  const projects: MsProjectReference[] = [];
  const frameworks: string[] = [];
  const findings: MsFinding[] = [];
  const empty = { document, properties, conditional, packages, projects, frameworks, findings };
  if (document.fault) {
    findings.push({
      severity: 'error',
      ...document.fault,
      message: `It is no well-formed XML: ${document.fault.message}`,
    });
    return empty;
  }
  const root = present(document.root, 'document.root');
  if (root.local !== 'Project') {
    findings.push({
      severity: 'error',
      message: `Its root is <${root.name}>, and a project file's is <Project>.`,
      ...where(root),
    });
    return empty;
  }
  const sdk =
    attributeOf(root, 'Sdk') ??
    elementsOf(root)
      .filter(one => one.local === 'Sdk')
      .map(one => attributeOf(one, 'Name'))
      .find(Boolean);
  if (!sdk) {
    findings.push({
      severity: 'warning',
      message:
        'It names no Sdk, as <Project Sdk="Microsoft.NET.Sdk">: Plicea reads a project in the SDK style, and one in the older style only in part.',
      ...where(root),
    });
  }
  const packageNames = new Map<string, XmlElement>();
  for (const group of elementsOf(root)) {
    const groupCondition = attributeOf(group, 'Condition');
    if (group.local === 'PropertyGroup') {
      for (const property of elementsOf(group)) {
        const condition = attributeOf(property, 'Condition') ?? groupCondition;
        const read: MsProperty = {
          name: property.local,
          value: textOf(property).trim(),
          element: property,
          ...(condition ? { condition } : {}),
        };
        if (condition) {
          conditional.push(read);
        } else {
          properties.set(property.local, read);
        }
      }
    } else if (group.local === 'ItemGroup') {
      for (const item of elementsOf(group)) {
        const include = attributeOf(item, 'Include') ?? attributeOf(item, 'Update');
        if (item.local === 'PackageReference') {
          if (!include) {
            findings.push({ severity: 'error', message: 'A <PackageReference> names no Include.', ...where(item) });
            continue;
          }
          const version =
            attributeOf(item, 'Version') ??
            elementsOf(item)
              .filter(one => one.local === 'Version')
              .map(one => textOf(one).trim())[0];
          const versionOverride =
            attributeOf(item, 'VersionOverride') ??
            elementsOf(item)
              .filter(one => one.local === 'VersionOverride')
              .map(one => textOf(one).trim())[0];
          const privateAssets =
            attributeOf(item, 'PrivateAssets') ??
            elementsOf(item)
              .filter(one => one.local === 'PrivateAssets')
              .map(one => textOf(one).trim())[0];
          const twice = packageNames.get(include.toLowerCase());
          if (twice && attributeOf(item, 'Include')) {
            findings.push({
              severity: 'warning',
              message: `The package ${include} is referenced twice, also on line ${twice.line}.`,
              ...where(item),
            });
          }
          if (attributeOf(item, 'Include')) {
            packageNames.set(include.toLowerCase(), item);
          }
          if (version !== undefined && !version) {
            findings.push({
              severity: 'warning',
              message: `The package ${include} has an empty Version.`,
              ...where(item),
            });
          }
          packages.push({
            name: include,
            ...(version ? { version } : {}),
            ...(versionOverride ? { versionOverride } : {}),
            ...(privateAssets ? { privateAssets } : {}),
            element: item,
          });
        } else if (item.local === 'ProjectReference') {
          if (!include) {
            findings.push({ severity: 'error', message: 'A <ProjectReference> names no Include.', ...where(item) });
            continue;
          }
          projects.push({ path: slashed(include), element: item });
        } else if (item.local === 'FrameworkReference' && include) {
          frameworks.push(include);
        }
      }
    }
  }
  const framework = properties.get('TargetFramework')?.value ?? properties.get('TargetFrameworks')?.value;
  if (sdk && !framework) {
    findings.push({
      severity: 'error',
      message: 'It names no TargetFramework, as net10.0: MSBuild builds no project without one.',
      ...where(root),
    });
  }
  for (const one of (framework ?? '')
    .split(';')
    .map(part => part.trim())
    .filter(Boolean)) {
    if (!/^(net\d+\.\d+(-[a-z]+(\d+(\.\d+)*)?)?|netstandard\d\.\d|netcoreapp\d\.\d|net\d{2,3})$/.test(one)) {
      findings.push({
        severity: 'warning',
        message: `${one} is no target framework moniker Plicea knows, as net10.0, net8.0-windows or netstandard2.0.`,
        ...where(
          present(
            properties.get('TargetFramework') ?? properties.get('TargetFrameworks'),
            "(properties.get('TargetFramework') ?? properties.get('Tar...",
          ).element,
        ),
      });
    }
  }
  const output = properties.get('OutputType');
  if (output && !OUTPUT_TYPES.includes(output.value as BuildOutput)) {
    findings.push({
      severity: 'warning',
      message: `${output.value} is no OutputType of .NET: Library, Exe or WinExe.`,
      ...where(output.element),
    });
  }
  for (const name of ['Nullable', 'ImplicitUsings'] as const) {
    const said = properties.get(name);
    const allowed = name === 'Nullable' ? NULLABLE : ['enable', 'disable', 'true', 'false'];
    if (said && !allowed.includes(said.value.toLowerCase())) {
      findings.push({
        severity: 'warning',
        message: `${said.value} is no value of ${name}: ${allowed.join(', ')}.`,
        ...where(said.element),
      });
    }
  }
  return { ...empty, ...(sdk ? { sdk } : {}) };
}

/** What a project is built as. */
export const OUTPUT_TYPES = ['Library', 'Exe', 'WinExe'] as const;
export type BuildOutput = (typeof OUTPUT_TYPES)[number];
export const NULLABLE = ['enable', 'disable', 'warnings', 'annotations'];

/** The value of a property that holds for a project, or nothing. */
export const propertyOf = (project: MsProject, name: string): string | undefined => project.properties.get(name)?.value;
/** What a project is built as: what its OutputType says, else a library, as MSBuild takes it; a test project of the
    Microsoft.NET.Test.Sdk runs as its tests, which the dotnet CLI starts. */
export function outputTypeOf(project: MsProject): BuildOutput {
  const said = propertyOf(project, 'OutputType');
  const found = OUTPUT_TYPES.find(one => one.toLowerCase() === said?.toLowerCase());
  return found ?? 'Library';
}
/** Whether a project is one of tests: it says IsTestProject, or references the test SDK, xunit or another test
    framework. */
export function isTestProject(project: MsProject): boolean {
  const said = propertyOf(project, 'IsTestProject')?.toLowerCase();
  if (said === 'true') {
    return true;
  }
  if (said === 'false') {
    return false;
  }
  return project.packages.some(one =>
    /^(Microsoft\.NET\.Test\.Sdk|xunit(\.v3)?|nunit|MSTest(\.TestFramework)?)$/i.test(one.name),
  );
}
/** Whether a project's tests are xUnit's. */
export const usesXunit = (project: MsProject): boolean =>
  project.packages.some(one => /^xunit(\.v3)?$|^xunit\.core$/i.test(one.name));
/** Whether a project starts a program of its own: a console or a windows application that is no project of tests. */
export const isRunnable = (project: MsProject): boolean =>
  outputTypeOf(project) !== 'Library' && !isTestProject(project);
/** The target frameworks a project is built for. */
export const frameworksOf = (project: MsProject): string[] =>
  (propertyOf(project, 'TargetFrameworks') ?? propertyOf(project, 'TargetFramework') ?? '')
    .split(';')
    .map(one => one.trim())
    .filter(Boolean);
