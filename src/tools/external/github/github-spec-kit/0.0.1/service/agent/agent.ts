/* What a Spec Kit offers the agent a person set (src/core/platform/service/agent.ts): the features of the project its file
   names with the stage each is in, their documents and their tasks, all to be read (Peter, 2026-12-24): no function
   changes anything. The files are read beside the document. Nothing here reads a disk. */
import type {
  AgentContext,
  AgentFiles,
  AgentForm,
  AgentFunction,
} from '../../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../../core/platform/service/agent-kit';
import { headOf, projectOf, STAGES, stageOf, type Feature, type Project } from '../../client/project';
import { readTasks, type TaskFile } from '../../client/tasks';
import { rootOf, type SpecKitDocument } from '../../document';
import { meta } from './meta';
import { nth } from '../../../../../../../core/platform/present';

type Doc = SpecKitDocument;
type Args = Readonly<Record<string, unknown>>;

/* the most of a document one reading gives */
const MOST_READ = 40_000;
const FEATURE = {
  type: 'string',
  description: 'The feature, by its number, as 012, or its folder, as specs/012-outage-map.',
} as const;

/* what is read of the project before a function runs: what it is made of, and the texts the function asks for */
interface Prepared {
  readonly project: Project;
  readonly texts: ReadonlyMap<string, string>;
}
const words = new TextDecoder();
const prepared = (context: AgentContext | undefined): Prepared => context?.prepared as Prepared;

/* the project the file names, from the files beside it */
async function projectBeside(doc: Doc, files: AgentFiles): Promise<Project> {
  const root = rootOf(doc);
  const under = (folder: string): string => (root ? `${root}/${folder}` : folder);
  const found = await Promise.all(
    [under('.specify/memory'), under('specs')].map(async folder => (await files.under?.(folder).catch(() => [])) ?? []),
  );
  return projectOf(found.flat(), root);
}
/* a function that reads the project, and of it the texts of the files it names */
const reading = (
  one: AgentFunction<Doc>,
  paths: (project: Project, args: Args) => ReadonlyArray<string | undefined>,
): AgentFunction<Doc> => ({
  ...one,
  prepares: async (doc, args, files): Promise<Prepared> => {
    const project = await projectBeside(doc, files);
    const texts = new Map<string, string>();
    for (const path of paths(project, args)) {
      if (path) {
        texts.set(path, words.decode(await files.bytes(path)));
      }
    }
    return { project, texts };
  },
});

