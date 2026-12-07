/* The knowledge management example: a second project, in examples/, which the New Project wizard offers to make a copy
   of. It shows the tools of knowledge management on one subject, each leading to the others: in its files an element
   names the item it leads to by that item's id. What is around it is in the YAML files of knowledge/. */
import { readTable, writeTable } from '../../tools/adp/tools-disk';
import type { TextDocument } from '../../../storage/documents';
import type { ProjectState } from '../common/server/core';
import { plainFile } from '../common/server/files';
import { kindOf } from '../common/server/project';
import type { Example } from '../common/server/seed';
import type { ExampleFiles } from './bundle';
import { data } from './gen/data';
import { started } from './project';
import { aroundOf, naming, reading } from './reading';
import { fill, gitOf, logOf, workbenchOf } from './start';

const { project, documents } = data.knowledge;

/* a knowledge table with the items it names that are gone left out: the table a relation names rows of, and what the
   links of its rows lead to */
const tabled = (text: string, state: ProjectState): string => {
  const read = readTable(text);
  if ('error' in read) return text;
  const { identity, table } = read;
  const held = (id: string | undefined): boolean => !!id && state.items.has(id);
  for (const property of table.properties) if (!held(property.target)) delete property.target;
  for (const row of table.rows) {
    const cells = row.cells?.filter(cell => cell.item === undefined || held(cell.item));
    if (cells?.length) row.cells = cells;
    else delete row.cells;
  }
  return writeTable(identity, table);
};

/* the example, from the files of the examples */
export function knowledgeOf(examples: ExampleFiles): Example {
  const STARTED = started(examples.files, project.folder, aroundOf(project.git.refs, examples.pages));
  const count = (kind: (kind: string) => boolean): string =>
    String(STARTED.items.filter(item => !!item.parentId && kind(item.kind!)).length);
  const id = (name: string): string => STARTED.byName.get(name) ?? '';

  const READING = reading(
    STARTED,
    (_state, item, world) =>
      kindOf(world, item).tool === 'doc'
        ? JSON.stringify({ html: fill(documents.otherwise, { name: item.name }, true) } satisfies TextDocument)
        : '',
    (state, owner, path, world) => plainFile(world, state, owner, path),
  );

  return {
    id: project.id,
    folder: project.folder,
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
      /* a text and a drawing name no item, and neither is JSON: each is given as its file holds it */
      if (!text || tool === 'doc' || tool === 'scribbles') return text;
      return tool === 'table' ? tabled(text, state) : naming(text, 'link', state);
    },
  };
}
