/* The example data as a seed: the Atlas Platform of an energy utility, with its user, its projects, its git log and the
   text of everything in it. Every example name, number and text is in the YAML files of this folder and nowhere else:
   the build reads them into gen/data.ts, and this module turns them into the messages of the contract. An item is named
   in the files by the name it has in solution.yaml, and gets its id here. */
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
  TextDocument,
} from '../../documents';
import { Author } from '../../gen/adp/storage/v1/agent_pb';
import type { KeptProjectSchema } from '../../gen/adp/storage/v1/kept_pb';
import type { ItemSchema } from '../../gen/adp/storage/v1/solution_pb';
import type { Item } from '../../gen/adp/storage/v1/solution_pb';
import { Severity as ProblemSeverity } from '../../gen/adp/storage/v1/status_pb';
import { shortGuidOf } from '../../ids';
import { SETTINGS_FILE, slug, USER_SETTINGS_FILE } from '../../rules';
import type { ProjectState, World } from '../common/server/core';
import { settingsText } from '../common/server/files';
import { childrenOf, disk, kindOf, parentOf } from '../common/server/project';
import type { Seed } from '../common/server/seed';
import { data } from './gen/data';
import { knowledge } from './knowledge';
import type { Choice, Severity } from './shape';
import { at, entityId, fill, gitOf, start, workbenchOf } from './start';

const {
  workspace,
  solution,
  git,
  status,
  workbench,
  agent,
  flows,
  ontology,
  schemas,
  pages,
  dashboards,
  forms,
  checks,
  documents,
  code,
  files,
  graphs,
  geo,
} = data;

type ItemInit = MessageInitShape<typeof ItemSchema>;

const severityOf: Record<Severity, ProblemSeverity> = {
  error: ProblemSeverity.ERROR,
  warning: ProblemSeverity.WARNING,
  info: ProblemSeverity.INFO,
};

/* what a choice comes to for an item, by the name the item started with */
function pick<T extends string | boolean | string[]>(choice: Choice<T>, was: string): T {
  return typeof choice === 'object' && !Array.isArray(choice) ? (at(choice.items, was) ?? choice.otherwise) : choice;
}

const projectId = (name: string): string => shortGuidOf('project/' + name);
/* the one project that opens */
const OPENS = projectId(workspace.opens);

const STARTED = start(solution, ontology.models);
/* what the project overview says of the one project that opens: counted, so it agrees with what validation counts */
const count = (is: (item: ItemInit) => boolean): string => String(STARTED.items.filter(is).length);
const COUNTED = {
  areas: count(item => item.kind === 'area'),
  items: count(item => !!item.parentId && item.kind !== 'entity'),
  links: count(item => !!item.link),
};
/* the name an item had when the example was made: what it holds is looked up by that name, so renaming an item does not
   change what it holds */
const first = (item: Item): string => STARTED.names.get(item.id) ?? '';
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
      path: solution.path,
      suggestedLink: { repository: link.repository, ref: link.refs[0], refs: link.refs },
      suggestedLinkName: link.name,
      suggestedLinkParentId: id(link.under),
    },
    levels: { revision: 1, levels },
    git: gitOf(git, id),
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

/* the text an editor shows for an item: a source file of an application by its name on disk, the others by their name
   or their kind */
function codeText(item: Item, world: World): string {
  if (item.fresh) return '';
  if (item.kind === 'csharp' || item.kind === 'python' || item.kind === 'typescript')
    return at(files.texts, disk(world, item)) ?? '';
  return (
    at(code.items, first(item)) ??
    fill(at(code.kinds, item.kind) ?? code.otherwise, { name: item.name, slug: slug(item.name) })
  );
}

/* one section of a portal page, as it will look on that page */
function section(type: SectionType, item: Item): string {
  const was = first(item);
  const sectionData = pages.sections[type];
  return fill(
    fill(
      sectionData.html,
      Object.fromEntries(Object.entries(sectionData.parts ?? {}).map(([part, choice]) => [part, pick(choice, was)])),
    ),
    { name: item.name },
    true,
  );
}
function pageDocument(state: ProjectState, item: Item): PageDocument {
  const was = first(item);
  const types = item.fresh ? pages.otherwise : (at(pages.items, was) ?? pages.otherwise);
  const library = state.items.get(idOf(state, pages.library.item));
  const own = state.items.get(idOf(state, pages.library.own.item));
  const of = (from: Item | undefined, kind: string): string[] =>
    from
      ? childrenOf(state, from)
          .filter(item => item.kind === kind)
          .map(item => item.name)
      : [];
  const sections = types.map((type): PageSection => {
    const sectionData = pages.sections[type];
    const unbound = !!at(pages.unbound.sections, was)?.includes(type);
    /* a section that is a component of the project is called what that item is called now */
    const component = sectionData.component ? state.items.get(idOf(state, sectionData.component)) : undefined;
    return {
      type,
      name: component?.name ?? sectionData.name,
      ...(component ? { component: component.id } : {}),
      html: section(type, item),
      unbound,
      binding: unbound ? pages.unbound.binding : sectionData.binding,
      refresh: sectionData.refresh,
    };
  });
  return {
    sections,
    components: [...of(library, pages.library.kind), ...pages.library.more, ...of(own, pages.library.own.kind)],
    from: fill(pages.library.from, { ref: library?.link?.ref ?? '' }),
  };
}

