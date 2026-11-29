/* The knowledge management example: a second project in the YAML files of knowledge/, which the New Project wizard
   offers to make a copy of. It shows the eight tools of knowledge management on one subject, each leading to the
   others: in the files an element names the item it leads to by the name that item has in solution.yaml, and here it
   gets that item's id. */
import type { TextDocument } from '../../documents';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../rules';
import type { ProjectState } from '../common/server/core';
import { plainFile, settingsText } from '../common/server/files';
import { kindOf } from '../common/server/project';
import type { Example } from '../common/server/seed';
import { data } from './gen/data';
import { at, fill, gitOf, start, workbenchOf } from './start';

const {
  project,
  solution,
  mindmaps,
  timelines,
  dependencies,
  bases,
  hypecycles,
  wardley,
  loops,
  requirements,
  documents,
} = data.knowledge;

const STARTED = start(solution);
const count = (kind: (kind: string) => boolean): string =>
  String(STARTED.items.filter(item => !!item.parentId && kind(item.kind!)).length);
const id = (name: string): string => STARTED.byName.get(name) ?? '';

/* what each tool reads, by the name an item started with */
const HELD: Record<string, { items: Record<string, unknown> }> = {
  mind: mindmaps,
  timeline: timelines,
  deps: dependencies,
  knowledge: bases,
  hype: hypecycles,
  wardley,
  loops,
  reqs: requirements,
};
/* a document with every item it names given as that item's id; an item that is gone is no longer named */
const linked = (doc: unknown, state: ProjectState): string =>
  JSON.stringify(doc, (key, value: unknown) =>
    key === 'link' && typeof value === 'string' ? (state.items.has(id(value)) ? id(value) : undefined) : value,
  );

export const knowledge: Example = {
  id: project.id,
  name: project.name,
  about: project.about,
  icon: project.icon,
  parts: project.parts,
  summary: fill(project.summary, { areas: count(kind => kind === 'area'), items: count(kind => kind !== 'area') }),
  opened: () => ({
    solution: { revision: 1, rootId: STARTED.items[0].id, items: STARTED.items, path: solution.path },
    levels: { revision: 1, levels: STARTED.levels },
    git: gitOf(project.git, id),
    status: { revision: 1 },
    workbench: workbenchOf(project.workbench, id),
    contentRevision: 1,
  }),

  document(state, item, world) {
    const tool = kindOf(world, item).tool;
    const was = STARTED.names.get(item.id) ?? '';
    if (tool === 'doc')
      return JSON.stringify({
        html: at(documents.items, was) ?? fill(documents.otherwise, { name: item.name }, true),
      } satisfies TextDocument);
    const held = Object.hasOwn(HELD, tool) ? at(HELD[tool].items, was) : undefined;
    return held === undefined ? '' : linked(held, state);
  },

  file(state, owner, path, world) {
    const name = path.split('/').pop() ?? path;
    if (name === SETTINGS_FILE) return { text: settingsText(world, state, owner, false), holds: '' };
    if (name === USER_SETTINGS_FILE) return { text: settingsText(world, state, owner, true), holds: '' };
    return plainFile(world, state, owner, path);
  },
};
