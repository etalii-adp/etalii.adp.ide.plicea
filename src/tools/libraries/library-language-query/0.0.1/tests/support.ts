/* What the tests of the query languages share: the worker of a language's tool as its package holds it, run where a page's
   worker runs, and a host as the calls of the tool are handed one, on a folder of the test. A language service is taken
   from a package of npm that was not written for a worker, so what is tested is the file that runs, not its source. */
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { packageTool } from '../../../../../../scripts/tool-package.mjs';
import type { ToolService } from '../../../../../core/platform/service/statement';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import type { WorkAnswered, WorkAsked } from '../../../../../core/platform/service/tool-work';
import { heard, hostOf, type Heard } from '../../../../ide/ide-language/0.0.1/tests/support';

import type { QueryAsked, QueryPosition } from '../public';
import { nth } from '../../../../../core/platform/present';

export { heard, type Heard };

/** Asks the packaged worker of a tool. */
export type AskWork = (request: unknown) => Promise<unknown>;

interface Port {
  onmessage?: (event: { readonly data: WorkAsked }) => void;
  readonly postMessage: (word: WorkAnswered) => void;
}

/** The worker of a language's tool, packaged as the build does and started as a page starts it: with what a browser's
    worker has and nothing of Node.js, and where no text is run as code, as the online version's page policy says. */
export async function packagedWork(tool: string, version = '0.0.1'): Promise<AskWork> {
  const out = await mkdtemp(join(tmpdir(), 'plicea-query-worker-'));
  await packageTool(`src/tools/languages/${tool}`, version, out, { sides: [] });
  const code = await readFile(join(out, tool, 'worker.js'), 'utf8');
  await rm(out, { recursive: true, force: true });
  const scope: Record<string, unknown> = {
    console: { ...console },
    ...{ TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, queueMicrotask, performance, crypto },
    ...{ TransformStream, ReadableStream, WritableStream, WebAssembly, structuredClone, atob, btoa },
    navigator: { language: 'en', platform: 'Linux', userAgent: 'a browser' },
  };
  scope.self = scope;
  vm.createContext(scope, { codeGeneration: { strings: false, wasm: true } });
  vm.runInContext(code, scope, { filename: `${tool}/worker.js` });
  const waiting = new Map<number, (word: WorkAnswered) => void>();
  const port: Port = { postMessage: word => waiting.get(word.id)?.(word) };
  (scope.onmessage as (event: { readonly ports: readonly Port[] }) => void)({ ports: [port] });
  let asks = 0;
  return async request => {
    const id = ++asks;
    const answered = await new Promise<WorkAnswered>(done => {
      waiting.set(id, done);
      port.onmessage?.({ data: { id, request: structuredClone(request) } });
    });
    waiting.delete(id);
    if ('failed' in answered) {
      throw new Error(answered.failed);
    }
    /* what a worker answers is copied to another thread, which this fails on where it holds a function */
    return structuredClone(answered.answer);
  };
}

/** A host whose worker is the packaged one, on a folder that holds the files of a test. */
export const hostWith = (
  root: string,
  tool: string,
  ask: AskWork,
  to: Heard,
  files: Readonly<Record<string, string>> = {},
): ToolServiceHost => ({
  ...hostOf(root, to),
  worker: {
    ask: async <R>(asked: string, request: unknown): Promise<R> => {
      if (asked !== tool) {
        throw new Error(`${asked} was asked in the place of ${tool}.`);
      }
      return (await ask(request)) as R;
    },
  },
  /* the files that are handed in, and otherwise what is on disk, as the service reads it */
  text: async address => files[address] ?? (await readFile(join(root, address), 'utf8').catch(() => undefined)),
  names: folder =>
    Promise.resolve(
      Object.keys(files)
        .filter(one => one.slice(0, Math.max(one.lastIndexOf('/'), 0)) === folder)
        .map(one => one.slice(one.lastIndexOf('/') + 1)),
    ),
});

/** What a test asks the worker of a language. */
export interface Asking {
  readonly found: (text: string, more?: Partial<QueryAsked>) => Promise<string[]>;
  readonly offered: (marked: string, more?: Partial<QueryAsked>) => Promise<Map<string, string>>;
  readonly described: (marked: string, more?: Partial<QueryAsked>) => Promise<string | undefined>;
}
/** Asks as sentences a test reads: what is found as `line:column message`, what is offered as each label with the text
    it comes to, and what is said of a place. A place in a text is marked with ‸. */
export const asking = (ask: AskWork): Asking => {
  const asked = (what: QueryAsked['do'], text: string, more: Partial<QueryAsked> = {}): Promise<unknown> =>
    ask({ do: what, uri: 'file:///asked', text, ...more });
  return {
    found: async (text, more) =>
      ((await asked('check', text, more)) as Found[]).map(
        ({ range: { start }, message }) => `${start.line + 1}:${start.character + 1} ${message}`,
      ),
    offered: async (marked, more) => {
      const { text, position } = placed(marked);
      const offered = (await asked('complete', text, { position, ...more })) as Offered[];
      return new Map(
        offered.map(({ label, textEdit: { range, newText } }) => {
          const line = nth(text.split('\n'), range.start.line);
          const after = `${line.slice(0, range.start.character)}${newText}${line.slice(range.end.character)}`;
          return [label, nth(after.split('\n'), 0)];
        }),
      );
    },
    described: async (marked, more) => {
      const { text, position } = placed(marked);
      return ((await asked('describe', text, { position, ...more })) as Described | null)?.contents.value;
    },
  };
};
interface Span {
  readonly start: QueryPosition;
  readonly end: QueryPosition;
}
interface Found {
  readonly range: Span;
  readonly message: string;
}
interface Offered {
  readonly label: string;
  readonly textEdit: { readonly range: Span; readonly newText: string };
}
interface Described {
  readonly contents: { readonly value: string };
}

/** A text with ‸ where the place is, as the text and the place. */
export function placed(marked: string): { readonly text: string; readonly position: QueryPosition } {
  const at = marked.indexOf('‸');
  const before = marked.slice(0, at).split('\n');
  return {
    text: marked.slice(0, at) + marked.slice(at + 1),
    position: { line: before.length - 1, character: nth(before, before.length - 1).length },
  };
}

/** The calls of a language's tool, as a page and the agent make them. */
export const caller =
  (service: ToolService, host: ToolServiceHost) =>
  <R>(name: string, args: Record<string, unknown>): Promise<R> =>
    Promise.resolve((service.calls?.[name] as ToolCall<Record<string, unknown>, R>).run(args, host));
