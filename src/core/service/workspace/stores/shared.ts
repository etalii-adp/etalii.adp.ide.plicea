/* What the stores of the program share: the object that answers the calls, the accounts, the folders of the system, and
   who a call is made by. */
import { ignored } from '../../../log';
import { Refused } from '../../../storage/backend';
import type { Call, Server } from '../../calls/core';
import type { Account, Accounts, Clock, StartCode } from '../accounts';
import type { Links } from '../files/links/links-class';
import type { ProjectForm } from '../nodes';
import type { Folders } from '../system';
import type { Opened } from './faces';
import type { Users } from '../admin/users';
import type { CatalogueSnapshot } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import type { Timing, Watcher } from '../files/watch';
import type { Answerer, OpenedProjects, ToolsRun } from './faces';
import type { MessageInitShape } from '@bufbuild/protobuf';
import type {
  EnvironmentSchema,
  ProblemSchema,
  RunSchema,
  RunScope,
} from '../../../storage/gen/adp/storage/v1/status_pb';
import type { DiskProject } from '../project';
import type { ProjectSchema } from '../../../storage/gen/adp/storage/v1/projects_pb';

/* a project as an account's list keeps it */
export interface Listed {
  id: string;
  name: string;
  colour: string;
  /* the folder of the clone, and the project's root folder in it, with / between its folders */
  repository: string;
  root: string;
}

/* where a project is: its repository, or its own folder where it is in none, its root folder from the root of that
   with / between its folders, and what its .adp calls it; its id is made of where it is */
export interface Placed {
  id: string;
  name: string;
  repository: string;
  root: string;
}

/* what linking changes: the text of a document, or the name of an element (StoreLinkChange) */
export type LinkChange = { path: string; version: string; text: string } | { rename: string; name: string };

export interface Workspace {
  server: Server;
  accounts: Accounts;
  startCode: StartCode;
  folders: Folders;
  /* what the Workspace field of the sign-in page shows: the computer's name */
  name: string;
  /* how a collaboration connects where a person set nothing, and the address of the shared view its links open
     (spec 102, R11): from the deployment */
  collaborate?:
    | {
        relays: readonly string[];
        stun: readonly string[];
        turn?: { url: string; username: string; credential: string; secret?: string };
      }
    | undefined;
  sharedView?: string | undefined;
  clock: Clock;
  /* the kinds of item as a real workspace has them (research R8) */
  catalogue: CatalogueSnapshot;
  /* what follows a link of a project, with the clones it keeps in the data folder */
  links: Links;
  /* the projects that are open, and a project of an account's list by its id */
  opened: OpenedProjects;
  /* what other documents become with a write of a document's text, as the tool that links items says
     (ide-links, StoreLinks.follow in src/core/platform/service/store-host.ts); none where no tool says */
  follows?: (opened: Opened, path: string, text: string) => Promise<readonly LinkChange[]>;
  /* what the documents that hold an item linked with an element become when it takes another name (ide-links,
     StoreLinks.named) */
  names?: (opened: Opened, nodeId: string, name: string) => Promise<readonly LinkChange[]>;
  listed: (account: Account, projectId: string) => Promise<Listed | undefined>;
  /* the online version in a browser (etalii.adp spec 105, amendment 1, research R12): accounts are made without the start
     code and kept in this browser only, and a password is not reset, since no mail reaches anybody from here. adopts
     gives the first account made where the former visitor of the online version worked that visitor's account (R14) */
  inBrowser?: { adopts?: (name: string, email: string, password: string) => Promise<Account | undefined> } | undefined;
  /* the workspace "Examples" of the online version (spec 105, amendment 2, research R16): the clone, listed for every account
     beside the workspaces of the data folder and never one of them; its projects are the project the program was
     started on and those of also */
  examples?: { folder: string; also: Placed[] };
  /* the project the program was started on, where it was started on one (contracts/workspace-service.md) */
  started?: Placed | undefined;
  /* how a project's folder is watched, where a test says so: the system's own watching and its usual times otherwise */
  watching?: { watcher?: Watcher; timing?: Timing | undefined } | undefined;
  /* writes a line of the program's own output; never a password, a sign-in or a file's content */
  says: (text: string) => void;
  /* whether the user portal is open: false until the administration portal is set up (spec 101, FR-010). A program
     that is given nothing to ask is open */
  open?: (() => boolean) | undefined;
  /* who a commit of an account is by, where the program says so and not git: the administrator's, at the
     administration portal (spec 101, FR-048) */
  commitsAs?: (
    account: Account,
  ) => { name: string; email: string } | undefined | Promise<{ name: string; email: string } | undefined>;
  /* what its projects are where they are no solutions: the data folder, at the administration portal (spec 101) */
  form?: ProjectForm;
  /* the users of the data folder, held together with the accounts, where the program has a data folder (spec 101) */
  users?: Users | undefined;
  /* tells the windows an account is signed in on that it is signed out, and takes the sign-in off their connections:
     set by who answers Identity, for who ends sign-ins from elsewhere (the administrator, spec 101) */
  signedOut?: (account: Account) => void;
  /* the versions of tools each project runs, where the program loads versions from the places tools are found in
     (tool-loading.ts) */
  tools?: ToolsRun;
  /* told when the versions of tools a project runs, or what went wrong in finding them, changed (serveLayers) */
  toolsChanged?: (projectId: string) => void;
  /* told after files of one of its projects changed, whoever changed them (the administration portal, spec 101) */
  touched?: (projectId: string) => Promise<void>;
  /* what is connected to the workspace besides its files (etalii.adp spec 109, research R9): an environment things are
     started on, and an agent that answers. Without one, the store that would ask it says that nothing is connected */
  parts?:
    | {
        environment?: EnvironmentPart;
        agent?: AgentPart;
        /* every kind that keeps a document opens in its own tool, which reads the file as it is and writes what it
       writes, where the files are examples: a kind whose tool was not made for real files is not held to them */
        ownTools?: boolean;
        /* the window a project whose items have these names opens with the first time, by the names of its items: the
       online version's examples and every copy of them (its tabs, what is selected and shows, and the levels that are open) */
        firstWindow?: NamedWindow;
        /* projects that are listed and do not open, as the online version lists the other projects of its example workspace:
       right after the one named, and refused in the words given when one is opened */
        others?: OtherProjects;
      }
    | undefined;
}

