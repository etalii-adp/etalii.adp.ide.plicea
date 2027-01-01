/* What a file of central package versions offers the agent a person set (src/core/platform/service/agent.ts): its
   packages in words, each with its version, and the functions that change it as the designer does, through the same
   changes of library-dotnet: a package added, given another version or taken away, and central package management
   turned on or off; and the packages with a newer version or a known vulnerability, as nuget.org said them when the
   designer last looked them up (kept.ts). Every parameter is of its own type, and each change answers what it did and
   what is wrong afterwards. Which projects use a package is the projects' own: the functions of the .NET project. */
import type {
  AgentDone,
  AgentForm,
  AgentFunction,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import {
  addCentralPackage,
  PACKAGES_PROPS,
  readPackagesProps,
  removeCentralPackage,
  setCentralVersion,
  setManaged,
  setPinned,
} from '../../../../../libraries/library-dotnet/0.0.1/public';
import { compareVersions, exactOf, isPrerelease, severityOf } from '../../format/nuget';
import { KNOWN, knownIn } from '../calls/kept';
import { meta } from './meta';

type Doc = string;

const PACKAGE: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 100,
  description: 'The id of a NuGet package, as Serilog or Microsoft.Extensions.Logging.',
};
const VERSION: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 60,
  description: 'A version of the package, as 8.0.1, or a range NuGet reads, as [8.0,9.0).',
};

/** The file in words, as the agent reads it. */
export function describe(doc: Doc): string {
  const props = readPackagesProps(doc);
  if (props.document.root?.local !== 'Project') {
    return `The file cannot be read as ${PACKAGES_PROPS}: ${props.findings[0]?.message ?? ''} Change it as text first.`;
  }
  const lines = [
    `Central package management is ${props.managed === true ? 'on' : 'not turned on in this file'}${props.pinned ? ', and its versions hold for the packages the packages need too (transitive pinning)' : ''}.`,
    `Packages: ${
      props.packages
        .map(
          one =>
            `${one.name} ${one.version || '(no version)'}${one.property ? ` (the property ${one.property})` : ''}${one.global ? ' in every project' : ''}${one.condition ? ` where ${one.condition}` : ''}`,
        )
        .join('; ') || 'none'
    }.`,
  ];
  if (props.findings.length) {
    lines.push(`Problems: ${props.findings.map(one => one.message).join(' ')}`);
  }
  return lines.join('\n');
}

