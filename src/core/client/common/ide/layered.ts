/* The settings of the Settings dialog, at the levels they are set at (layers.proto), as IntelliJ keeps them at an
   application level and a project's: the host instance (what its administrator set for everyone), the user (the
   person's own, kept with their other settings, in the browser or in their account), the workspace and the project.
   What a setting is is what the most specific level that sets it says: the project over the workspace over the user
   over the host instance, and its default where none sets it. The look of the page and the keys of the commands
   follow what holds, from the moment the project is open and every time a level changes. */
import { updateEvery } from './app-updates';
import { personal } from '../../../storage';
import {
  AGENT_API,
  AGENT_ARGUMENTS,
  AGENT_PROMPT,
  AGENT_PROMPT_PLICEA,
  AGENT_COMMAND,
  AGENT_CODE_EXECUTION,
  AGENT_CONNECTION,
  AGENT_ENDPOINT,
  AGENT_KEY,
  AGENT_MODEL,
  AGENT_TOOL_SEARCH,
  AGENT_WEB_FETCH,
  AGENT_WEB_SEARCH,
  CANVAS_ADDS,
  CANVAS_LEFT_DRAG,
  CANVAS_MOVE_BUTTON,
  CANVAS_WHEEL,
  levelledSettingOf,
  levelledValueRefused,
  settableAt,
  TOOL_OWN_PREFIX,
  TOOL_SECRET_PREFIX,
} from '../../../storage/rules';
import { chosenVersion, compareVersions, LATEST, LATEST_PREVIEW } from '../../../loader/loaded';
import type { Personal } from '../../../storage/local';
import { layerPrefs } from '../prefs';
import { applyKeymap, COMMAND_NAMES, DEFAULT_KEYS, type Command } from '../keys';
import { applyGestures, DEFAULT_GESTURES } from '../tool/shared/gestures';
import { keepOut, switchOff, toolKinds } from './kinds';
import { switchToolsOff } from '../../../loader/client/shown';
import { closeDocumentsOf } from './documents-closing';
import { LOCATION_COLUMNS, LOCATION_KEYS, TOOL_LOCATIONS } from './tool-locations';
import { pagePortal } from './portal';
import { pageChanged, state, toolChanged } from './state';
import { openedProject, pageStorage } from './storage';
import type { EntryColumn, ToolSetting } from '../../contract/types';
import type { Tag } from '../settings/dialog';
import type { FoundBy } from '../settings/tool-words';
import { present } from '../../../platform/present';
import { drop } from '../../../platform/drop';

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
  readonly tag?: Tag;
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
/* the feature that says how Settings > Tools shows the tools (Peter, 2026-12-22), and its Structured view */
export const TOOLS_VIEW = 'features.toolsView';
export const STRUCTURED = 'structured';
/* how often the desktop app looks for a newer version, in minutes, 0 for only at its start and when asked (src/desktop/
   updates.mjs); the page is the app's alone */
export const UPDATE_EVERY = 'updates.every';
/* the keys of the author of the commits a visitor of the online version makes (etalii.adp spec 105, FR-012); the worker
   that answers for the online version reads them of the person's own level */
export const AUTHOR_NAME = 'git.authorName';
export const AUTHOR_EMAIL = 'git.authorEmail';
/* the key of the setting that switches the tool of a kind on or off */
export const TOOL_KEY = 'tools.';
/* the key of the setting that says which version of the tool of a kind is used */
export const TOOL_VERSION_KEY = 'toolVersions.';
/* the key of the button of the Tools page that has the places tools are found in read again; no level keeps it */
export const TOOLS_RELOAD = 'toolLocations.reload';
/* does what the button of an action of the dialog does: answers once it is done, and fails with why it could not */
export async function actOn(key: string): Promise<void> {
  if (key === TOOLS_RELOAD) {
    await openedProject()?.layers.reloadTools();
  }
}
/* the key of a setting a tool has of its own (ToolSetting), after the kind of the tool: toolSettings.<kind>.<key> */
export const TOOL_SETTING_KEY = 'toolSettings.';
/* the versions a tool can be chosen at: its newest release, or its newest preview. Every tool comes with Plicea and has
   one version, so both are that one until tools have versions of their own; each version a tool has is added here
   then. */
export const TOOL_VERSIONS = [
  ['latest', 'Latest'],
  ['latest-preview', 'Latest preview'],
] as const;

const SIZES = [
  ['12px', 'Small'],
  ['13px', 'Default'],
  ['14px', 'Large'],
] as const;
const DENSITIES = [
  ['22px', 'Compact'],
  ['24px', 'Default'],
  ['28px', 'Comfortable'],
] as const;

/* the agent's settings (etalii.adp spec 114): none has a default, so that nothing is reached or run until a person or
   the administrator chose it; "Not set" takes a choice away at the level that is chosen */
