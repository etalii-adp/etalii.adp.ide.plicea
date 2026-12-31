/* The code of the tool an .adpt file is about, as the calls read and write it: the files under <tool>/<version>/ beside
   that file, the code of the other tools of the project it is made with, and what may be done with it here. */
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { form } from '../../disk/disk';
import { type BuilderDocument, codeFolder, shortOf, whole } from '../../document';
import { CHANGED } from '../../format/answers';
import { findingsOf, isBuilderDocument, isOwnId, isVersion } from '../../format/findings';
import { writtenFiles } from '../../format/statement';
import type { Asked, CodeFinding, KnownTool, Texts, ToolCode } from '../../format/work';

const ME = 'code-tool-builder';
/* a copy of a large tool is checked in seconds, and the first question unpacks Plicea's sources and the compiler */
const PATIENT_MS = 300_000;
/* what is no code of a tool, however it came to be there */
const PASSED_OVER = new Set(['node_modules', '.git', 'dist']);
const MOST_FILES = 2000;

export interface Work {
  readonly doc: BuilderDocument;
  /** the .adpt file: where it is and what it holds */
  readonly address: string;
  readonly text: string;
  /** the folder it is in, and that of the code, from the project's root */
  readonly base: string;
  readonly folder: string;
}
export const joined = (...parts: readonly string[]): string => parts.filter(Boolean).join('/');
const parentOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/** The .adpt file as it is saved now, and where the code of its tool is. */
export async function workOf(host: ToolServiceHost): Promise<Work> {
  const text = (await host.document?.()) ?? '';
  const read = form.text.read(text);
  if (!isBuilderDocument(read) || host.address === undefined) {
    throw new Error('The Tool builder cannot read this file: it says no name, no tool or not what it is applied to.');
  }
  const doc = whole(read);
  if (!isOwnId(doc.tool) || !isVersion(doc.version)) {
    throw new Error(
      `"${doc.tool}" at "${doc.version}" is no tool and version a folder can be named by. Correct those first.`,
    );
  }
  const base = parentOf(host.address);
  return { doc, address: host.address, text, base, folder: joined(base, codeFolder(doc)) };
}

export interface Files {
  readonly texts: Texts;
  /** what is there and is no text, as a picture */
  readonly others: readonly string[];
}
/** Every file under a folder of the project, by its path from there. */
export async function filesIn(host: ToolServiceHost, folder: string): Promise<Files> {
  const texts: Record<string, string> = {};
  const others: string[] = [];
  const walk = async (under: string): Promise<void> => {
    const names = [...((await host.names?.(joined(folder, under))) ?? [])].sort((one, other) => (one < other ? -1 : 1));
    for (const name of names) {
      if (PASSED_OVER.has(name) || Object.keys(texts).length >= MOST_FILES) {
        continue;
      }
      const path = joined(under, name);
      const text = await host.text?.(joined(folder, path));
      if (text !== undefined) {
        texts[path] = text.replaceAll('\r\n', '\n');
      } else if ((await host.names?.(joined(folder, path)))?.length) {
        await walk(path);
      } else {
        others.push(path);
      }
    }
  };
  await walk('');
  return { texts, others };
}

/** Asks the worker, which holds the compiler and Plicea's sources. */
export async function ask<T>(host: ToolServiceHost, asked: Asked): Promise<T> {
  if (!host.worker) {
    throw new Error('The Tool builder has no worker here.');
  }
  return (await host.worker.ask(ME, asked, { timeoutMs: PATIENT_MS })) as T;
}

const known = new WeakMap<object, Promise<readonly KnownTool[]>>();
/** The tools Plicea comes with, asked once for a worker. */
export async function knownTools(host: ToolServiceHost): Promise<readonly KnownTool[]> {
  const key = host.worker ?? host;
  const there = known.get(key) ?? ask<KnownTool[]>(host, { do: 'tools' });
  known.set(key, there);
  try {
    return await there;
  } catch (error) {
    known.delete(key);
    throw error;
  }
}

const numbersOf = (version: string): number[] => version.split('.').map(Number);
const isNewer = (one: string, other: string): number => {
  const [mine, its] = [numbersOf(one), numbersOf(other)];
  return mine.map((part, at) => part - (its[at] ?? 0)).find(part => part !== 0) ?? 0;
};
/** Where the project has the code of a tool that is built in it: in the folder of this .adpt file, or in one beside it. */
export async function builtBeside(
  host: ToolServiceHost,
  { base }: Work,
  tool: string,
): Promise<{ readonly version: string; readonly folder: string } | undefined> {
  const above = parentOf(base);
  const beside = base ? ((await host.names?.(above)) ?? []).map(name => joined(above, name)) : [];
  for (const place of [base, ...beside]) {
    const versions = ((await host.names?.(joined(place, tool))) ?? []).filter(isVersion).sort(isNewer);
    const version = versions.at(-1);
    if (version && (await host.text?.(joined(place, `${tool}/${version}/tool.ts`))) !== undefined) {
      return { version, folder: joined(place, `${tool}/${version}`) };
    }
  }
  return undefined;
}

