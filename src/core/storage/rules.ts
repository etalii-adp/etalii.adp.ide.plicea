/* The rules of the hierarchy that a page and the program's service both go by, each written once: the name an element
   has on disk and its path, the linked repository it is in, a setting a level has from the level above, how a kind
   reads inside a sentence, and what the New Project wizard offers and was told. Each side has its own form of an item,
   so a rule is handed how to read one. Nothing here keeps anything or knows a backend. */
import type { AgentLevel } from './rules/names-and-paths';
import { asText } from '../platform/texts/as-text';
export {
  SETTINGS_FILE,
  USER_SETTINGS_FILE,
  PREVIEW_FILE,
  isAdpDocument,
  isOwnAdp,
  isRegistration,
  slug,
  folderIn,
  cloneFolderName,
  type Kept,
  type Element,
  OWN_REPOSITORY,
  wayTo,
  tidied,
  keptName,
  keptNames,
  wrapsFolder,
  diskOf,
  type Form,
  pathOf,
  linkOf,
  inherited,
  inSentence,
  fits,
  projectNameOf,
  projectNameRefusal,
  answersOf,
  type AgentLevel,
} from './rules/names-and-paths';

export interface AgentSetting {
  readonly key: string;
  readonly levels: readonly AgentLevel[];
  readonly secret: boolean;
  /* the connection the setting belongs to, where it belongs to one, or 'any' where it is used with either and not
     without one */
  readonly when?: 'api' | 'acp' | 'any';
  /* the API the setting belongs to, where it is used with one API alone, as Anthropic's server tools */
  readonly api?: 'anthropic';
}
export const AGENT_CONNECTION = 'agent.connection';
export const AGENT_API = 'agent.model.api';
export const AGENT_ENDPOINT = 'agent.model.endpoint';
export const AGENT_MODEL = 'agent.model.name';
export const AGENT_KEY = 'agent.model.key';
export const AGENT_COMMAND = 'agent.acp.command';
export const AGENT_ARGUMENTS = 'agent.acp.arguments';
/* what the agent is told first, whichever answers: Plicea's own words where no level sets it */
export const AGENT_PROMPT = 'agent.prompt';
/* Plicea's own words for it; {person} and {project} are the person who asks and the project asked in, in a prompt a
   level sets as well */
export const AGENT_PROMPT_PLICEA =
  'You are the agent of Plicea, where a solution\'s knowledge is gathered into one hierarchy that people and agents work in. You are talking with {person} about the project "{project}". Answer in Markdown.';
/* the tools Anthropic runs on its own servers that the model may use where the API is Anthropic Messages, each switched
   on or off: searching the web, fetching a page of it, and running code. They are off where no level switches them on,
   as nothing is reached that was not chosen. */
export const AGENT_WEB_SEARCH = 'agent.model.webSearch';
export const AGENT_WEB_FETCH = 'agent.model.webFetch';
export const AGENT_CODE_EXECUTION = 'agent.model.codeExecution';
export const AGENT_SERVER_TOOLS = [AGENT_WEB_SEARCH, AGENT_WEB_FETCH, AGENT_CODE_EXECUTION] as const;
/* whether, where the API is Anthropic Messages, the functions of the tools other than the one of the document in focus
   are found by the model with Anthropic's tool search rather than shown to it at once; on where no level switches it
   off, as it costs nothing and the model is shown fewer functions. Every other API is shown them all. */