const NOT_SET = ['', 'Not set'] as const;
const AGENT: readonly Setting[] = [
  {
    key: AGENT_CONNECTION,
    page: PAGES.agent,
    label: 'Connection',
    kind: 'choice',
    options: [NOT_SET, ['api', 'A model through its API'], ['acp', 'A coding agent through ACP']],
    fallback: '',
  },
  {
    key: AGENT_API,
    page: PAGES.agent,
    label: 'API',
    kind: 'choice',
    options: [
      NOT_SET,
      ['anthropic', 'Anthropic Messages'],
      ['openai', 'OpenAI'],
      ['gemini', 'Google Gemini'],
      ['openai-compatible', 'OpenAI-compatible (Ollama, LM Studio, vLLM, …)'],
    ],
    fallback: '',
  },
  { key: AGENT_ENDPOINT, page: PAGES.agent, label: 'Address of the API', kind: 'text', fallback: '' },
  { key: AGENT_MODEL, page: PAGES.agent, label: 'Model', kind: 'text', fallback: '' },
  { key: AGENT_KEY, page: PAGES.agent, label: 'API key', kind: 'secret', fallback: '' },
  /* Anthropic's server tools, shown only while the API is Anthropic Messages */
  {
    key: AGENT_WEB_SEARCH,
    page: PAGES.agent,
    label: 'Web search',
    about:
      'The model searches the web, and lists the pages it cites under its answer. Anthropic runs it, and charges for each search.',
    kind: 'toggle',
    fallback: false,
  },
  {
    key: AGENT_WEB_FETCH,
    page: PAGES.agent,
    label: 'Web fetch',
    about:
      'The model reads a web page whose address is in the conversation, and checks each page or file it read before it uses it. Anthropic runs it.',
    kind: 'toggle',
    fallback: false,
  },
  {
    key: AGENT_CODE_EXECUTION,
    page: PAGES.agent,
    label: 'Code execution',
    about:
      'The model runs code in a sandbox of Anthropic’s, to calculate or to analyse what it was given. Anthropic runs it.',
    kind: 'toggle',
    fallback: false,
  },
  {
    key: AGENT_TOOL_SEARCH,
    page: PAGES.agent,
    label: 'Tool search',
    about:
      'The model is shown Plicea’s own functions and those of the document you have open, and finds the functions of the other tools with Anthropic’s tool search when it needs them: fewer functions to choose from, and fewer words per question. Switched off, it is shown every function, as with every other API.',
    kind: 'toggle',
    fallback: true,
  },
  { key: AGENT_COMMAND, page: PAGES.agent, label: 'Command of the coding agent', kind: 'text', fallback: '' },
  {
    key: AGENT_ARGUMENTS,
    page: PAGES.agent,
    label: 'Arguments, one on each line',
    kind: 'lines',
    fallback: '',
  },
  {
    key: AGENT_PROMPT,
    page: PAGES.agent,
    label: 'System prompt',
    about:
      'What the agent is told before the conversation. {person} and {project} are filled in with your name and the project’s. Where it is empty, Plicea’s own is used.',
    kind: 'prose',
    placeholder: AGENT_PROMPT_PLICEA,
    fallback: '',
  },
];

/* what the mouse does on every canvas (src/core/client/common/tool/shared/gestures.ts) */
const CANVAS: readonly Setting[] = [
  {
    key: CANVAS_LEFT_DRAG,
    page: PAGES.canvas,
    label: 'Left drag on the empty canvas',
    kind: 'choice',
    options: [
      ['frame', 'Selects with a frame'],
      ['move', 'Moves the canvas (Shift draws a frame)'],
    ],
    fallback: DEFAULT_GESTURES.leftDrag,
  },
  {
    key: CANVAS_MOVE_BUTTON,
    page: PAGES.canvas,
    label: 'Move the canvas by dragging with',
    about:
      'A click of the right button that does not move opens the context menu still. The left button with Space held moves the canvas too.',
    kind: 'choice',
    options: [
      ['right', 'The right button'],
      ['middle', 'The middle button'],
    ],
    fallback: DEFAULT_GESTURES.moveButton,
  },
  {
    key: CANVAS_WHEEL,
    page: PAGES.canvas,
    label: 'Mouse wheel',
    kind: 'choice',
    options: [
      ['zoom', 'Zooms around the pointer'],
      ['move', 'Moves the canvas (Shift across, Ctrl zooms)'],
    ],
    fallback: DEFAULT_GESTURES.wheel,
  },
  {
    key: CANVAS_ADDS,
    page: PAGES.canvas,
    label: 'Add to the selection with',
    about:
      'The key held while clicking or framing adds what is clicked or framed to what is selected, or takes what is clicked out of it.',
    kind: 'choice',
    options: [
      ['shift-or-ctrl', 'Shift or Ctrl'],
      ['shift', 'Shift'],
      ['ctrl', 'Ctrl'],
    ],
    fallback: DEFAULT_GESTURES.adds,
  },
];

/* The features a person can choose, a row each on Features: a feature that changes how a person works with something is
   added here, with what it was before as its first option and its fallback. */
const FEATURES: readonly Setting[] = [
  {
    key: TOOLS_VIEW,
    page: PAGES.features,
    label: 'Tools view',
    about:
      'How Settings > Tools shows the tools. Standard is one list of every tool, by name. Structured has a page below Tools for each thing you want to do, says what each tool is for, and finds them by keywords, by kind and by the files they work with.',
    kind: 'choice',
    options: [
      ['standard', 'Standard'],
      [STRUCTURED, 'Structured'],
    ],
    fallback: 'standard',
  },
];

