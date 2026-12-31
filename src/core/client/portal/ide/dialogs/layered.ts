/* The settings of the Settings dialog, at the levels they are set at (layers.proto), as IntelliJ keeps them at an
   application level and a project's: the host instance (what its administrator set for everyone), the user (the
   person's own, kept with their other settings, in the browser or in their account), the workspace and the project.
   What a setting is is what the most specific level that sets it says: the project over the workspace over the user
   over the host instance, and its default where none sets it. The look of the page and the keys of the commands
   follow what holds, from the moment the project is open and every time a level changes. */
import { projectIfOpen } from '../storage';
import { PAGES, type Setting } from './layered/setting';
import {
  AGENT_API,
  AGENT_ARGUMENTS,
  AGENT_CODE_EXECUTION,
  AGENT_COMMAND,
  AGENT_CONNECTION,
  AGENT_ENDPOINT,
  AGENT_KEY,
  AGENT_MODEL,
  AGENT_PROMPT,
  AGENT_PROMPT_PLICEA,
  AGENT_TOOL_SEARCH,
  AGENT_WEB_FETCH,
  AGENT_WEB_SEARCH,
  CANVAS_ADDS,
  CANVAS_LEFT_DRAG,
  CANVAS_MOVE_BUTTON,
  CANVAS_WHEEL,
} from '../../../../storage/rules';
import { DEFAULT_GESTURES } from '../../tool/kit/controls/gestures';
import { COMMAND_NAMES, DEFAULT_KEYS } from '../../keys/default-keys';
import { namesIn } from '../../../../platform/fields';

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
    await projectIfOpen()?.layers.reloadTools();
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
export const AGENT: readonly Setting[] = [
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
      'The model runs code in a sandbox of Anthropic’s, to calculate or to analyze what it was given. Anthropic runs it.',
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

/* what the mouse does on every canvas (src/core/client/portal/tool/kit/controls/gestures.ts) */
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

export const FIXED: readonly Setting[] = [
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
  ...namesIn(DEFAULT_KEYS).map((command): Setting => ({
    key: 'keymap.' + command,
    page: PAGES.keymap,
    label: COMMAND_NAMES[command],
    kind: 'key',
    fallback: DEFAULT_KEYS[command],
  })),
];
