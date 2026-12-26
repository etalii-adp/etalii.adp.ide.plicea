/* Edits of a C# project file: its properties, its packages and the projects it refers to. */
import { type MsPackage, type MsProject, readCsproj } from './csproj';
import {
  emptyTag,
  stepped,
  withAttribute,
  withChild,
  withItem,
  withText,
  withoutAttribute,
  withoutElement,
  withoutItem,
} from './edit';
import { present } from '../../../../core/platform/present';
import {
  type XmlElement,
  applied,
  attributeOf,
  elementsOf,
  indentStepOf,
  lineEndOf,
} from '../../library-xml/0.0.1/public';
import { slashed } from './slnx';

/* what a change is refused with: a sentence that says why */
export class CsprojRefused extends Error {}
const refuse = (message: string): never => {
  throw new CsprojRefused(message);
};
const readable = (text: string): MsProject => {
  const project = readCsproj(text);
  if (!project.document.root || project.document.root.local !== 'Project') {
    refuse(project.findings[0]?.message ?? 'It is no project file.');
  }
  return project;
};
const NAME = /^[A-Za-z_][\w.-]*$/;

/** A project file with a property set: in the place it is written where it is written without a condition, else
    added to the first PropertyGroup without one, which is made where there is none. An empty value takes the property
    away, so that what MSBuild takes by itself holds again. */
export function setProperty(text: string, name: string, value: string): string {
  if (!NAME.test(name)) {
    refuse(`${name} is no name of an MSBuild property.`);
  }
  const project = readable(text);
  const there = project.properties.get(name);
  const clean = value.trim();
  if (there) {
    return clean ? withText(text, there.element, clean) : withoutElement(text, there.element);
  }
  if (!clean) {
    return text;
  }
  const root = present(project.document.root, 'project.document.root');
  const group = elementsOf(root).find(one => one.local === 'PropertyGroup' && !attributeOf(one, 'Condition'));
  const markup = `<${name}>${escapedText(clean)}</${name}>`;
  if (group) {
    return withChild(text, group, markup);
  }
  return firstIn(text, root, `<PropertyGroup>\n  ${markup}\n</PropertyGroup>`);
}
const escapedText = (value: string): string =>
  value.replace(/[&<>]/g, found =>
    present({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[found], "({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[found]"),
  );

/* the text with markup added as the first child of an element, indented as its first child is, with an empty line
   after it as project files keep their groups apart */
function firstIn(text: string, parent: XmlElement, markup: string): string {
  const first = elementsOf(parent)[0];
  if (!first) {
    return withChild(text, parent, markup);
  }
  const lineStart = text.lastIndexOf('\n', first.span.start - 1) + 1;
  const indent = present(/^[ \t]*/.exec(text.slice(lineStart)), '/^[ \\t]*/.exec(text.slice(lineStart))')[0];
  const end = lineEndOf(text);
  const lines = stepped(markup, indentStepOf(text)).map(line => indent + line);
  return applied(text, [{ start: lineStart, end: lineStart, text: lines.join(end) + end + end }]);
}

/** What the id of a NuGet package looks like, and a version or a range of versions of one, which has a number or a *
    in it at least. */
export const PACKAGE = /^[A-Za-z0-9_][\w.-]*$/;
export const VERSION = /^(?=.*[\d*])[\w.*+\-[\](), ]+$/;
/** The package of a project by its id, written in any case. */
export const packageOf = (project: MsProject, name: string): MsPackage | undefined =>
  project.packages.find(one => one.name.toLowerCase() === name.toLowerCase());

/** A project file with a NuGet package referenced, at a version where one is given. Refused where it is referenced
    already: setPackageVersion changes its version. */
export function addPackage(text: string, name: string, version = ''): string {
  const id = name.trim();
  if (!PACKAGE.test(id)) {
    refuse(`${name} is no id of a NuGet package.`);
  }
  if (version.trim() && !VERSION.test(version.trim())) {
    refuse(`${version} is no version of a NuGet package.`);
  }
  const project = readable(text);
  if (packageOf(project, id)) {
    refuse(`The project references ${id} already.`);
  }
  return withItem(
    text,
    present(project.document.root, 'project.document.root'),
    'PackageReference',
    emptyTag('PackageReference', { Include: id, Version: version.trim() }),
  );
}
/** A project file with the version of a package it references set, where the version is said in an attribute or an
    element of its own. */
export function setPackageVersion(text: string, name: string, version: string): string {
  const project = readable(text);
  const found = packageOf(project, name) ?? refuse(`The project references no package ${name}.`);
  const clean = version.trim();
  if (!clean || !VERSION.test(clean)) {
    refuse(`${version} is no version of a NuGet package.`);
  }
  const element = elementsOf(found.element).find(one => one.local === 'Version');
  return element ? withText(text, element, clean) : withAttribute(text, found.element, 'Version', clean);
}
/** A project file that no longer says the version of a package it references, so that Directory.Packages.props does. */
export function withoutPackageVersion(text: string, name: string): string {
  const found = packageOf(readable(text), name) ?? refuse(`The project references no package ${name}.`);
  const element = elementsOf(found.element).find(one => one.local === 'Version');
  return element ? withoutElement(text, element) : withoutAttribute(text, found.element, 'Version');
}
/** A project file without a package. */
export function removePackage(text: string, name: string): string {
  const project = readable(text);
  const found = packageOf(project, name) ?? refuse(`The project references no package ${name}.`);
  return withoutItem(text, present(project.document.root, 'project.document.root'), found.element);
}

/** A project file with another project referenced, by the path of its project file from this project's folder.
    Refused where it is referenced already, or names itself. */
export function addProjectReference(text: string, path: string): string {
  const clean = slashed(path.trim());
  if (!/\.\w+proj$/i.test(clean)) {
    refuse(`${clean} is no project file: its name ends in .csproj or another *proj.`);
  }
  const project = readable(text);
  if (project.projects.some(one => one.path.toLowerCase() === clean.toLowerCase())) {
    refuse(`The project references ${clean} already.`);
  }
  /* Visual Studio writes the path with backslashes, which every platform's MSBuild reads */
  return withItem(
    text,
    present(project.document.root, 'project.document.root'),
    'ProjectReference',
    emptyTag('ProjectReference', { Include: clean.replace(/\//g, '\\') }),
  );
}
/** A project file without a reference to another project. */
export function removeProjectReference(text: string, path: string): string {
  const project = readable(text);
  const found =
    project.projects.find(one => one.path.toLowerCase() === slashed(path).toLowerCase()) ??
    refuse(`The project references no project ${slashed(path)}.`);
  return withoutItem(text, present(project.document.root, 'project.document.root'), found.element);
}
