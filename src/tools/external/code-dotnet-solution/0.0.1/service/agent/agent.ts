/* What a .NET solution offers the agent a person set (src/core/platform/service/agent.ts): the solution in words (its
   projects by their paths and solution folders, its folders, its build types and platforms, and what is wrong), and the
   functions that change it as the designer's pages do, through the same changes of library-dotnet: a project added,
   taken away, moved to another folder or given a display name, a solution folder added, renamed or taken away, and the
   build types and platforms set. Every parameter is of its own type, and each change answers what it did and what is
   wrong afterwards. Nothing here reads a disk; building, testing and running are a person's, from the title bar and the
   designer. */
import type {
  AgentDone,
  AgentForm,
  AgentFunction,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import {
  addFolder,
  addProject,
  buildTypesOf,
  folderNameOf,
  moveProject,
  platformsOf,
  readSlnx,
  removeFolder,
  removeProject,
  renameFolder,
  setConfigurations,
  setProjectAttribute,
} from '../../../../../libraries/library-dotnet/0.0.1/public';
import { meta } from './meta';

type Doc = string;

const PROJECT: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 400,
  description: "A project file, by its path from the solution file's folder, as src/Atlas.Grid/Atlas.Grid.csproj.",
};
const FOLDER: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 200,
  description: 'A solution folder, as a path from the top between slashes, as /src/ or /tests/unit/.',
};
const NAMES = (what: string): AgentParameter => ({
  type: 'array',
  minItems: 1,
  maxItems: 20,
  items: { type: 'string', minLength: 1, maxLength: 60 },
  description: what,
});

/** The solution in words, as the agent reads it. */
export function describe(doc: Doc): string {
  const solution = readSlnx(doc);
  if (solution.document.root?.local !== 'Solution') {
    return `The file cannot be read as a solution file: ${solution.findings[0]?.message ?? ''} Change it as text first.`;
  }
  const lines = [
    `A .NET solution of ${solution.projects.length} project${solution.projects.length === 1 ? '' : 's'}.`,
    `Projects: ${solution.projects.map(one => `${one.path}${one.folder ? ` in ${one.folder}` : ''}${one.displayName ? ` shown as ${one.displayName}` : ''}`).join('; ') || 'none'}.`,
    `Solution folders: ${solution.folders.map(one => one.name).join('; ') || 'none'}.`,
    `Build types: ${buildTypesOf(solution).join(', ')}${solution.buildTypes.length ? '' : ' (the usual ones, not written)'}. Platforms: ${platformsOf(solution).join(', ')}${solution.platforms.length ? '' : ' (the usual one, not written)'}.`,
  ];
  if (solution.findings.length) {
    lines.push(`Problems: ${solution.findings.map(one => one.message).join(' ')}`);
  }
  return lines.join('\n');
}

