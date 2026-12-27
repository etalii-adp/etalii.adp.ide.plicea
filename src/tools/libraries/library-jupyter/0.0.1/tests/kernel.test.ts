/* Python in the page's kernel (pyodide/kernel.py, etalii.adp spec 123, FR-042, FR-043, research R5), run in Node by the
   Pyodide of Plicea's package of npm: what is printed comes as streams, the last expression as a result with its MIME
   bundle, display() as display data with its updates, an error with the traceback of the cell's own code, figures of
   matplotlib as pictures, and the magics a notebook uses. What the messages come to in a cell is protocol.test.ts's. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { loadPyodide, type PyodideAPI } from 'pyodide';
import { applied, NOTHING_RAN, messageOf, type CellOutput, type OutputMessage } from '../protocol';
import { insideOf } from '../../../../../../test/support/stand-in';

const ROOT = process.cwd();
const KERNEL = join(ROOT, 'src', 'tools', 'libraries', 'library-jupyter', '0.0.1', 'pyodide', 'kernel.py');
/* where assets.mjs keeps the wheels it fetched, which the build of the package fetches first */
let WHEELS = '';
before(async () => {
  /* the script of the build, which has no declarations, named by a path TypeScript does not follow */
  const assets: string = join(ROOT, 'src', 'tools', 'libraries', 'library-jupyter', '0.0.1', 'assets.mjs');
  const { ensureWheels } = (await import(assets)) as { ensureWheels: (root: string) => Promise<{ cache: string }> };
  WHEELS = (await ensureWheels(ROOT)).cache;
});

/* what the tests use of Pyodide, whose own types leave it open */
interface Files {
  mkdirTree: (folder: string) => void;
  writeFile: (file: string, text: string, how: { encoding: 'utf8' }) => void;
}
const named = (python: PyodideAPI, name: string): unknown =>
  insideOf<{ get: (name: string) => unknown }>(python.globals).get(name);

class Kernel {
  private readonly python: PyodideAPI;

  constructor(python: PyodideAPI) {
    this.python = python;
  }

  static async started(files: Readonly<Record<string, string>> = {}): Promise<Kernel> {
    const python = await loadPyodide({
      indexURL: join(ROOT, 'node_modules', 'pyodide') + '/',
      packageCacheDir: WHEELS,
    });
    const folder = '/home/pyodide/project/notes';
    for (const [path, text] of Object.entries(files)) {
      const file = `${folder}/${path}`;
      const disk = python.FS as Files;
      disk.mkdirTree(file.slice(0, file.lastIndexOf('/')));
      disk.writeFile(file, text, { encoding: 'utf8' });
    }
    python.runPython(await readFile(KERNEL, 'utf8'));
    (named(python, 'start') as (folder: string) => void)(folder);
    return new Kernel(python);
  }

  /* runs a cell: its messages, what they come to and how it ended */
  async run(
    code: string,
  ): Promise<{ messages: OutputMessage[]; outputs: readonly CellOutput[]; status: string; count: number }> {
    const messages: OutputMessage[] = [];
    await this.python.loadPackagesFromImports(code, { messageCallback: () => undefined });
    const run = named(this.python, 'run') as (code: string, emit: (json: string) => void) => Promise<string>;
    const ran = JSON.parse(
      await run(code, json => {
        const { type, ...content } = JSON.parse(json) as { type: string } & Record<string, unknown>;
        const message = messageOf({ msg_type: type, content: { ...content, execution_count: content['count'] } });
        if (message) {
          messages.push(message);
        }
      }),
    ) as { status: string; count: number };
    const outputs = messages.reduce(applied, NOTHING_RAN).outputs;
    return { messages, outputs, ...ran };
  }
}

const textOf = (output: CellOutput | undefined, key = 'text'): string => {
  const value = output?.[key];
  return Array.isArray(value) ? value.join('') : typeof value === 'string' ? value : '';
};
const plainOf = (output: CellOutput | undefined): string =>
  textOf({ output_type: 'x', text: (output?.['data'] as Record<string, unknown> | undefined)?.['text/plain'] });

