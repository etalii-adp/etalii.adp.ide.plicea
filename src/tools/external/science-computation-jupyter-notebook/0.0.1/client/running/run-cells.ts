/* Running a notebook's cells (etalii.adp spec 123, FR-036 to FR-052), for useNotebook: the entries of its menus, the
   keys Jupyter runs cells with, and how what came of a cell is written into the text. The kernel and its queue are the
   session of the item (running.ts); nothing runs before one of these is used. */
import { useEffect, useState } from 'preact/hooks';
import { KEYS, type MenuEntry, pressed, twice } from '../../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../../core/platform/present';
import type { CellOutput, FilesOfFolder, Way } from '../../../../../libraries/library-jupyter/0.0.1/public';
import { addCell, setRun } from '../../format/edit';
import { type Cell, type Notebook, kernelOf, readNotebook } from '../../format/model';
import type { NotebookShown } from '../opened';
import { type Asked, type RunHost, type Session, sessionOf } from './running';
import { chosenFor, defaultFor, keepChoice, offeredFor, startKernel } from './kernels';
import { cellKey, indexOfKey, saidOf } from '../shared';
import { writesFiles } from '../tool-settings';

/* what of the notebook as it shows the running needs */
export interface RunContext {
  readonly shown: NotebookShown;
  readonly notebook: Notebook;
  /* the indexes of the chosen cells, in order, and their keys */
  readonly chosen: readonly number[];
  readonly chosenKeys: readonly string[];
  /* the cell typed in */
  readonly editing: string | null;
  /* why nothing may be changed, or null */
  readonly no: string | null;
  readonly writeDraft: () => void;
  readonly sourceOf: (cell: Cell) => string;
  /* leaves the cell typed in without writing its draft again, keeping the focus in the column */
  readonly leaveTyped: () => void;
  readonly run: (operation: (text: string) => { text: string; pick?: string }) => void;
  readonly insertBelow: () => void;
  readonly keyAt: (text: string, index: number) => string;
}

/* what useNotebook shows and offers of the running */
export interface Running {
  readonly session: Session;
  readonly actions: () => MenuEntry[];
  readonly cellEntries: (codes: boolean) => MenuEntry[];
  /* the keys that run the cell typed in, and the pairs I I and 0 0 while cells are chosen; true where one was pressed */
  readonly typedKeys: (event: KeyboardEvent) => boolean;
  readonly chosenKeys: (event: KeyboardEvent, chord: { at: number; keys: string }) => boolean;
  /* the kernels to choose from, as a menu */
  readonly kernels: () => Promise<MenuEntry[]>;
  /* opens that menu at a point of the page */
  readonly pick: (x: number, y: number) => void;
}

/* what the picker calls each way (FR-039) */
const WAY_SAID: Readonly<Record<Way, string>> = {
  page: 'Python in the page',
  local: 'Jupyter on this computer',
  address: 'Jupyter server',
};

/** The session of a notebook's running, drawn again whenever it changes; its kernel is the one the person chose for
    the notebook, else the one of FR-040, found once when it opens, which starts nothing (FR-036). */
export function useSession(shown: NotebookShown, notebook: Notebook | undefined): Session {
  const { host, item } = shown;
  const session = sessionOf(item.id);
  const [, ticked] = useState(0);
  useEffect(
    () =>
      session.watch(() => {
        ticked(now => now + 1);
      }),
    [session],
  );
  const named = notebook ? kernelOf(notebook) : undefined;
  useEffect(() => {
    if (!notebook || session.found) {
      return;
    }
    session.found = true;
    void (async () => {
      const spec = (await chosenFor(host, item)) ?? (await defaultFor(host, item, named));
      if (spec && session.now.status === 'none') {
        await session.choose(spec);
      }
    })();
  }, [session, !!notebook]);
  return session;
}