/* a change of the text, said with what is wrong afterwards */
function changed(label: string, text: string, said: string): AgentDone<Doc> {
  const errors = readSlnx(text).findings.filter(one => one.severity === 'error');
  return {
    said: errors.length ? `${said} Problems now: ${errors.map(one => one.message).join(' ')}` : said,
    document: text,
    label,
  };
}
const namesArg = (args: Readonly<Record<string, unknown>>, name: string): string[] => {
  const given = args[name];
  if (!Array.isArray(given) || !given.every(one => typeof one === 'string' && one.trim())) {
    throw new Error(`${name} is a list of names.`);
  }
  return given.map(one => (one as string).trim());
};
const optionalFolder = (args: Readonly<Record<string, unknown>>): string => {
  if (args.folder === undefined || args.folder === '') {
    return '';
  }
  return folderNameOf(textArg(args, 'folder'));
};

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_project',
    'Adds a project to the solution, in a solution folder where one is named (made where it is not there yet).',
    { project: PROJECT, folder: { ...FOLDER, description: `${FOLDER.description} The top where none is given.` } },
    ['project'],
    (doc, args) => {
      const path = textArg(args, 'project');
      const folder = optionalFolder(args);
      return changed(
        'Add project',
        addProject(doc, path, folder),
        `The solution holds ${path}${folder ? ` in ${folder}` : ''}.`,
      );
    },
  ),
  fn(
    'remove_project',
    'Takes a project out of the solution; its files stay.',
    { project: PROJECT },
    ['project'],
    (doc, args) => {
      const path = textArg(args, 'project');
      return changed('Remove project', removeProject(doc, path), `The solution no longer holds ${path}.`);
    },
  ),
  fn(
    'move_project',
    'Moves a project of the solution to another solution folder, or to the top with an empty folder.',
    { project: PROJECT, folder: { ...FOLDER, minLength: 0, description: `${FOLDER.description} Empty for the top.` } },
    ['project', 'folder'],
    (doc, args) => {
      const path = textArg(args, 'project');
      const folder = optionalFolder(args);
      return changed(
        'Move project',
        moveProject(doc, path, folder),
        `${path} is ${folder ? `in ${folder}` : 'at the top'}.`,
      );
    },
  ),
  fn(
    'set_display_name',
    'Gives a project of the solution the name the Solution Explorer shows it by; empty takes it away, so that the name of its file shows.',
    {
      project: PROJECT,
      name: { type: 'string', maxLength: 200, description: 'The name to show; empty for the file name.' },
    },
    ['project', 'name'],
    (doc, args) => {
      const path = textArg(args, 'project');
      if (typeof args.name !== 'string') {
        throw new Error('name is a text.');
      }
      const name = args.name.trim();
      return changed(
        'Set display name',
        setProjectAttribute(doc, path, 'DisplayName', name),
        name ? `${path} shows as ${name}.` : `${path} shows by its file name.`,
      );
    },
  ),
  fn(
    'add_folder',
    'Adds a solution folder, with the folders it is in.',
    { folder: FOLDER },
    ['folder'],
    (doc, args) => {
      const folder = folderNameOf(textArg(args, 'folder'));
      return changed('Add solution folder', addFolder(doc, folder), `The solution has the folder ${folder}.`);
    },
  ),
  fn(
    'rename_folder',
    'Renames a solution folder, with the folders under it.',
    { folder: FOLDER, to: { ...FOLDER, description: 'Its new name, as a path from the top between slashes.' } },
    ['folder', 'to'],
    (doc, args) => {
      const folder = folderNameOf(textArg(args, 'folder'));
      const to = folderNameOf(textArg(args, 'to'));
      return changed('Rename solution folder', renameFolder(doc, folder, to), `${folder} is ${to}.`);
    },
  ),
  fn(
    'remove_folder',
    'Takes a solution folder away; the projects in it move to the top.',
    { folder: FOLDER },
    ['folder'],
    (doc, args) => {
      const folder = folderNameOf(textArg(args, 'folder'));
      return changed('Remove solution folder', removeFolder(doc, folder), `The folder ${folder} is gone.`);
    },
  ),
  fn(
    'set_configurations',
    'Sets the build types (as Debug and Release) and platforms (as Any CPU and x64) the solution is built in.',
    {
      build_types: NAMES('The build types, as Debug and Release.'),
      platforms: NAMES('The platforms, as Any CPU, x64 or ARM64.'),
    },
    ['build_types', 'platforms'],
    (doc, args) => {
      const buildTypes = namesArg(args, 'build_types');
      const platforms = namesArg(args, 'platforms');
      return changed(
        'Set configurations',
        setConfigurations(doc, buildTypes, platforms),
        `The solution builds as ${buildTypes.join(', ')} on ${platforms.join(', ')}.`,
      );
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'dotnet_solution',
  about:
    'A .NET solution is a solution file in XML (.slnx): the projects it holds by the paths of their project files, its solution folders (/src/, /tests/) and the build types and platforms it is built in. Read it first; change it with add_project, remove_project, move_project, set_display_name, add_folder, rename_folder, remove_folder and set_configurations. A project itself (its properties, packages and references) is changed by the functions of the .NET project. The file stays as Visual Studio and Rider wrote it but for what is changed.',
  read: source => source,
  write: doc => doc,
  unread: doc => readSlnx(doc).document.fault?.message,
  describe,
  functions: withMeta(functions, meta),
};
