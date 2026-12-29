/* The programs a Python workspace or project offers to run, from its bar of actions and the run widget of the title bar,
   as PyCharm makes a run configuration of each: those of its own project and those of the projects of the workspace
   that the hierarchy holds. Which programs a project has is worked out from its pyproject.toml and the names of its
   Python files (../targets.ts). A program is chosen by a value that holds the path of its pyproject.toml from the item's
   folder (empty for the item's own) and its name. */
import type { KindName } from '../../../../../core/platform/shapes';
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { debugItem } from '../../../../ide/ide-debug/0.0.1/client/public';
import { PYTHON_DEBUGS } from '../debugging/debugs';
import type { GivenProgram } from '../programs';
import { projectNameOf, projectPathOf, readPyproject, workspaceHolds } from '../pyproject';
import type { Pyproject } from '../pyproject/reading';
import { programsOf, type PythonProgram } from '../targets';
import { argumentsOf } from './looked';
import { pythonOf, stateOf } from './runner';

/** The kind of a Python file of the hierarchy. */
export const PYTHON_FILE = 'source-python';
/* the kinds whose items are the folder of a pyproject.toml, each of which holds its own files */
const PROJECT_KINDS: readonly string[] = ['code-python-solution', 'code-python-project'];

/** A project the item holds: the path of its pyproject.toml from the item's folder (empty for the item's own), its name,
    what it holds and its programs; the item of the hierarchy it is, where it is one. */
export interface HeldProject {
  readonly path: string;
  readonly name: string;
  readonly read: Pyproject;
  readonly programs: readonly PythonProgram[];
  readonly item?: Item;
}
/** A program the bar offers to run: its value, and how it is listed. */
export interface ProgramChoice {
  readonly value: string;
  readonly label: string;
}

/* what joins a project's path and a program's name in the value a program is chosen by */
const SEPARATOR = '::';
/** The project and the program a value chooses, as the calls are given them. */
export function programOf(value: string): GivenProgram {
  const at = value.lastIndexOf(SEPARATOR);
  const project = value.slice(0, Math.max(at, 0));
  return { program: at < 0 ? value : value.slice(at + SEPARATOR.length), ...(project ? { project } : {}) };
}

/** The text of an item of the hierarchy, as a pyproject.toml is read: undefined while it is on its way. */
export const textOf = (host: ToolHost, item: Item): string | undefined => {
  const doc = host.hierarchy.doc<unknown>(item);
  return typeof doc === 'string' ? doc : doc && typeof doc === 'object' && 'text' in doc ? String(doc.text) : undefined;
};
/** Whether an item is under another. */
export const isUnder = (one: Item, level: Item): boolean => {
  for (let at = one.parent; at; at = at.parent) {
    if (at.id === level.id) {
      return true;
    }
  }
  return false;
};
/** The Python files of a project that the hierarchy holds, by their paths from the project's folder, which holds them;
    those of a project below it are that project's. */
export function pythonFilesOf(host: ToolHost, item: Item): Map<string, Item> {
  const folder = item.children ? item : item.parent;
  const files = folder ? host.hierarchy.ofKind(PYTHON_FILE).filter(one => isUnder(one, folder)) : [];
  return new Map(files.filter(one => projectOf(one) === item).map(one => [host.hierarchy.addressOf(item, one), one]));
}
/* the project a file is of: the nearest above it */
function projectOf(file: Item): Item | undefined {
  for (let at = file.parent; at; at = at.parent) {
    if (PROJECT_KINDS.includes(at.kind)) {
      return at;
    }
  }
  return undefined;
}
const heldProject = (host: ToolHost, item: Item, read: Pyproject, path: string): HeldProject => ({
  path,
  name: projectNameOf(read, path || item.name),
  read,
  programs: programsOf(read, [...pythonFilesOf(host, item).keys()]),
  item,
});
/** The project an item is itself; none where its pyproject.toml describes none. */
export const ownProject = (host: ToolHost, item: Item, read: Pyproject): HeldProject[] =>
  read.fields ? [heldProject(host, item, read, '')] : [];
/** The projects of the hierarchy, of a kind, that a workspace holds, each by its path from the workspace's folder. */
export function workspaceProjects(host: ToolHost, item: Item, read: Pyproject, kind: KindName): HeldProject[] {
  const { workspace } = read;
  if (!workspace) {
    return [];
  }
  return host.hierarchy
    .ofKind(kind)
    .filter(one => one.id !== item.id)
    .map(one => ({ one, path: host.hierarchy.addressOf(item, one) }))
    .filter(({ path }) => workspaceHolds(workspace, projectPathOf(path)))
    .map(({ one, path }) => heldProject(host, one, readPyproject(textOf(host, one) ?? ''), path))
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** The programs of projects, each listed with its project where that is called something else. */
export const programChoices = (projects: readonly HeldProject[]): ProgramChoice[] =>
  projects.flatMap(one =>
    one.programs.map(program => ({
      value: `${one.path}${SEPARATOR}${program.name}`,
      label: program.name === one.name ? program.name : `${program.name} (${one.name})`,
    })),
  );

/** The run configurations of the programs of an item's own project, as the title bar's run widget offers them, each run,
    or debugged with debugpy in the Debug tool window, with the parameters the person gave the item's programs. */
export function programRuns(host: ToolHost, item: Item, type: string, group: string): RunConfiguration[] {
  const text = textOf(host, item);
  const projects = text === undefined ? [] : ownProject(host, item, readPyproject(text));
  return projects
    .flatMap(one => one.programs)
    .map(program => {
      const given = () => ({ program: program.name, arguments: argumentsOf(host, item, program.name) });
      return {
        id: `${item.id}:program:${program.name}`,
        label: program.name === item.name ? program.name : `${program.name} (${item.name})`,
        icon: 'play',
        group,
        run: () => void pythonOf(host, item, type).run(given()),
        debug: () => void debugItem(host, item, type, PYTHON_DEBUGS, given()),
        stop: stateOf(item).running
          ? () => {
              pythonOf(host, item, type).stop();
            }
          : undefined,
      };
    });
}
