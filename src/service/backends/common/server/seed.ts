/* What a backend in this page starts from: the workspace and its user, the projects, the state each project opens with,
   and the text of everything that was never written. The example data is one seed and the empty workspace another. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import type { AccountLine, KeptSettings } from '../../../disk/settings';
import type { RepositoryDetailsSchema } from '../../../../storage/gen/adp/storage/v1/admin_pb';
import type { CatalogueSnapshot } from '../../../../storage/gen/adp/storage/v1/catalogue_pb';
import type { FileTextSchema } from '../../../../storage/gen/adp/storage/v1/content_pb';
import type { UserSchema } from '../../../../storage/gen/adp/storage/v1/identity_pb';
import type { KeptProjectSchema } from '../../../../storage/gen/adp/storage/v1/kept_pb';
import type { ViewMode } from '../../../../storage/gen/adp/storage/v1/levels_pb';
import type { Project, ProjectSchema } from '../../../../storage/gen/adp/storage/v1/projects_pb';
import type { Item } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import type { ProjectState, World } from '../../../common/core';

/* what a repository that is linked in brings: an icon, the branches and tags it has, and its items */
export interface Repository {
  icon: string;
  refs: string[];
  items: { name: string; kind: string }[];
}

/* An example: a whole project as somebody could have made it, which the New Project wizard offers to make a copy of.
   It says what the wizard shows of it, the state a copy opens with, and the text of everything in a copy that was never
   written. */
export interface Example {
  id: string;
  /* its folder among the examples, whose files a copy of it on a computer is written from */
  folder: string;
  name: string;
  about: string;
  icon: string;
  /* what it shows, a few words each */
  parts: string[];
  /* what the list of projects says of a copy */
  summary: string;
  opened(): MessageInitShape<typeof KeptProjectSchema>;
  document(state: ProjectState, item: Item, world: World): string;
  file(state: ProjectState, owner: Item, path: string, world: World): MessageInitShape<typeof FileTextSchema>;
  /* the bytes of a file that is no text, by its path from the project's root folder, as a picture a document shows */
  picture?(path: string): Uint8Array | undefined;
  /* how a level shows for everybody, where the files a copy starts from say so */
  view?(owner: Item): ViewMode;
}

/* What a seed says where it is a data folder, the one project of the administration portal (spec 101, FR-050): the
   kinds a data folder is made of, and what no file of it has. Nothing of it authenticates. */
export interface AdminSeed {
  catalogue: CatalogueSnapshot;
  /* where the data folder is said to be */
  dataFolder: string;
  /* how long a size takes to count, in milliseconds */
  countMs: number;
  /* the account and the settings a user starts with, by its id */
  account(userId: string): { account: AccountLine; settings: KeptSettings } | undefined;
  /* when a user last signed in and how many of its sign-ins are open, by its id */
  signIns(userId: string): { last: string; open: number };
  /* what git says of a repository, by where its clone is from the folder of the users; of one nothing is said of, a
     repository without a commit */
  repository(path: string): MessageInitShape<typeof RepositoryDetailsSchema>;
  /* what a repository takes on disk, by the same path, and what a workspace takes beside its repositories */
  repositorySize(path: string): { bytes: number; files: number };
  workspaceSize: { bytes: number; files: number };
}

export interface Seed {
  /* changes when the data does, so state that was kept from an older seed is left behind */
  version: string;
  workspace: string;
  user: MessageInitShape<typeof UserSchema>;
  /* the password every user of the workspace has, where empty lets any password in; and how long an identity provider
     takes to answer */
  password: string;
  answerMs: number;
  providers: string[];
  projects: MessageInitShape<typeof ProjectSchema>[];
  lastOpenedId: string;
  /* the examples a new project can be made as a copy of */
  examples: Example[];
  /* the state a project opens with, or the reason it does not open */
  project(about: Project, world: World): MessageInitShape<typeof KeptProjectSchema> | string;
  /* the text of an item's stored form that was never written, and of a file beside the items */
  document(state: ProjectState, item: Item, world: World): string;
  file(state: ProjectState, owner: Item, path: string, world: World): MessageInitShape<typeof FileTextSchema>;
  /* the bytes of a file that is no text, by its path from the project's root folder, as a picture a document shows */
  picture?(path: string): Uint8Array | undefined;
  /* how a level shows for everybody, where the files the projects start from say so */
  view?(owner: Item): ViewMode;
  /* a repository to offer when one is linked in, and what a repository holds */
  suggestedLink: { repository: string; name: string; refs: string[] };
  repository(url: string): Repository;
  /* where the seed is a data folder: what the administration portal is answered from */
  admin?: AdminSeed;
  /* since when a fetch finds nothing new, and the environment things are started on */
  sinceFetch: string;
  environment: string;
}