export const AGENT_TOOL_SEARCH = 'agent.model.toolSearch';
/* the agent's settings that are switched on or off */
const AGENT_SWITCHES: readonly string[] = [...AGENT_SERVER_TOOLS, AGENT_TOOL_SEARCH];
/* the most a prompt holds */
const LONGEST_PROMPT = 20000;
const EVERY: readonly AgentLevel[] = ['host', 'user', 'workspace', 'project'];
const NOT_PROJECT: readonly AgentLevel[] = ['host', 'user', 'workspace'];
export const AGENT_SETTINGS: readonly AgentSetting[] = [
  { key: AGENT_CONNECTION, levels: EVERY, secret: false },
  { key: AGENT_API, levels: EVERY, secret: false, when: 'api' },
  { key: AGENT_ENDPOINT, levels: NOT_PROJECT, secret: false, when: 'api' },
  { key: AGENT_MODEL, levels: EVERY, secret: false, when: 'api' },
  { key: AGENT_KEY, levels: ['host', 'user'], secret: true, when: 'api' },
  { key: AGENT_COMMAND, levels: NOT_PROJECT, secret: false, when: 'acp' },
  { key: AGENT_ARGUMENTS, levels: NOT_PROJECT, secret: false, when: 'acp' },
  { key: AGENT_PROMPT, levels: EVERY, secret: false, when: 'any' },
  ...AGENT_SERVER_TOOLS.map((key): AgentSetting => ({
    key,
    levels: EVERY,
    secret: false,
    when: 'api',
    api: 'anthropic',
  })),
  { key: AGENT_TOOL_SEARCH, levels: EVERY, secret: false, when: 'api', api: 'anthropic' },
];
/* the connections, and the APIs a model is reached through, as they are kept */
export const AGENT_CONNECTIONS = ['api', 'acp'] as const;
export const AGENT_APIS = ['anthropic', 'openai', 'gemini', 'openai-compatible'] as const;
export const agentSettingOf = (key: string): AgentSetting | undefined => AGENT_SETTINGS.find(one => one.key === key);

/* A secret a tool has of its own, as an API key it reaches a service with (toolSecrets.<kind>.<key>): kept by the
   program for the person or for the host instance, as the agent's key is, never in a project, a workspace or a
   browser, and read only by the program's service, never by a page, which learns whether it is set. */
export const TOOL_SECRET_PREFIX = 'toolSecrets.';
const TOOL_SECRET = /^toolSecrets\.[a-z0-9-]+\.[A-Za-z][A-Za-z0-9_]*$/;
export const toolSecretSettingOf = (key: string): AgentSetting | undefined =>
  TOOL_SECRET.test(key) ? { key, levels: ['host', 'user'], secret: true } : undefined;
/* A tool's own setting that only a person or the host instance sets, never a project or a workspace, as the folder or
   the command a tool reaches on the person's computer (etalii.adp spec 119, FR-010c): a project's files would
   otherwise have the computer that opens it read or run what they name. Kept as toolOwn.<kind>.<key>. */
export const TOOL_OWN_PREFIX = 'toolOwn.';
const TOOL_OWN = /^toolOwn\.[a-z0-9-]+\.[A-Za-z][A-Za-z0-9_]*$/;
export const toolOwnSettingOf = (key: string): AgentSetting | undefined =>
  TOOL_OWN.test(key) ? { key, levels: ['host', 'user'], secret: false } : undefined;
/** Whether a key is that of a secret the program keeps: the agent's key, or a secret a tool has of its own. */
export const isSecretKey = (key: string): boolean =>
  agentSettingOf(key)?.secret === true || toolSecretSettingOf(key) !== undefined;

/* The places tools are found in, beside the ones Plicea comes with: folders of the computer the program runs on, and
   git repositories. A version of a tool found there is code that Plicea runs, so neither is ever taken from a
   project's files, which are committed and cloned: a project would have the computer that opens it run what it names.
   Each is one place a line, and a level that sets one sets all of them: the most specific level that sets it holds,
   as of every setting. */
export const TOOL_FOLDERS = 'toolLocations.folders';
export const TOOL_REPOSITORIES = 'toolLocations.repositories';
export const TOOL_LOCATION_SETTINGS: readonly AgentSetting[] = [
  { key: TOOL_FOLDERS, levels: NOT_PROJECT, secret: false },
  { key: TOOL_REPOSITORIES, levels: NOT_PROJECT, secret: false },
];
/* a setting that is set only at some levels, and has no value where no level sets it: the agent's, and the places
   tools are found in */
/* the version of the tool of a kind (toolVersions.<kind>): everyone who works in a project runs the versions it chose,
   which a person's own level would make another for each, so it is chosen for the project, the workspace or the host
   instance */
