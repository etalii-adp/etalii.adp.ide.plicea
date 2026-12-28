/* The file of NuGet's Central Package Management, Directory.Packages.props, as MSBuild reads it
   (https://learn.microsoft.com/nuget/consume-packages/central-package-management): one file at the top of a folder of
   projects that says the version of every package (PackageVersion), which the projects at or below that folder then
   reference by their id alone (PackageReference without a Version), and the packages every project of them gets
   (GlobalPackageReference). It holds only where ManagePackageVersionsCentrally is true, here or in a
   Directory.Build.props; CentralPackageTransitivePinningEnabled makes its versions hold for the packages the packages
   themselves need too.

   A version may be a property of the same file ($(XunitVersion)), as files that keep the packages of a family together
   write it: it is read as what the property says, and changed there. A package under a Condition, as one for each target
   framework, is listed with its condition and never changed here. Every change is a splice of the text (edit.ts), so
   the file stays what it was, for Visual Studio, Rider, the dotnet CLI and a person reading its diff, but for what was
   changed. */
import {
  attributeOf,
  elementsOf,
  readXml,
  textOf,
  type XmlDocument,
  type XmlElement,
} from '../../library-xml/0.0.1/public';
import { PACKAGE, setProperty, VERSION } from './edit-csproj';
import type { MsFinding, MsProject } from './csproj';
import { emptyTag, withAttribute, withItem, withoutItem, withText } from './edit';
import { present } from '../../../../core/platform/present';

/** The one name the file has. */
export const PACKAGES_PROPS = 'Directory.Packages.props';

/** A package the file says the version of: its id, its version as it holds (the value of the property it names, where it
    names one of this file), as it is written, and whether every project gets it (GlobalPackageReference). */
export interface CentralPackage {
  readonly name: string;
  readonly version: string;
  readonly written: string;
  /* the property of this file its version is written as, as XunitVersion */
  readonly property?: string | undefined;
  readonly global: boolean;
  readonly condition?: string | undefined;
  readonly element: XmlElement;
}
export interface PackagesProps {
  readonly document: XmlDocument;
  /* the properties that hold, by their names, from the PropertyGroups without a Condition */
  readonly properties: ReadonlyMap<string, { readonly value: string; readonly element: XmlElement }>;
  readonly packages: readonly CentralPackage[];
  /* whether the versions are managed here, as the file itself says it; undefined where it says nothing of it */
  readonly managed: boolean | undefined;
  /* whether its versions hold for the packages the packages need too */
  readonly pinned: boolean;
  /* whether a project may take another version of a package (VersionOverride) */
  readonly overridable: boolean;
  /* whether it takes in other files, whose packages are not read here */
  readonly imports: boolean;
  readonly findings: readonly MsFinding[];
}

const where = (element: XmlElement) => ({ line: element.line, column: element.column });
const said = (item: XmlElement, name: string): string | undefined =>
  attributeOf(item, name) ??
  elementsOf(item)
    .filter(one => one.local === name)
    .map(one => textOf(one).trim())[0];
const PROPERTY = /^\$\(([A-Za-z_][\w.-]*)\)$/;

/** The file of central versions read from its text. A text that is no well-formed XML, or whose root is no Project, has
    nothing read of it and says so. */
export function readPackagesProps(text: string): PackagesProps {
  const document = readXml(text);
  const properties = new Map<string, { value: string; element: XmlElement }>();
  const packages: CentralPackage[] = [];
  const findings: MsFinding[] = [];
  const empty = {
    document,
    properties,
    packages,
    managed: undefined,
    pinned: false,
    overridable: true,
    imports: false,
    findings,
  };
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
      message: `Its root is <${root.name}>, and that of ${PACKAGES_PROPS} is <Project>.`,
      ...where(root),
    });
    return empty;
  }
  /* the properties first: a version names one wherever it is written */
  for (const group of elementsOf(root)) {
    if (group.local === 'PropertyGroup' && !attributeOf(group, 'Condition')) {
      for (const property of elementsOf(group)) {
        if (!attributeOf(property, 'Condition')) {
          properties.set(property.local, { value: textOf(property).trim(), element: property });
        }
      }
    }
  }
  const seen = new Map<string, XmlElement>();
  for (const group of elementsOf(root)) {
    if (group.local !== 'ItemGroup') {
      continue;
    }
    for (const item of elementsOf(group)) {
      const global = item.local === 'GlobalPackageReference';
      if (item.local === 'PackageReference') {
        findings.push({
          severity: 'warning',
          message: `A <PackageReference> belongs in a project: ${PACKAGES_PROPS} says versions with <PackageVersion>.`,
          ...where(item),
        });
        continue;
      }
      if (item.local !== 'PackageVersion' && !global) {
        continue;
      }
      const name = attributeOf(item, 'Include') ?? attributeOf(item, 'Update');
      if (!name) {
        findings.push({ severity: 'error', message: `A <${item.local}> names no Include.`, ...where(item) });
        continue;
      }
      const written = said(item, 'Version') ?? '';
      if (!written) {
        findings.push({ severity: 'error', message: `${name} has no Version.`, ...where(item) });
      }
      const condition = attributeOf(item, 'Condition') ?? attributeOf(group, 'Condition');
      const named = PROPERTY.exec(written)?.[1];
      const property = named === undefined ? undefined : properties.get(named);
      const twice = condition || !attributeOf(item, 'Include') ? undefined : seen.get(name.toLowerCase());
      if (twice) {
        findings.push({
          severity: 'error',
          message: `${name} has its version twice, also on line ${twice.line}.`,
          ...where(item),
        });
      } else if (!condition) {
        seen.set(name.toLowerCase(), item);
      }
      packages.push({
        name,
        version: property?.value ?? written,
        written,
        ...(property ? { property: named } : {}),
        global,
        ...(condition ? { condition } : {}),
        element: item,
      });
    }
  }
  const flag = (name: string): boolean | undefined => {
    const value = properties.get(name)?.value.toLowerCase();
    return value === undefined ? undefined : value === 'true';
  };
  return {
    ...empty,
    managed: flag('ManagePackageVersionsCentrally'),
    pinned: flag('CentralPackageTransitivePinningEnabled') ?? false,
    overridable: flag('CentralPackageVersionOverrideEnabled') ?? true,
    imports: elementsOf(root).some(one => one.local === 'Import'),
  };
}