/* a change of the text, said with what is wrong afterwards */
function changed(label: string, text: string, said: string): AgentDone<Doc> {
  const errors = readPackagesProps(text).findings.filter(one => one.severity === 'error');
  return {
    said: errors.length ? `${said} Problems now: ${errors.map(one => one.message).join(' ')}` : said,
    document: text,
    label,
  };
}
const flagArg = (args: Readonly<Record<string, unknown>>, name: string): boolean | undefined => {
  const given = args[name];
  if (given === undefined || typeof given === 'boolean') {
    return given;
  }
  throw new Error(`${name} is true or false.`);
};
const changesArg = (args: Readonly<Record<string, unknown>>): Array<{ name: string; version: string }> => {
  const given = args.packages;
  if (!Array.isArray(given) || !given.length) {
    throw new Error('packages is a list of one package with its version at least.');
  }
  return given.map((one: unknown) => {
    if (!one || typeof one !== 'object') {
      throw new Error('Each of packages names a package and a version.');
    }
    const entry = one as Readonly<Record<string, unknown>>;
    return { name: textArg(entry, 'package'), version: textArg(entry, 'version') };
  });
};

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  {
    ...fn<Doc>(
      'list_updates',
      'Lists the packages of the file with a newer version, and those whose version has a known vulnerability, as nuget.org said when the designer last looked them up.',
      { prerelease: { type: 'boolean', description: 'Whether newer prereleases are listed too; not where left out.' } },
      [],
      (doc, args, context) => {
        const early = flagArg(args, 'prerelease') ?? false;
        const known = knownIn(context?.kept?.[KNOWN]);
        const lines: string[] = [];
        const never: string[] = [];
        for (const one of readPackagesProps(doc).packages) {
          const said = known[one.name.toLowerCase()];
          const now = exactOf(one.version);
          if (!said) {
            never.push(one.name);
            continue;
          }
          const newest = ((early || isPrerelease(one.version)) && said.prerelease) || said.release;
          const newer = now !== undefined && newest && compareVersions(newest, now) > 0 ? newest : undefined;
          const bad = now === undefined ? undefined : said.vulnerable[now];
          if (newer || bad !== undefined) {
            lines.push(
              `${one.name} ${one.version}${newer ? `: ${newer} is newer` : ''}${bad === undefined ? '' : `${newer ? ', and it' : ': it'} has a known vulnerability of ${severityOf(bad)} severity`} (looked up ${said.at.slice(0, 10)}).`,
            );
          }
        }
        if (never.length) {
          lines.push(
            `Not looked up yet: ${never.join(', ')}. dotnet_packages_packages looks them up, on the person's own computer.`,
          );
        }
        return {
          said: lines.join('\n') || 'Every package is at its newest version, and none has a known vulnerability.',
        };
      },
    ),
    keeps: () => [KNOWN],
  },
  fn(
    'add_package',
    'Adds a package with the version every project that references it gets; where global, every project gets the package itself, as an analyzer.',
    {
      package: PACKAGE,
      version: VERSION,
      global: { type: 'boolean', description: 'Whether every project gets the package; not where left out.' },
    },
    ['package', 'version'],
    (doc, args) => {
      const name = textArg(args, 'package');
      const version = textArg(args, 'version');
      const global = flagArg(args, 'global') ?? false;
      return changed(
        'Add package',
        addCentralPackage(doc, name, version, global),
        global ? `Every project gets ${name} ${version}.` : `A project that references ${name} gets ${version}.`,
      );
    },
  ),
  fn(
    'set_package_versions',
    'Gives packages of the file another version, all in one step. A package whose version is a property of the file changes with the others of that property.',
    {
      packages: {
        type: 'array',
        minItems: 1,
        maxItems: 200,
        items: { type: 'object', properties: { package: PACKAGE, version: VERSION }, required: ['package', 'version'] },
        description: 'The packages, each with the version it gets.',
      },
    },
    ['packages'],
    (doc, args) => {
      const all = changesArg(args);
      return changed(
        all.length === 1 ? `Set the version of ${all[0]?.name ?? ''}` : 'Set package versions',
        all.reduce((text, one) => setCentralVersion(text, one.name, one.version), doc),
        `${all.map(one => `${one.name} is at ${one.version}`).join(', ')}.`,
      );
    },
  ),
  fn(
    'remove_package',
    'Takes a package and its version out of the file; the projects that reference it keep doing so.',
    { package: PACKAGE },
    ['package'],
    (doc, args) => {
      const name = textArg(args, 'package');
      return changed(
        'Remove package',
        removeCentralPackage(doc, name),
        `The file no longer says a version of ${name}.`,
      );
    },
  ),
  fn(
    'set_central_management',
    'Turns central package management on or off, and says whether its versions hold for the packages the packages need too.',
    {
      managed: { type: 'boolean', description: 'Whether this file manages the versions of the projects below it.' },
      transitive_pinning: {
        type: 'boolean',
        description: 'Whether its versions hold for the packages the packages need too; as it was where left out.',
      },
    },
    ['managed'],
    (doc, args) => {
      const managed = flagArg(args, 'managed') ?? true;
      const pinned = flagArg(args, 'transitive_pinning');
      const text = setManaged(doc, managed);
      return changed(
        managed ? 'Turn central package management on' : 'Turn central package management off',
        pinned === undefined ? text : setPinned(text, pinned),
        `Central package management is ${managed ? 'on' : 'off'}${pinned === undefined ? '' : `, and transitive pinning ${pinned ? 'on' : 'off'}`}.`,
      );
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'dotnet_packages',
  about:
    'A Directory.Packages.props is the file of NuGet central package management: it says the version of every package once, for all .NET projects at or below its folder, which reference the packages without a version. Read it first; dotnet_packages_packages looks packages up on nuget.org, and list_updates says which packages have a newer version or a known vulnerability; change it with add_package, set_package_versions, remove_package and set_central_management. That a project uses a package is said in the project itself: add_package of the .NET project, with no version. The file stays as Visual Studio and Rider wrote it but for what is changed.',
  read: source => source,
  write: doc => doc,
  unread: doc => readPackagesProps(doc).document.fault?.message,
  describe,
  functions: withMeta(functions, meta),
};
