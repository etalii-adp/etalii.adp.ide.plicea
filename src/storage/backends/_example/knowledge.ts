/* The knowledge management example: a second project, in examples/, which the New Project wizard offers to make a copy
   of. It shows the tools of knowledge management on one subject, each leading to the others: in its files an element
   names the item it leads to by that item's id. What is around it is in the YAML files of knowledge/. */
import type { KnowledgeTableDocument, TextDocument } from '../../documents';
import type { ProjectState } from '../common/server/core';
import { plainFile } from '../common/server/files';
import { kindOf } from '../common/server/project';
import type { Example } from '../common/server/seed';
import { data } from './gen/data';
import { started } from './project';
import { aroundOf, naming, reading } from './reading';
import { fill, gitOf, logOf, workbenchOf } from './start';

const { project, documents } = data.knowledge;

const STARTED = started(data.examples, project.folder, aroundOf(project.git.refs));
const count = (kind: (kind: string) => boolean): string =>
  String(STARTED.items.filter(item => !!item.parentId && kind(item.kind!)).length);
const id = (name: string): string => STARTED.byName.get(name) ?? '';

/* a knowledge table with the items it names that are gone left out: the table a relation names rows of, and what the
   links of its rows lead to */
const tabled = (text: string, state: ProjectState): string => {
  const doc = JSON.parse(text) as KnowledgeTableDocument;
  const held = (id: unknown): string | undefined => (typeof id === 'string' && state.items.has(id) ? id : undefined);
  const links = doc.properties.filter(property => property.type === 'link').map(property => property.id);
  return JSON.stringify({
    ...doc,
    properties: doc.properties.map(property => ({ ...property, target: held(property.target) })),
    rows: doc.rows.map(row => ({
      ...row,
      values: Object.fromEntries(
        Object.entries(row.values).map(([property, value]) => [
          property,
          links.includes(property) ? held(value) : value,
        ]),
      ),
    })),
  } satisfies { [K in keyof KnowledgeTableDocument]: unknown });
};
const READING = reading(
  STARTED,
  (_state, item, world) =>
    kindOf(world, item).tool === 'doc'
      ? JSON.stringify({ html: fill(documents.otherwise, { name: item.name }, true) } satisfies TextDocument)
      : '',
  (state, owner, path, world) => plainFile(world, state, owner, path),
);

export const knowledge: Example = {
  id: project.id,
  name: project.name,
  about: project.about,
  icon: project.icon,
  parts: project.parts,
  summary: fill(project.summary, { areas: count(kind => kind === 'area'), items: count(kind => kind !== 'area') }),
  opened: () => ({
    solution: {
      revision: 1,
      rootId: STARTED.items[0].id,
      items: STARTED.items,
      path: STARTED.path,
      root: STARTED.root,
    },
    levels: { revision: 1, levels: STARTED.levels },
    git: gitOf(project.git, id),
    log: logOf(project.git, id),
    status: { revision: 1 },
    workbench: workbenchOf(project.workbench, id),
    contentRevision: 1,
  }),
  ...READING,
  document(state, item, world) {
    const tool = kindOf(world, item).tool;
    const text = READING.document(state, item, world);
    if (!text || tool === 'doc') return text;
    return tool === 'table' ? tabled(text, state) : naming(text, 'link', state);
  },
};
