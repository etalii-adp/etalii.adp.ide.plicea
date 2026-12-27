/* The programs a Python project starts, as PyCharm and Visual Studio Code find them: those its pyproject.toml installs
   (project.scripts and project.gui-scripts), each package with a __main__.py, which `python -m` runs, and a main.py
   beside the pyproject.toml. Worked out from the pyproject.toml and the names of the files alone, so that a page does it
   as well as the service; how each is started is said here once, for running it and for debugging it. */
import { calledBy, type Pyproject } from './pyproject/reading';

/** A program of a project: the name it is chosen by, and what starts it: a function (script), a package (module) or a
    file. */
export interface PythonProgram {
  readonly name: string;
  readonly kind: 'script' | 'module' | 'file';
  readonly target: string;
}

const PACKAGE = /^(?:src\/)?((?:[\p{XID_Start}_][\p{XID_Continue}]*\/)+)__main__\.py$/u;
const TESTS = /^tests?\//;

/** The programs of a project, by its pyproject.toml and the paths of its files from its folder. */
export function programsOf(read: Pick<Pyproject, 'scripts'>, files: readonly string[]): PythonProgram[] {
  const found: PythonProgram[] = read.scripts
    .filter(one => one.target.includes(':'))
    .map(one => ({ name: one.name, kind: 'script', target: calledBy(one.target) }));
  const add = (one: PythonProgram): void => {
    if (!found.some(other => other.name === one.name)) {
      found.push(one);
    }
  };
  for (const path of files) {
    const module = TESTS.test(path) ? undefined : PACKAGE.exec(path)?.[1]?.slice(0, -1).replaceAll('/', '.');
    /* one the pyproject.toml installs as a program is that program */
    if (module && !read.scripts.some(one => one.target.startsWith(`${module}.__main__:`))) {
      add({ name: module, kind: 'module', target: module });
    }
  }
  for (const path of ['main.py', '__main__.py']) {
    if (files.includes(path)) {
      add({ name: path, kind: 'file', target: path });
    }
  }
  return found;
}

/* the code that calls the function of an installed program, as the program pip writes for it does */
function codeOf({ name, target }: PythonProgram): string {
  const [module = '', called = 'main'] = target.split(':');
  const [imported = called] = called.split('.');
  return `import sys; from ${module} import ${imported}; sys.argv[0] = ${JSON.stringify(name)}; sys.exit(${called}())`;
}
/** What python is given to run a program. */
export const wordsOfProgram = (one: PythonProgram): string[] =>
  one.kind === 'script' ? ['-c', codeOf(one)] : one.kind === 'module' ? ['-m', one.target] : [one.target];
/** What debugpy is told to launch for it, its file by the whole path `joined` makes. */
export const launchOfProgram = (one: PythonProgram, joined: (path: string) => string): Record<string, string> =>
  one.kind === 'script'
    ? { code: codeOf(one) }
    : one.kind === 'module'
      ? { module: one.target }
      : { program: joined(one.target) };
