/* A seed with nothing in it but one project that holds only its root. A page that draws with it shows that it has no
   name or number of the example data in its own code. */
import { CHANGES } from '../../../storage/changes';
import { RefKind } from '../../../storage/gen/adp/storage/v1/git_pb';
import { gitHashOf, shortGuidOf } from '../../../storage/ids';
import { plainFile } from '../common/server/files';
import type { Seed } from '../common/server/seed';
import { DEFAULT_ACCEPTS } from '../common/catalogue/kinds';

const PROJECT = shortGuidOf('project/empty');
const ROOT = shortGuidOf('empty');
const FIRST = gitHashOf('empty/first');

export const empty: Seed = {
  version: 'empty-2',
  workspace: '',
  user: { id: shortGuidOf('user/empty'), name: 'You', email: '', initials: 'Y' },
  password: '',
  answerMs: 0,
  providers: [],
  projects: [
    {
      id: PROJECT,
      name: 'New project',
      initials: 'NP',
      colour: 'blue',
      path: '~/git/new-project',
      branch: 'main',
      about: 'Project · no items yet',
      opened: 'Never',
    },
  ],
  lastOpenedId: PROJECT,
  examples: [],
  project: () => ({
    solution: {
      revision: 1,
      rootId: ROOT,
      path: 'new-project',
      items: [
        { id: ROOT, name: 'New project', kind: 'solution', container: true, accepts: ['area', ...DEFAULT_ACCEPTS] },
      ],
    },
    levels: { revision: 1 },
    git: {
      revision: 1,
      people: ['You'],
      changelists: [{ ...CHANGES, active: true }],
      roots: [
        {
          branch: 'main',
          upstream: 'origin/main',
          fetched: 'Never fetched',
          refs: [{ name: 'main', label: 'main', kind: RefKind.LOCAL, hash: FIRST }],
        },
      ],
    },
    log: [{ hash: FIRST, message: 'Start the project', author: 'You', at: new Date().toISOString() }],
    status: { revision: 1 },
    workbench: { selectedId: ROOT, documentId: ROOT, tabIds: [ROOT], expandedIds: [ROOT] },
    contentRevision: 1,
  }),
  /* nothing was written yet: every document starts as the empty form of its tool, which the tools know to show */
  document: () => '',
  file: (state, owner, path, world) => plainFile(world, state, owner, path),
  suggestedLink: { repository: '', name: '', refs: [] },
  repository: () => ({ icon: '', refs: ['main'], items: [] }),
  sinceFetch: 'the last time',
  environment: 'the default environment',
};