const FIXED: readonly Setting[] = [
  {
    key: 'appearance.theme',
    page: PAGES.appearance,
    label: 'Theme',
    kind: 'choice',
    options: [
      ['', 'Follow the system'],
      ['dark', 'Dark'],
      ['light', 'Light'],
    ],
    fallback: '',
    own: 'theme',
  },
  {
    key: 'appearance.fontSize',
    page: PAGES.appearance,
    label: 'Font size',
    kind: 'choice',
    options: SIZES,
    fallback: '13px',
    own: '--fs',
  },
  {
    key: 'appearance.density',
    page: PAGES.appearance,
    label: 'Density',
    kind: 'choice',
    options: DENSITIES,
    fallback: '24px',
    own: '--row',
  },
  {
    key: 'appearance.animate',
    page: PAGES.appearance,
    label: 'Animate moving between levels',
    kind: 'toggle',
    fallback: true,
    own: 'anim',
  },
  {
    key: 'appearance.grid',
    page: PAGES.appearance,
    label: 'Show the dot grid on canvases and diagrams',
    kind: 'toggle',
    fallback: true,
  },
  {
    key: UPDATE_EVERY,
    page: PAGES.updates,
    label: 'Check for updates',
    kind: 'choice',
    options: [
      ['15', 'Every 15 minutes'],
      ['60', 'Every hour'],
      ['240', 'Every 4 hours'],
      ['1440', 'Every day'],
      ['0', 'Only at the start and when asked'],
    ],
    fallback: '15',
  },
  {
    key: AUTHOR_NAME,
    page: PAGES.git,
    label: 'Author name',
    kind: 'text',
    fallback: '',
    placeholder: 'Visitor of the online version',
  },
  {
    key: AUTHOR_EMAIL,
    page: PAGES.git,
    label: 'Author email',
    kind: 'text',
    fallback: '',
    placeholder: 'visitor@showcase.plicea.net',
  },
  ...CANVAS,
  ...FEATURES,
  ...(Object.keys(DEFAULT_KEYS) as Command[]).map((command): Setting => ({
    key: 'keymap.' + command,
    page: PAGES.keymap,
    label: COMMAND_NAMES[command],
    kind: 'key',
    fallback: DEFAULT_KEYS[command],
  })),
];
/* every setting: the fixed ones, and two for the tool of each kind that opens in a tool of its own, as the catalogue
   the page read has them: whether it is used, and at which version, drawn on one row */
export const settings = (): readonly Setting[] => [
  ...FIXED,
  ...AGENT,
  ...TOOL_PLACES,
  /* every tool, by its label: whether it is used and at which version (Peter, 2026-12-21: every tool has a row) */
  ...toolRows()
    .filter(one => !takenOut(one.tool))
    .sort((one, other) => one.label.localeCompare(other.label))
    .flatMap(one => toolRow(one.name, one.label, one.tool)),
  ...toolSettings(),
];
/* the tag beside a tool's name, as the tool says it of itself (Peter, 2026-12-22), and what its tooltip says */
const TAGS_SAID: Readonly<Record<string, string>> = {
  showcase: 'This is an example tool: it shows what such a tool could look like, and does not do all of its work.',
  preview: 'This tool is a preview: it can be tried, and may still change a lot.',
  beta: 'This tool is in beta: it is nearly done, and may still have faults.',
};
function tagOf(tool: string): Tag | undefined {
  const tag = openedProject()?.layers.toolTags[tool];
  return tag ? { name: tag, about: TAGS_SAID[tag] ?? `This tool is tagged "${tag}".` } : undefined;
}
/* What a tool is found by in the Structured view of Tools: what it says of itself, and what its kind says of it. A tool
   that says nothing, as one of a package made elsewhere may, is found by its name and its kind. */
function foundByOf(name: string, tool: string): FoundBy {
  const said = openedProject()?.layers.toolDiscoveries[tool];
  const { kinds, words } = pageStorage().catalogue;
  const kind = Object.hasOwn(kinds, name) ? kinds[name] : undefined;
  const word = kind?.tool ? words[kind.tool] : undefined;
  const ending = endingOf(kind?.stored);
  return {
    purpose: said?.purpose ?? '',
    about: said?.about ?? '',
    keywords: said?.keywords ?? [],
    ...(word ? { word } : {}),
    ...(ending ? { ending } : {}),
    ...(kind ? { icon: kind.icon, colour: `c-${kind.colour}` } : {}),
  };
}
/* the ending, or the name, of the files a kind is kept as, where that says something of it: .adp is every tool's, and a
   folder of several files has no one ending */
function endingOf(stored: string | readonly string[] | undefined): string {
  const files = typeof stored === 'string' ? [stored] : (stored ?? []);
  const file = files.length === 1 ? (files[0] ?? '') : '';
  return file === '@' || file === '.adp' ? '' : file.replace(/^(?:\*|\.\/)/, '');
}
/* The row of a tool on Tools, the same for every tool: whether it is used, and at which version, beside each other.
   A tool is named by its kind, or, where it has none, by the name it is called (OSM Overpass). */
