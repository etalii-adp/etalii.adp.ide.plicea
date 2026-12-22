/* What a browser keeps of the designer of a Python item beside the file, as PyCharm keeps a run configuration beside the
   project rather than in it: the page that shows, the program it runs, and the parameters each program is given. */
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { debugItem } from '../../../../ide/ide-debug/0.0.1/client/public';
import { PYTHON_DEBUGS } from '../debugs';
import type { GivenProgram } from '../programs';
import { programOf, type ProgramChoice } from './programs';
import { usePython, type PythonRuns } from './runner';

interface Look {
  readonly page?: string;
  readonly program?: string;
  /* what a program is given on its command line as it is typed, by the value it is chosen by */
  readonly parameters?: Readonly<Record<string, string>>;
}
const nameOf = (item: Item): string => `python:${item.id}`;
const lookedAt = (host: ToolHost, item: Item): Look => (host.shell.looked(nameOf(item)) as Look | undefined) ?? {};

/** The words of a command line as a person types it: parted by spaces, but for those between quotes. */
export const wordsOf = (typed: string): string[] =>
  [...typed.matchAll(/(?:"([^"]*)"|'([^']*)'|[^\s"'])+/g)].map(one => one[0].replace(/"([^"]*)"|'([^']*)'/g, '$1$2'));
/** The parameters a person gave a program of the item's own project. */
export const argumentsOf = (host: ToolHost, item: Item, program: string): string[] =>
  wordsOf(lookedAt(host, item).parameters?.[`::${program}`] ?? '');

/** What the bar of actions of a workspace or a project shows and does. */
export interface PythonActions {
  readonly runs: PythonRuns;
  readonly programs: readonly ProgramChoice[];
  readonly program: string;
  chooseProgram: (value: string) => void;
  readonly parameters: string;
  setParameters: (typed: string) => void;
  run: () => void;
  debug: () => void;
}
/** What the designer of a workspace and that of a project share of what is chosen and run: the bar, and the page that
    shows. */
export interface PythonDesigner<P extends string> extends PythonActions {
  readonly page: P;
  choosePage: (page: P) => void;
}

/** Works that out, of the pages the designer has and the programs it offers. */
export function useDesigner<P extends string>(
  host: ToolHost,
  item: Item,
  type: string,
  pages: readonly [P, ...P[]],
  programs: readonly ProgramChoice[],
): PythonDesigner<P> {
  const runs = usePython(host, item, type);
  const look = lookedAt(host, item);
  const kept = (more: Look): void => {
    host.shell.look(nameOf(item), { ...look, ...more });
    host.shell.redraw();
  };
  const program = (programs.find(one => one.value === look.program) ?? programs[0])?.value ?? '';
  const parameters = look.parameters?.[program] ?? '';
  const given = (): GivenProgram => ({ ...programOf(program), arguments: wordsOf(parameters) });
  return {
    page: pages.find(one => one === look.page) ?? pages[0],
    choosePage: page => {
      kept({ page });
    },
    runs,
    programs,
    program,
    chooseProgram: value => {
      kept({ program: value });
    },
    parameters,
    setParameters: typed => {
      kept({ parameters: { ...look.parameters, [program]: typed } });
    },
    run: () => {
      if (program) {
        void runs.run(given());
      }
    },
    debug: () => {
      if (program) {
        void debugItem(host, item, type, PYTHON_DEBUGS, { ...given() });
      }
    },
  };
}
