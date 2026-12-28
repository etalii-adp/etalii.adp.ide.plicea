/* A project the tests of the Tool builder make: files in memory, as the service hands them to a call, and the worker,
   which runs here. */
import { nth } from '../../../../../core/platform/present';
import type { ToolBuilt, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import { wrongArgs } from '../../../../../core/service/workspace/agent/tools';
import { form } from '../disk/disk';
import type { BuilderDocument } from '../document';
import { calls } from '../service/calls/calls';
import { work } from '../worker/worker';

export interface Project {
  readonly files: Map<string, string>;
  readonly host: ToolServiceHost;
  /** the labels of what was written, one for each step of Undo */
  readonly steps: string[];
  /** the package that was loaded, by its files */
  loaded: Readonly<Record<string, string>> | undefined;
  trusted: boolean | undefined;
  make: <R>(name: string, args?: Readonly<Record<string, unknown>>) => Promise<R>;
  /** the same as the agent is answered it */
  said: (name: string, args?: Readonly<Record<string, unknown>>) => Promise<string>;
  adpt: () => BuilderDocument;
}

/** A project of one .adpt file, held in memory, with the calls of the Tool builder on it. */
export function projectOf(doc: BuilderDocument, address = `Tools/${doc.tool}.adpt`, online = false): Project {
  const files = new Map([[address, form.text.write(doc)]]);
  const steps: string[] = [];
  const project: Project = {
    files,
    steps,
    loaded: undefined,
    trusted: true,
    host: {
      item: 'item',
      project: 'project',
      account: 'someone',
      address,
      secret: () => Promise.resolve(undefined),
      setting: () => Promise.resolve(undefined),
      settingOf: () => Promise.resolve(undefined),
      kept: () => Promise.resolve(null),
      keep: () => Promise.resolve(),
      forget: () => Promise.resolve(),
      push: () => undefined,
      offered: { ownComputer: !online, online, processes: !online, network: !online },
      io: () => {
        throw new Error('it reaches nothing');
      },
      worker: { ask: async <R>(_tool: string, asked: unknown) => (await work.run(asked)) as R },
      document: () => Promise.resolve(files.get(address) ?? ''),
      text: path => Promise.resolve(files.get(path)),
      names: folder => {
        const under = folder ? `${folder}/` : '';
        return Promise.resolve([
          ...new Set(
            [...files.keys()].flatMap(path =>
              path.startsWith(under) ? [nth(path.slice(under.length).split('/'), 0)] : [],
            ),
          ),
        ]);
      },
      write: (label, texts) => {
        steps.push(label);
        for (const [path, text] of Object.entries(texts)) {
          if (text === null) {
            files.delete(path);
          } else {
            files.set(path, text);
          }
        }
        return Promise.resolve();
      },
      ...(online
        ? {}
        : {
            trust: { answered: () => Promise.resolve(project.trusted) },
            tools: {
              load: (made: Readonly<Record<string, string>>): Promise<ToolBuilt> => {
                project.loaded = made;
                return Promise.resolve(loadedOf(made));
              },
              unload: () => {
                const was = !!project.loaded;
                project.loaded = undefined;
                return Promise.resolve(was);
              },
              loaded: () => Promise.resolve(project.loaded ? [loadedOf(project.loaded)] : []),
            },
          }),
    },
    make: async <R>(name: string, args: Readonly<Record<string, unknown>> = {}) => {
      const call = calls[name] as ToolCall;
      const wrong = wrongArgs(call.arguments, args);
      if (wrong) {
        throw new Error(wrong);
      }
      return (await call.run(args, project.host)) as R;
    },
    said: async (name, args = {}) => (calls[name] as ToolCall).agent?.said(await project.make(name, args), args) ?? '',
    adpt: () => form.text.read(files.get(address) ?? '') as BuilderDocument,
  };
  return project;
}
const loadedOf = (made: Readonly<Record<string, string>>): ToolBuilt => {
  const { tool, version } = JSON.parse(made['tool.json'] ?? '') as { tool: string; version: string };
  return { tool, version, runs: true };
};