function toolRow(name: string, label: string, tool: string): Setting[] {
  return [
    {
      key: TOOL_KEY + name,
      page: PAGES.tools,
      label,
      kind: 'toggle',
      fallback: true,
      ...needsNote(tool || name),
      tag: tagOf(tool || name),
      foundBy: foundByOf(name, tool || name),
    },
    {
      key: TOOL_VERSION_KEY + name,
      page: PAGES.tools,
      label: `${label} version`,
      kind: 'choice',
      options: versionOptions(name, tool),
      fallback: TOOL_VERSIONS[0][0],
      beside: TOOL_KEY + name,
    },
  ];
}
/* Why a tool of a row of Tools is off here and cannot be switched on, in words: it does not run where Plicea does, or
   cannot run without a tool that does not; nothing where it can. */
export function notHereSaid(name: string, rows: ReturnType<typeof toolRows> = toolRows()): string {
  const tool = rows.find(one => one.name === name)?.tool;
  const opened = openedProject();
  if (!tool || !opened?.layers.toolsOff.some(one => one.tool === tool && one.notHere)) {
    return '';
  }
  const places = opened.layers.toolPlaces[tool] ?? [];
  if (places.length === 1) {
    return places[0] === 'local'
      ? 'It runs in Plicea on your own computer alone, so it is off in the online version.'
      : 'It runs in the online version of Plicea alone, so it is off here.';
  }
  return 'It cannot run without a tool that does not run in this Plicea.';
}
/* whether a tool was taken out of the folder of Plicea's own tools: it is not there, so Tools does not list it */
const takenOut = (tool: string): boolean =>
  !!tool && !!openedProject()?.layers.toolsOff.some(one => one.tool === tool && one.takenOut);
/* the tools without a kind that have settings of their own */
const namedTools = () => pagePortal()?.views.namedTools?.() ?? [];
/* The tools Settings > Tools has a row for, each by the name the levels say it by, its label and its folder: each kind
   that opens in a tool of its own, and each tool without a kind, as the program says them (ToolVersion.label and name:
   OSM Overpass by the name it is called, the xUnit tests and the libraries by their folders), or, where the program
   says none, those the page has with settings of their own. */
export function toolRows(): ReadonlyArray<{ name: string; label: string; tool: string }> {
  const rows = new Map<string, { name: string; label: string; tool: string }>();
  for (const kind of toolKinds()) {
    rows.set(kind.name, { name: kind.name, label: kind.label, tool: toolOf(kind.type ?? '') });
  }
  /* a tool with a tag has its row also where its kind opens as text or as a folder here */
  for (const kind of Object.values(pageStorage().catalogue.kinds)) {
    const tool = toolOf(kind.type ?? '');
    if (tagOf(tool)) {
      rows.set(kind.name, { name: kind.name, label: kind.label, tool });
    }
  }
  for (const one of openedProject()?.layers.toolVersions ?? []) {
    if (one.name && one.label && !rows.has(one.name)) {
      rows.set(one.name, { name: one.name, label: one.label, tool: one.tool });
    }
  }
  for (const named of namedTools()) {
    if (!rows.has(named.name)) {
      rows.set(named.name, { name: named.name, label: named.label, tool: named.tool ?? '' });
    }
  }
  return [...rows.values()];
}
/* The tools that are on and cannot run without the tool of a row, by their labels: while any is, that tool cannot be
   switched off (Peter, 2026-12-21). isOn says of a row's name whether it is on, as the dialog holds it now. */
export function neededBy(
  name: string,
  isOn: (name: string) => boolean,
  rows: ReturnType<typeof toolRows> = toolRows(),
): readonly string[] {
  const tool = rows.find(one => one.name === name)?.tool;
  if (!tool) {
    return [];
  }
  const versions = openedProject()?.layers.toolVersions ?? [];
  return rows
    .filter(
      one =>
        one.tool !== tool &&
        !takenOut(one.tool) &&
        isOn(one.name) &&
        versions.some(
          version =>
            version.tool === one.tool &&
            version.loaded &&
            version.needs.some(need => need.tool === tool && !need.optional),
        ),
    )
    .map(one => one.label)
    .sort((one, other) => one.localeCompare(other));
}
/* the places tools are found in, beside the ones Plicea comes with (src/core/storage/rules.ts): one list, which is kept
   as the two settings of its folders and its git repositories (tool-locations.ts), with Reload at its foot */
