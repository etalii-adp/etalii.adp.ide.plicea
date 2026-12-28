/* The history of a Git repository as a living picture (Peter, 2026-12-23), after Gource: the files of the repository as a
   graph of its folders, each file as large as it is and in the colour of its type, and the people who worked on it flying
   to the files they make, change and take away, in a colour of their own each. It is no film but a view of the document
   area: below it are the timeline, Play and Pause, how fast time goes, and how the picture is followed.

   A person adds it to a Git repository, whichever it is: the project itself, or a link to another repository (Add Tool in
   its context menu, kept in its .adp under tools), and only there it adds the view History. It has no kind of its own.
   What it shows is read from the repository by its service (service/calls/calls.ts); nothing of it is kept in the
   project, and the repository is never changed. */
import {
  REPOSITORY,
  type ToolAddedTo,
  type ToolDiscovery,
  type ToolNamed,
  type ToolNeed,
  type ToolPlace,
  type ToolShared,
} from '../../../../core/platform/kind';

/* what its functions of the agent begin with, and what Settings > Tools call it */
export const named = {
  name: 'code-git-history',
  formerly: ['githistory'],
  says: 'githistory',
  label: 'Git history',
} as const satisfies ToolNamed;

/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-properties', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Watch who changed which files of a Git repository, from its first commit until now.',
  keywords: ['Git', 'history', 'Gource', 'timeline', 'contributors', 'commits', 'animation', 'repository'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): the history is read from the clone, also from that of a browser */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what a person adds it to, and as what (Add Tool; src/core/platform/kind.ts, ToolAddedTo), as client/client.ts has it */
export const addedTo = {
  label: 'Git history',
  kinds: [REPOSITORY],
} as const satisfies ToolAddedTo;

export const tool = { named, needs, runsOn, discovery, addedTo } satisfies ToolShared;
