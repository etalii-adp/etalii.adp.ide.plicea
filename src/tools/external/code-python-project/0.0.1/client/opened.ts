/* Designer: a Python project's fields, dependencies and programs, as its pyproject.toml says them (Peter, 2026-12-22).
   Its pages are tabs:

   - Project: its name, version, the versions of Python it runs on, and what else the file says of it;
   - Dependencies: the packages it depends on, the versions that fit, where each comes from, and whether it is needed to
     run it, by an extra, or by those who work on it;
   - Programs: the programs it installs, each with the function it calls;
   - Output: what the last install, compiling, run of tests or program wrote.

   Above them stands the bar of actions: Install, Compile, the program to run with its parameters, Run, Debug and Stop
   (library-python's RunBar). Every change is written into the TOML in place, one step of Undo, so the file stays what uv
   and a person wrote; what is wrong with it is listed in the Problems by the tool's checks. Which program runs is this
   browser's. */
import { h, type VNode } from 'preact';
import { toolBy, type Shown, type Tool } from '../../../../../core/client/common/tool/kit';
import {
  ownProject,
  programChoices,
  useDesigner,
  useManifest,
  type ManifestView,
  type PythonDesigner,
} from '../../../../libraries/library-python/0.0.1/client/public';
import { kind } from '../tool';
import type { PyprojectBox } from '../document';
import { newEmptyFile } from '../disk/starter';

/** The type the service of the tool is called by, for what it tells of running programs. */
export const TYPE = `adp/${kind.called}`;

/** The pages of the designer, in the order of their tabs. */
export const PAGES = ['Project', 'Dependencies', 'Programs', 'Output'] as const;
export type Page = (typeof PAGES)[number];

export type PythonProjectShown = Shown<PyprojectBox>;

/** What the template draws, worked out of the pyproject.toml and the runs of the item. */
export interface PythonProjectView {
  readonly m: ManifestView;
  readonly d: PythonDesigner<Page>;
}

/** Works out what the template draws of a project. */
export function usePythonProject(shown: PythonProjectShown): PythonProjectView {
  const { host, item } = shown;
  const m = useManifest(shown);
  const read = m.read?.read ? m.read : null;
  const d = useDesigner(host, item, TYPE, PAGES, read ? programChoices(ownProject(host, item, read)) : []);
  return { m, d };
}

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ PythonProject }: { PythonProject: (props: PythonProjectShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<PyprojectBox>({
      text: true,
      View: given => h(PythonProject, given) as VNode,
      empty: () => ({ text: newEmptyFile('project') }),
      sheet: () => null,
      onto: 'the project',
    }),
  );