const TOOL_PLACES: readonly Setting[] = [
  {
    key: TOOL_LOCATIONS,
    page: PAGES.tools,
    label: 'Tool locations',
    about:
      'Where tools are found, beside the ones Plicea comes with: folders of the computer Plicea runs on, by their whole path, and git repositories, by their address. The folders are looked in first, then the repositories, each from the top. Reload looks at them again now, and loads anew every tool whose package was added, taken away or changed there, without a restart.',
    kind: 'entries',
    columns: LOCATION_COLUMNS,
    fallback: '',
  },
  ...LOCATION_KEYS.map((key): Setting => ({
    key,
    page: PAGES.tools,
    label: 'Tool locations',
    kind: 'lines',
    fallback: '',
    listedIn: TOOL_LOCATIONS,
  })),
  {
    key: TOOLS_RELOAD,
    page: PAGES.tools,
    label: 'Reload the tool locations',
    kind: 'button',
    fallback: '',
    placeholder: 'Reload',
    below: TOOL_LOCATIONS,
  },
];
/* What the tooltip on a tool's name on Tools says: the tool's id (its folder, as package.json and the needs of other
   tools name it; Peter, 2026-12-21), and what the version the project runs depends on (src/core/platform/kind.ts,
   ToolNeed): the tools it cannot run without, and those it works with where they are there, each with the versions of
   it that fit, where the program says what it runs. */
function needsNote(tool: string): { note?: string; tip: string } {
  const versions = openedProject()?.layers.toolVersions ?? [];
  /* a version a level chose that is not run says why below the row, as the project's Problems do */
  const refused = versions.find(one => one.tool === tool && one.refused);
  const note = refused ? { note: `Not run: ${refused.version} ${refused.refused}` } : {};
  const running = versions.find(one => one.tool === tool && one.loaded);
  const id = `Tool id: ${tool}`;
  return { ...note, tip: running?.needs.length ? `${id}\n\n${needsTip(running.needs)}` : id };
}
/* the tools a tool needs, one to a line with the versions of it that fit, those it can do without after them: what the
   tooltip on its name on Tools says */
export function needsTip(needs: ReadonlyArray<{ tool: string; range: string; optional?: boolean }>): string {
  const listed = (optional: boolean): string[] =>
    needs.filter(one => !!one.optional === optional).map(need => `${need.tool} ${need.range}`);
  const required = listed(false);
  const optional = listed(true);
  return [
    ...(required.length ? ['Needs:', ...required] : []),
    ...(optional.length ? [...(required.length ? [''] : []), 'Optional:', ...optional] : []),
  ].join('\n');
}
/* What the version of the tool of a kind can be chosen at: Latest and Latest preview, each with the version it is now,
   and every version there is of the tool, newest first, with where it is. A version a level chose that is no longer
   found is listed as such. */
function versionOptions(kindName: string, tool: string): ReadonlyArray<readonly [string, string]> {
  const there = (openedProject()?.layers.toolVersions ?? []).filter(one => one.tool === tool);
  if (!there.length) {
    return TOOL_VERSIONS;
  }
  const seen = new Set<string>();
  const versions = [...there]
    .sort((one, other) => compareVersions(other.version, one.version))
    .filter(one => !seen.has(one.version) && seen.add(one.version));
  const chosen = (['host', 'workspace', 'project'] as const)
    .map(level => openedProject()?.layers[level].values[TOOL_VERSION_KEY + kindName])
    .flatMap(text => {
      const value = text === undefined ? undefined : parsed(text);
      return typeof value === 'string' && value !== LATEST && value !== LATEST_PREVIEW && !seen.has(value)
        ? [value]
        : [];
    });
  return [
    [LATEST, `Latest (${chosenVersion(LATEST, there, tool).version.version})`],
    [LATEST_PREVIEW, `Latest preview (${chosenVersion(LATEST_PREVIEW, there, tool).version.version})`],
    ...versions.map((one): [string, string] => [
      one.version,
      `${one.version} · ${one.location || 'comes with Plicea'}`,
    ]),
    ...[...new Set(chosen)].map((version): [string, string] => [version, `${version} · not found`]),
  ];
}
/* the settings the tools have of their own, each on the page it names, or else in the tool's settings panel: under the
   tool's row of Tools, folded until that row is opened */
const toolSettings = (): Setting[] => [
  ...toolKinds().flatMap(kind => settingsOfTool(kind.name, pagePortal()?.views.settingsOf?.(kind.name) ?? [])),
  ...namedTools().flatMap(named => settingsOfTool(named.name, named.settings)),
];
/* the settings of the tool of a kind, or of a tool without a kind by its name, as the dialog shows them */
const settingsOfTool = (kind: string, own: readonly ToolSetting[]): Setting[] =>
  own.map((one): Setting => ({
    key: toolSettingKey(kind, one),
    page: one.page ?? PAGES.tools,
    ...((one.page ?? PAGES.tools) === PAGES.tools ? { under: TOOL_KEY + kind } : {}),
    label: one.label,
    ...(one.about ? { about: one.about } : {}),
    kind: one.kind,
    ...(one.options ? { options: one.options } : {}),
    ...(one.placeholder ? { placeholder: one.placeholder } : {}),
    ...(one.columns ? { columns: one.columns, secretsAs: `${TOOL_SECRET_PREFIX}${kind}.` } : {}),
    ...(one.draws ? { draws: one.draws } : {}),
    ...(one.whileOff ? { whileOff: one.whileOff } : {}),
    ...(one.found ? { found: { tool: kind, key: one.key } } : {}),
    fallback: one.fallback,
    ...(one.shownWhen
      ? {
          shownWhen: {
            key: toolSettingKey(
              kind,
              own.find(other => other.key === present(one.shownWhen, 'one.shownWhen').key),
            ),
            is: one.shownWhen.is,
          },
        }
      : {}),
  }));
