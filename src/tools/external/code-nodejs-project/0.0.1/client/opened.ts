/* Designer: a Node.js project's package, scripts and dependencies, as WebStorm's and Visual Studio Code's views of a
   package.json lay them out (Peter, 2026-12-21). Its pages are tabs:

   - Package: its name, version and description;
   - Scripts: its scripts, each changed, run or taken away, and added;
   - Dependencies: what it depends on, and what only its development needs;
   - Output: what the last install, build, run of tests or script wrote.

   Above them stands the bar of actions: Install, Build, the script to run, Run and Stop (library-nodejs's RunBar).
   Every change is written into the JSON as npm writes it, one step of Undo, so the file stays what npm and Node.js read;
   what is wrong with it is listed in the Problems by the tool's checks. Which script runs is this browser's. */
import { h, type VNode } from 'preact';
import { toolBy, type Item, type Shown, type Tool } from '../../../../../core/client/common/tool/kit';
import {
  scriptChoices,
  scriptOf,
  useNode,
  usePackage,
  type NodeRuns,
  type PackageView,
  type ScriptChoice,
} from '../../../../libraries/library-nodejs/0.0.1/client/public';
import { kind } from '../tool';
import type { PackageBox } from '../document';
import { newEmptyFile } from '../disk/starter';

/** The type the service of the tool is called by, for what it tells of running scripts. */
export const TYPE = `adp/${kind.called}`;

/** The pages of the designer, in the order of their tabs. */
export const PAGES = ['Package', 'Scripts', 'Dependencies', 'Output'] as const;
export type Page = (typeof PAGES)[number];

export type NodeProjectShown = Shown<PackageBox>;

/** What the template draws, worked out of the package.json and the runs of the item. */
export interface NodeProjectView {
  readonly p: PackageView;
  readonly page: Page;
  choosePage: (page: Page) => void;
  readonly runs: NodeRuns;
  readonly scripts: readonly ScriptChoice[];
  readonly script: string;
  chooseScript: (value: string) => void;
  run: () => void;
  runOwn: (script: string) => void;
}

/* the name under which this browser keeps the page and the script a person chose of a project */
const lookOf = (item: Item): string => `nodeproj:${item.id}`;
interface Look {
  readonly page?: Page;
  readonly script?: string;
}

/** Works out what the template draws of a project. */
export function useNodeProject(shown: NodeProjectShown): NodeProjectView {
  const { host, item } = shown;
  const p = usePackage(shown);
  const runs = useNode(host, item, TYPE);
  const look = (host.shell.looked(lookOf(item)) as Look | undefined) ?? {};
  const kept = (more: Look) => {
    host.shell.look(lookOf(item), { ...look, ...more });
    host.shell.redraw();
  };
  const read = p.read?.read ? p.read : null;
  const scripts = read ? scriptChoices([{ path: '', name: item.name, read }]) : [];
  const script =
    look.script && scripts.some(one => one.value === look.script) ? look.script : (scripts[0]?.value ?? '');
  return {
    p,
    page: look.page && PAGES.includes(look.page) ? look.page : 'Package',
    choosePage: page => {
      kept({ page });
    },
    runs,
    scripts,
    script,
    chooseScript: value => {
      kept({ script: value });
    },
    run: () => {
      if (script) {
        void runs.run(scriptOf(script).script);
      }
    },
    runOwn: name => void runs.run(name),
  };
}

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ NodeProject }: { NodeProject: (props: NodeProjectShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<PackageBox>({
      text: true,
      View: given => h(NodeProject, given) as VNode,
      empty: () => ({ text: newEmptyFile('package') }),
      sheet: () => null,
      onto: 'the package',
    }),
  );
