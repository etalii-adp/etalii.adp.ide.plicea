/* Designer: a Node.js solution's workspaces, package, scripts and dependencies, as WebStorm's and Visual Studio Code's
   views of a package.json and npm's workspaces lay them out (Peter, 2026-12-21). Its pages are tabs:

   - Workspaces: the folders its workspaces name, each with the packages of the hierarchy it takes, opened from their
     rows; a package of the hierarchy is added from a list, or a folder by its path (packages/*);
   - Package: its name, version and description;
   - Scripts: its scripts, each changed, run or taken away, and added;
   - Dependencies: what it depends on, and what only its development needs;
   - Output: what the last install, build, run of tests or script wrote.

   Above them stands the bar of actions: Install, Build, the script to run of it and of its packages, Run and Stop
   (library-nodejs's RunBar). Every change is written into the JSON as npm writes it, one step of Undo, so the file stays
   what npm and Node.js read; what is wrong with it is listed in the Problems by the tool's checks. Which script runs is
   this browser's, as WebStorm keeps a run configuration beside the project rather than in it. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { h, type VNode } from 'preact';
import { useState } from 'preact/hooks';
import { toolBy, type Item, type Shown, type Tool } from '../../../../../core/client/common/tool/kit';
import {
  addWorkspace,
  removeWorkspace,
  workspacePathOf,
  workspaceTakes,
} from '../../../../libraries/library-nodejs/0.0.1/public';
import {
  scriptChoices,
  scriptOf,
  useNode,
  usePackage,
  workspacePackages,
  type NodeRuns,
  type OfferedPackage,
  type PackageView,
  type ScriptChoice,
} from '../../../../libraries/library-nodejs/0.0.1/client/public';
import { kind } from '../tool';
import type { PackageBox } from '../document';
import { newEmptyFile } from '../disk/starter';

/** The type the service of the tool is called by, for what it tells of running scripts. */
export const TYPE = `adp/${kind.called}`;
/** The kind of the packages a solution holds. */
const PACKAGE_KIND = 'nodeproj';

/** The pages of the designer, in the order of their tabs. */
export const PAGES = ['Workspaces', 'Package', 'Scripts', 'Dependencies', 'Output'] as const;
export type Page = (typeof PAGES)[number];

/** A workspace of the solution as its row shows it: its path, and the packages of the hierarchy it takes. */
export interface WorkspaceRow {
  readonly path: string;
  readonly packages: readonly OfferedPackage[];
}
/** A package of the hierarchy below the solution that no workspace takes yet, by the folder it would be added as. */
export interface Addable {
  readonly item: Item;
  readonly folder: string;
}

export type NodeSolutionShown = Shown<PackageBox>;

/** What the template draws, worked out of the package.json and the runs of the item. */
export interface NodeSolutionView {
  readonly p: PackageView;
  readonly page: Page;
  choosePage: (page: Page) => void;
  readonly workspaces: readonly WorkspaceRow[];
  readonly addable: readonly Addable[];
  addWorkspace: (path: string) => void;
  removeWorkspace: (path: string) => void;
  open: (item: Item) => void;
  /* installing, building, testing and running */
  readonly runs: NodeRuns;
  readonly scripts: readonly ScriptChoice[];
  readonly script: string;
  chooseScript: (value: string) => void;
  run: () => void;
  runOwn: (script: string) => void;
}

/* the name under which this browser keeps the page and the script a person chose of a solution */
const lookOf = (item: Item): string => `nodesln:${item.id}`;
interface Look {
  readonly page?: Page;
  readonly script?: string;
}

/** Works out what the template draws of a solution. */
export function useNodeSolution(shown: NodeSolutionShown): NodeSolutionView {
  const { host, item } = shown;
  const p = usePackage(shown);
  const runs = useNode(host, item, TYPE);
  const look = (host.shell.looked(lookOf(item)) as Look | undefined) ?? {};
  const kept = (more: Look) => {
    host.shell.look(lookOf(item), { ...look, ...more });
    host.shell.redraw();
  };
  const read = p.read?.read ? p.read : null;
  const packages = read ? workspacePackages(host, item, read, PACKAGE_KIND) : [];
  const workspaces: WorkspaceRow[] = (read?.workspaces ?? []).map(workspace => ({
    path: workspace.path,
    packages: packages.filter(one => workspaceTakes(workspace.path, workspacePathOf(one.path))),
  }));
  const taken = new Set(packages.map(one => one.item?.id));
  const addable = host.hierarchy
    .ofKind(PACKAGE_KIND)
    .filter(one => !taken.has(one.id))
    .map(one => ({ item: one, folder: workspacePathOf(host.hierarchy.addressOf(item, one)) }))
    .filter(one => one.folder && !one.folder.startsWith('..'))
    .sort((a, b) => a.folder.localeCompare(b.folder));
  const own: OfferedPackage | null = read ? { path: '', name: item.name, read } : null;
  const scripts = scriptChoices([...(own ? [own] : []), ...packages]);
  const script =
    look.script && scripts.some(one => one.value === look.script) ? look.script : (scripts[0]?.value ?? '');
  return {
    p,
    page: look.page && PAGES.includes(look.page) ? look.page : 'Workspaces',
    choosePage: page => {
      kept({ page });
    },
    workspaces,
    addable,
    addWorkspace: path => {
      if (path.trim()) {
        p.edit(was => addWorkspace(was, path));
      }
    },
    removeWorkspace: path => {
      p.edit(was => removeWorkspace(was, path));
    },
    open: one => {
      host.shell.openDoc(one);
    },
    runs,
    scripts,
    script,
    chooseScript: value => {
      kept({ script: value });
    },
    run: () => {
      if (script) {
        const chosen = scriptOf(script);
        void runs.run(chosen.script, chosen.path ? { package: chosen.path } : {});
      }
    },
    runOwn: name => void runs.run(name),
  };
}

/** What is typed in the designer before it is added: a package chosen, or a folder by its path. */
export function useTyped(): {
  chosen: string;
  choose: Dispatch<StateUpdater<string>>;
  path: string;
  setPath: Dispatch<StateUpdater<string>>;
} {
  const [chosen, choose] = useState('');
  const [path, setPath] = useState('');
  return { chosen, choose, path, setPath };
}

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ NodeSolution }: { NodeSolution: (props: NodeSolutionShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<PackageBox>({
      text: true,
      View: given => h(NodeSolution, given) as VNode,
      empty: () => ({ text: newEmptyFile('solution') }),
      sheet: () => null,
      onto: 'the solution',
    }),
  );
