/* Runs the code of a tool in the worker: its tests, and its parts one after the other, as Plicea calls them. The code is
   linked with Plicea's own sources, so that nothing has to be loaded in the running Plicea for it. It runs in a thread
   of the program that reaches no page; the online version runs no code of a project, whose pages allow none. */
import * as preact from 'preact';
import * as hooks from 'preact/hooks';
import * as jsx from 'preact/jsx-runtime';
import * as signals from '@preact/signals-core';
import * as yaml from 'yaml';
import type { TestRan, Tested, ToolCode } from '../format/work';
import { asserts, Suite } from './asserts';
import type { TypeScript } from './compiler';
import { emitted, moduleText } from './emit';
import { type Plicea, Tree } from './plicea';
import { fileFaults } from './faults';
import { isFileOf } from '../document';

const PACKAGES: Readonly<Record<string, object>> = {
  preact,
  'preact/hooks': hooks,
  'preact/jsx-runtime': jsx,
  '@preact/signals-core': signals,
  yaml,
};
const NODE = 'plicea://';
/* how long one test may take */
const MOST_MS = 20_000;

/* a package that cannot be had here fails when it is used and not when it is imported, since much of what a tool
   imports of Plicea names one that the tested code never comes to */
function none(): void {
  /* it is never run: what calls it is answered by the proxy around it */
}
const absent = (name: string): object =>
  new Proxy(none, {
    get: (_, key) => (key === '__esModule' ? true : typeof key === 'string' ? absent(`${name}.${key}`) : undefined),
    apply: () => {
      throw new Error(`${name} cannot be used in a test here: the worker of the Tool builder has no such package.`);
    },
    construct: () => {
      throw new Error(`${name} cannot be used in a test here: the worker of the Tool builder has no such package.`);
    },
  });

type Exports = Record<string, unknown>;
type Runs = (exports: Exports, require: (named: string) => unknown, module: { exports: Exports }) => void;

/** The modules of a tool that run in the worker, each once. */
export class Running {
  private readonly made = new Map<string, { exports: Exports }>();
  private readonly ts: TypeScript;
  private readonly tree: Tree;
  private readonly given: Readonly<Record<string, object>>;

  constructor(ts: TypeScript, tree: Tree, given: Readonly<Record<string, object>> = {}) {
    this.ts = ts;
    this.tree = tree;
    this.given = given;
  }

  /** What a file of the tree exports, by its path, run when it is first asked for. */
  take(path: string): Exports {
    const was = this.made.get(path);
    if (was) {
      return was.exports;
    }
    const empty: Exports = {};
    const made = { exports: empty };
    this.made.set(path, made);
    const code = moduleText(this.ts, this.tree, path);
    // oxlint-disable-next-line typescript/no-implied-eval, no-new-func -- running the code a person writes for a tool is what this file is for, in a thread of its own and only once that person trusts the project
    const run = new Function('exports', 'require', 'module', `${code}\n//# sourceURL=${NODE}${path}`) as Runs;
    run(empty, named => this.required(path, named), made);
    return made.exports;
  }
  private required(from: string, named: string): unknown {
    if (named.startsWith('.')) {
      const reached = this.tree.reached(from, named);
      if (!reached) {
        throw new Error(`${from} imports ${named}, which is not there.`);
      }
      return this.take(reached);
    }
    const there = this.given[named] ?? PACKAGES[named];
    return there
      ? Object.assign(typeof there === 'function' ? there : { ...there }, { __esModule: true })
      : absent(named);
  }