/* The secret a secret column of a list of entries keeps for one entry (toolSecrets.<kind>.<column>_<id>), as a setting
   of its own, which the dialog writes and takes away as it does every secret; none where no list has such a column. */
function entrySecretOf(key: string): Setting | undefined {
  if (!key.startsWith(TOOL_SECRET_PREFIX)) {
    return undefined;
  }
  for (const list of toolSettings()) {
    for (const column of list.columns ?? []) {
      if (
        column.kind === 'secret' &&
        list.secretsAs &&
        new RegExp(`^${escaped(list.secretsAs + column.key)}_[A-Za-z0-9]+$`).test(key)
      ) {
        return { key, page: list.page, label: `${list.label}: ${column.label}`, kind: 'secret', fallback: '' };
      }
    }
  }
  return undefined;
}
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* the keys of the secrets a level holds that begin so, as the secrets of the entries of a list (entrySecretOf) */
export const secretsHeldAt = (level: LevelName, prefix: string): readonly string[] =>
  secretsAt(level).filter(key => key.startsWith(prefix));
/* what a tool's own setting is kept as: a secret with the program's secrets, one only a person or the host instance
   sets apart from those a project may set, the others as every tool setting */
const toolSettingKey = (kind: string, one: Pick<ToolSetting, 'key' | 'kind' | 'own'> | undefined): string =>
  `${one?.kind === 'secret' ? TOOL_SECRET_PREFIX : one?.own ? TOOL_OWN_PREFIX : TOOL_SETTING_KEY}${kind}.${one?.key ?? ''}`;
/* the pages of the dialog the tools' own settings add, in the order of the tools */
export const toolPages = (): string[] => [
  ...new Set(
    toolSettings()
      .map(setting => setting.page)
      .filter(page => page !== PAGES.tools),
  ),
];
/* what holds of a setting a tool has of its own; undefined where the tool has no such setting */
export function toolSetting(kind: string, key: string): string | boolean | undefined {
  const setting =
    settingOf(`${TOOL_SETTING_KEY}${kind}.${key}`) ??
    settingOf(`${TOOL_OWN_PREFIX}${kind}.${key}`) ??
    settingOf(`${TOOL_SECRET_PREFIX}${kind}.${key}`);
  return setting ? resolved(setting).value : undefined;
}
/* What holds of the settings the tools have of their own, by the key each is kept by, worked out at once for whoever
   reads many of them. */
export const toolSettingsHeld = (): ReadonlyMap<string, string | boolean> =>
  new Map(
    toolSettings()
      .filter(setting => setting.kind !== 'secret')
      .map(setting => [setting.key, resolved(setting).value]),
  );
/* The key a tool's own setting has among the tool's, of the key it is kept by; undefined for a setting of another tool,
   one of no tool, and a secret, which is never read back. */
export const ownKeyOf = (tool: string, key: string): string | undefined =>
  [TOOL_SETTING_KEY, TOOL_OWN_PREFIX]
    .map(prefix => `${prefix}${tool}.`)
    .flatMap(prefix => (key.startsWith(prefix) ? [key.slice(prefix.length)] : []))[0];
/* what the tools' own settings held when they were last put in place, so that a tool is drawn again once one changed */
let toolSettingsWere = '';
export const settingOf = (key: string): Setting | undefined =>
  settings().find(one => one.key === key) ?? entrySecretOf(key);
/* the version of the tool of a kind that holds: what the most specific level says, or Latest */
export function toolVersion(kind: string): string {
  const setting = settingOf(TOOL_VERSION_KEY + kind);
  return setting ? String(resolved(setting).value) : TOOL_VERSIONS[0][0];
}

/* what a level sets of a setting, or undefined where it sets nothing */
export function valueAt(level: LevelName, setting: Setting): string | boolean | undefined {
  /* a setting of the agent's is passed over where it cannot be set, as in a project's file, or is no value of it */
  if (!settableAt(setting.key, level)) {
    return undefined;
  }
  if (setting.kind === 'secret') {
    return secretsAt(level).includes(setting.key) || undefined;
  }
  const value = ownValueAt(level, setting);
  return value !== undefined && levelledValueRefused(setting.key, value) ? undefined : value;
}
/* the secrets a level holds, by their keys alone: the host instance's and the person's, as the program keeps them */
const secretsAt = (level: LevelName): readonly string[] =>
  level === 'host' || level === 'user' ? (openedProject()?.layers.secrets[level] ?? []) : [];
/* what a level's own file or the person's own settings say of a setting, whether or not it holds there */
export function ownValueAt(level: LevelName, setting: Setting): string | boolean | undefined {
  if (level === 'user') {
    if (setting.own) {
      const own = personal.get()[setting.own];
      return own === undefined || own === null ? undefined : (own as string | boolean);
    }
    const text = personal.get().values?.[setting.key];
    return text === undefined ? undefined : parsed(text);
  }
  const text = openedProject()?.layers[level].values[setting.key];
  return text === undefined ? undefined : parsed(text);
}
/* what holds of the agent's connection: 'api', 'acp' or nothing */
export const agentConnection = (): string =>
  String(resolved(present(settingOf(AGENT_CONNECTION), 'settingOf(AGENT_CONNECTION)')).value);
