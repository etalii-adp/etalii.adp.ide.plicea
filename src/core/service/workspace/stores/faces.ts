/* What the parts of a workspace are to each other: the projects that are open and each one's state, the history of
   commands, the versions of tools the projects run and the agent that answers. The workspace (shared.ts) holds them by
   these shapes, and the stores that implement them (opened.ts, history.ts, ../tool-loading.ts, ../agent/) and those
   that use them name them from here, so that no two files of the workspace need each other, not even for a type. */
import type { ToolBuilt } from '../../../platform/service/tool-service';
import type { MessageInitShape } from '@bufbuild/protobuf';
import type { WatchedRoot } from '../../../git/program/status/watched-root';
import type { HistorySnapshotSchema } from '../../../storage/gen/adp/storage/v1/history_pb';
import type { Conversation } from '../../../storage/gen/adp/storage/v1/agent_pb';
import type { ToolVersionThere } from '../../../loader/tool-sets';
import type { ToolDiscovery, ToolNeed, ToolPlace } from '../../../platform/kind';
import type { Call } from '../../calls/core';
import type { DiskProject } from '../project';
import type { ProjectChecks } from '../checks/folder-checks/project-checks';
import type { ProjectTold } from '../checks/told-findings';
import type { Changes } from '../files/write/changes';
import type { Done } from '../files/write';

/* A project that is open in the program, as the stores keep it while it is (opened.ts) */
export interface Opened {
  disk: DiskProject;
  /* how often each store told of a change; a number only ever goes up */
  revisions: { solution: number; content: number; levels: number; status: number; history: number; git: number };
  /* what git says of the repository its root folder is in */
  git: WatchedRoot;
  /* what git says of the folders its links read as they are checked out, each a root of its own, by the id of the
     link */
  roots: Map<string, WatchedRoot>;
  /* what changes its files, and the commands that did so in this session */
  changes: Changes;
  commands: CommandHistory;
  /* done when the command that is being carried out is: the next one is worked out from the files as it left them */
  turn: Promise<unknown>;
  /* the settings of the levels as they were last told */
  levels: string;
  /* the files git said are in conflict when it was last told, each from the project's root folder */
  conflicted: string[];
  /* whether git said so yet, since the project was opened */
  conflictsKnown: boolean;
  /* the repositories its links read, as git was last told of them */
  linkedRoots: string;
  /* the changed files git named that the levels were read again for, each once while it stays changed */
  asked: Set<string>;
  /* the last time the levels were made to know the files git names: the next one starts when it is done */
  knowing: Promise<void>;
  /* the checks of its items that are folders (../checks/folder-checks.ts) */
  checks: ProjectChecks;
  /* what the services of tools told is wrong in its files (../checks/told-findings.ts) */
  told: ProjectTold;
  /* ends the watching of its folder */
  stop: () => void;
  /* the program stopped it: what was still being worked out for it is said to nobody, and kept nowhere */
  stopped: boolean;
  /* what ends the watching of a folder a link leads to, by the link's place and that folder */
  linked: Map<string, () => void>;
}

/** The projects that are open in the program (opened.ts, OpenProjects). */
export interface OpenedProjects {
  known: (projectId: string) => Promise<Opened> | undefined;
  ids: () => string[];
  of: (call: Call, projectId: string) => Promise<Opened>;
  close: () => void;
  tellStatus: (opened: Opened, call?: Call) => Promise<void>;
  changed: (projectId: string, paths: Iterable<string>, call?: Call, forGit?: boolean) => Promise<void>;
  gitChanged: (opened: Opened) => void;
}

/** The commands a person carried out on a project's files in this session (history.ts, Commands). */
export interface CommandHistory {
  did: (opened: Opened, accountId: string, id: string, done: Done, typed?: boolean) => Promise<void>;
  snapshot: (revision: number, accountId: string, user: string) => MessageInitShape<typeof HistorySnapshotSchema>;
  undo: (opened: Opened, accountId: string, entryId: string) => Promise<Done>;
  redo: (opened: Opened, accountId: string) => Promise<Done>;
}

