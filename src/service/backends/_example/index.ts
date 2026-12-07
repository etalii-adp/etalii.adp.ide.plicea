/* The example data as a seed: the Atlas Platform of an energy utility, with its user, its projects, its git log and the
   text of everything in it. The project itself is the files of examples/, read as any program reads a project on disk;
   what the showcase draws around it (the workspace, the log, what validation found, the window, the conversations) is
   in the YAML files of this folder. The build reads the YAML files into gen/data.ts and the examples into a module per
   folder of them (gen/examples/), which load.ts loads when a seed is asked for; this module turns them into the
   messages of the contract. The YAML files name an item by the name it has in the example. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import type {
  CheckDocument,
  DashboardDocument,
  FormDocument,
  FormField,
  OntologyDocument,
  PageDocument,
  PageSection,
  SchemaDocument,
  SectionType,
} from '../../../storage/documents';
import { Author } from '../../../storage/gen/adp/storage/v1/agent_pb';
import type { KeptProjectSchema } from '../../../storage/gen/adp/storage/v1/kept_pb';
import type { Item } from '../../../storage/gen/adp/storage/v1/solution_pb';
import { Severity as ProblemSeverity } from '../../../storage/gen/adp/storage/v1/status_pb';
import { shortGuidOf } from '../../../storage/ids';
import { slug } from '../../../storage/rules';
import { STARTERS } from '../../tools/adp/tools-starters';
import type { ProjectState, World } from '../common/server/core';
import { kindOf, parentOf } from '../common/server/project';
import type { Seed } from '../common/server/seed';
import type { ExampleFiles } from './bundle';
import { data } from './gen/data';
import { knowledgeOf } from './knowledge';
import { examplesIn } from './load';
import { started } from './project';
import { aroundOf, library, reading } from './reading';
import type { Severity } from './shape';
import { at, fill, gitOf, logOf, workbenchOf } from './start';

const { workspace, git, status, workbench, agent, flows, schemas, pages, dashboards, forms, checks, documents, code } =
  data;
const { files } = data;

const severityOf: Record<Severity, ProblemSeverity> = {
  error: ProblemSeverity.ERROR,
  warning: ProblemSeverity.WARNING,
  info: ProblemSeverity.INFO,
};

const projectId = (name: string): string => shortGuidOf('project/' + name);
/* the one project that opens */
const OPENS = projectId(workspace.opens);