/* why a secret cannot be written at a level, where it cannot: by a storage that keeps none, as in the online version */
export const secretsLockedWhy = (): string => openedProject()?.layers.secrets.locked ?? 'No project is open.';
const parsed = (text: string): string | boolean | undefined => {
  try {
    const value = JSON.parse(text) as unknown;
    return typeof value === 'string' || typeof value === 'boolean' ? value : undefined;
  } catch {
    return undefined;
  }
};

/* what holds of a setting, and the level that says so; the default where no level does */
export function resolved(setting: Setting): { value: string | boolean; from: LevelName | 'default' } {
  for (const level of [...LEVELS].reverse()) {
    const value = valueAt(level, setting);
    if (value !== undefined) {
      return { value, from: level };
    }
  }
  return { value: setting.fallback, from: 'default' };
}

/* why a level cannot be written here, where it cannot */
export function lockedWhy(level: LevelName): string {
  if (level === 'user') {
    return '';
  }
  return openedProject()?.layers[level].locked ?? 'No project is open.';
}
/* where a level is kept, in words */
export function whereOf(level: LevelName): string {
  if (level === 'user') {
    return 'your profile, kept with your account where you are signed in, and in this browser';
  }
  return openedProject()?.layers[level].where ?? '';
}

/* sets a setting at a level, or takes it away from there where value is undefined */
export async function setAt(level: LevelName, setting: Setting, value: string | boolean | undefined): Promise<void> {
  /* the agent's settings and the places of tools have no value that is empty: an empty one is taken away (FR-027) */
  if (levelledSettingOf(setting.key) && value === '') {
    value = undefined;
  }
  if (setting.kind === 'secret') {
    if (level !== 'host' && level !== 'user') {
      throw new Error('A secret is kept for you or for the host instance.');
    }
    await openedProject().layers.setSecret(level, setting.key, typeof value === 'string' ? value : '');
    return;
  }
  if (level === 'user') {
    if (setting.own) {
      personal.set({ [setting.own]: value === '' && setting.own === 'theme' ? null : value });
    } else {
      const values = { ...personal.get().values };
      if (value === undefined) {
        drop(values, setting.key);
      } else {
        values[setting.key] = JSON.stringify(value);
      }
      personal.set({ values });
    }
    applyLayered();
    return;
  }
  const kept = openedProject().layers.set(level, setting.key, value);
  applyLayered();
  await kept;
}

/* what the levels other than the person's own set of the person's other settings, as the look of the page takes them */
function ownOf(levels: readonly LevelName[]): Personal {
  const prefs: Record<string, unknown> = {};
  for (const setting of FIXED) {
    for (const level of levels) {
      const value = valueAt(level, setting);
      if (setting.own && value !== undefined) {
        prefs[setting.own] = setting.own === 'theme' && value === '' ? null : value;
      }
    }
  }
  return prefs as Personal;
}

/* puts what holds in place: the look of the page, the keys of the commands, and whether moving is animated */
export function applyLayered(): void {
  for (const heard of settingsHeard) {
    heard();
  }
  layerPrefs(ownOf(['host']), ownOf(['workspace', 'project']));
  const keys: Partial<Record<Command, string>> = {};
  for (const setting of FIXED) {
    if (setting.kind === 'key') {
      const { value } = resolved(setting);
      keys[setting.key.slice('keymap.'.length) as Command] = typeof value === 'string' ? value : '';
    }
  }
  applyKeymap(keys);
  /* what the mouse does on every canvas */
  applyGestures({
    leftDrag: resolved(present(settingOf(CANVAS_LEFT_DRAG), 'settingOf(CANVAS_LEFT_DRAG)')).value,
    moveButton: resolved(present(settingOf(CANVAS_MOVE_BUTTON), 'settingOf(CANVAS_MOVE_BUTTON)')).value,
    wheel: resolved(present(settingOf(CANVAS_WHEEL), 'settingOf(CANVAS_WHEEL)')).value,
    adds: resolved(present(settingOf(CANVAS_ADDS), 'settingOf(CANVAS_ADDS)')).value,
  });
  /* the tools that are switched off, as the levels say and as the program says it runs none of (a tool taken out of
     the folder of Plicea's own tools, or one that cannot run without such a tool); the documents that use one that
     goes now are closed first, and what shows is drawn again where that changed */
  const toolsOff = new Set((openedProject()?.layers.toolsOff ?? []).map(one => one.tool));
  const off = new Set([
    ...settings()
      .filter(setting => setting.key.startsWith(TOOL_KEY) && resolved(setting).value === false)
      .map(setting => setting.key.slice(TOOL_KEY.length)),
    ...Object.values(pageStorage().catalogue.kinds)
      .filter(kind => toolsOff.has(toolOf(kind.type ?? '')))
      .map(kind => kind.name),
  ]);
  /* the versions of tools the project runs that the page did not come with */
  const running = (openedProject()?.layers.toolVersions ?? []).filter(one => one.loaded && one.location);
  closeWhatGoes(off, toolsOff, running);
  const notHere = new Set((openedProject()?.layers.toolsOff ?? []).filter(one => one.notHere).map(one => one.tool));
  const keptOut = keepOut(
    new Set(
      Object.values(pageStorage().catalogue.kinds)
        .filter(kind => notHere.has(toolOf(kind.type ?? '')))
        .map(kind => kind.name),
    ),
  );
  const kindsChanged = switchOff(off) || keptOut;
  if (switchToolsOff(toolsOff) || kindsChanged) {
    pageChanged();
  }
  /* the dots of the grid on every canvas and diagram, which the page's styles leave out where they are switched off */
  document.documentElement.classList.toggle(
    'no-grid',
    resolved(present(settingOf('appearance.grid'), "settingOf('appearance.grid')")).value === false,
  );
  updateEvery(Number(resolved(present(settingOf(UPDATE_EVERY), 'settingOf(UPDATE_EVERY)')).value));
  const toolSettingsAre = JSON.stringify(toolSettings().map(setting => resolved(setting).value));
  if (toolSettingsAre !== toolSettingsWere) {
    if (toolSettingsWere) {
      toolChanged();
    }
    toolSettingsWere = toolSettingsAre;
  }
  /* the versions of tools the project runs that the page did not come with: taken in, and what shows drawn again */
  void pagePortal()
    ?.loadTools?.(running)
    .then(async changed => {
      if (!changed) {
        return;
      }
      /* a tool that was added or taken away while the program runs is a kind more or less: the catalogue is read again */
      await pageStorage()
        .catalogue.load()
        .catch(() => undefined);
      toolChanged();
      pageChanged();
    });
  const animate = resolved(present(settingOf('appearance.animate'), "settingOf('appearance.animate')"));
  if (animate.from !== 'default') {
    state.animated = animate.value === true;
  }
}