export const TOOL_VERSION_PREFIX = 'toolVersions.';
export const levelledSettingOf = (key: string): AgentSetting | undefined =>
  agentSettingOf(key) ??
  toolSecretSettingOf(key) ??
  toolOwnSettingOf(key) ??
  TOOL_LOCATION_SETTINGS.find(one => one.key === key) ??
  (key.startsWith(TOOL_VERSION_PREFIX) ? { key, levels: ['host', 'workspace', 'project'], secret: false } : undefined);
/* the places of a setting of places, one a line, without the empty lines */
export const locationsIn = (value: unknown): string[] =>
  typeof value === 'string'
    ? value
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean)
    : [];
/* whether a line names a folder by its whole path: from the root of a disk, or from the person's home folder */
const isFolderPath = (line: string): boolean => /^(?:\/|~(?:\/|$)|[A-Za-z]:[\\/]|\\\\)/.test(line);
/* why a line is no address of a git repository, in words; empty where it is one */
function repositoryRefused(line: string): string {
  let address: URL;
  try {
    address = new URL(line);
  } catch {
    return `"${line}" is no address, as https://github.com/… .`;
  }
  if (address.username || address.password) {
    return `"${line}" holds a name or a password, which an address never does.`;
  }
  /* file:// for a repository of this computer, as a tool's own clone is while it is made */
  if (!['https:', 'http:', 'file:'].includes(address.protocol)) {
    return `"${line}" is no https://, http:// or file:// address.`;
  }
  return '';
}
/* why a value of a setting of the places tools are found in is refused, in words; empty where it is not */
export function toolLocationsRefused(key: string, value: unknown): string {
  if (key !== TOOL_FOLDERS && key !== TOOL_REPOSITORIES) {
    return '';
  }
  if (typeof value !== 'string') {
    return 'It is set as text, one place a line.';
  }
  for (const line of locationsIn(value)) {
    if (key === TOOL_FOLDERS && !isFolderPath(line)) {
      return `"${line}" is no whole path of a folder, as C:\\tools or /home/me/tools.`;
    }
    if (key === TOOL_REPOSITORIES) {
      const refused = repositoryRefused(line);
      if (refused) {
        return refused;
      }
    }
  }
  return '';
}
/* What the mouse does on every canvas (src/core/client/portal/tool/kit/controls/gestures.ts): what a left drag on the empty
   canvas does, which button moves the canvas, what the wheel does, and which keys held add to what is selected. Each is one of its choices, at every
   level; the defaults hold where no level sets one. */
export const CANVAS_LEFT_DRAG = 'canvas.leftDrag';
export const CANVAS_WHEEL = 'canvas.wheel';
export const CANVAS_ADDS = 'canvas.addToSelection';
export const CANVAS_MOVE_BUTTON = 'canvas.moveButton';
export const CANVAS_LEFT_DRAGS = ['frame', 'move'] as const;
export const CANVAS_WHEELS = ['zoom', 'move'] as const;
export const CANVAS_ADDS_KEYS = ['shift-or-ctrl', 'shift', 'ctrl'] as const;
export const CANVAS_MOVE_BUTTONS = ['right', 'middle'] as const;
const CANVAS_CHOICES: Readonly<Record<string, readonly string[]>> = {
  [CANVAS_LEFT_DRAG]: CANVAS_LEFT_DRAGS,
  [CANVAS_WHEEL]: CANVAS_WHEELS,
  [CANVAS_ADDS]: CANVAS_ADDS_KEYS,
  [CANVAS_MOVE_BUTTON]: CANVAS_MOVE_BUTTONS,
};
/* why a value of a setting of the canvas is refused, in words; empty where it is not, or where it is no such setting */
export function canvasValueRefused(key: string, value: unknown): string {
  const choices = CANVAS_CHOICES[key];
  if (!choices) {
    return '';
  }
  return typeof value === 'string' && choices.includes(value) ? '' : `It is one of ${choices.join(', ')}.`;
}

/* why a value of a setting that is checked is refused: the agent's, the places tools are found in and the canvas's;
   empty where it is not, or where it is no such setting */
