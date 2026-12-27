/* Edits of a solution file: its folders and its build configurations. */
import {
  DEFAULT_BUILD_TYPES,
  DEFAULT_PLATFORMS,
  addProject,
  folderNameOf,
  moveProject,
  readable,
  refuse,
} from './slnx';
import { emptyTag, stepped, withChild, withoutElement } from './edit';
import { type XmlElement, applied, elementsOf, indentStepOf, lineEndOf } from '../../library-xml/0.0.1/public';
import { present } from '../../../../core/platform/present';

/** A solution file without a solution folder and the folders in it; the projects in them move to the top, so that no
    project leaves the solution with its folder. */
export function removeFolder(text: string, folder: string): string {
  const name = folderNameOf(folder);
  let solution = readable(text);
  const inside = solution.folders.filter(one => one.name.startsWith(name));
  if (!name || !inside.length) {
    refuse(`The solution has no folder ${name || folder}.`);
  }
  const moved = solution.projects.filter(one => one.folder.startsWith(name));
  let now = text;
  for (const project of moved) {
    now = moveProject(now, project.path, '');
  }
  solution = readable(now);
  for (const one of solution.folders.filter(one => one.name.startsWith(name)).reverse()) {
    now = withoutElement(now, one.element);
  }
  return now;
}

/** A solution file with a solution folder renamed, and the folders in it with it. */
export function renameFolder(text: string, folder: string, to: string): string {
  const from = folderNameOf(folder);
  const named = folderNameOf(to) || refuse('A solution folder has a name.');
  const solution = readable(text);
  if (!solution.folders.some(one => one.name === from)) {
    refuse(`The solution has no folder ${from || folder}.`);
  }
  if (solution.folders.some(one => one.name === named)) {
    refuse(`The solution has a folder ${named} already.`);
  }
  return applied(
    text,
    solution.folders
      .filter(one => one.name.startsWith(from))
      .map(one => {
        const attribute = present(
          one.element.attributes.find(at => at.name === 'Name'),
          "one.element.attributes.find(at => at.name === 'Name')",
        );
        return { ...attribute.valueSpan, text: named + one.name.slice(from.length) };
      }),
  );
}

/** A solution file with the build types and platforms it names: its Configurations written anew, before what else
    it holds; where both are the usual ones and it named none, it names none still. */
export function setConfigurations(text: string, buildTypes: readonly string[], platforms: readonly string[]): string {
  const solution = readable(text);
  const clean = (list: readonly string[]) => [...new Set(list.map(one => one.trim()).filter(Boolean))];
  const types = clean(buildTypes);
  const forms = clean(platforms);
  if (!types.length) {
    refuse('A solution is built in one build type at least, as Debug.');
  }
  if (!forms.length) {
    refuse('A solution is built for one platform at least, as Any CPU.');
  }
  const usual =
    types.join('\n') === DEFAULT_BUILD_TYPES.join('\n') && forms.join('\n') === DEFAULT_PLATFORMS.join('\n');
  if (usual && !solution.configurations) {
    return text;
  }
  const markup = [
    '<Configurations>',
    ...types.map(one => `  ${emptyTag('BuildType', { Name: one })}`),
    ...forms.map(one => `  ${emptyTag('Platform', { Name: one })}`),
    '</Configurations>',
  ].join('\n');
  const now = solution.configurations ? withoutElement(text, solution.configurations) : text;
  return beforeFirst(now, present(readable(now).document.root, 'readable(now).document.root'), markup);
}
/* the text with markup added as the first child of an element, indented as its first child is; at its end where it has
   none */
function beforeFirst(text: string, parent: XmlElement, markup: string): string {
  const first = elementsOf(parent)[0];
  if (!first) {
    return withChild(text, parent, markup);
  }
  const lineStart = text.lastIndexOf('\n', first.span.start - 1) + 1;
  const indent = present(/^[ \t]*/.exec(text.slice(lineStart)), '/^[ \\t]*/.exec(text.slice(lineStart))')[0];
  const end = lineEndOf(text);
  const lines = stepped(markup, indentStepOf(text)).map(line => indent + line);
  return applied(text, [{ start: lineStart, end: lineStart, text: lines.join(end) + end }]);
}

/** A new solution file: the projects given, at its top, and nothing else, as `dotnet new sln --format slnx` writes
    one. */
export function newSlnx(projects: ReadonlyArray<{ path: string; folder?: string }> = []): string {
  let text = '<Solution>\n</Solution>\n';
  for (const project of projects) {
    text = addProject(text, project.path, project.folder);
  }
  return text;
}
