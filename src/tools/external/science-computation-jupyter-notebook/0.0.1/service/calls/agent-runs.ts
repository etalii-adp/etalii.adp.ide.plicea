/* The agent runs cells of a notebook (etalii.adp spec 123, FR-058; Peter's card 2026-12-19: only behind a setting, off):
   only where the person turned on "Let the agent run cells", and only with a kernel of Jupyter, on this computer or at the
   server of the settings, since Python in the page runs in the person's page and not where the agent is. The agent's
   kernel is its own, one per notebook, kept between its calls as a person's is between runs, and ended with the tool.
   What the cells said is written into the notebook as the page writes it: all the cells of one call are one step of
   Undo (Peter's card 2026-12-19), and the agent is answered with the outputs in words. */
import {
  applied,
  type CellOutput,
  type Kernel,
  type KernelSpec,
  type KernelWire,
  NOTHING_RAN,
  remoteKernel,
  type WireMessage,
} from '../../../../../libraries/library-jupyter/0.0.1/public';
import type { ToolCall } from '../../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { type Notebook, kernelOf, readNotebook } from '../../format/model';
import { setRun } from '../../format/edit';
import { outputSaid } from '../../format/outputs';
import { CELLS, cellName, cellOf } from '../agent/arguments';
import { asked, started, waysOf } from './kernels';
import { nth } from '../../../../../../core/platform/present';
import { ignored } from '../../../../../../core/log';

/* the setting that lets the agent run cells (client/tool-settings.ts, AGENT_RUNS) */
const AGENT_RUNS = 'agentRuns';

/* the agent's kernel of each notebook, by its item */
const kernels = new Map<string, Kernel>();

/* the kernel the agent runs with: the one the person chose for the notebook where it is Jupyter's, else Jupyter on this
   computer with the kernel the notebook names, else the server at the address of the settings with it */
async function specFor(host: ToolServiceHost, notebook: Notebook): Promise<KernelSpec> {
  const ways = await waysOf(host);
  const kept = await host.kept(`kernels/${host.item}.json`);
  if (kept) {
    try {
      const chosen = JSON.parse(kept) as KernelSpec;
      if (ways.includes(chosen.way)) {
        return chosen;
      }
    } catch (error) {
      /* a choice that cannot be read is no choice */ ignored('science-computation-jupyter-notebook/agent-runs')(error);
    }
  }
  const way = ways[0];
  if (!way) {
    throw new Error(
      'Only Python in the page runs this notebook here, and that runs in the person’s page, not where the agent is: the agent runs cells with Jupyter on this computer, in the program, or with a Jupyter server whose address is in the settings of the Jupyter notebook editor.',
    );
  }
  const named = kernelOf(notebook);
  return {
    name: named?.name ?? 'python3',
    display: named?.display ?? 'Python 3',
    language: named?.language ?? 'python',
    way,
  };
}

/* a kernel of a server, as the service speaks with it: what it says is heard here rather than pushed to a page */
async function kernelOn(host: ToolServiceHost, spec: KernelSpec): Promise<Kernel> {
  const heard = new Set<(one: WireMessage) => void>();
  const gone = new Set<(why: string) => void>();
  const one = await started(host, spec.way, spec.name, {
    message: text => {
      const message = JSON.parse(text) as WireMessage;
      for (const listener of heard) {
        listener(message);
      }
    },
    ended: why => {
      kernels.delete(host.item);
      for (const listener of gone) {
        listener(why);
      }
    },
  });
  const wire: KernelWire = {
    send: message => {
      one.send(JSON.stringify(message));
    },
    heard: listener => {
      heard.add(listener);
      return () => heard.delete(listener);
    },
    ended: listener => {
      gone.add(listener);
      return () => gone.delete(listener);
    },
    interrupt: () => asked(one.id, 'interrupt'),
    restart: () => asked(one.id, 'restart'),
    shutdown: () => asked(one.id, 'shutdown'),
  };
  return remoteKernel(spec, wire);
}

/* the agent's kernel of the notebook, started where it has none or it ended */
async function kernelFor(host: ToolServiceHost, notebook: Notebook): Promise<Kernel> {
  const had = kernels.get(host.item);
  if (had && had.status() !== 'dead') {
    return had;
  }
  const kernel = await kernelOn(host, await specFor(host, notebook));
  kernels.set(host.item, kernel);
  return kernel;
}

/* what one cell came to */
interface CellRan {
  readonly id: string | undefined;
  readonly index: number;
  readonly outputs: readonly CellOutput[];
  readonly count: number | null;
  readonly status: string;
}