test('printing, a result, an error and the count of each run', async () => {
  const kernel = await Kernel.started();
  const first = await kernel.run('print("hello")\nprint("world")\n1 + 1');
  assert.equal(first.status, 'ok');
  assert.equal(first.count, 1);
  assert.deepEqual(
    first.outputs.map(one => one.output_type),
    ['stream', 'execute_result'],
  );
  assert.equal(textOf(first.outputs[0]), 'hello\nworld\n');
  assert.equal(plainOf(first.outputs[1]), '2');
  assert.equal(first.outputs[1]?.['execution_count'], 1);

  const quiet = await kernel.run('x = 41\nx + 1;');
  assert.equal(quiet.count, 2);
  assert.deepEqual(quiet.outputs, []);

  const failed = await kernel.run('def f():\n    return 1 / 0\nf()');
  assert.equal(failed.status, 'error');
  assert.equal(failed.count, 3);
  const error = failed.outputs[0];
  assert.equal(error?.['ename'], 'ZeroDivisionError');
  const traceback = (error['traceback'] as string[]).join('\n');
  assert.match(traceback, /<cell 3>/);
  assert.doesNotMatch(traceback, /eval_code_async|_pyodide/);

  /* what the cells made stays for the next one */
  assert.equal(plainOf((await kernel.run('x')).outputs[0]), '41');
});

test('display and its updates, and the bundles of rich values', async () => {
  const kernel = await Kernel.started();
  const shown = await kernel.run(
    [
      'from IPython.display import display, HTML, Markdown, clear_output',
      'handle = display(HTML("<b>one</b>"), display_id=True)',
      'display(Markdown("*two*"))',
      'handle.update(HTML("<b>three</b>"))',
    ].join('\n'),
  );
  assert.equal(shown.status, 'ok');
  assert.deepEqual(
    shown.outputs.map(one => Object.keys(one['data'] as object).sort()),
    [
      ['text/html', 'text/plain'],
      ['text/markdown', 'text/plain'],
    ],
  );
  assert.equal(
    textOf({ output_type: 'x', text: (shown.outputs[0]?.['data'] as Record<string, unknown>)['text/html'] }),
    '<b>three</b>',
  );

  const cleared = await kernel.run('print("a")\nclear_output(wait=True)\nprint("b")');
  assert.deepEqual(
    cleared.outputs.map(one => textOf(one)),
    ['b\n'],
  );

  const own = await kernel.run(
    'class Shown:\n    def _repr_html_(self):\n        return "<i>own</i>"\n    def __repr__(self):\n        return "Shown()"\nShown()',
  );
  assert.deepEqual(own.outputs[0]?.['data'], { 'text/html': ['<i>own</i>'], 'text/plain': ['Shown()'] });
});

test('the magics a notebook uses, and those Python in the page refuses', async () => {
  const kernel = await Kernel.started();
  assert.equal((await kernel.run('%matplotlib inline\n1')).status, 'ok');
  const shell = await kernel.run('!ls');
  assert.equal(shell.status, 'error');
  assert.match(String(shell.outputs[0]?.['evalue']), /runs no shell commands/);
  const cell = await kernel.run('%%time\n1');
  assert.equal(cell.status, 'error');
  assert.match(String(cell.outputs[0]?.['evalue']), /no cell magic %%time/);
});

test('the files beside the notebook are read from its folder', async () => {
  const kernel = await Kernel.started({ 'data/load.csv': 'hour,load\n0,12\n1,15\n' });
  const read = await kernel.run('open("data/load.csv").read().splitlines()[2]');
  assert.equal(read.status, 'ok');
  assert.equal(plainOf(read.outputs[0]), "'1,15'");
});

test('pandas tables as HTML and matplotlib figures as pictures', async () => {
  const kernel = await Kernel.started({ 'data/load.csv': 'hour,load\n0,12\n1,15\n2,11\n' });
  const table = await kernel.run('import pandas as pd\nframe = pd.read_csv("data/load.csv")\nframe');
  assert.equal(table.status, 'ok', JSON.stringify(table.outputs));
  const data = table.outputs[0]?.['data'] as Record<string, unknown>;
  assert.match(textOf({ output_type: 'x', text: data['text/html'] }), /<table/);

  const figure = await kernel.run(
    'import matplotlib.pyplot as plt\nplt.plot(frame["hour"], frame["load"])\nplt.title("Load");',
  );
  assert.equal(figure.status, 'ok', JSON.stringify(figure.outputs));
  const picture = figure.outputs.find(one => one.output_type === 'display_data');
  const png = String((picture?.['data'] as Record<string, unknown>)['image/png']);
  assert.ok(Buffer.from(png, 'base64').subarray(1, 4).toString() === 'PNG', 'the figure is a PNG');
  assert.match(plainOf(picture), /<Figure size \d+x\d+ with 1 Axes>/);

  /* plt.show() shows the figure where it is called, as the inline backend does, and says nothing of being no screen */
  const shown = await kernel.run('fig, ax = plt.subplots()\nax.bar([1, 2], [3, 4])\nplt.show()\nprint("after")');
  assert.deepEqual(
    shown.outputs.map(one => one.output_type),
    ['display_data', 'stream'],
  );
  assert.equal(textOf(shown.outputs[1]), 'after\n');
});
