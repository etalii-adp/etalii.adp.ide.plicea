/* A solution file of .NET in its XML form, .slnx (Visual Studio 17.13, the .NET SDK 9.0.200 and later, Rider 2024.3
   and later), as Microsoft's schema of it says it (microsoft/vs-solutionpersistence, Slnx.xsd): a Solution with its
   Configurations (the build types and platforms it is built for), its solution folders, each named as a path from /
   ("/src/", "/src/tools/") with the files and projects in it, and the projects at its top. A project is named by the path
   of its project file from the folder of the solution file. What else the file holds (properties, build dependencies,
   the rules that map a configuration of the solution to one of a project) is kept in the text as it is, and never read.

   Every change is a splice of the text (edit.ts), so a .slnx changed here is the file it was, for Visual Studio, Rider,
   the dotnet CLI and a person reading its diff, but for what was changed. */
import {
  type XmlDocument,
  type XmlElement,
  applied,
  attributeOf,
  elementsOf,
  readXml,
} from '../../library-xml/0.0.1/public';
import { present } from '../../../../core/platform/present';
import { emptyTag, withAttribute, withChild, withoutAttribute, withoutElement } from './edit';

/** A project of a solution: the path of its project file as the solution names it, with / between folders whatever
    the file writes, its solution folder ("" for the top), and what else it says of it. */
export interface SlnxProject {
  readonly path: string;
  readonly written: string;
  readonly folder: string;
  readonly type?: string;
  readonly displayName?: string;
  readonly element: XmlElement;
}
/** A solution folder: its name as a path from / ("/src/"), the files it lists, and its element. */
export interface SlnxFolder {
  readonly name: string;
  readonly files: readonly string[];
  readonly element: XmlElement;
}
/** What is wrong in a solution file, where. */
export interface SlnxFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
}
export interface Slnx {
  readonly document: XmlDocument;
  readonly description?: string;
  readonly projects: readonly SlnxProject[];
  readonly folders: readonly SlnxFolder[];
  /* the build types (Debug, Release) and platforms (Any CPU, x64) it says; none where it says none, and then the
     usual ones hold (DEFAULT_BUILD_TYPES, DEFAULT_PLATFORMS) */
  readonly buildTypes: readonly string[];
  readonly platforms: readonly string[];
  readonly configurations?: XmlElement;
  readonly findings: readonly SlnxFinding[];
}

/** The build types and platforms a solution has where its file names none, as Visual Studio and the dotnet CLI take
    them. */
export const DEFAULT_BUILD_TYPES = ['Debug', 'Release'] as const;
export const DEFAULT_PLATFORMS = ['Any CPU'] as const;
/** The build types and platforms that hold for a solution: those it names, else the usual ones. */
export const buildTypesOf = (solution: Slnx): readonly string[] =>
  solution.buildTypes.length ? solution.buildTypes : DEFAULT_BUILD_TYPES;
export const platformsOf = (solution: Slnx): readonly string[] =>
  solution.platforms.length ? solution.platforms : DEFAULT_PLATFORMS;

