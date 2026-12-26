/* Designer: a .NET project's properties, as Visual Studio's project property pages and Rider's project properties show
   them (Peter, 2026-12-20). Its pages are tabs:

   - Application: the assembly's name, its root namespace, what it is built as (a library, a console or a Windows
     application) and the frameworks it targets, and whether it uses Windows Forms or WPF;
   - Build: nullable reference types, implicit usings, the language version, the constants it defines and how warnings
     are taken;
   - Package: what NuGet says of it when it is packed (its id, version, authors, description, licence and repository);
   - References: its NuGet packages, each with its version, and the other projects it references, chosen from the
     projects of the hierarchy;
   - Output: what the last build, run of tests or program wrote.

   Above them stands the bar of actions: the build type, Build, Run and Debug where the project starts a program, Run
   Tests where it is a project of tests, and Stop while its program runs (library-dotnet's RunBar). Every change is made
   in the text of the file by a splice of library-dotnet, one step of Undo, so the file stays what Visual Studio, Rider
   and the dotnet CLI read; what is wrong with it is listed in the Problems by the tool's checks. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { h, type VNode } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { toolBy, type Item, type Shown, type Tool } from '../../../../../core/client/common/tool/kit';
import {
  addPackage,
  addProjectReference,
  frameworksOf,
  isRunnable,
  outputTypeOf,
  propertyOf,
  readCsproj,
  removePackage,
  removeProjectReference,
  setPackageVersion,
  setProperty,
  type MsProject,
} from '../../../../libraries/library-dotnet/0.0.1/public';
import {
  debugProject,
  defaultBuildType,
  useDotnet,
  type DotnetRuns,
} from '../../../../libraries/library-dotnet/0.0.1/client/public';
import { kind } from '../tool';
import type { CsprojBox } from '../document';
import { newEmptyFile } from '../disk/starter';

/** The type the service of the tool is called by, for what it tells of running programs. */
export const TYPE = `adp/${kind.called}`;

/** The pages of the designer, in the order of their tabs. */
export const PAGES = ['Application', 'Build', 'Package', 'References', 'Output'] as const;
export type Page = (typeof PAGES)[number];

/** The frameworks offered as targets; one the file names that is not among them is offered as well. */
export const FRAMEWORKS = [
  'net10.0',
  'net10.0-windows',
  'net9.0',
  'net9.0-windows',
  'net8.0',
  'net8.0-windows',
  'netstandard2.1',
  'netstandard2.0',
  'net481',
  'net48',
] as const;
/** What a project is built as, in words. */
export const OUTPUT_TYPES: ReadonlyArray<readonly [string, string]> = [
  ['Library', 'Class library'],
  ['Exe', 'Console application'],
  ['WinExe', 'Windows application'],
];
export const NULLABLES: ReadonlyArray<readonly [string, string]> = [
  ['', 'Not set (disabled)'],
  ['enable', 'Enabled'],
  ['warnings', 'Warnings only'],
  ['annotations', 'Annotations only'],
  ['disable', 'Disabled'],
];
export const IMPLICIT_USINGS: ReadonlyArray<readonly [string, string]> = [
  ['', 'Not set (disabled)'],
  ['enable', 'Enabled'],
  ['disable', 'Disabled'],
];
/** The fields of the Package page: the property, and what it is called. */
export const PACKAGE_FIELDS: ReadonlyArray<readonly [string, string]> = [
  ['PackageId', 'Package id'],
  ['Version', 'Version'],
  ['Authors', 'Authors'],
  ['Company', 'Company'],
  ['Product', 'Product'],
  ['Description', 'Description'],
  ['PackageTags', 'Tags'],
  ['PackageLicenseExpression', 'Licence (SPDX)'],
  ['PackageProjectUrl', 'Project address'],
  ['RepositoryUrl', 'Repository address'],
];
/** The build types a project is built in, where it names none of its own (Configurations). */
const BUILD_TYPES = ['Debug', 'Release'];

/** A project that can be referenced: the item, and its address from this project's file. */
export interface Referable {
  readonly item: Item;
  readonly address: string;
}

/** Everything the template draws a project with. */
export interface NetProjectShown extends Shown<CsprojBox> {
  /* nothing beyond what every tool is shown with */
  readonly _?: never;
}

/** What the template draws, worked out of the project file and the runs of the item. */
export interface NetProjectView {
  readonly project: MsProject | null;
  /* why the file cannot be shown as a project, where it cannot */
  readonly unreadable: string | null;
  readonly page: Page;
  choosePage: (page: Page) => void;
  readonly locked: boolean;
  /* a property as the project holds it now, and setting it (an empty value takes it away) */
  value: (name: string) => string;
  tick: (name: string) => boolean;
  set: (name: string, value: string) => void;
  readonly outputType: string;
  readonly frameworks: readonly string[];
  /* whether it targets several frameworks (TargetFrameworks), which is then typed as a list */
  readonly several: boolean;
  readonly frameworkChoices: readonly string[];
  setFrameworks: (value: string) => void;
  /* packages and project references */
  addPackage: (name: string, version: string) => void;
  setVersion: (name: string, version: string) => void;
  removePackage: (name: string) => void;
  readonly referable: readonly Referable[];
  addReference: (address: string) => void;
  removeReference: (path: string) => void;
  /* the item a reference leads to, to open it */
  openReference: (path: string) => void;
  /* building and running */
  readonly runs: DotnetRuns;
  readonly configurations: readonly string[];
  readonly configuration: string;
  chooseConfiguration: (configuration: string) => void;
  readonly runnable: boolean;
  run: () => void;
  debug: () => void;
}