export const levelledValueRefused = (key: string, value: unknown): string =>
  agentValueRefused(key, value) || toolLocationsRefused(key, value) || canvasValueRefused(key, value);

/* whether a setting may be set at a level: every setting that is neither the agent's nor a place of tools may be set
   at every level */
export const settableAt = (key: string, level: AgentLevel): boolean =>
  levelledSettingOf(key)?.levels.includes(level) ?? true;
/* why a setting cannot be set at a level, in words for the person; empty where it can */
export function notSettableWhy(key: string, level: AgentLevel): string {
  const setting = levelledSettingOf(key);
  if (!setting || setting.levels.includes(level)) {
    return '';
  }
  if (key.startsWith(TOOL_VERSION_PREFIX)) {
    return 'Everyone who works in a project runs the same versions of its tools: a version is chosen for the project, the workspace or the host instance.';
  }
  if (setting.key === TOOL_FOLDERS || setting.key === TOOL_REPOSITORIES) {
    return 'A place tools are loaded from is never taken from a project’s files: a project would have your computer run its code.';
  }
  if (key.startsWith(TOOL_OWN_PREFIX)) {
    return 'This setting names something on your own computer, so only you or the host instance set it, never a project or a workspace.';
  }
  if (setting.secret) {
    return 'A secret is kept by the program for you or for the host instance, never in a shared file.';
  }
  if (setting.key === AGENT_ENDPOINT) {
    return 'An address your key is sent to is never taken from a project’s files.';
  }
  return 'A command that runs on your computer is never taken from a project’s files.';
}
/* why a value of an agent setting is refused, in words for the person; empty where it is not. A value is a string, and a switch of a server tool true or false. */
export function agentValueRefused(key: string, value: unknown): string {
  const setting = agentSettingOf(key);
  if (!setting) {
    return '';
  }
  /* a server tool, and tool search, is switched on or off */
  if (AGENT_SWITCHES.includes(key)) {
    return typeof value === 'boolean' ? '' : 'It is switched on or off.';
  }
  if (typeof value !== 'string') {
    return 'It is set as text.';
  }
  if (key === AGENT_CONNECTION && !(AGENT_CONNECTIONS as readonly string[]).includes(value)) {
    return 'It is a model through its API or a coding agent through ACP.';
  }
  if (key === AGENT_API && !(AGENT_APIS as readonly string[]).includes(value)) {
    return 'It is Anthropic Messages, OpenAI, Google Gemini or OpenAI-compatible.';
  }
  if (key === AGENT_ENDPOINT) {
    let address: URL;
    try {
      address = new URL(value);
    } catch {
      return 'It is an address, as https://… .';
    }
    if (address.username || address.password) {
      return 'An address holds no name or password.';
    }
    /* https:// and http:// alike: a model may be served on a computer of the local network, over plain http as well */
    if (address.protocol === 'https:' || address.protocol === 'http:') {
      return '';
    }
    return 'It is an https:// or an http:// address.';
  }
  if ((key === AGENT_COMMAND || key === AGENT_MODEL) && /[\r\n]/.test(value)) {
    return 'It is one line.';
  }
  if (key === AGENT_PROMPT && value.length > LONGEST_PROMPT) {
    return `It holds ${LONGEST_PROMPT} characters at most.`;
  }
  if (!value.trim()) {
    return 'It is not empty.';
  }
  return '';
}
/* What holds of an agent setting, from the levels as each sets it (undefined where it sets nothing), and the level that
   says so; a level the setting may not be set at, or whose value is refused, is passed over. Nothing holds where no
   level sets it: there is no default (FR-027). */
export function agentHolds(
  key: string,
  at: Partial<Record<AgentLevel, unknown>>,
): { value: string; from: AgentLevel } | undefined {
  for (const level of ['project', 'workspace', 'user', 'host'] as const) {
    const value = at[level];
    if (value === undefined || !settableAt(key, level) || agentValueRefused(key, value)) {
      continue;
    }
    /* a switch holds as "true" or "false" */
    return { value: asText(value), from: level };
  }
  return undefined;
}