/** Projects a list shows that do not open. */
export interface OtherProjects {
  after: string;
  closed: string;
  projects: ReadonlyArray<MessageInitShape<typeof ProjectSchema> & { id: string; name: string }>;
}

/** A window by the names of the items it holds. */
export interface NamedWindow {
  selected: string;
  document: string;
  tabs: readonly string[];
  expanded: readonly string[];
}

/** An agent a workspace is given, as the online version's example agent: made once, when the workspace is made, it answers
    the questions no agent a person set answers (agent/connected.ts). */
export type AgentPart = (workspace: Workspace) => Answerer;

/** An environment that is connected to a workspace: what the Status of a project says of it, and what it starts. */
export interface EnvironmentPart {
  /* the environments, what was started (newest first), what the run button starts and what the environment finds
     wrong with items (which the Problems show after what is wrong in the files), of one project */
  status: (disk: DiskProject) => Promise<{
    problems?: Array<MessageInitShape<typeof ProblemSchema>>;
    environments: Array<MessageInitShape<typeof EnvironmentSchema>>;
    runs: Array<MessageInitShape<typeof RunSchema>>;
    defaultRunId: string;
  }>;
  /* starts an item, or every test suite; answers what the page says of it */
  run: (disk: DiskProject, itemId: string, scope: RunScope) => Promise<string>;
}

/* what every call of the user portal is refused with until the administration portal is set up */
export const NOT_SET_UP = 'not-set-up';
export const notSetUp = (): Refused =>
  new Refused(NOT_SET_UP, 'This portal is not set up yet. Its administrator sets it up first.');

/* the calls a connection is answered before anybody signed in over it (FR-050) */
export const SIGNED_OUT = 'signed-out';
export const signedOut = (): Refused => new Refused(SIGNED_OUT, 'Sign in to go on.');

/* the account a call is made by; a call over a connection nobody is signed in over is refused */
export function accountOf(workspace: Workspace, call: Call): Account {
  const account = workspace.accounts.byId(call.connection?.account ?? '');
  if (!account) {
    throw signedOut();
  }
  return account;
}

/* after a wrong start code the next one waits, as a wrong password does */
const FIRST_WAIT_MS = 500;
const LONGEST_WAIT_MS = 30_000;
/* Checks the code that only the person at the computer reads, asked for where an account is made, a password is set
   or the portal is set up: one check after the other, each wrong one making the next wait twice as long. */
export function codeChecked(startCode: StartCode, clock: Clock): (given: string) => Promise<void> {
  let wrongCodes = 0;
  let coding: Promise<unknown> = Promise.resolve();
  return given => {
    const checked = coding.then(async () => {
      if (wrongCodes) {
        await clock.wait(Math.min(FIRST_WAIT_MS * 2 ** (wrongCodes - 1), LONGEST_WAIT_MS));
      }
      if (startCode.matches(given)) {
        wrongCodes = 0;
        return;
      }
      wrongCodes++;
      throw new Refused(
        'start-code',
        'The start code is not right. It is in the output of the program that was started on this computer.',
      );
    });
    coding = checked.catch(ignored('workspace/stores/shared'));
    return checked;
  };
}
