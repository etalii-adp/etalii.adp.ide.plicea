/* What a .NET project offers the agent a person set (src/core/platform/service/agent.ts): the project in words (its
   Sdk, what it is built as, its properties, packages and project references, and what is wrong), and the functions that
   change it as the designer's pages do, through the same changes of library-dotnet: a property set or taken away, a
   NuGet package added, given another version or taken away, and a project reference added or taken away. Every
   parameter is of its own type, and each change answers what it did and what is wrong afterwards. Nothing here reads a
   disk; building, testing and running are a person's, from the title bar and the designer. */
import type {
  AgentDone,
  AgentForm,
  AgentFunction,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import {
  addPackage,
  addProjectReference,
  frameworksOf,
  isTestProject,
  outputTypeOf,
  readCsproj,
  removePackage,
  removeProjectReference,
  setPackageVersion,
  setProperty,
} from '../../../../../libraries/library-dotnet/0.0.1/public';
import { meta } from './meta';

type Doc = string;

const PACKAGE: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 200,
  description: 'The id of a NuGet package, as Serilog or Microsoft.Extensions.Logging.',
};
const VERSION: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 60,
  description: 'A version of the package, as 8.0.1, or a range NuGet reads, as [8.0,9.0).',
};
const PROJECT: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 400,
  description:
    "The project file of the other project, by its path from this project file's folder, as ../Atlas.Grid/Atlas.Grid.csproj.",
};

/** The project in words, as the agent reads it. */
export function describe(doc: Doc): string {
  const project = readCsproj(doc);
  if (project.document.root?.local !== 'Project') {
    return `The file cannot be read as a project file: ${project.findings[0]?.message ?? ''} Change it as text first.`;
  }
  const lines = [
    `A .NET project of the Sdk ${project.sdk ?? '(none named)'}, built as ${outputTypeOf(project)} for ${frameworksOf(project).join(', ') || 'no target framework'}${isTestProject(project) ? ', a project of tests' : ''}.`,
    `Properties: ${[...project.properties.values()].map(one => `${one.name}=${one.value}`).join('; ') || 'none'}.`,
  ];
  if (project.conditional.length) {
    lines.push(
      `Under conditions (not changed by these functions): ${project.conditional.map(one => `${one.name}=${one.value} when ${one.condition}`).join('; ')}.`,
    );
  }
  lines.push(
    `Packages: ${project.packages.map(one => `${one.name} ${one.version ?? '(version set elsewhere)'}`).join('; ') || 'none'}.`,
    `Project references: ${project.projects.map(one => one.path).join('; ') || 'none'}.`,
  );
  if (project.findings.length) {
    lines.push(`Problems: ${project.findings.map(one => one.message).join(' ')}`);
  }
  return lines.join('\n');
}

/* a change of the text, said with what is wrong afterwards */
function changed(label: string, text: string, said: string): AgentDone<Doc> {
  const errors = readCsproj(text).findings.filter(one => one.severity === 'error');
  return {
    said: errors.length ? `${said} Problems now: ${errors.map(one => one.message).join(' ')}` : said,
    document: text,
    label,
  };
}

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'set_property',
    'Sets a property of the project, as TargetFramework, OutputType (Library, Exe or WinExe), AssemblyName, RootNamespace, Nullable, ImplicitUsings, LangVersion, TreatWarningsAsErrors, Version, Authors or Description; an empty value takes it away, so that what MSBuild takes by itself holds.',
    {
      name: {
        type: 'string',
        minLength: 1,
        maxLength: 100,
        description: 'The name of the MSBuild property, as TargetFramework.',
      },
      value: { type: 'string', maxLength: 2000, description: 'Its value; empty to take the property away.' },
    },
    ['name', 'value'],
    (doc, args) => {
      const name = textArg(args, 'name');
      if (typeof args.value !== 'string') {
        throw new Error('value is a text.');
      }
      const value = args.value.trim();
      return changed(
        'Set property',
        setProperty(doc, name, value),
        value ? `${name} is ${value}.` : `${name} is taken away.`,
      );
    },
  ),
  fn(
    'add_package',
    'References a NuGet package from the project, at a version, or without one where a Directory.Packages.props says it.',
    {
      package: PACKAGE,
      version: {
        ...VERSION,
        description: `${VERSION.description} Left out where a Directory.Packages.props above the project manages the versions: that file then says it (add_package of the .NET package management).`,
      },
    },
    ['package'],
    (doc, args) => {
      const name = textArg(args, 'package');
      const version = textArg(args, 'version', true);
      return changed(
        'Add package',
        addPackage(doc, name, version),
        version
          ? `The project references ${name} ${version}.`
          : `The project references ${name}, at the version Directory.Packages.props says.`,
      );
    },
  ),
  fn(
    'set_package_version',
    'Gives a package the project references another version.',
    { package: PACKAGE, version: VERSION },
    ['package', 'version'],
    (doc, args) => {
      const name = textArg(args, 'package');
      const version = textArg(args, 'version');
      return changed('Set package version', setPackageVersion(doc, name, version), `${name} is at ${version}.`);
    },
  ),
  fn(
    'remove_package',
    'Takes a package the project references away.',
    { package: PACKAGE },
    ['package'],
    (doc, args) => {
      const name = textArg(args, 'package');
      return changed('Remove package', removePackage(doc, name), `The project no longer references ${name}.`);
    },
  ),
  fn(
    'add_project_reference',
    'References another project of the solution from this one, so that it can use its code.',
    { project: PROJECT },
    ['project'],
    (doc, args) => {
      const path = textArg(args, 'project');
      return changed('Add project reference', addProjectReference(doc, path), `The project references ${path}.`);
    },
  ),
  fn(
    'remove_project_reference',
    'Takes a reference to another project away.',
    { project: PROJECT },
    ['project'],
    (doc, args) => {
      const path = textArg(args, 'project');
      return changed(
        'Remove project reference',
        removeProjectReference(doc, path),
        `The project no longer references ${path}.`,
      );
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'dotnet_project',
  about:
    'A .NET project is an MSBuild project file in the SDK style (.csproj): its properties (TargetFramework, OutputType, Nullable, ...), the NuGet packages it references and the other projects it references. Read it first; change it with set_property, add_package, set_package_version, remove_package, add_project_reference and remove_project_reference. Properties under a Condition are shown and never changed here. The file stays as Visual Studio and Rider wrote it but for what is changed.',
  read: source => source,
  write: doc => doc,
  unread: doc => readCsproj(doc).document.fault?.message,
  describe,
  functions: withMeta(functions, meta),
};