/* the feature named, by its number, its folder or the name of its folder */
function featureOf(project: Project, args: Args): Feature {
  const named = textArg(args, 'feature');
  const found = project.features.filter(
    one =>
      one.folder === named ||
      one.folder.endsWith(`/${named}`) ||
      (/^\d+$/.test(named) && Number(one.number) === Number(named)),
  );
  if (found.length === 1) {
    return nth(found, 0);
  }
  throw new Error(
    found.length
      ? `${found.length} features have that number: name one by its folder, as ${found.map(one => one.folder).join(' or ')}.`
      : `No feature is called "${named}": list_features lists them.`,
  );
}
/* the documents asked for: those of a feature by their names in it or their tabs, or one of the project */
function pathOf(project: Project, args: Args): string {
  const named = textArg(args, 'document');
  if (!textArg(args, 'feature', true)) {
    const all = [project.constitution, ...project.memory, ...project.others].filter(one => one !== undefined);
    const found = all.find(path => path === named || path.endsWith(`/${named}`));
    if (!found) {
      throw new Error(`The project has no document "${named}". It has: ${all.join(', ') || 'none'}.`);
    }
    return found;
  }
  const feature = featureOf(project, args);
  const lower = named.toLowerCase();
  const found = feature.documents.find(
    one => one.path === named || one.name === named || one.tab.toLowerCase() === lower,
  );
  if (!found) {
    throw new Error(
      `${feature.folder} has no document "${named}". It has: ${feature.documents.map(one => one.name).join(', ')}.`,
    );
  }
  return found.path;
}
const tasksOf = (feature: Feature, texts: ReadonlyMap<string, string>): TaskFile | undefined => {
  const text = feature.tasks && texts.get(feature.tasks);
  return text === undefined ? undefined : readTasks(text);
};
const progress = (tasks: TaskFile | undefined): string =>
  tasks?.tasks.length ? `, ${tasks.tasks.filter(one => one.done).length} of ${tasks.tasks.length} tasks done` : '';

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  reading(
    fn(
      'list_features',
      'Lists the features of the Spec Kit project, each with its stage, how many of its tasks are done, and its documents; and the documents of the project itself.',
      {},
      [],
      (_doc, _args, context) => {
        const { project, texts } = prepared(context);
        const own = [project.constitution, ...project.memory, ...project.others].filter(Boolean);
        return {
          said: [
            `Features (${project.features.length}):`,
            ...project.features.map(one => {
              const tasks = tasksOf(one, texts);
              return `- ${one.number} ${one.named}${one.group ? ` (${one.group})` : ''}: ${STAGES[stageOf(one, tasks)]}${progress(tasks)}; ${one.folder}: ${one.documents.map(document => document.name).join(', ')}`;
            }),
            `Documents of the project: ${own.join(', ') || 'none'}.`,
          ].join('\n'),
        };
      },
    ),
    project => project.features.map(one => one.tasks),
  ),
  reading(
    fn(
      'read_feature',
      'Reads a document of a feature, as its specification, its plan or a contract; or, without a feature, a document of the project, as its constitution.',
      {
        feature: FEATURE,
        document: {
          type: 'string',
          description: 'The document, by its name, as spec.md, plan.md or contracts/api.md, or by its path.',
        },
      },
      ['document'],
      (_doc, args, context) => {
        const { project, texts } = prepared(context);
        const path = pathOf(project, args);
        const text = texts.get(path) ?? '';
        const status = headOf(text).status;
        return {
          said: [
            `${path}${status ? `, status ${status}` : ''}:`,
            '',
            text.slice(0, MOST_READ),
            text.length > MOST_READ ? `\n… and ${text.length - MOST_READ} characters more.` : '',
          ].join('\n'),
        };
      },
    ),
    (project, args) => [pathOf(project, args)],
  ),
  reading(
    fn(
      'list_tasks',
      'Lists the tasks of a feature by phase, each with whether it is done.',
      { feature: FEATURE, open: { type: 'boolean', description: 'true lists only the tasks that are not done yet.' } },
      ['feature'],
      (_doc, args, context) => {
        const { project, texts } = prepared(context);
        const feature = featureOf(project, args);
        const tasks = tasksOf(feature, texts);
        if (!tasks) {
          return {
            said: `${feature.folder} has no tasks yet: it is ${STAGES[stageOf(feature, undefined)].toLowerCase()}.`,
          };
        }
        const listed = tasks.tasks.filter(one => args.open !== true || !one.done);
        return {
          said: [
            `${feature.folder}${progress(tasks)}:`,
            ...tasks.phases.flatMap((phase, at) => {
              const its = listed.filter(one => one.phase === at);
              return its.length
                ? [phase.title || 'Tasks', ...its.map(one => `- [${one.done ? 'x' : ' '}] ${one.written}`)]
                : [];
            }),
          ].join('\n'),
        };
      },
    ),
    (project, args) => [featureOf(project, args).tasks],
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'spec_kit',
  about:
    'A Spec Kit shows the features of a GitHub Spec Kit project: each a folder under specs/ with a specification, a plan and tasks. You read it, and change nothing in it: no task is ticked and no document is written through it. list_features gives an overview.',
  read: source => source,
  write: doc => doc,
  describe: doc =>
    `It shows the Spec Kit project in ${rootOf(doc) || 'the folder it is in'}: list_features, read_feature and list_tasks read it.`,
  functions: withMeta(functions, meta),
};