/** The code of the tool as the worker is handed it, with that of the tools of the project it needs, and what is wrong
    with what the .adpt file says. */
export async function codeOf(
  host: ToolServiceHost,
  work: Work,
): Promise<{ readonly code: ToolCode; readonly said: readonly CodeFinding[] }> {
  const { doc } = work;
  const { texts } = await filesIn(host, work.folder);
  if (!Object.keys(texts).some(path => path !== 'tool.ts' && path !== 'package.json')) {
    throw new Error(`There is no code yet in ${work.folder}. Start the code, or copy that of another tool.`);
  }
  const tools = await knownTools(host);
  const wrong = findingsOf(doc).map(({ message, severity = 'error' }) => ({ message, severity }));
  const beside: Record<string, { version: string; files: Texts }> = {};
  for (const { tool } of doc.needs) {
    const there = await builtBeside(host, work, tool);
    if (there) {
      beside[tool] = { version: there.version, files: (await filesIn(host, there.folder)).texts };
    } else if (!tools.some(one => one.tool === tool)) {
      wrong.push({
        message: `It needs ${tool}, which Plicea does not come with and this project does not build.`,
        severity: 'error',
      });
    }
  }
  const twin = tools.find(one => one.says === shortOf(doc) && one.tool !== doc.tool);
  if (twin) {
    wrong.push({
      message: `The agent functions of ${twin.tool} begin with "${shortOf(doc)}" already: have those of this tool begin with another word.`,
      severity: 'error',
    });
  }
  return {
    code: { doc, files: { ...texts, ...writtenFiles(doc) }, beside },
    said: wrong.map(one => ({ path: '', line: 1, column: 1, ...one })),
  };
}

/** Refuses to run code of the project where it cannot be run, or where the person who asks did not say that it may. */
export async function mayRun(host: ToolServiceHost): Promise<void> {
  if (!host.offered.ownComputer || !host.trust) {
    throw new Error(
      'The online version of Plicea runs no code of a project: it checks and builds a tool. The program on your own computer runs its tests, tries it out and loads it.',
    );
  }
  if ((await host.trust.answered()) !== true) {
    throw new Error(
      'This project may not run its own code on this computer yet. A person allows it with Trust Project on the page of the Tool builder.',
    );
  }
}

/* what the Tool builder writes from the .adpt file, which nobody writes by hand */
const WRITTEN = new Set(['tool.ts', 'package.json']);
/** A path in the folder of the code as it is meant, refused where it leads out of it. */
export function pathIn(given: string, toWrite = false): string {
  const path = given.replaceAll('\\', '/').replace(/^\.\//, '');
  if (
    !path ||
    path.startsWith('/') ||
    /^[A-Za-z]:/.test(path) ||
    path.split('/').some(part => !part || part === '..' || part === '.')
  ) {
    throw new Error(`"${given}" is no path of a file in the folder of the code, as client/view.ts.`);
  }
  if (toWrite && WRITTEN.has(path)) {
    throw new Error(`${path} is written from the .adpt file: change what that says, and ${path} follows.`);
  }
  return path;
}

/** Writes files of the code, each by its path in its folder, as one step of Undo; a text that is null takes one away. */
export async function write(
  host: ToolServiceHost,
  label: string,
  folder: string,
  texts: Readonly<Record<string, string | null>>,
  more: Texts = {},
): Promise<void> {
  if (!host.write) {
    throw new Error('Files cannot be written from here.');
  }
  await host.write(label, {
    ...more,
    ...Object.fromEntries(Object.entries(texts).map(([path, text]) => [joined(folder, path), text])),
  });
  host.push(CHANGED, { item: host.item });
}
/** Writes the files that follow from the .adpt file, where they do not say what it says. */
export async function follow(host: ToolServiceHost, work: Work): Promise<void> {
  const now = writtenFiles(work.doc);
  const old: Record<string, string> = {};
  for (const [path, text] of Object.entries(now)) {
    if ((await host.text?.(joined(work.folder, path)))?.replaceAll('\r\n', '\n') !== text) {
      old[path] = text;
    }
  }
  if (Object.keys(old).length) {
    await write(host, `Write ${Object.keys(old).join(' and ')} from the .adpt File`, work.folder, old);
  }
}
/** The text of the .adpt file with another document in it. */
export const adptText = (work: Work, doc: BuilderDocument): string => form.text.write(doc, work.text);
