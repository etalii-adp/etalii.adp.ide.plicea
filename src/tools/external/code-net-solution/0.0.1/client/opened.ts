/* Designer: a .NET solution's projects, solution folders and configurations, as Visual Studio's Solution Explorer and
   solution properties and Rider's solution configurations show them (Peter, 2026-12-20). Its pages are tabs:

   - Projects: the projects it holds, each with its solution folder and the name it shows by, and the startup project
     Run and Debug start; a project of the hierarchy is added from a list, and opened from its row;
   - Folders: its solution folders, added, renamed and taken away;
   - Configurations: the build types (Debug, Release) and platforms (Any CPU, x64) it is built in;
   - Output: what the last build, run of tests or program wrote.

   Above them stands the bar of actions: the build type, Build, Run and Debug of the startup project, and Stop
   (library-dotnet's RunBar). Every change is made in the text of the file by a splice of library-dotnet, one step of
   Undo, so the file stays what Visual Studio, Rider and the dotnet CLI read; what is wrong with it is listed in the
   Problems by the tool's checks. Which project starts is this browser's, as Visual Studio keeps it beside the solution
   rather than in it. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { h, type VNode } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { toolBy, type Item, type Shown, type Tool } from '../../../../../core/client/common/tool/kit';
import {
  addFolder,
  addProject,
  buildTypesOf,
  folderNameOf,
  isRunnable,
  moveProject,
  platformsOf,
  projectNameOf,
  readCsproj,
  readSlnx,
  removeFolder,
  removeProject,
  renameFolder,
  setConfigurations,
  setProjectAttribute,
  type Slnx,
  type SlnxProject,
} from '../../../../libraries/library-dotnet/0.0.1/public';
import {
  debugProject,
  defaultBuildType,
  useDotnet,
  type DotnetRuns,
} from '../../../../libraries/library-dotnet/0.0.1/client/public';
import { kind } from '../tool';
import type { SlnxBox } from '../document';
import { newEmptyFile } from '../disk/starter';

/** The type the service of the tool is called by, for what it tells of running programs. */
export const TYPE = `adp/${kind.called}`;
/** The kind of the projects a solution holds. */
const PROJECT_KIND = 'netproj';

/** The pages of the designer, in the order of their tabs. */
export const PAGES = ['Projects', 'Folders', 'Configurations', 'Output'] as const;
export type Page = (typeof PAGES)[number];

/** A project of the solution as its row shows it. */
export interface ProjectRow {
  readonly project: SlnxProject;
  readonly name: string;
  /* the item of its project file, where the hierarchy holds it */
  readonly item: Item | undefined;
  /* whether it starts a program; undefined while its file is not read */
  readonly runnable: boolean | undefined;
}
/** A project of the hierarchy that can be added: the item, and its address from the solution's file. */
export interface Addable {
  readonly item: Item;
  readonly address: string;
}

export type NetSolutionShown = Shown<SlnxBox>;

/** What the template draws, worked out of the solution file and the runs of the item. */
export interface NetSolutionView {
  readonly solution: Slnx | null;
  readonly unreadable: string | null;
  readonly page: Page;
  choosePage: (page: Page) => void;
  readonly locked: boolean;
  readonly rows: readonly ProjectRow[];
  readonly folders: readonly string[];
  folderLabel: (folder: string) => string;
  readonly addable: readonly Addable[];
  addProject: (address: string, folder: string) => void;
  removeProject: (path: string) => void;
  moveProject: (path: string, folder: string) => void;
  setDisplayName: (path: string, name: string) => void;
  open: (row: ProjectRow) => void;
  addFolder: (name: string) => void;
  renameFolder: (folder: string, to: string) => void;
  removeFolder: (folder: string) => void;
  readonly buildTypes: readonly string[];
  readonly platforms: readonly string[];
  /* whether the file names its own, or the usual ones hold */
  readonly written: boolean;
  setBuildTypes: (names: readonly string[]) => void;
  setPlatforms: (names: readonly string[]) => void;
  /* building, testing and running */
  readonly runs: DotnetRuns;
  readonly configuration: string;
  chooseConfiguration: (configuration: string) => void;
  readonly startup: string;
  chooseStartup: (path: string) => void;
  readonly startable: readonly ProjectRow[];
  run: () => void;
  debug: () => void;
}

/* the name under which this browser keeps the page, build type and startup project a person chose of a solution */
const lookOf = (item: Item): string => `netsln:${item.id}`;
interface Look {
  readonly page?: Page;
  readonly configuration?: string;
  readonly startup?: string;
}

