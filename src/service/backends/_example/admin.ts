/* The example data folder as a seed: what the administration portal of the showcase starts from (spec 101, FR-050).
   The data folder itself is the files of examples/administration, read as any program reads a project on disk, with
   the kinds a data folder is made of; what no file of a data folder has (the sign-ins, the details of git, the sizes)
   is in admin.yaml. It is the one project of its world, and nothing in it authenticates. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import { CheckedOutKind } from '../../../storage/gen/adp/storage/v1/admin_pb';
import type { KeptProjectSchema } from '../../../storage/gen/adp/storage/v1/kept_pb';
import { adminCatalogue } from '../common/catalogue/admin';
import type { Seed } from '../common/server/seed';
import { data } from './gen/data';
import { readWith, started } from './project';
import { reading } from './reading';
import { at, gitOf, logOf, workbenchOf } from './start';

const { admin } = data;
const CATALOGUE = adminCatalogue();
/* the id the data folder goes by as the one project of the administration portal, as with the program */
const DATA_PROJECT_ID = 'data-folder';

const STARTED = started(
  data.administration,
  '',
  { inRepository: admin.dataFolder, asOf: admin.asOf, refs: [], ignored: {}, pages: {} },
  readWith(CATALOGUE),
);
const id = (name: string): string => STARTED.byName.get(name) ?? '';
/* the folder of each user that the files have, by the id of the user */
const FOLDERS = new Map(
  Object.keys(data.administration).flatMap((path): [string, string][] => {
    const folder = /^users\/([^/]+)\/\.adp$/.exec(path)?.[1];
    const found = folder && /^id: (\S+)$/m.exec(data.administration[path])?.[1];
    return found ? [[found, folder]] : [];
  }),
);

/* a moment of admin.yaml as the showcase has it: as many days before today as it is before the day the moments are
   of, at the same time of day */
function moment(kept: string): string {
  if (!kept) return '';
  const then = new Date(kept);
  const days = Math.round(
    (Date.parse(admin.asOf + 'T00:00:00Z') - Date.UTC(then.getUTCFullYear(), then.getUTCMonth(), then.getUTCDate())) /
      864e5,
  );
  const now = new Date();
  now.setDate(now.getDate() - days);
  now.setHours(then.getUTCHours(), then.getUTCMinutes(), 0, 0);
  return now.toISOString();
}

function opened(): MessageInitShape<typeof KeptProjectSchema> {
  return {
    solution: {
      revision: 1,
      rootId: STARTED.items[0].id,
      items: STARTED.items,
      path: admin.dataFolder,
      root: '',
    },
    levels: { revision: 1, levels: STARTED.levels },
    git: gitOf(admin.git, id),
    log: logOf(admin.git, id),
    status: { revision: 1, problems: [], environments: [], defaultRunId: '' },
    workbench: workbenchOf(admin.workbench, id),
    contentRevision: 1,
    agent: { revision: 1, conversations: [] },
  };
}

const READING = reading(
  STARTED,
  () => '',
  () => ({ text: '', holds: '' }),
);

export const administration: Seed = {
  version: admin.version,
  workspace: 'Administration',
  user: { id: 'administrator', name: admin.administrator.name, email: '', initials: admin.administrator.initials },
  password: '',
  answerMs: 0,
  providers: [],
  projects: [
    {
      id: DATA_PROJECT_ID,
      name: 'Administration',
      initials: 'AD',
      colour: 'teal',
      path: admin.dataFolder,
      branch: admin.git.branch,
    },
  ],
  lastOpenedId: DATA_PROJECT_ID,
  examples: [],
  project: opened,
  ...READING,
  suggestedLink: { repository: '', name: '', refs: [] },
  repository: () => ({ icon: '', refs: [], items: [] }),
  sinceFetch: '',
  environment: '',
  admin: {
    catalogue: CATALOGUE,
    dataFolder: admin.dataFolder,
    countMs: admin.countMs,
    account: userId => {
      const kept = STARTED.settings.get(userId);
      return kept?.account ? { account: kept.account, settings: kept.settings ?? {} } : undefined;
    },
    signIns: userId => {
      const said = at(admin.users, FOLDERS.get(userId) ?? '');
      return { last: moment(said?.lastSignIn ?? ''), open: said?.openSignIns ?? 0 };
    },
    repository: path => {
      const said = at(admin.repositories, path);
      /* one that was made here: a repository nothing was committed to yet */
      if (!said) return { repository: true, checkedOutKind: CheckedOutKind.BRANCH, checkedOut: 'main', branches: [] };
      return {
        repository: true,
        remotes: said.remote ? [{ name: 'origin', fetch: said.remote, push: said.remote }] : [],
        checkedOutKind: CheckedOutKind.BRANCH,
        checkedOut: said.checkedOut,
        lastHash: said.last.hash,
        lastAuthor: said.last.author,
        lastDate: moment(said.last.date),
        lastSubject: said.last.subject,
        upstream: said.upstream,
        ahead: said.ahead,
        behind: said.behind,
        changedFiles: said.changedFiles,
        branches: said.branches,
      };
    },
    repositorySize: path => at(admin.repositories, path)?.size ?? admin.otherwise.repository,
    workspaceSize: admin.otherwise.workspace,
  },
};