/* the seed, from the files of the examples */
function seedOf(examples: ExampleFiles): Seed {
  /* a picture is a file beside the elements as any other file is, and is no text (spec 107) */
  const pictured = Object.fromEntries(Object.keys(examples.pictures ?? {}).map(path => [path, '']));
  const STARTED = started(
    { ...examples.files, ...pictured },
    workspace.examples.opens,
    aroundOf(git.refs, examples.pages),
  );
  /* what the project overview says of the one project that opens: counted, so it agrees with what validation counts */
  const count = (is: (item: (typeof STARTED.items)[number]) => boolean): string =>
    String(STARTED.items.filter(is).length);
  const COUNTED = {
    areas: count(item => item.kind === 'area'),
    items: count(item => !!item.parentId && item.kind !== 'entity'),
    links: count(item => !!item.link),
  };
  /* the id of the item that had a name in the example, if it is still there */
  const idOf = (state: ProjectState, name: string): string => {
    const id = STARTED.byName.get(name);
    return id && state.items.has(id) ? id : '';
  };

  function opened(): MessageInitShape<typeof KeptProjectSchema> {
    const { items, levels, byName } = STARTED;
    const id = (name: string): string => byName.get(name) ?? '';
    const link = workspace.suggestedLink;
    return {
      solution: {
        revision: 1,
        rootId: items[0].id,
        items,
        path: STARTED.path,
        root: STARTED.root,
        suggestedLink: { repository: link.repository, ref: link.refs[0], refs: link.refs },
        suggestedLinkName: link.name,
        suggestedLinkParentId: id(link.under),
      },
      levels: { revision: 1, levels },
      git: gitOf(git, id),
      log: logOf(git, id),
      status: {
        revision: 1,
        problems: status.problems.map(problem => ({
          severity: severityOf[problem.severity],
          message: problem.message,
          itemId: id(problem.item),
        })),
        environments: status.environments,
        defaultRunId: id(status.defaultRun),
      },
      workbench: workbenchOf(workbench, id),
      contentRevision: 1,
      agent: {
        revision: 1,
        conversations: agent.conversations.map((conversation, index) => {
          const messages = conversation.messages.map((message, i) => ({
            id: shortGuidOf(`agent/${index}/${i}`),
            author: message.author === 'user' ? Author.USER : Author.AGENT,
            text: message.text,
            time: message.time,
            itemIds: (message.items ?? []).map(id).filter(Boolean),
            steps: message.steps ?? [],
          }));
          return {
            about: {
              id: shortGuidOf(`agent/${index}`),
              title: conversation.title,
              day: conversation.day,
              time: conversation.time,
              messages: messages.length,
              last: cutLine(conversation.messages.at(-1)!.text),
            },
            messages,
          };
        }),
      },
    };
  }
  /* the start of a text, as a list of conversations shows what was said last */
  const cutLine = (text: string): string => {
    const line = text.replace(/\s+/g, ' ');
    return line.length > 90 ? line.slice(0, line.lastIndexOf(' ', 90)) + '…' : line;
  };

  /* one section of a portal page nobody wrote yet, as page.html has it: an element with the id its line names it by,
     around what the section shows on that page */
  function section(type: SectionType, item: Item, id: string): string {
    const sectionData = pages.sections[type];
    const shows = fill(fill(sectionData.html, sectionData.parts ?? {}), { name: item.name }, true);
    return `<section id="${id}">${shows}</section>`;
  }
  function pageDocument(state: ProjectState, item: Item): PageDocument {
    const sections = pages.otherwise.map((type): PageSection => {
      const sectionData = pages.sections[type];
      /* a section that is a component of the project is called what that item is called now */
      const component = sectionData.component ? state.items.get(idOf(state, sectionData.component)) : undefined;
      /* its id is made of what its kind of section is called, which no other section of such a page is */
      const id = slug(sectionData.name);
      return {
        id,
        type,
        name: component?.name ?? sectionData.name,
        ...(component ? { component: component.id } : {}),
        html: section(type, item, id),
        binding: sectionData.binding,
        refresh: sectionData.refresh,
      };
    });
    /* with the style sheet a new page starts with */
    return { sections, ...library(state, STARTED), css: (STARTERS.page(item.name) as PageDocument).css };
  }
  function formDocument(state: ProjectState, item: Item): FormDocument {
    const parts = { name: item.name, slug: slug(item.name) };
    return {
      sections: (at(forms.kinds, item.kind) ?? forms.otherwise).map(section => [
        section.title,
        section.fields.map(([label, type, value]): FormField => {
          /* a reference names an item, and gets that item's id when the form is read */
          if (type === 'ref') return [label, 'ref', value as string, idOf(state, value as string)];
          return [label, type, typeof value === 'string' ? fill(value, parts) : value] as FormField;
        }),
      ]),
    };
  }
  /* the text of a document whose tool reads its file's text as it is: Markdown */
  function textDocument(state: ProjectState, item: Item): string {
    const folder = parentOf(state, item)?.name ?? '';
    const parts = { name: item.name, folder };
    if (item.fresh) return fill(documents.fresh, parts, 'markdown');
    return fill(at(documents.folders, folder) ?? documents.otherwise, parts, 'markdown');
  }
  /* What an item that is in no example starts with: one that was just made, and one a linked repository brought. */
  function unwritten(state: ProjectState, item: Item, world: World): string {
    const tool = kindOf(world, item).tool;
    if (tool === 'flow')
      return JSON.stringify(
        item.fresh ? { nodes: [], edges: [] } : (at(flows.kinds, item.kind) ?? { nodes: [], edges: [] }),
      );
    if (tool === 'onto') return JSON.stringify({ entities: {}, relations: [] } satisfies OntologyDocument);
    if (tool === 'schema')
      return JSON.stringify({
        fields: item.fresh ? [] : schemas.otherwise,
        settings: schemas.settings,
        usedBy: [],
      } satisfies SchemaDocument);
    if (tool === 'page') return JSON.stringify(pageDocument(state, item));
    if (tool === 'dash')
      return JSON.stringify({ note: dashboards.note, ...dashboards.otherwise } satisfies DashboardDocument);
    if (tool === 'form') return JSON.stringify(formDocument(state, item));
    if (tool === 'check')
      return JSON.stringify({
        rows: item.fresh ? [] : (at(checks.kinds, item.kind) ?? []),
        lastRun: checks.lastRun,
      } satisfies CheckDocument);
    if (kindOf(world, item).text) return textDocument(state, item);
    if (tool === 'code')
      return item.fresh || item.kind === 'csharp' || item.kind === 'python' || item.kind === 'typescript'
        ? ''
        : fill(at(code.kinds, item.kind) ?? code.otherwise, { name: item.name, slug: slug(item.name) });
    return '';
  }

  const READING = reading(
    STARTED,
    unwritten,
    (_state, owner, path, world) => {
      const name = path.split('/').pop() ?? path;
      const parts = { file: name, name: owner.name, id: owner.id, kind: kindOf(world, owner).type };
      return {
        text: fill(name.endsWith('.sql') ? files.sql : files.otherwise, parts),
        holds: at(files.holds, name) ?? '',
      };
    },
    examples.pictures,
  );

  return {
    version: workspace.version,
    workspace: workspace.workspace,
    user: {
      id: shortGuidOf('user/' + workspace.user.email.split('@')[0]),
      name: workspace.user.name,
      email: workspace.user.email,
      initials: workspace.user.initials,
    },
    password: workspace.password,
    answerMs: workspace.answerMs,
    providers: workspace.providers,
    projects: workspace.projects.map(project => {
      const opens = projectId(project.name) === OPENS;
      return {
        id: projectId(project.name),
        name: project.name,
        initials: project.initials,
        colour: project.colour,
        path: project.path,
        branch: project.branch,
        about: opens ? fill(project.about, COUNTED) : project.about,
        opened: project.opened,
        asset: project.asset,
        errors: opens ? status.problems.filter(problem => problem.severity === 'error').length : 0,
      };
    }),
    lastOpenedId: OPENS,
    project: about => (about.id === OPENS ? opened() : fill(workspace.closed, { name: workspace.opens })),
    /* the project that opens is an example to make a copy of as well, and beside it there is the one of knowledge
       management */
    examples: [
      {
        id: workspace.example.id,
        folder: workspace.examples.opens,
        name: workspace.opens,
        about: workspace.example.about,
        icon: workspace.example.icon,
        parts: workspace.example.parts,
        summary: fill(workspace.projects.find(project => project.name === workspace.opens)?.about ?? '', COUNTED),
        opened,
        ...READING,
      },
      knowledgeOf(examples),
    ],
    ...READING,

    suggestedLink: {
      repository: workspace.suggestedLink.repository,
      name: workspace.suggestedLink.name,
      refs: workspace.suggestedLink.refs,
    },
    repository: () => ({
      icon: workspace.linkedRepository.icon,
      refs: [...workspace.linkedRepository.refs],
      items: workspace.linkedRepository.items.map(i => ({ ...i })),
    }),
    sinceFetch: workspace.sinceFetch,
    environment: workspace.environment,
  };
}

/* The example data as the seed of a storage in the page: the examples are loaded first, each from the module of its
   own the build wrote, so a page that starts from another storage loads none of them. */
let seeded: Promise<Seed> | undefined;
export const exampleSeed = (): Promise<Seed> =>
  (seeded ??= examplesIn([workspace.examples.opens, data.knowledge.project.folder]).then(seedOf));