/** The running of a notebook's cells, as its menus and keys offer it. */
export function runningOf(session: Session, context: RunContext): Running {
  const { shown, notebook, chosen, chosenKeys, editing, no } = context;
  const { host, item, locked, change, pick } = shown;
  /* how a run writes what came of a cell: its outputs and count, as one step of Undo (FR-052) */
  const runHost: RunHost = {
    write: async (key: string, outputs: readonly CellOutput[], count: number | null) => {
      if (locked) {
        return false;
      }
      try {
        await change(box => {
          const at = indexOfKey(readNotebook(box.text), key);
          if (at === undefined) {
            throw new Error('The cell that ran is no longer there, so what came of it is not kept.');
          }
          box.text = setRun(box.text, at, outputs, count);
        });
        return true;
      } catch (error) {
        host.problems.failed(item, saidOf(error));
        return false;
      }
    },
    files: async () => {
      const given = await host.service.call<{ folder: string; files: FilesOfFolder; left: number }>(item, 'files');
      if (given.left) {
        host.problems.failed(
          item,
          `${given.left} files of the notebook’s folder were not handed to Python, as they would be more than it holds`,
        );
      }
      return given;
    },
    failed: message => {
      host.problems.failed(item, message);
    },
    start: spec => startKernel(host, item, spec, runHost.files),
  };
  /* after a run, what the cells changed in the files they were handed is written back, where the person allows it */
  const writeBack = async (): Promise<void> => {
    if (!writesFiles(host) || locked) {
      return;
    }
    const written = await session.written();
    const files = Object.entries(written).map(([path, text]) => ({ path, text }));
    if (files.length) {
      await host.service.call(item, 'write', { files }).catch((error: unknown) => {
        host.problems.failed(item, saidOf(error));
      });
    }
  };
  /* runs code cells, by their indexes, in order; Run All, Above and Below stop at the first that fails (FR-051) */
  const runCells = (indexes: readonly number[], stopping: boolean): void => {
    if (locked) {
      return;
    }
    context.writeDraft();
    const asked: Asked[] = indexes
      .map(index => notebook.cells[index])
      .filter((cell): cell is Cell => cell?.type === 'code')
      .map(cell => ({ key: cellKey(cell), code: context.sourceOf(cell) }));
    if (asked.length) {
      void session.run(asked, runHost, stopping).then(writeBack);
    }
  };
  const codeIndexes = (from: number, to: number): number[] =>
    notebook.cells.slice(from, to).flatMap(cell => (cell.type === 'code' ? [cell.index] : []));
  const indexesOf = (keys: readonly string[]): number[] =>
    keys
      .map(key => indexOfKey(notebook, key))
      .filter((one): one is number => one !== undefined)
      .sort((a, b) => a - b);
  /* the cell run by its keys: the one typed in, else those chosen; afterwards the one below is chosen, or a new one */
  const runChosen = (then: 'stay' | 'next' | 'insert'): void => {
    const indexes = indexesOf(editing ? [editing] : chosenKeys);
    if (!indexes.length) {
      return;
    }
    runCells(indexes, true);
    if (editing) {
      /* the draft was written by the run: the cell is left without writing it again */
      context.leaveTyped();
    }
    const lastIndex = present(indexes[indexes.length - 1], 'indexes[indexes.length - 1]');
    if (then === 'insert') {
      context.run(text => {
        const done = addCell(text, lastIndex + 1, 'code');
        return { text: done.text, pick: context.keyAt(done.text, lastIndex + 1) };
      });
    } else if (then === 'next') {
      const below = notebook.cells[lastIndex + 1];
      if (below) {
        pick(cellKey(below));
      } else {
        context.insertBelow();
      }
    }
  };
  const now = session.now;
  const busy = now.status === 'busy' || now.status === 'starting' || now.waiting.length > 0;
  const started = now.status !== 'none' && now.status !== 'dead';
  const failed = (error: unknown): void => {
    host.problems.failed(item, saidOf(error));
  };
  const runAll = (): void => {
    runCells(codeIndexes(0, notebook.cells.length), true);
  };
  /* the kernels found, by way, the one the notebook runs with checked; a way that finds none says why in the Problems */
  const kernels = async (): Promise<MenuEntry[]> => {
    const offered = await offeredFor(host, item);
    const entries: MenuEntry[] = [];
    for (const one of offered) {
      if (one.failed) {
        host.problems.failed(item, one.failed);
        continue;
      }
      entries.push({ heading: WAY_SAID[one.way] });
      if (one.missing) {
        entries.push({ label: 'Not installed', disabled: one.missing });
      }
      for (const spec of one.specs) {
        entries.push({
          label: spec.display,
          checked: spec.way === now.spec.way && spec.name === now.spec.name,
          action: () => {
            void session.choose(spec).then(() => keepChoice(host, item, spec).catch(failed), failed);
          },
        });
      }
    }
    return entries;
  };
  /* what runs the notebook, for the menus, the keys and the line of the kernel */
  const actions = (): MenuEntry[] => {
    const first = chosen[0] ?? 0;
    const last = chosen[chosen.length - 1] ?? notebook.cells.length - 1;
    const noCode = notebook.cells.some(cell => cell.type === 'code') ? null : 'The notebook has no code cells';
    const noChoice = no ?? (chosen.length ? null : 'Choose a cell');
    const notStarted = started ? null : 'The kernel is not started';
    return [
      { label: 'Run All Cells', icon: 'play', disabled: no ?? noCode, action: runAll },
      {
        label: 'Run Cells Above',
        icon: 'play',
        disabled: noChoice,
        action: () => {
          runCells(codeIndexes(0, first), true);
        },
      },
      {
        label: 'Run Selected Cell and All Below',
        icon: 'play',
        disabled: noChoice,
        action: () => {
          runCells(codeIndexes(last, notebook.cells.length), true);
        },
      },
      '-',
      {
        label: 'Interrupt Kernel',
        icon: 'stop',
        shortcut: KEYS.interruptKernel,
        disabled: busy ? null : 'Nothing runs',
        action: () => {
          void session.interrupt();
        },
      },
      {
        label: 'Restart Kernel',
        icon: 'reload',
        shortcut: KEYS.restartKernel,
        disabled: notStarted,
        action: () => {
          void session.restart().catch(failed);
        },
      },
      {
        label: 'Restart Kernel and Run All Cells',
        icon: 'reload',
        disabled: no ?? noCode,
        action: () => {
          void session.shutdown().then(runAll).catch(failed);
        },
      },
      { label: 'Change Kernel', icon: 'reload', disabled: no, later: kernels },
      {
        label: 'Shut Down Kernel',
        icon: 'x',
        disabled: notStarted,
        action: () => {
          void session.shutdown();
        },
      },
    ];
  };
  const cellEntries = (codes: boolean): MenuEntry[] => {
    const ranNo = no ?? (codes ? null : 'Only code cells run');
    const entry = (label: string, shortcut: string, then: 'stay' | 'next' | 'insert'): MenuEntry => ({
      label,
      icon: 'play',
      shortcut,
      disabled: ranNo,
      action: () => {
        runChosen(then);
      },
    });
    return [
      entry('Run Cell', KEYS.runCell, 'stay'),
      entry('Run Cell and Select Below', KEYS.runAndNext, 'next'),
      entry('Run Cell and Insert Below', KEYS.runAndInsert, 'insert'),
      { label: 'Run', icon: 'play', submenu: actions() },
    ];
  };
  const typedKeys = (event: KeyboardEvent): boolean => {
    for (const [keys, then] of [
      [KEYS.runCell, 'stay'],
      [KEYS.runAndNext, 'next'],
      [KEYS.runAndInsert, 'insert'],
    ] as const) {
      if (pressed(event, keys) && editing) {
        runChosen(then);
        return true;
      }
    }
    return false;
  };
  const chosenKeysOf = (event: KeyboardEvent, chord: { at: number; keys: string }): boolean => {
    if (twice(event, KEYS.interruptKernel, chord)) {
      void session.interrupt();
      return true;
    }
    if (twice(event, KEYS.restartKernel, chord)) {
      if (started) {
        void session.restart().catch(failed);
      }
      return true;
    }
    return false;
  };
  const pickAt = (x: number, y: number): void => {
    void kernels().then(entries => {
      host.shell.menu(entries, x, y);
    }, failed);
  };
  return { session, actions, cellEntries, typedKeys, chosenKeys: chosenKeysOf, kernels, pick: pickAt };
}
