/* Running a notebook with Jupyter on this computer (etalii.adp spec 123, FR-045, FR-046 and FR-058), through the
   service as the program runs it: the kernels it finds, and the agent running cells only behind its setting, with what
   they said written into the notebook and variables kept between its calls. It needs Jupyter (pip install
   jupyter_server ipykernel) and is skipped where it is not installed; the Build workflow's notebook-jupyter job
   installs it. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { after, test } from 'node:test';
import type { ToolCallIo, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { loopbackOf, networkOf, processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { tempFolder } from '../../../../../../test/unit/on-disk';
import { kernelCalls } from '../service/calls/kernel-calls';
import { run_cells } from '../service/calls/agent-runs';
import { endAll } from '../service/calls/kernels';
import { stopLocals } from '../service/calls/servers';
import { readNotebook } from '../format/model';
import { tool } from '../tool';
import { standIn } from '../../../../../../test/support/stand-in';

/* where Jupyter is, if it is installed */
function jupyterFound(): string | undefined {
  try {
    return execFileSync('which', ['jupyter'], { encoding: 'utf8' }).trim() || undefined;
  } catch {
    return undefined;
  }
}
const jupyter = jupyterFound();
const skip = jupyter ? false : 'Jupyter is not installed (pip install jupyter_server ipykernel)';

const NOTEBOOK = {
  cells: [
    { cell_type: 'markdown', id: 'intro', metadata: {}, source: ['# Sums'] },
    {
      cell_type: 'code',
      id: 'sum',
      metadata: {},
      execution_count: null,
      outputs: [],
      source: ['x = 6 * 7\n', 'print(x)'],
    },
    { cell_type: 'code', id: 'next', metadata: {}, execution_count: null, outputs: [], source: ['x + 1'] },
    { cell_type: 'code', id: 'fails', metadata: {}, execution_count: null, outputs: [], source: ['1 / 0'] },
    { cell_type: 'code', id: 'after', metadata: {}, execution_count: null, outputs: [], source: ['print("never")'] },
  ],
  metadata: {
    kernelspec: { name: 'python3', display_name: 'Python 3', language: 'python' },
    language_info: { name: 'python' },
  },
  nbformat: 4,
  nbformat_minor: 5,
};

/* Jupyter refuses to run as root, as a container's tests do, unless it is told to: a stand-in on the PATH tells it */
async function asRoot(): Promise<void> {
  if (!jupyter || process.getuid?.() !== 0) {
    return;
  }
  const bin = join(await tempFolder('jupyter-bin'), 'bin');
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, 'jupyter'), `#!/bin/sh\nexec "${jupyter}" "$@" --allow-root\n`);
  await chmod(join(bin, 'jupyter'), 0o755);
  process.env.PATH = `${bin}${delimiter}${process.env.PATH ?? ''}`;
}

/* the service of a notebook in a project's folder, with the settings given */
function hostOf(folder: string, settings: Record<string, unknown>): ToolServiceHost {
  const io = standIn<ToolCallIo>({
    home: tmpdir(),
    files,
    ...processesOf(tool),
    ...networkOf(tool),
    ...loopbackOf(tool),
  });
  const address = 'sums.ipynb';
  return standIn<ToolServiceHost>({
    item: 'sums',
    project: folder,
    account: 'person',
    address,
    where: { root: folder, file: join(folder, address) },
    offered: { ownComputer: true, online: false, processes: true, network: true },
    setting: (key: string) => Promise.resolve(settings[key]),
    kept: () => Promise.resolve(null),
    push: () => undefined,
    io: () => io,
    document: () => readFile(join(folder, address), 'utf8'),
    rewrite: async (_label: string, texts: Readonly<Record<string, string>>) => {
      for (const [path, text] of Object.entries(texts)) {
        await writeFile(join(folder, path), text);
      }
    },
  });
}

after(() => {
  endAll();
  stopLocals();
});

test('where Jupyter is not installed it is not offered, and the person is told how to install it', async () => {
  const folder = await tempFolder('jupyter-none');
  await writeFile(join(folder, 'sums.ipynb'), JSON.stringify(NOTEBOOK, null, 1));
  const path = process.env.PATH;
  process.env.PATH = folder;
  try {
    const answered = await kernelCalls.ways.run({}, hostOf(folder, {}));
    assert.deepEqual(answered.ways, []);
    assert.match(answered.missing ?? '', /pip install jupyter_server ipykernel/);
    await assert.rejects(async () => run_cells.run({}, hostOf(folder, { agentRuns: true })), /Only Python in the page/);
  } finally {
    process.env.PATH = path;
  }
});

test('the agent runs no cell while its setting is off, and says whose running is', { skip }, async () => {
  const folder = await tempFolder('jupyter-off');
  await writeFile(join(folder, 'sums.ipynb'), JSON.stringify(NOTEBOOK, null, 1));
  await assert.rejects(
    async () => run_cells.run({}, hostOf(folder, {})),
    /Running cells is the person’s: Let the agent run cells is off/,
  );
});

test('Jupyter on this computer lists its kernels, and the agent runs cells into the notebook', { skip }, async () => {
  await asRoot();
  const folder = await tempFolder('jupyter-on');
  await writeFile(join(folder, 'sums.ipynb'), JSON.stringify(NOTEBOOK, null, 1));
  const host = hostOf(folder, { agentRuns: true });

  assert.deepEqual(await kernelCalls.ways.run({}, host), { ways: ['local'] });
  const { specs } = await kernelCalls.kernelspecs.run({ way: 'local' }, host);
  assert.ok(
    specs.some(one => one.name === 'python3' && one.way === 'local' && one.display.endsWith('(on this computer)')),
  );

  const first = await run_cells.run({ cells: ['sum', '#3'] }, host);
  assert.match(first.said, /Ran 2 of 2 cells/);
  assert.match(first.said, /42/);
  let notebook = readNotebook(await readFile(join(folder, 'sums.ipynb'), 'utf8'));
  assert.equal(notebook.fault, undefined);
  assert.deepEqual(
    notebook.cells.map(cell => cell.count),
    [null, 1, 2, null, null],
  );
  assert.equal(notebook.cells[1]?.outputs[0]?.type, 'stream');

  /* what the first call left in the kernel is there for the next, and a cell that fails stops the run */
  const second = await run_cells.run({}, host);
  assert.match(second.said, /Ran 3 of 4 cells/);
  assert.match(second.said, /ZeroDivisionError/);
  assert.match(second.said, /were not run/);
  notebook = readNotebook(await readFile(join(folder, 'sums.ipynb'), 'utf8'));
  assert.deepEqual(
    notebook.cells.map(cell => cell.count),
    [null, 3, 4, 5, null],
  );
  assert.equal(notebook.cells[4]?.outputs.length, 0);

  await assert.rejects(async () => run_cells.run({ cells: ['intro'] }, host), /is no code cell/);
});