/* the name under which this browser keeps the page and build type a person chose of a project */
const lookOf = (item: Item): string => `netproj:${item.id}`;
interface Look {
  readonly page?: Page;
  readonly configuration?: string;
}

/** Works out what the template draws of a project. */
export function useNetProject(shown: NetProjectShown): NetProjectView {
  const { host, item, doc, change, locked } = shown;
  const text = doc?.text ?? '';
  const project = useMemo(() => (doc ? readCsproj(text) : null), [doc, text]);
  const runs = useDotnet(host, item, TYPE);
  const look = (host.shell.looked(lookOf(item)) as Look | undefined) ?? {};
  const kept = (more: Look) => {
    host.shell.look(lookOf(item), { ...look, ...more });
    host.shell.redraw();
  };
  const page = look.page && PAGES.includes(look.page) ? look.page : 'Application';
  const edit = (by: (text: string) => string): void => {
    if (locked) {
      return;
    }
    void change(box => {
      box.text = by(box.text);
    }).catch((error: unknown) => {
      host.problems.failed(item, error instanceof Error ? error.message : String(error));
    });
  };
  const unreadable =
    project && (!project.document.root || project.document.root.local !== 'Project')
      ? (project.findings[0]?.message ?? 'The file is not a project file.')
      : null;
  const value = (name: string): string => (project ? (propertyOf(project, name) ?? '') : '');
  const frameworks = project ? frameworksOf(project) : [];
  const several = !!project && project.properties.has('TargetFrameworks');
  const configurations = project
    ? (propertyOf(project, 'Configurations')
        ?.split(';')
        .map(one => one.trim())
        .filter(Boolean) ?? BUILD_TYPES)
    : BUILD_TYPES;
  const configuration =
    look.configuration && configurations.includes(look.configuration)
      ? look.configuration
      : defaultBuildType(host, configurations);
  const referenced = new Set(project?.projects.map(one => one.path.replaceAll('\\', '/').toLowerCase()) ?? []);
  const referable = host.hierarchy
    .ofKind(kind.name)
    .filter(one => one.id !== item.id)
    .map(one => ({ item: one, address: host.hierarchy.addressOf(item, one) }))
    .filter(one => !referenced.has(one.address.toLowerCase()))
    .sort((a, b) => a.item.name.localeCompare(b.item.name));
  return {
    project,
    unreadable,
    page,
    choosePage: page => {
      kept({ page });
    },
    locked,
    value,
    tick: name => value(name).toLowerCase() === 'true',
    set: (name, to) => {
      if (value(name) !== to) {
        edit(was => setProperty(was, name, to));
      }
    },
    outputType: project ? outputTypeOf(project) : 'Library',
    frameworks,
    several,
    frameworkChoices: [...new Set([...frameworks, ...FRAMEWORKS])],
    setFrameworks: to => {
      const list = to
        .split(/[;,\s]+/)
        .map(one => one.trim())
        .filter(Boolean);
      edit(was => {
        /* one framework is TargetFramework, several TargetFrameworks, as the SDK reads them */
        let now = setProperty(was, list.length > 1 ? 'TargetFramework' : 'TargetFrameworks', '');
        now = setProperty(now, list.length > 1 ? 'TargetFrameworks' : 'TargetFramework', list.join(';'));
        return now;
      });
    },
    addPackage: (name, version) => {
      if (name.trim()) {
        edit(was => addPackage(was, name.trim(), version.trim()));
      }
    },
    setVersion: (name, version) => {
      edit(was => setPackageVersion(was, name, version.trim()));
    },
    removePackage: name => {
      edit(was => removePackage(was, name));
    },
    referable,
    addReference: address => {
      if (address) {
        edit(was => addProjectReference(was, address));
      }
    },
    removeReference: path => {
      edit(was => removeProjectReference(was, path));
    },
    openReference: path => {
      const found = host.hierarchy.byPath(item, path.replaceAll('\\', '/'));
      if (found) {
        host.shell.openDoc(found);
      }
    },
    runs,
    configurations,
    configuration,
    chooseConfiguration: configuration => {
      kept({ configuration });
    },
    runnable: !!project && isRunnable(project),
    run: () => void runs.run(configuration),
    debug: () => void debugProject(host, item, TYPE),
  };
}

/** What is typed in the References page before it is added: a package's id and version, and the project chosen. */
export function useAdding(): {
  name: string;
  setName: Dispatch<StateUpdater<string>>;
  version: string;
  setVersion: Dispatch<StateUpdater<string>>;
  chosen: string;
  choose: Dispatch<StateUpdater<string>>;
} {
  const [name, setName] = useState('');
  const [version, setVersion] = useState('');
  const [chosen, choose] = useState('');
  return { name, setName, version, setVersion, chosen, choose };
}

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ NetProject }: { NetProject: (props: NetProjectShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<CsprojBox>({
      text: true,
      View: given => h(NetProject, given) as VNode,
      empty: () => ({ text: newEmptyFile() }),
      sheet: () => null,
      onto: 'the project',
    }),
  );