  /** What was thrown, in words, with where in the tool's own files it was. */
  said(error: unknown): string {
    if (!(error instanceof Error)) {
      return String(error);
    }
    const own = `${NODE}${this.tree.folder}/`;
    const at = [...(error.stack ?? '').matchAll(/plicea:\/\/([^\s():]+):(\d+):(\d+)/g)]
      .filter(([whole]) => whole.startsWith(own))
      .slice(0, 3)
      .map(([, path = '', line, column]) => {
        const text = this.tree.text(path) ?? '';
        /* a function that is made has two lines before those of its code */
        const place = original(emitted(this.ts, path, text).map, Number(line) - 2, Number(column));
        return `${path.slice(this.tree.folder.length + 1)}:${place}`;
      });
    return `${error.message}${at.length ? `\nat ${[...new Set(at)].join(', ')}` : ''}`;
  }
}

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/* the numbers of one segment of a source map, each written in groups of five bits, the lowest bit its sign */
function numbersIn(segment: string): number[] {
  const numbers: number[] = [];
  let [value, shift] = [0, 0];
  for (const one of segment) {
    const digit = DIGITS.indexOf(one);
    value += (digit & 31) << shift;
    if (digit & 32) {
      shift += 5;
    } else {
      numbers.push(value & 1 ? -(value >> 1) : value >> 1);
      [value, shift] = [0, 0];
    }
  }
  return numbers;
}
/** The line of the source a place of its JavaScript was made of, from 1. */
export function original(map: string, line: number, column: number): number {
  const { mappings } = JSON.parse(map || '{"mappings":""}') as { mappings: string };
  let [source, best] = [0, 0];
  mappings.split(';').forEach((row, at) => {
    let from = 0;
    for (const segment of row.split(',')) {
      const [moved = 0, , lines = 0] = numbersIn(segment);
      from += moved;
      source += lines;
      if (at + 1 < line || (at + 1 === line && from < column)) {
        best = source;
      }
    }
  });
  return best + 1;
}

const within = async (body: () => unknown): Promise<void> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.resolve().then(body),
      new Promise((_, refuse) => {
        timer = setTimeout(() => {
          refuse(new Error(`It did not end in ${MOST_MS / 1000} seconds.`));
        }, MOST_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};

/** Runs the tests of a tool: every tests/*.test.ts, or those of the files whose names hold what is asked. */
export async function tested(ts: TypeScript, known: Plicea, code: ToolCode, only = ''): Promise<Tested> {
  const tree = new Tree(known, code);
  const tests: TestRan[] = [];
  const said: string[] = [];
  const files = Object.keys(code.files)
    .filter(path => /^tests\/.*\.test\.tsx?$/.test(path) && path.includes(only))
    .sort((one, other) => (one < other ? -1 : 1));
  for (const file of files) {
    const suite = new Suite();
    const given = { 'node:test': suite.module, 'node:assert/strict': asserts, 'node:assert': asserts };
    const running = new Running(ts, tree, {
      ...given,
      'node:assert/strict': Object.assign(asserts, { default: asserts }),
    });
    const ran = async (name: string, body: () => unknown): Promise<void> => {
      const from = performance.now();
      const ended = (): Pick<TestRan, 'file' | 'name' | 'ms'> => ({
        file,
        name,
        ms: Math.round(performance.now() - from),
      });
      try {
        await within(body);
        tests.push(ended());
      } catch (error) {
        tests.push({ ...ended(), failed: running.said(error) });
      }
    };
    try {
      running.take(`${tree.folder}/${file}`);
    } catch (error) {
      tests.push({ file, name: 'the file as a whole', ms: 0, failed: running.said(error) });
      continue;
    }
    for (const { name, body, before, after } of suite.entries) {
      await ran(name, async () => {
        for (const hook of before) {
          await hook();
        }
        try {
          await body();
        } finally {
          for (const hook of after) {
            await hook();
          }
        }
      });
    }
    if (!suite.entries.length) {
      said.push(`${file} has no test in it.`);
    }
  }
  await examplesRead(ts, tree, code, only, tests);
  return { tests, said: files.length ? said.join('\n') : 'There is no file tests/*.test.ts.' };
}

/* every example of the tool is a test of its own: it is read, and the checks of the tool find nothing wrong with it */
async function examplesRead(
  ts: TypeScript,
  tree: Tree,
  { doc, files }: ToolCode,
  only: string,
  tests: TestRan[],
): Promise<void> {
  const running = new Running(ts, tree);
  for (const [file, text] of Object.entries(files)) {
    const name = file.slice(file.lastIndexOf('/') + 1);
    if (!file.startsWith('examples/') || !file.includes(only) || !isFileOf(doc, name)) {
      continue;
    }
    const from = performance.now();
    let failed: string | undefined;
    try {
      failed = (await fileFaults(running, tree, doc.version, name, text)).join('\n') || undefined;
    } catch (error) {
      failed = running.said(error);
    }
    tests.push({
      file,
      name: 'the example is read, and nothing is wrong with it',
      ms: Math.round(performance.now() - from),
      ...(failed ? { failed } : {}),
    });
  }
}
