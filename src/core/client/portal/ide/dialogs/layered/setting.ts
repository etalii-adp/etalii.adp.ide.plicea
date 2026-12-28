/* What a setting is, and the levels and pages it stands on. */
import type { Tag } from '../../../settings/use-fetch';
import type { FoundBy } from '../../../settings/tool-words';
import type { EntryColumn, ToolSetting } from '../../../../contract/types';

export type LevelName = 'host' | 'user' | 'workspace' | 'project';
/* the levels, from the least specific to the most */
export const LEVELS: readonly LevelName[] = ['host', 'user', 'workspace', 'project'];
export const LEVEL_NAMES: Record<LevelName, string> = {
  host: 'Host instance',
  user: 'User',
  workspace: 'Workspace',
  project: 'Project',
};

/* a setting: where the dialog shows it, what it is called, what can be chosen, and what it is where nothing sets it */
export interface Setting {
  readonly key: string;
  readonly page: string;
  readonly label: string;
  /* what the setting is for, where its name does not say it all: the dialog says it in a tooltip beside the name */
  readonly about?: string;
  /* what the dialog says under the setting's row, as why the version of a tool a level chose is not run */
  readonly note?: string;
  /* what the dialog says in a tooltip on the setting's name, as the tools a tool depends on, one to a line */
  readonly tip?: string;
  /* the tag of the row's tool, as "showcase", and what the dialog says of it in a tooltip */
  readonly tag?: Tag | undefined;
  /* what the row's tool is found by, which the Structured view of Tools shows */
  readonly foundBy?: FoundBy;
  /* a secret is written and never shown: only whether a level holds it; lines are text of more than one line, a line for each value; prose is text of paragraphs */
  readonly kind: 'choice' | 'toggle' | 'key' | 'text' | 'secret' | 'lines' | 'prose' | 'entries' | 'button' | 'drawn';
  readonly options?: ReadonlyArray<readonly [string, string]>;
  readonly placeholder?: string;
  readonly fallback: string | boolean;
  /* the columns of each entry of a list of entries (ToolSetting.columns), and the prefix of the secret each of its
     secret columns is kept by for an entry (toolSecrets.<kind>.) */
  readonly columns?: readonly EntryColumn[];
  readonly secretsAs?: string;
  /* what a setting the tool draws itself is drawn by, and whether it can be set while the tool is off
     (ToolSetting.draws, whileOff) */
  readonly draws?: ToolSetting['draws'];
  readonly whileOff?: true;
  /* the tool and the key its service says what it comes to by (ToolSetting.found) */
  readonly found?: { readonly tool: string; readonly key: string };
  /* the person's own other settings it is kept as, where it was one before the dialog had levels */
  readonly own?: 'theme' | '--fs' | '--row' | 'anim';
  /* the key of the setting whose row it is drawn on, beside that setting's own field, where it has no row of its own */
  readonly beside?: string;
  /* the key of the setting whose row it is drawn at the foot of, as Reload under the tool locations */
  readonly below?: string;
  /* the key of the list that shows what it holds, where it has no row of its own (tool-locations.ts) */
  readonly listedIn?: string;
  /* the key of the row it is drawn under, folded with that row's other settings until the row is opened: a tool's own
     setting under the tool's row of Tools (its settings panel) */
  readonly under?: string;
  /* shown only while the setting of this key holds one of these values, as a source's own settings beneath it */
  readonly shownWhen?: { readonly key: string; readonly is: readonly string[] };
}

export const PAGES = {
  appearance: 'Appearance',
  keymap: 'Keymap',
  canvas: 'Canvas',
  tools: 'Tools',
  features: 'Features',
  collaboration: 'Collaboration',
  git: 'Git',
  updates: 'Updates',
  agent: 'Agent',
} as const;
/* what a page is about, where it says something: the dialog says it in a tooltip beside the page's name */
export const PAGE_ABOUT: Partial<Record<string, string>> = {
  [PAGES.tools]:
    'The tools that can be used in this project, where each can run, and the version of each. Web is the online version of Plicea, and local is Plicea on a computer: the desktop app or the service. The tool itself says where it runs, and a tool that does not run where you use Plicea is off there. A tool that is switched off is not loaded: what it would show opens as text. A tool with settings of its own has them in its settings panel, under its row: open the row to see them. They are kept at the level chosen at the top, as every other setting is. Latest is the newest release of a tool, Latest preview its newest version of all, previews included; each version there is is listed with where it is: the one this Plicea comes with, and those of the folders and git repositories tools are found in. Everyone who works in a project runs the versions it chose, so a version is chosen for the project, the workspace or the host instance. A version of a folder or a repository is code this computer runs: the places are set for the workspace or the host instance, never in a project’s files. A folder holds packages of tools (a tool.json beside their code, as tool-package.mjs makes them); a repository has a tag <tool>@<version> for each version.',
  [PAGES.features]:
    'Other ways to work with Plicea that you can choose. Each is kept at the level chosen at the top: for you, or for everyone in a project, a workspace or a host instance.',
  [PAGES.canvas]:
    'What the mouse does on every canvas: the canvas of an area or a group and every tool that draws on one (a causal loop, a dependency graph, a mind map, a timeline, a hype cycle, a radar, a Wardley map, Scribbles, a map). The same everywhere, and not set here: a drag on an element moves it with what is selected, a click selects it alone, a double click works with it, a right click opens its menu, and the left button with Space held moves the canvas. A canvas that selects nothing with a frame, as a mind map or a map, is moved by a left drag either way. A canvas with a wheel gesture of its own, as the timeline that stretches its time, has it on Ctrl and the wheel where the wheel zooms, and on Alt and the wheel where it moves the canvas. The defaults hold for everyone until the host instance, you, the workspace or the project sets another.',
  [PAGES.updates]:
    'How often Plicea looks for a newer version on GitHub. A preview is told of previews too, a release only of releases. Where Plicea can install it, it is downloaded at once and installed when Plicea restarts.',
  [PAGES.agent]:
    'The agent the Agent tool window talks with: a model Plicea reaches through its API with your key, or a coding agent Plicea starts on this computer and talks with through the Agent Client Protocol (ACP). Nothing is set until you set it. A key is kept by the Plicea program, for you or for the host instance, and never in a project, a workspace or this browser; an address, a command and its arguments are never taken from a project’s files. With Anthropic Messages, the tools Anthropic runs on its own servers can be switched on for the model: web search, web fetch and code execution, which Anthropic charges for beside the words.',
  [PAGES.git]:
    'Who your commits in the online version are by. They stay in this browser and reach no repository. Left empty, they are by the visitor of the online version.',
};