/** Works out what the template draws of a solution. */
export function useNetSolution(shown: NetSolutionShown): NetSolutionView {
  const { host, item, doc, change, locked } = shown;
  const text = doc?.text ?? '';
  const solution = useMemo(() => (doc ? readSlnx(text) : null), [doc, text]);
  const runs = useDotnet(host, item, TYPE);
  const look = (host.shell.looked(lookOf(item)) as Look | undefined) ?? {};
  const kept = (more: Look) => {
    host.shell.look(lookOf(item), { ...look, ...more });
    host.shell.redraw();
  };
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
    solution && (!solution.document.root || solution.document.root.local !== 'Solution')
      ? (solution.findings[0]?.message ?? 'The file is not a solution file.')
      : null;
  const rows: ProjectRow[] = (solution?.projects ?? []).map(project => {
    const found = host.hierarchy.byPath(item, project.path);
    /* the document of a project file is its text, as the hierarchy reads it */
    const read = found ? host.hierarchy.doc<unknown>(found) : undefined;
    return {
      project,
      name: project.displayName || projectNameOf(project.path),
      item: found,
      runnable: typeof read === 'string' ? isRunnable(readCsproj(read)) : undefined,
    };
  });
  const held = new Set(rows.map(row => row.project.path.toLowerCase()));
  const addable = host.hierarchy
    .ofKind(PROJECT_KIND)
    .map(one => ({ item: one, address: host.hierarchy.addressOf(item, one) }))
    .filter(one => !held.has(one.address.toLowerCase()))
    .sort((a, b) => a.item.name.localeCompare(b.item.name));
  const buildTypes = solution ? buildTypesOf(solution) : [];
  const platforms = solution ? platformsOf(solution) : [];
  const configuration =
    look.configuration && buildTypes.includes(look.configuration)
      ? look.configuration
      : defaultBuildType(host, buildTypes);
  /* a project whose file is not read yet may start a program: it is offered until it is known not to */
  const startable = rows.filter(row => row.runnable !== false);
  const startup =
    look.startup && startable.some(row => row.project.path === look.startup)
      ? look.startup
      : (startable.find(row => row.runnable)?.project.path ?? startable[0]?.project.path ?? '');
  return {
    solution,
    unreadable,
    page: look.page && PAGES.includes(look.page) ? look.page : 'Projects',
    choosePage: page => {
      kept({ page });
    },
    locked,
    rows,
    folders: solution?.folders.map(one => one.name) ?? [],
    folderLabel: folder => (folder ? folder : 'Top of the solution'),
    addable,
    addProject: (address, folder) => {
      if (address) {
        edit(was => addProject(was, address, folder));
      }
    },
    removeProject: path => {
      edit(was => removeProject(was, path));
    },
    moveProject: (path, folder) => {
      edit(was => moveProject(was, path, folder));
    },
    setDisplayName: (path, name) => {
      edit(was => setProjectAttribute(was, path, 'DisplayName', name.trim()));
    },
    open: row => {
      if (row.item) {
        host.shell.openDoc(row.item);
      }
    },
    addFolder: name => {
      if (name.trim()) {
        edit(was => addFolder(was, folderNameOf(name)));
      }
    },
    renameFolder: (folder, to) => {
      if (to.trim() && folderNameOf(to) !== folder) {
        edit(was => renameFolder(was, folder, folderNameOf(to)));
      }
    },
    removeFolder: folder => {
      edit(was => removeFolder(was, folder));
    },
    buildTypes,
    platforms,
    written: !!solution && (solution.buildTypes.length > 0 || solution.platforms.length > 0),
    setBuildTypes: names => {
      if (names.length) {
        edit(was => setConfigurations(was, names, platforms));
      }
    },
    setPlatforms: names => {
      if (names.length) {
        edit(was => setConfigurations(was, buildTypes, names));
      }
    },
    runs,
    configuration,
    chooseConfiguration: configuration => {
      kept({ configuration });
    },
    startup,
    chooseStartup: path => {
      kept({ startup: path });
    },
    startable,
    run: () => {
      if (startup) {
        void runs.run(configuration, { project: startup });
      }
    },
    /* the startup project is debugged as itself, by the tool of its kind, which starts its program under its debugger */
    debug: () => {
      const project = rows.find(row => row.project.path === startup)?.item;
      const type = project ? (host.hierarchy.kind(project.kind)?.type ?? '').replace(/@.*/, '') : '';
      if (project && type) {
        void debugProject(host, project, type);
      } else if (startup) {
        host.problems.failed(item, `${startup} is not in the hierarchy, so it cannot be debugged.`);
      }
    },
  };
}

/* what Typed is drawn with (useTyped) */
export interface DrawnTyped {
  chosen: string;
  choose: Dispatch<StateUpdater<string>>;
  into: string;
  putInto: Dispatch<StateUpdater<string>>;
  folder: string;
  setFolder: Dispatch<StateUpdater<string>>;
  buildType: string;
  setBuildType: Dispatch<StateUpdater<string>>;
  platform: string;
  setPlatform: Dispatch<StateUpdater<string>>;
}

/** What is typed in the designer before it is added: a project chosen and its folder, a folder, a build type, a
    platform. */
export function useTyped(): DrawnTyped {
  const [chosen, choose] = useState('');
  const [into, putInto] = useState('');
  const [folder, setFolder] = useState('');
  const [buildType, setBuildType] = useState('');
  const [platform, setPlatform] = useState('');
  return { chosen, choose, into, putInto, folder, setFolder, buildType, setBuildType, platform, setPlatform };
}

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ NetSolution }: { NetSolution: (props: NetSolutionShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<SlnxBox>({
      text: true,
      View: given => h(NetSolution, given) as VNode,
      empty: () => ({ text: newEmptyFile() }),
      sheet: () => null,
      onto: 'the solution',
    }),
  );