function ontologyDocument(state: ProjectState, item: Item): OntologyDocument {
  const model = item.fresh ? undefined : at(ontology.models, first(item));
  const doc: OntologyDocument = { entities: {}, relations: [] };
  if (!model) return doc;
  const id = (name: string): string => entityId(item.id, name);
  for (const entity of model.entities)
    if (state.items.has(id(entity.name)))
      doc.entities[id(entity.name)] = {
        attrs: [...entity.attrs],
        x: entity.x,
        y: entity.y,
        ...(entity.definedIn ? { ext: entity.definedIn } : {}),
      };
  doc.relations = model.relations
    .filter(relation => state.items.has(id(relation.from)) && state.items.has(id(relation.to)))
    .map(relation => [id(relation.from), id(relation.to), relation.label]);
  return doc;
}

function formDocument(state: ProjectState, item: Item): FormDocument {
  const was = first(item);
  const parts = { name: item.name, slug: slug(item.name) };
  return {
    sections: (at(forms.kinds, item.kind) ?? forms.otherwise).map(section => [
      section.title,
      section.fields.map(([label, type, value]): FormField => {
        const picked = pick(value, was);
        /* a reference names an item, and gets that item's id when the form is read */
        if (type === 'ref') return [label, 'ref', picked as string, idOf(state, picked as string)];
        return [label, type, typeof picked === 'string' ? fill(picked, parts) : picked] as FormField;
      }),
    ]),
  };
}

function textDocument(state: ProjectState, item: Item): TextDocument {
  const folder = parentOf(state, item)?.name ?? '';
  const parts = { name: item.name, folder };
  if (item.fresh) return { html: fill(documents.fresh, parts, true) };
  return {
    html: at(documents.items, first(item)) ?? fill(at(documents.folders, folder) ?? documents.otherwise, parts, true),
  };
}

export const example: Seed = {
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
      name: workspace.opens,
      about: workspace.example.about,
      icon: workspace.example.icon,
      parts: workspace.example.parts,
      summary: fill(workspace.projects.find(project => project.name === workspace.opens)?.about ?? '', COUNTED),
      opened,
      document: (state, item, world) => example.document(state, item, world),
      file: (state, owner, path, world) => example.file(state, owner, path, world),
    },
    knowledge,
  ],

  document(state, item, world) {
    const tool = kindOf(world, item).tool;
    const was = first(item);
    if (tool === 'flow')
      return JSON.stringify(
        item.fresh
          ? { nodes: [], edges: [] }
          : (at(flows.items, was) ?? at(flows.kinds, item.kind) ?? { nodes: [], edges: [] }),
      );
    if (tool === 'onto') return JSON.stringify(ontologyDocument(state, item));
    if (tool === 'schema')
      return JSON.stringify({
        fields: item.fresh ? [] : (at(schemas.items, was) ?? schemas.otherwise),
        settings: {
          format: pick(schemas.settings.format, was),
          version: schemas.settings.version,
          compat: schemas.settings.compat,
        },
        usedBy: (at(schemas.usedBy, was) ?? []).map(name => idOf(state, name)).filter(Boolean),
      } satisfies SchemaDocument);
    if (tool === 'page') return JSON.stringify(pageDocument(state, item));
    if (tool === 'dash')
      return JSON.stringify({
        note: dashboards.note,
        ...(at(dashboards.items, was) ?? dashboards.items[dashboards.otherwise]),
      } satisfies DashboardDocument);
    if (tool === 'form') return JSON.stringify(formDocument(state, item));
    if (tool === 'check')
      return JSON.stringify({
        rows: item.fresh ? [] : (at(checks.items, was) ?? at(checks.kinds, item.kind) ?? []),
        lastRun: checks.lastRun,
      } satisfies CheckDocument);
    if (tool === 'doc') return JSON.stringify(textDocument(state, item));
    if (tool === 'code') return codeText(item, world);
    /* a knowledge graph and what is in it, with every item it names given as that item's id; an item that is gone is
       no longer named */
    const graph = item.fresh
      ? undefined
      : tool === 'kgraph'
        ? at(graphs.graphs, was)
        : tool === 'graphview'
          ? at(graphs.views, was)
          : tool === 'graphquery'
            ? at(graphs.queries, was)
            : undefined;
    if (graph !== undefined)
      return JSON.stringify(graph, (key, value: unknown) =>
        key === 'link' && typeof value === 'string' ? idOf(state, value) || undefined : value,
      );
    /* GeoJSON data as it is, and a map view with the data of every layer given as the id of the item that holds it */
    if (!item.fresh && tool === 'geodata') {
      const set = at(geo.sets, was);
      if (set !== undefined) return JSON.stringify(set);
    }
    if (!item.fresh && tool === 'geomap') {
      const map = at(geo.maps, was);
      if (map !== undefined)
        return JSON.stringify(map, (key, value: unknown) =>
          key === 'data' && typeof value === 'string' ? idOf(state, value) || undefined : value,
        );
    }
    return '';
  },

  file(state, owner, path, world) {
    const name = path.split('/').pop() ?? path;
    const holds = at(files.holds, name) ?? '';
    const text = at(files.texts, name);
    const parts = { file: name, name: owner.name, id: owner.id, kind: kindOf(world, owner).type };
    if (text !== undefined)
      return { text, holds, syntax: /\.(cs|py|sql|tsx?|js|css|md)$/.test(name) ? '' : 'settings' };
    if (name === SETTINGS_FILE) return { text: settingsText(world, state, owner, false), holds };
    if (name === USER_SETTINGS_FILE) return { text: settingsText(world, state, owner, true), holds };
    return { text: fill(name.endsWith('.sql') ? files.sql : files.otherwise, parts), holds };
  },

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
