/* What the buttons of the designer change, as plain functions from the texts of the files to their new texts: a package
   that is added to a project or taken out of it changes the file of central versions and the project together, as one
   step of Undo. Nothing here draws or asks a service. */
import {
  addCentralPackage,
  addPackage,
  centralOf,
  packageOf,
  readCsproj,
  readPackagesProps,
  removeCentralPackage,
  removePackage,
  setCentralVersion,
  withoutPackageVersion,
} from '../../../../libraries/library-dotnet/0.0.1/public';
import { compareVersions, exactOf } from '../format/nuget';
import { nonEmpty } from '../../../../../core/platform/present';

/** The texts of the file of central versions and of the projects below it, by their places in the list. */
export interface Texts {
  readonly props: string;
  readonly projects: readonly string[];
}

/* a project that keeps saying its own versions, though a file above it says them for the others */
const isApart = (text: string): boolean =>
  readCsproj(text).properties.get('ManagePackageVersionsCentrally')?.value.toLowerCase() === 'false';

/** A package added to the file at a version, or given that version where it is there. */
export const versioned = (props: string, name: string, version: string): string =>
  centralOf(readPackagesProps(props), name)
    ? setCentralVersion(props, name, version)
    : addCentralPackage(props, name, version);

/** A package referenced by one of the projects; its version is said centrally where it was not yet, or in the project
    where that says its own. */
export function installed(texts: Texts, at: number, name: string, version: string): Texts {
  const apart = isApart(texts.projects[at] ?? '');
  const isSaid = apart || !!centralOf(readPackagesProps(texts.props), name);
  return {
    props: isSaid ? texts.props : addCentralPackage(texts.props, name, version),
    projects: texts.projects.map((text, place) =>
      place === at && !packageOf(readCsproj(text), name) ? addPackage(text, name, apart ? version : undefined) : text,
    ),
  };
}
/** A package one of the projects no longer references; its version stays said. */
export const uninstalled = (texts: Texts, at: number, name: string): Texts => ({
  props: texts.props,
  projects: texts.projects.map((text, place) => (place === at ? removePackage(text, name) : text)),
});
/** A package taken out of the file and of every project that references it. */
export const removed = (texts: Texts, name: string): Texts => ({
  props: removeCentralPackage(texts.props, name),
  projects: texts.projects.map(text => (packageOf(readCsproj(text), name) ? removePackage(text, name) : text)),
});

/** A version a project says itself, which the central file should say. */
export interface OwnVersion {
  readonly at: number;
  readonly name: string;
  readonly version: string;
}
/** The versions the projects say themselves. */
export const ownVersions = (projects: readonly string[]): OwnVersion[] =>
  projects.flatMap((text, at) =>
    isApart(text)
      ? []
      : readCsproj(text).packages.flatMap(one =>
          one.version && one.element.attributes.some(attribute => attribute.name === 'Include')
            ? [{ at, name: one.name, version: one.version }]
            : [],
        ),
  );
const higher = (a: string, b: string): string => {
  const [one, other] = [exactOf(a), exactOf(b)];
  return one !== undefined && other !== undefined && compareVersions(other, one) > 0 ? b : a;
};
/** The versions the projects say themselves moved to the central file: the highest where they say several, and the
    projects reference their packages without one. */
export function centralized(texts: Texts): Texts {
  const own = ownVersions(texts.projects);
  let { props } = texts;
  for (const name of new Set(own.map(one => one.name.toLowerCase()))) {
    const said = own.filter(one => one.name.toLowerCase() === name);
    const central = centralOf(readPackagesProps(props), name);
    const wanted = said
      .map(one => one.version)
      .reduce((highest, version) => higher(highest, version), nonEmpty(central?.version) ?? said[0]?.version ?? '');
    if (!central) {
      props = addCentralPackage(props, said[0]?.name ?? name, wanted);
    } else if (!central.condition && wanted !== central.version) {
      props = setCentralVersion(props, name, wanted);
    }
  }
  return {
    props,
    projects: texts.projects.map((text, at) =>
      own.filter(one => one.at === at).reduce((now, one) => withoutPackageVersion(now, one.name), text),
    ),
  };
}