/* what went wrong in finding and loading the versions a project chose: an error where what it chose does not run */
export interface ToolProblem {
  readonly message: string;
  readonly error?: true;
}
/** A version of a tool a project runs, as Settings > Tools lists it. */
export type RunningVersion = ToolVersionThere & {
  loaded: boolean;
  /* what Settings > Tools call a tool without a kind, and the name the levels say it by */
  label?: string | undefined;
  name?: string | undefined;
  client?: string | undefined;
  style?: string | undefined;
  needs: readonly ToolNeed[];
  /* what its code for the pages takes of what Plicea lends (src/core/loader/loaded.ts, LentImports), as JSON text */
  clientImports?: string | undefined;
  /* why the project does not run it though a level chose it, where that is so */
  refused?: string | undefined;
  /* what its package holds, as a hash of its files, where the program read it */
  hash?: string | undefined;
  /* where it can run, where the program loaded it or added it (src/core/platform/kind.ts, ToolPlace) */
  runsOn?: readonly ToolPlace[] | undefined;
  /* its tag, where the program loaded it or added it and it has one (ToolShared.tag) */
  tag?: string | undefined;
  /* what a person finds it by, where the program loaded it or added it and it says so (ToolShared.discovery) */
  discovery?: ToolDiscovery | undefined;
};
/** The versions of tools each project runs (../tool-loading.ts, ProjectTools). */
export interface ToolsRun {
  within: <T>(projectId: string, run: () => T) => T;
  versionsOf: (projectId: string) => readonly RunningVersion[];
  problemsOf: (projectId: string) => readonly ToolProblem[];
  /* the tools a project runs none of, by their folders, and of those the ones taken out of Plicea's own folder */
  offOf: (projectId: string) => readonly string[];
  takenOutOf: (projectId: string) => readonly string[];
  fileOf: (path: string) => Buffer | undefined;
  follow: (projectId: string, projectFolder: string) => Promise<void>;
  /* the kinds of a project whose tool is another since this was last asked, by name */
  turnedOf: (projectId: string) => ReadonlySet<string>;
  /* looks at the places tools are found in again and gives every project its versions anew; asked: by a person,
     with Reload of Settings > Tools */
  reload: (asked?: boolean) => Promise<void>;
  /* the tools that were built in a project and put in this Plicea (../tools/tool-built.ts), as the project runs them */
  built: BuiltTools;
}
/** The packages of tools that were built in a project, which every project runs from then on (../tools/tool-built.ts). */
export interface BuiltTools {
  load: (projectId: string, files: Readonly<Record<string, string>>) => Promise<ToolBuilt>;
  unload: (tool: string) => Promise<boolean>;
  loaded: (projectId: string) => Promise<ToolBuilt[]>;
}

/** What an agent says: its words, the items they name, and what it did to get there, a few words each. */
export interface Answer {
  text: string;
  itemIds: string[];
  steps: string[];
}
/** What an agent said so far while it answers, its words and steps as they are now, where it says them as they come. */
export type SaidSoFar = (text: string, steps: readonly string[]) => void;
/** The answer to one question: the conversation as it is with the question in it, the question, the item it was asked
    of, where it was asked of one, and where to tell what was said so far. */
export type Answering = (
  conversation: Conversation,
  asked: string,
  aboutId: string,
  partial: SaidSoFar,
  /* what of the item was picked in its tool, as the Properties name it, or '' */
  part?: string,
  /* aborted where the person stopped the answer: the agent stops working on it as soon as it can */
  stop?: AbortSignal,
) => Promise<Answer>;

/** An agent, as the conversations are answered by it. */
export interface Answerer {
  /* Who answers a question a person asks in a project, worked out before the question is said: it refuses, in
     words, where nothing can answer, so that a question nobody would answer is not kept. */
  prepare: (project: Opened, call: Call) => Promise<Answering>;
  /* the conversations a project starts with, where none are kept */
  seed?: ((project: Opened) => Promise<Conversation[]>) | undefined;
  /* told that a conversation is gone, so that what it held for it is let go */
  forget?: (conversationId: string) => void;
  /* whether a question it was still answering when its part stopped is answered when the part starts again: true for
     an agent that only reads, as the example agent does, which a page's storage that starts again would otherwise leave
     with a question nobody answers; an agent that may change things is not asked twice without the person */
  resumes?: boolean;
}
