/* Designer: a Python solution's projects and the packages its people work with, as uv's workspaces lay them out (Peter,
   2026-12-22). Its pages are tabs:

   - Members: the folders its members name, each with the projects of the hierarchy it takes, opened from their rows; a
     project of the hierarchy is added from a list, or a folder by its path (packages/*);
   - Dependencies: the packages of its groups, as pytest and mypy, which everyone who works on it has;
   - Output: what the last install, compiling, run of tests or program wrote.

   Above them stands the bar of actions: Install, Compile, the program to run of its projects with its parameters, Run,
   Debug and Stop (library-python's RunBar). Every change is written into the TOML in place, one step of Undo, so the
   file stays what uv and a person wrote; what is wrong with it is listed in the Problems by the tool's checks. Which
   program runs is this browser's, as PyCharm keeps a run configuration beside the project rather than in it. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { h, type VNode } from 'preact';
import { useState } from 'preact/hooks';
import { toolBy, type Item, type Shown, type Tool } from '../../../../../core/client/common/tool/kit';
import { addMember, memberTakes, projectPathOf, removeMember } from '../../../../libraries/library-python/0.0.1/public';
import {
  ownProject,
  programChoices,
  useDesigner,
  useManifest,
  workspaceProjects,
  type HeldProject,
  type ManifestView,
  type PythonDesigner,
} from '../../../../libraries/library-python/0.0.1/client/public';
import { kind } from '../tool';
import type { PyprojectBox } from '../document';
import { newEmptyFile } from '../disk/starter';

/** The type the service of the tool is called by, for what it tells of running programs. */
export const TYPE = `adp/${kind.called}`;
/** The kind of the projects a solution holds. */
const PROJECT_KIND = 'pyproj';

/** The pages of the designer, in the order of their tabs. */
export const PAGES = ['Members', 'Dependencies', 'Output'] as const;
export type Page = (typeof PAGES)[number];

/** A member of the workspace as its row shows it: its path, and the projects of the hierarchy it takes. */
export interface MemberRow {
  readonly path: string;
  readonly projects: readonly HeldProject[];
}
/** A project of the hierarchy below the solution that no member takes yet, by the folder it would be added as. */
export interface Addable {
  readonly item: Item;
  readonly folder: string;
}

export type PythonSolutionShown = Shown<PyprojectBox>;

/** What the template draws, worked out of the pyproject.toml and the runs of the item. */
export interface PythonSolutionView {
  readonly m: ManifestView;
  readonly d: PythonDesigner<Page>;
  readonly members: readonly MemberRow[];
  readonly addable: readonly Addable[];
  addMember: (path: string) => void;
  removeMember: (path: string) => void;
  open: (item: Item) => void;
}

/** Works out what the template draws of a solution. */
export function usePythonSolution(shown: PythonSolutionShown): PythonSolutionView {
  const { host, item } = shown;
  const m = useManifest(shown);
  const read = m.read?.read ? m.read : null;
  const projects = read ? workspaceProjects(host, item, read, PROJECT_KIND) : [];
  const d = useDesigner(
    host,
    item,
    TYPE,
    PAGES,
    read ? programChoices([...ownProject(host, item, read), ...projects]) : [],
  );
  const taken = new Set(projects.map(one => one.item?.id));
  return {
    m,
    d,
    members: (read?.workspace?.members ?? []).map(member => ({
      path: member.path,
      projects: projects.filter(one => memberTakes(member.path, projectPathOf(one.path))),
    })),
    addable: host.hierarchy
      .ofKind(PROJECT_KIND)
      .filter(one => !taken.has(one.id))
      .map(one => ({ item: one, folder: projectPathOf(host.hierarchy.addressOf(item, one)) }))
      .filter(one => one.folder && !one.folder.startsWith('..'))
      .sort((a, b) => a.folder.localeCompare(b.folder)),
    addMember: path => {
      if (path.trim()) {
        m.edit(text => addMember(text, path));
      }
    },
    removeMember: path => {
      m.edit(text => removeMember(text, path));
    },
    open: one => {
      host.shell.openDoc(one);
    },
  };
}

/** What is typed in the designer before it is added: a project chosen, or a folder by its path. */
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
export const viewWith = ({ PythonSolution }: { PythonSolution: (props: PythonSolutionShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<PyprojectBox>({
      text: true,
      View: given => h(PythonSolution, given) as VNode,
      empty: () => ({ text: newEmptyFile('solution') }),
      sheet: () => null,
      onto: 'the solution',
    }),
  );
