/* The programs of a project as the calls of the service find them (calls.ts, debug.ts): what a call is given of one, the
   Python files of a project on the computer, and the program of a name among those its pyproject.toml and its files
   say (targets.ts). */
import type { AgentParameters } from '../../../../core/platform/service/agent';
import type { ToolCallIo } from '../../../../core/platform/service/tool-service';
import { projectIn, type Held } from './environment';
import { joined, slashed } from './paths';
import { projectNameOf } from './pyproject';
import { LEFT_OUT } from './scripts';
import { programsOf, type PythonProgram } from './targets';

/* the most files a project is read for, so that a walk of a huge folder ends */
const MOST_FILES = 5000;

/** A program of an item as the calls are given it: its name, the project of a workspace it is of, and what it is given
    on its command line. */
export interface GivenProgram {
  readonly program: string;
  readonly project?: string;
  readonly arguments?: readonly string[];
}

/** The Python files under a folder by their paths from it, leaving out what is installed or built and the folders of
   other projects. */
export async function filesIn(
  io: ToolCallIo,
  folder: string,
  others: ReadonlySet<string>,
  below = '',
  found: string[] = [],
): Promise<string[]> {
  const at = joined(folder, below);
  const listed = await io.files.list(at).catch(() => []);
  if (below && listed.some(one => one.name === 'pyvenv.cfg')) {
    return found;
  }
  for (const one of listed) {
    if (found.length >= MOST_FILES) {
      return found;
    }
    const path = below ? `${below}/${one.name}` : one.name;
    if (!one.folder) {
      if (one.name.endsWith('.py')) {
        found.push(path);
      }
    } else if (
      !one.name.startsWith('.') &&
      !LEFT_OUT.some(name => name === one.name) &&
      !others.has(slashed(joined(folder, path)))
    ) {
      await filesIn(io, folder, others, path, found);
    }
  }
  return found;
}
/** The project a program is of, and the program, by what a call was given; refused in words where it is not there. */
export async function programIn(
  io: ToolCallIo,
  folder: string,
  { program, project }: GivenProgram,
): Promise<{ readonly held: Held; readonly program: PythonProgram }> {
  const held = await projectIn(io, project ? joined(folder, project.replace(/(?:^|\/)pyproject\.toml$/, '')) : folder);
  if (!held) {
    throw new Error(`${project ?? folder} has no pyproject.toml.`);
  }
  const all = programsOf(held.read, await filesIn(io, held.folder, new Set()));
  const one = all.find(other => other.name === program);
  if (!one) {
    throw new Error(
      `${projectNameOf(held.read, held.folder)} has no program called ${program}${all.length ? `: it has ${all.map(other => other.name).join(', ')}` : ''}.`,
    );
  }
  return { held, program: one };
}

const PROJECT_OF = {
  type: 'string',
  description:
    "The project whose program it is, by the path of its pyproject.toml from the solution's folder; the solution's own where none is given.",
  minLength: 1,
  maxLength: 400,
} as const;
/** What a program is chosen by, for running it and for debugging it. */
export const programArguments = (solution: boolean): AgentParameters['properties'] => ({
  program: {
    type: 'string',
    description:
      'The program, by its name: a script of the pyproject.toml, a package with a __main__.py as atlas_forecast.web, or main.py.',
    minLength: 1,
    maxLength: 200,
  },
  arguments: {
    type: 'array',
    description: 'What the program is given on its command line, one text for each word.',
    items: { type: 'string', maxLength: 1000 },
    maxItems: 100,
  },
  ...(solution ? { project: PROJECT_OF } : {}),
});