/* the tool of a kind by its folder, from its type (adp/<tool>@<version>) */
const toolOf = (type: string): string => type.replace(/^adp\//, '').replace(/@.*/, '');
/* what the page let go of last: the kinds switched off, the tools the program runs none of, and the version of each
   tool that runs in place of the one the page came with; nothing before the first time, when nothing was open yet */
let wentBefore:
  { kinds: ReadonlySet<string>; tools: ReadonlySet<string>; ran: ReadonlyMap<string, string> } | undefined;
/* Closes the documents that use a tool the page lets go of now, before it does: a kind switched off, a tool the
   program runs none of any more, or a tool another version of which runs now (Peter, 2026-12-21). A document uses a
   tool where its kind is the tool's, or where it shows in a way the tool adds to its kind (the Tests of xUnit). */
function closeWhatGoes(
  kinds: ReadonlySet<string>,
  tools: ReadonlySet<string>,
  running: ReadonlyArray<{ tool: string; version: string; hash?: string }>,
): void {
  const ran = new Map(running.map(one => [one.tool, `${one.version}#${one.hash ?? ''}`]));
  const before = wentBefore;
  wentBefore = { kinds, tools, ran };
  if (!before) {
    return;
  }
  const goingKinds = new Set([...kinds].filter(kind => !before.kinds.has(kind)));
  const goingTools = new Set([
    ...[...tools].filter(tool => !before.tools.has(tool)),
    ...[...new Set([...before.ran.keys(), ...ran.keys()])].filter(tool => before.ran.get(tool) !== ran.get(tool)),
  ]);
  if (!goingKinds.size && !goingTools.size) {
    return;
  }
  closeDocumentsOf((item, way) => {
    if (item.pseudo) {
      return false;
    }
    if (goingKinds.has(item.kind) || goingTools.has(toolOf(pageStorage().catalogue.kind(item.kind).type ?? ''))) {
      return true;
    }
    const adder = way ? pagePortal().views.addedByOf?.(item.kind, way, item) : undefined;
    return !!adder && goingTools.has(adder);
  });
}

/* tells listener of every change the storage tells of the levels and the tools of the open project, as Reload of
   Settings > Tools brings (a tool added or taken out while the program runs); answers how to stop */
export const onLayersChanged = (listener: () => void): (() => void) =>
  openedProject()?.layers.onChanged(listener) ?? (() => undefined);
/* tells listener of every change of the settings that hold for the open project: of a level of the project, and of
   the person's own; answers how to stop */
const settingsHeard = new Set<() => void>();
export const onSettingsChanged = (listener: () => void): (() => void) => {
  settingsHeard.add(listener);
  return () => void settingsHeard.delete(listener);
};
/* from the moment a project is open: what holds is in place, and follows every change of a level */
let following: (() => void) | null = null;
/* Follows the layers of the opened project, so that a change of a layer changes what the IDE shows. */
export function followLayers(): void {
  wentBefore = undefined;
  following?.();
  following = openedProject().layers.onChanged(applyLayered);
  if (!followsOwn) {
    personal.onTaken(applyLayered);
  }
  followsOwn = true;
  applyLayered();
}
let followsOwn = false;