/** A path as a solution names it, with / between its folders. */
export const slashed = (path: string): string => path.replace(/\\/g, '/');
/** The name of a project: the name of its project file without its ending. */
export const projectNameOf = (path: string): string =>
  slashed(path)
    .replace(/^.*\//, '')
    .replace(/\.[^.]+$/, '');
/** A solution folder's name as the file writes it: a path from /, ending in /. */
export function folderNameOf(name: string): string {
  const parts = slashed(name)
    .split('/')
    .map(part => part.trim())
    .filter(Boolean);
  return parts.length ? `/${parts.join('/')}/` : '';
}
/** The last part of a solution folder's name, as a solution explorer shows it. */
export const folderLabelOf = (name: string): string => folderNameOf(name).split('/').filter(Boolean).at(-1) ?? '';

const where = (element: XmlElement) => ({ line: element.line, column: element.column });

/** A solution file read from its text. A text that is no well-formed XML, or whose root is no Solution, has nothing
    read of it and says so. */
export function readSlnx(text: string): Slnx {
  const document = readXml(text);
  const findings: SlnxFinding[] = [];
  const projects: SlnxProject[] = [];
  const folders: SlnxFolder[] = [];
  const buildTypes: string[] = [];
  const platforms: string[] = [];
  const empty = { document, projects, folders, buildTypes, platforms, findings };
  if (document.fault) {
    findings.push({
      severity: 'error',
      ...document.fault,
      message: `It is no well-formed XML: ${document.fault.message}`,
    });
    return empty;
  }
  const root = present(document.root, 'document.root');
  if (root.local !== 'Solution') {
    findings.push({
      severity: 'error',
      message: `Its root is <${root.name}>, and a solution file's is <Solution>.`,
      ...where(root),
    });
    return empty;
  }
  const seen = new Map<string, XmlElement>();
  const project = (element: XmlElement, folder: string): void => {
    const written = attributeOf(element, 'Path');
    if (!written) {
      findings.push({ severity: 'error', message: 'A <Project> names no Path.', ...where(element) });
      return;
    }
    const path = slashed(written);
    const twice = seen.get(path.toLowerCase());
    if (twice) {
      findings.push({
        severity: 'error',
        message: `${path} is in the solution twice, also on line ${twice.line}.`,
        ...where(element),
      });
    }
    seen.set(path.toLowerCase(), element);
    const type = attributeOf(element, 'Type');
    const displayName = attributeOf(element, 'DisplayName');
    projects.push({
      path,
      written,
      folder,
      ...(type ? { type } : {}),
      ...(displayName ? { displayName } : {}),
      element,
    });
  };
  let configurations: XmlElement | undefined;
  const folderNames = new Set<string>();
  for (const child of elementsOf(root)) {
    if (child.local === 'Configurations') {
      configurations = child;
      for (const one of elementsOf(child)) {
        const name = attributeOf(one, 'Name');
        if (one.local === 'BuildType' && name) {
          buildTypes.push(name);
        } else if (one.local === 'Platform' && name) {
          platforms.push(name);
        }
      }
    } else if (child.local === 'Project') {
      project(child, '');
    } else if (child.local === 'Folder') {
      const written = attributeOf(child, 'Name') ?? '';
      const name = folderNameOf(written);
      if (!name) {
        findings.push({ severity: 'error', message: 'A <Folder> names no Name.', ...where(child) });
        continue;
      }
      if (written !== name) {
        findings.push({
          severity: 'warning',
          message: `The folder "${written}" is named as a path from /, ending in /: "${name}".`,
          ...where(child),
        });
      }
      if (folderNames.has(name)) {
        findings.push({ severity: 'error', message: `The folder ${name} is in the solution twice.`, ...where(child) });
      }
      folderNames.add(name);
      const files: string[] = [];
      for (const inside of elementsOf(child)) {
        if (inside.local === 'Project') {
          project(inside, name);
        } else if (inside.local === 'File') {
          const path = attributeOf(inside, 'Path');
          if (path) {
            files.push(slashed(path));
          }
        }
      }
      folders.push({ name, files, element: child });
    } else if (child.local !== 'Properties') {
      findings.push({
        severity: 'warning',
        message: `<${child.name}> is no part of a solution file that Plicea knows; it is kept as it is.`,
        ...where(child),
      });
    }
  }
  /* a folder /a/b/ is in /a/, which a solution has as a folder of its own */
  for (const folder of folders) {
    const parent = folder.name.replace(/(?<![^/])[^/]+\/$/, '');
    if (parent !== '/' && !folderNames.has(parent)) {
      findings.push({
        severity: 'warning',
        message: `The folder ${folder.name} is in ${parent}, which the solution does not name.`,
        ...where(folder.element),
      });
    }
  }
  for (const [name, list] of [
    ['build type', buildTypes],
    ['platform', platforms],
  ] as const) {
    const twice = list.find((one, at) => list.indexOf(one) !== at);
    if (twice && configurations) {
      findings.push({ severity: 'warning', message: `The ${name} ${twice} is named twice.`, ...where(configurations) });
    }
  }
  const description = attributeOf(root, 'Description');
  return {
    ...empty,
    ...(description ? { description } : {}),
    ...(configurations ? { configurations } : {}),
  };
}

/* what a change is refused with: a sentence that says why */
export class SlnxRefused extends Error {}
export const refuse = (message: string): never => {
  throw new SlnxRefused(message);
};
export const readable = (text: string): Slnx => {
  const solution = readSlnx(text);
  if (!solution.document.root || solution.document.root.local !== 'Solution') {
    refuse(solution.findings[0]?.message ?? 'It is no solution file.');
  }
  return solution;
};

/** The project of a solution by its path, written either way. */
export const projectOf = (solution: Slnx, path: string): SlnxProject | undefined =>
  solution.projects.find(one => one.path.toLowerCase() === slashed(path).toLowerCase());

/** A solution file with a project added: in a solution folder where one is named, which is made where it is not
    there, else at the top. Refused where the project is in it already. */
export function addProject(text: string, path: string, folder = ''): string {
  const solution = readable(text);
  const clean = slashed(path.trim());
  if (!/\.\w+proj$/i.test(clean)) {
    refuse(`${clean} is no project file: its name ends in .csproj or another *proj.`);
  }
  if (projectOf(solution, clean)) {
    refuse(`${clean} is in the solution already.`);
  }
  const markup = emptyTag('Project', { Path: clean });
  const name = folderNameOf(folder);
  if (!name) {
    return withChild(text, present(solution.document.root, 'solution.document.root'), markup);
  }
  const there = solution.folders.find(one => one.name === name);
  if (there) {
    return withChild(text, there.element, markup);
  }
  return withChild(
    text,
    present(solution.document.root, 'solution.document.root'),
    `<Folder Name="${name}">\n  ${markup}\n</Folder>`,
  );
}

/** A solution file without a project. */
export function removeProject(text: string, path: string): string {
  const project = projectOf(readable(text), path) ?? refuse(`${slashed(path)} is not in the solution.`);
  return withoutElement(text, project.element);
}

/** A solution file with a project in another solution folder ("" for the top). */
export function moveProject(text: string, path: string, folder: string): string {
  const project = projectOf(readable(text), path) ?? refuse(`${slashed(path)} is not in the solution.`);
  if (project.folder === folderNameOf(folder)) {
    return text;
  }
  const without = withoutElement(text, project.element);
  const markup = text.slice(project.element.span.start, project.element.span.end);
  const moved = addProject(without, project.written, folder);
  /* the project keeps what else its element said: its Type, its DisplayName and what it holds */
  const now = readSlnx(moved);
  const placed = present(projectOf(now, path), 'projectOf(now, path)');
  return applied(moved, [{ ...placed.element.span, text: markup }]);
}

/** A solution file with an attribute of a project set, or taken away where the value is empty: its DisplayName or
    Type. */
export function setProjectAttribute(text: string, path: string, name: 'DisplayName' | 'Type', value: string): string {
  const project = projectOf(readable(text), path) ?? refuse(`${slashed(path)} is not in the solution.`);
  return value.trim()
    ? withAttribute(text, project.element, name, value.trim())
    : withoutAttribute(text, project.element, name);
}

/** A solution file with a solution folder added, with the folders it is in where the solution does not have them. */
export function addFolder(text: string, folder: string): string {
  const name = folderNameOf(folder) || refuse('A solution folder has a name.');
  let now = text;
  const parts = name.split('/').filter(Boolean);
  for (let at = 1; at <= parts.length; at++) {
    const one = `/${parts.slice(0, at).join('/')}/`;
    const solution = readable(now);
    if (solution.folders.some(folder => folder.name === one)) {
      if (at === parts.length) {
        refuse(`The solution has a folder ${one} already.`);
      }
      continue;
    }
    now = withChild(now, present(solution.document.root, 'solution.document.root'), emptyTag('Folder', { Name: one }));
  }
  return now;
}
