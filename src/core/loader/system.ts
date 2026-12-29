/* The system tools: the few tools the hierarchy itself is made of, which cannot be taken away (each says system: true
   in its tool.ts). They are the only tools that the code which is no tool's may name, and it names them here
   alone. What can be placed in what among them is a rule of the system, not something a person changes per item. */
import { toolOf } from '../platform/kind';

/* the names of the system kinds, as an item says its kind is */
export const SOLUTION = 'structure-solution';
export const AREA = 'structure-area';
export const GROUP = 'structure-group';
export const FILE = 'structure-file';
export const LINK = 'structure-link';
/* the root of a data folder, the one project of the administration portal (spec 101), and what it is made of: its
   users, each user, a user's workspace and a repository in it. The administration portal is a fixed structure, so these
   are system tools too (modularity analysis F4). */
export const ADMIN_PORTAL = 'admin-portal';
export const ADMIN_USERS = 'admin-users';
export const ADMIN_USER = 'admin-user';
export const ADMIN_WORKSPACE = 'admin-workspace';
export const ADMIN_REPOSITORY = 'admin-repository';

/* the types of the system kinds, as the files of a project name them without a version */
export const SOLUTION_TYPE = 'adp/structure-solution';
export const AREA_TYPE = 'adp/structure-area';
export const GROUP_TYPE = 'adp/structure-group';
export const FILE_TYPE = 'adp/structure-file';
export const LINK_TYPE = 'adp/structure-link';
export const ADMIN_PORTAL_TYPE = 'adp/admin-portal';
export const ADMIN_USERS_TYPE = 'adp/admin-users';
export const ADMIN_USER_TYPE = 'adp/admin-user';
export const ADMIN_WORKSPACE_TYPE = 'adp/admin-workspace';
export const ADMIN_REPOSITORY_TYPE = 'adp/admin-repository';

/* every system kind, by its name, with its type */
export const SYSTEM: Readonly<Record<string, string>> = {
  [SOLUTION]: SOLUTION_TYPE,
  [AREA]: AREA_TYPE,
  [GROUP]: GROUP_TYPE,
  [FILE]: FILE_TYPE,
  [LINK]: LINK_TYPE,
  [ADMIN_PORTAL]: ADMIN_PORTAL_TYPE,
  [ADMIN_USERS]: ADMIN_USERS_TYPE,
  [ADMIN_USER]: ADMIN_USER_TYPE,
  [ADMIN_WORKSPACE]: ADMIN_WORKSPACE_TYPE,
  [ADMIN_REPOSITORY]: ADMIN_REPOSITORY_TYPE,
};
export const SYSTEM_TYPES: ReadonlySet<string> = new Set(Object.values(SYSTEM));

/* The system tools of the IDE: what a tool reaches of the IDE, each a face of the ToolHost the page hands it
   (src/core/client/contract/contract.ts), or a tool window of the IDE. They have no kind, so none is placed in the
   hierarchy, and none can be taken away. A tool names in its needs each that it reaches (test/unit/tool-interface.test.ts). */
export const IDE_SHELL = 'ide-shell';
export const IDE_HIERARCHY = 'ide-hierarchy';
export const IDE_PROPERTIES = 'ide-properties';
export const IDE_TOOLBOX = 'ide-toolbox';
export const IDE_PROBLEMS = 'ide-problems';
export const IDE_AGENT = 'ide-agent';
export const IDE_GIT = 'ide-git';
export const IDE_COMMIT = 'ide-commit';
export const IDE_COLLABORATION = 'ide-collaboration';
export const IDE_SYMBOLS = 'ide-symbols';
export const IDE_SETTINGS = 'ide-settings';
export const IDE_IO = 'ide-io';
export const IDE_ADMINISTRATION = 'ide-administration';
export const IDE_LINKS = 'ide-links';
export const IDE_DEBUG = 'ide-debug';
export const IDE_CONSOLE = 'ide-console';
export const IDE_LANGUAGE = 'ide-language';
export const IDE_TOOLS: readonly string[] = [
  IDE_SHELL,
  IDE_HIERARCHY,
  IDE_PROPERTIES,
  IDE_TOOLBOX,
  IDE_PROBLEMS,
  IDE_AGENT,
  IDE_GIT,
  IDE_COMMIT,
  IDE_COLLABORATION,
  IDE_SYMBOLS,
  IDE_SETTINGS,
  IDE_IO,
  IDE_ADMINISTRATION,
  IDE_LINKS,
  IDE_DEBUG,
  IDE_CONSOLE,
  IDE_LANGUAGE,
];
/* the system tool of the IDE each member of ToolHost is a face of, by the member */
export const IDE_FACES: Readonly<Record<string, string>> = {
  shell: IDE_SHELL,
  hierarchy: IDE_HIERARCHY,
  properties: IDE_PROPERTIES,
  toolbox: IDE_TOOLBOX,
  problems: IDE_PROBLEMS,
  collaboration: IDE_COLLABORATION,
  symbols: IDE_SYMBOLS,
  settings: IDE_SETTINGS,
  administration: IDE_ADMINISTRATION,
  links: IDE_LINKS,
  service: IDE_IO,
  debug: IDE_DEBUG,
};

/* what the placement rules need to know of a kind that is no system kind */
export interface Holding {
  holdsFiles?: true;
  holdsGroups?: true;
}

/* Whether the system's rules decide that an item of one kind can be placed in an item of another, by their types with
   or without a version: true or false where they do, undefined where they do not and the parent's accepted tools
   decide. A solution is placed in nothing; an area only in a solution; a file in a solution, an area, a group, a file
   or a kind that holds files; a group, and a link, in a solution, an area, a group or a kind that holds groups. The
   admin portal is a root, placed in nothing; its users go in it, each user in its users, a workspace in a user and a
   repository in a workspace. */
export function systemPlacement(parent: string, child: string, parentKind?: Holding): boolean | undefined {
  const [holder, held] = [toolOf(parent), toolOf(child)];
  const structural = holder === SOLUTION_TYPE || holder === AREA_TYPE || holder === GROUP_TYPE;
  switch (held) {
    case SOLUTION_TYPE:
    case ADMIN_PORTAL_TYPE:
      return false;
    case AREA_TYPE:
      return holder === SOLUTION_TYPE;
    case FILE_TYPE:
      return structural || holder === FILE_TYPE || parentKind?.holdsFiles === true;
    case GROUP_TYPE:
    case LINK_TYPE:
      return structural || parentKind?.holdsGroups === true;
    case ADMIN_USERS_TYPE:
      return holder === ADMIN_PORTAL_TYPE;
    case ADMIN_USER_TYPE:
      return holder === ADMIN_USERS_TYPE;
    case ADMIN_WORKSPACE_TYPE:
      return holder === ADMIN_USER_TYPE;
    case ADMIN_REPOSITORY_TYPE:
      return holder === ADMIN_WORKSPACE_TYPE;
    default:
      return undefined;
  }
}
