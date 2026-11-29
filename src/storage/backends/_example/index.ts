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
import { ChangeState, RefKind } from '../../gen/adp/storage/v1/git_pb';
import type { KeptProjectSchema } from '../../gen/adp/storage/v1/kept_pb';
import { ViewMode, type LevelSchema } from '../../gen/adp/storage/v1/levels_pb';
import type { ItemSchema } from '../../gen/adp/storage/v1/solution_pb';
import type { Item } from '../../gen/adp/storage/v1/solution_pb';
import { Severity as ProblemSeverity } from '../../gen/adp/storage/v1/status_pb';
import { gitHashOf, shortGuidOf } from '../../ids';
import type { ProjectState, World } from '../common/server/core';
import { childrenOf, disk, kindOf, levelOf, parentOf, showsAll, slug, viewOf } from '../common/server/project';
import type { Seed } from '../common/server/seed';
import { data } from './gen/data';
import type { Change, Choice, ItemData, Severity } from './shape';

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
} = data;

type ItemInit = MessageInitShape<typeof ItemSchema>;
type LevelInit = MessageInitShape<typeof LevelSchema>;

const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (text: unknown): string => String(text).replace(/[&<>"]/g, character => entities[character]);
const stateOf: Record<Change, ChangeState> = { modified: ChangeState.MODIFIED, added: ChangeState.ADDED };
const severityOf: Record<Severity, ProblemSeverity> = {
  error: ProblemSeverity.ERROR,
  warning: ProblemSeverity.WARNING,
  info: ProblemSeverity.INFO,
};
const refKindOf = { local: RefKind.LOCAL, remote: RefKind.REMOTE, tag: RefKind.TAG };

/* what a file has under a name, if it has that name itself */
const at = <T>(under: Partial<Record<string, T>>, name: string): T | undefined =>
  Object.hasOwn(under, name) ? under[name] : undefined;
/* a text with every part between {{ and }} filled in; a part nothing is known of stays as it is. Where the text is
   HTML, what is filled in is escaped. */
const fill = (text: string, parts: Record<string, string>, html = false): string =>
  text.replace(/\{\{(\w+)\}\}/g, (all, part: string) =>
    Object.hasOwn(parts, part) ? (html ? esc(parts[part]) : parts[part]) : all,
  );
/* what a choice comes to for an item, by the name the item started with */
function pick<T extends string | boolean | string[]>(choice: Choice<T>, was: string): T {
  return typeof choice === 'object' && !Array.isArray(choice) ? (at(choice.items, was) ?? choice.otherwise) : choice;
}

const projectId = (name: string): string => shortGuidOf('project/' + name);
/* the one project that opens */
const OPENS = projectId(workspace.opens);

/* a moment some days ago at a time of day, as the contract writes a moment */
function daysAgo(days: number, time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  const at = new Date();
  at.setDate(at.getDate() - days);
  at.setHours(hours, minutes, 0, 0);
  return at.toISOString();
}

/* The hierarchy as it starts: every item with an id made from its place, so it has the same id on every load. Each
   ontology model carries its entity types as child items, so the hierarchy and the diagram show the same things. */
interface Start {
  items: ItemInit[];
  levels: LevelInit[];
  names: Map<string, string>;
  byName: Map<string, string>;
}
function start(): Start {
  const items: ItemInit[] = [];
  const levels: LevelInit[] = [];
  const models: ItemInit[] = [];
  const adopt = (from: ItemData, parentId: string, place: string): string => {
    const id = shortGuidOf(place);
    const item: ItemInit = {
      id,
      name: from.name,
      kind: from.kind,
      parentId,
      container: !!from.children,
      icon: from.icon ?? '',
      accepts: from.accepts ?? [],
      file: from.file ?? '',
      files: from.files ?? [],
      ignoredFiles: from.ignoredFiles ?? [],
    };
    if (from.link)
      item.link = {
        repository: from.link.repository,
        ref: from.link.ref,
        refs: from.link.refs,
        resolved: gitHashOf(from.link.ref + from.name),
      };
    items.push(item);
    const childData = from.children ?? [];
    const children = childData.map(child => adopt(child, id, place + '/' + child.name));
    /* a flow and a place on the canvas name a child of this level */
    const child = (name: string): string => {
      const i = childData.findIndex(child => child.name === name);
      if (i < 0) throw new Error(`solution.yaml: ${from.name} has no child ${name}`);
      return children[i];
    };
    item.children = children;
    item.flows = (from.flows ?? []).map(flow => ({ fromId: child(flow.from), toId: child(flow.to) }));
    if (from.view || from.layout || from.notes)
      levels.push({
        itemId: id,
        view:
          from.view === 'files' ? ViewMode.FILES : from.view === 'logical' ? ViewMode.LOGICAL : ViewMode.UNSPECIFIED,
        layout: (from.layout ?? []).map(place => ({ itemId: child(place.item), x: place.x, y: place.y })),
        notes: (from.notes ?? []).map((note, i) => ({
          id: shortGuidOf(`${place}/note/${i}`),
          box: { x: note.x, y: note.y, width: note.width, height: note.height },
          colour: note.colour,
          text: note.text.trimEnd(),
          author: note.author,
          addedAt: daysAgo(note.days, note.time),
        })),
      });
    if (from.kind === 'ontology') models.push(item);
    return id;
  };
  adopt(solution.root, '', solution.key);
  for (const model of models) {
    const made = (at(ontology.models, model.name!)?.entities ?? []).map((entity): ItemInit => ({
      id: entityId(model.id!, entity.name),
      name: entity.name,
      kind: 'entity',
      parentId: model.id,
      icon: entity.definedIn ? 'link' : '',
    }));
    model.container = true;
    model.accepts = ['entity'];
    model.children = made.map(item => item.id!);
    items.push(...made);
  }
  const names = new Map(items.map(item => [item.id!, item.name!]));
  const byName = new Map<string, string>();
  for (const listed of items) if (!byName.has(listed.name!)) byName.set(listed.name!, listed.id!);
  return { items, levels, names, byName };
}
const entityId = (modelId: string, name: string): string => shortGuidOf('entity/' + modelId + '/' + name);

const STARTED = start();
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
    git: {
      revision: 1,
      branch: git.branch,
      upstream: git.upstream,
      ahead: git.ahead,
      behind: git.behind,
      fetched: git.fetched,
      people: git.people,
      suggestedMessage: git.suggestedMessage,
      refs: git.refs.map(ref => ({
        name: ref.name,
        label: ref.name.replace(/^origin\//, ''),
        kind: refKindOf[ref.kind],
        hash: ref.at,
      })),
      commits: git.commits.map(commit => ({
        hash: commit.hash,
        lane: commit.lane,
        parents: commit.parents,
        message: commit.message,
        author: commit.author,
        when: commit.when,
        days: commit.days,
        touched: commit.touched.map(touched => ({ itemId: id(touched.item), state: stateOf[touched.state] })),
      })),
      changes: git.changes.map(change => ({
        itemId: id(change.item),
        files: change.files.map(file => ({ path: file.path, state: stateOf[file.state] })),
      })),
      items: git.items.map(item => ({
        itemId: id(item.item),
        state: stateOf[item.state],
        lastAuthor: item.lastAuthor,
        lastDays: item.lastDays,
      })),
    },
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
    workbench: {
      selectedId: id(workbench.selected),
      documentId: id(workbench.document),
      tabIds: workbench.tabs.map(id),
      expandedIds: workbench.expanded.map(id),
    },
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

/* the text of a level's .adp file, or of its .user.adp file */
function adpText(state: ProjectState, owner: Item, world: World, user: boolean): string {
  const children = childrenOf(state, owner);
  return user
    ? `# Your personal overrides for ${owner.name}. Ignored by git, so they stay on this computer.\nview: ${viewOf(state, owner) === ViewMode.FILES ? 'files' : 'logical'}\nshowAllFiles: ${showsAll(state, owner)}\ncanvas:\n  layout:\n${
        children
          .slice(0, 3)
          .map((child, i) => `    ${child.id}: { x: ${i * 300 + 40}, y: ${(i % 2) * 120 + 20} }   # ${child.name}`)
          .join('\n') || '    {}'
      }`
    : `# Shared settings for ${owner.name}. Committed with the project.\nid: ${owner.id}\nname: "${owner.name}"\nkind: ${kindOf(world, owner).type}\nicon: ${owner.icon || kindOf(world, owner).icon}\nview: logical            # logical or files\nshowAllFiles: false\n${owner.link ? `link:\n  repository: "${owner.link.repository}"\n  ref: "${owner.link.ref}"\n` : ''}children:\n${children.map(child => `  - id: ${child.id}            # ${child.name}`).join('\n') || '  []'}\ncanvas:\n  layout:\n${children.map((child, i) => `    ${child.id}: { x: ${(i % 3) * 300}, y: ${Math.floor(i / 3) * 210} }`).join('\n') || '    {}'}${notesText(state, owner)}`;
}
/* the notes of a level as its .adp file holds them: the text of each as the Markdown it is */
function notesText(state: ProjectState, owner: Item): string {
  const notes = levelOf(state, owner.id)?.notes ?? [];
  return notes.length
    ? '\n  notes:\n' +
        notes
          .map(
            note =>
              `    - id: ${note.id}\n      by: "${note.author}"\n      at: ${note.addedAt}\n      colour: ${note.colour}\n      box: { x: ${note.box?.x ?? 0}, y: ${note.box?.y ?? 0}, width: ${note.box?.width ?? 0}, height: ${note.box?.height ?? 0} }\n      text: |\n${note.text
                .split('\n')
                .map(line => '        ' + line)
                .join('\n')}`,
          )
          .join('\n')
    : '';
}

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
    return '';
  },

  file(state, owner, path, world) {
    const name = path.split('/').pop() ?? path;
    const holds = at(files.holds, name) ?? '';
    const text = at(files.texts, name);
    const parts = { file: name, name: owner.name, id: owner.id, kind: kindOf(world, owner).type };
    if (text !== undefined)
      return { text, holds, syntax: /\.(cs|py|sql|tsx?|js|css|md)$/.test(name) ? '' : 'settings' };
    if (name === '.adp') return { text: adpText(state, owner, world, false), holds };
    if (name === '.user.adp') return { text: adpText(state, owner, world, true), holds };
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