/* what the call answers: the cells run, the notebook afterwards and where it stopped */
export interface RunCells {
  readonly said: string;
}

/* the cells asked for, or every code cell */
function cellsAsked(notebook: Notebook, cells: readonly string[] | undefined): number[] {
  const asked = cells?.length ? cells.map(one => cellOf(notebook, one)) : notebook.cells;
  const code = asked.filter(cell => cell.type === 'code');
  if (cells?.length && code.length < asked.length) {
    const other = asked.find(cell => cell.type !== 'code');
    throw new Error(`Cell ${other ? cellName(other) : ''} is no code cell: only code cells run.`);
  }
  return code.map(cell => cell.index);
}

/* the cell a run was of, in the notebook as it is now: by its id, else at its place */
function indexNow(notebook: Notebook, one: CellRan): number | undefined {
  const cell = one.id === undefined ? notebook.cells[one.index] : notebook.cells.find(cell => cell.id === one.id);
  return cell?.type === 'code' ? cell.index : undefined;
}

/** Runs cells of the notebook for the agent, in order, stopping at the first that fails, and writes what they said. */
export const run_cells: ToolCall<{ cells?: string[] }, RunCells> = {
  title: 'Cells run by the agent',
  arguments: {
    type: 'object',
    properties: {
      cells: {
        ...CELLS,
        minItems: 0,
        description:
          'The code cells to run, in this order, each by its id or its number as #3; every code cell where none are named.',
      },
    },
  },
  async run({ cells }, host) {
    if ((await host.setting(AGENT_RUNS)) !== true) {
      throw new Error(
        'Running cells is the person’s: Let the agent run cells is off in the settings of the Jupyter notebook editor. Write code they can run as it stands, and tell them which cells to run.',
      );
    }
    if (!host.document || !host.rewrite || !host.address) {
      throw new Error('This notebook cannot be run by the agent here.');
    }
    const notebook = readNotebook(await host.document());
    if (notebook.fault) {
      throw new Error(`The notebook cannot be read: ${notebook.fault.message} Put it right first.`);
    }
    const indexes = cellsAsked(notebook, cells);
    if (!indexes.length) {
      return { said: 'The notebook has no code cells to run.' };
    }
    const kernel = await kernelFor(host, notebook);
    const ran: CellRan[] = [];
    for (const index of indexes) {
      const cell = nth(notebook.cells, index);
      let running = NOTHING_RAN;
      const done = await kernel.execute(cell.source, message => {
        running = applied(running, message);
      });
      ran.push({ id: cell.id, index, outputs: running.outputs, count: done.count, status: done.status });
      if (done.status !== 'ok') {
        break;
      }
    }
    /* written on the notebook as it is now, which may have changed while the cells ran */
    const before = await host.document();
    let text = before;
    for (const one of ran) {
      const at = indexNow(readNotebook(text), one);
      if (at !== undefined) {
        text = setRun(text, at, one.outputs, one.count);
      }
    }
    await host.rewrite(ran.length === 1 ? 'Agent: Run cell' : 'Agent: Run cells', { [host.address]: text });
    const after = readNotebook(text);
    const lines = [`Ran ${ran.length} of ${indexes.length} cells with ${kernel.spec.display}.`];
    for (const one of ran) {
      const at = indexNow(after, one);
      const cell = at === undefined ? undefined : after.cells[at];
      lines.push(
        '',
        `Cell ${cell ? cellName(cell) : `#${one.index + 1}`}${one.count === null ? '' : ` [${one.count}]`}: ${one.status === 'ok' ? 'ran' : one.status === 'error' ? 'failed' : 'was not run'}.`,
        ...(cell?.outputs.length ? cell.outputs.map(outputSaid) : ['No outputs.']),
      );
    }
    if (ran.length < indexes.length) {
      lines.push('', 'The cells after the one that failed were not run.');
    }
    return { said: lines.join('\n') };
  },
  agent: {
    description:
      'Runs code cells of the notebook with Jupyter, in order, as the person runs them, and writes what they said into the notebook as their outputs (one step of Undo); stops at the first cell that fails. Only where the person let the agent run cells in the settings of the Jupyter notebook editor, and only with Jupyter on this computer or a Jupyter server; otherwise it says why, and the person runs them. Variables stay between calls, as in one kernel.',
    meta: {
      title: 'Run cells',
      effect: { does: 'changes' },
      when: 'To see what code cells give, after the person let the agent run cells.',
      examples: [{ cells: ['#2', '#3'] }, {}],
    },
    said: answer => answer.said,
  },
};