/* what a change is refused with: a sentence that says why */
export class PackagesPropsRefused extends Error {}
const refuse = (message: string): never => {
  throw new PackagesPropsRefused(message);
};
const readable = (text: string): { props: PackagesProps; root: XmlElement } => {
  const props = readPackagesProps(text);
  const root = props.document.root;
  return root?.local === 'Project'
    ? { props, root }
    : refuse(props.findings[0]?.message ?? `It is no ${PACKAGES_PROPS}.`);
};
const versionIn = (version: string): string => {
  const clean = version.trim();
  return clean && VERSION.test(clean) ? clean : refuse(`${version || 'Nothing'} is no version of a NuGet package.`);
};

/** The package of the file by its id, written in any case: the one without a condition, where there is one. */
export const centralOf = (props: PackagesProps, name: string): CentralPackage | undefined => {
  const all = props.packages.filter(one => one.name.toLowerCase() === name.toLowerCase());
  return all.find(one => !one.condition) ?? all[0];
};
const changeable = (props: PackagesProps, name: string): CentralPackage => {
  const found = centralOf(props, name) ?? refuse(`${PACKAGES_PROPS} says no version of ${name}.`);
  return found.condition
    ? refuse(`${found.name} has its version under the condition ${found.condition}: change it as text.`)
    : found;
};

/** The file with the version of a package added, or, where global, with a package every project gets. Refused where the
    file says its version already: setCentralVersion changes it. */
export function addCentralPackage(text: string, name: string, version: string, global = false): string {
  const id = name.trim();
  if (!PACKAGE.test(id)) {
    refuse(`${name} is no id of a NuGet package.`);
  }
  const { props, root } = readable(text);
  if (centralOf(props, id)) {
    refuse(`${PACKAGES_PROPS} says the version of ${id} already.`);
  }
  const kind = global ? 'GlobalPackageReference' : 'PackageVersion';
  return withItem(text, root, kind, emptyTag(kind, { Include: id, Version: versionIn(version) }));
}
/** The file with another version of a package: in the property its version is written as, where it names one of this
    file, so that the packages of its family change with it, else where the version is written. */
export function setCentralVersion(text: string, name: string, version: string): string {
  const { props } = readable(text);
  const found = changeable(props, name);
  const clean = versionIn(version);
  if (found.property) {
    return withText(text, present(props.properties.get(found.property), found.property).element, clean);
  }
  const element = elementsOf(found.element).find(one => one.local === 'Version');
  return element ? withText(text, element, clean) : withAttribute(text, found.element, 'Version', clean);
}
/** The file without the version of a package. */
export function removeCentralPackage(text: string, name: string): string {
  const { props, root } = readable(text);
  return withoutItem(text, root, changeable(props, name).element);
}
/** The file saying whether the versions are managed here. */
export const setManaged = (text: string, managed: boolean): string => {
  readable(text);
  return setProperty(text, 'ManagePackageVersionsCentrally', String(managed));
};
/** The file saying whether its versions hold for the packages the packages need too; what holds by itself is not
    written. */
export const setPinned = (text: string, pinned: boolean): string => {
  readable(text);
  return setProperty(text, 'CentralPackageTransitivePinningEnabled', pinned ? 'true' : '');
};

/** What is wrong between a project and the central versions that hold for it, as NuGet's restore says it: a reference
    that says a version of its own (NU1008), one whose version nobody says (NU1010), and one that takes another version
    where that is switched off (NU1013). Nothing where the versions are not managed centrally. */
export function centralFindings(project: MsProject, props: PackagesProps): MsFinding[] {
  if (
    props.managed !== true ||
    project.properties.get('ManagePackageVersionsCentrally')?.value.toLowerCase() === 'false'
  ) {
    return [];
  }
  const found: MsFinding[] = [];
  for (const one of project.packages) {
    if (!attributeOf(one.element, 'Include')) {
      continue;
    }
    if (one.version) {
      found.push({
        severity: 'error',
        message: `NU1008: ${one.name} says its version ${one.version} here, and ${PACKAGES_PROPS} manages the versions: take the Version away here and say it there.`,
        ...where(one.element),
      });
    } else if (one.versionOverride && !props.overridable) {
      found.push({
        severity: 'error',
        message: `NU1013: ${one.name} takes the version ${one.versionOverride}, and ${PACKAGES_PROPS} lets no project take another version.`,
        ...where(one.element),
      });
    } else if (!one.versionOverride && !props.imports && !centralOf(props, one.name)) {
      found.push({
        severity: 'error',
        message: `NU1010: ${PACKAGES_PROPS} says no version of ${one.name}: add it there.`,
        ...where(one.element),
      });
    }
  }
  return found;
}
