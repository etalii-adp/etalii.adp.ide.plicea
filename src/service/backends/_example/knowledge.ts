/* The knowledge management example: a second project, in examples/, which the New Project wizard offers to make a copy
   of. It shows the tools of knowledge management on one subject, each leading to the others: in its files an element
   names the item it leads to by that item's id. What is around it is in the YAML files of knowledge/. */
import { withoutGone } from '../../disk/document';
import type { TextDocument } from '../../../storage/documents';
import { plainFile } from '../common/server/files';
import { keptAsAdp, kindOf } from '../common/server/project';
import type { Example } from '../common/server/seed';
import type { ExampleFiles } from './bundle';
import { data } from './gen/data';
import { started } from './project';
import { aroundOf, naming, reading } from './reading';
import { fill, gitOf, logOf, workbenchOf } from './start';

const { project, documents } = data.knowledge;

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
      /* a text names no item and is no JSON: it is given as its file holds it */
      if (!text || tool === 'doc') return text;
      /* a document kept as an .adp of its own is given in the form of its file, with what it names of items that
         are gone left out */
      if (keptAsAdp(kindOf(world, item))) return withoutGone(text, id => state.items.has(id));
      return naming(text, 'link', state);
    },
  };
}
