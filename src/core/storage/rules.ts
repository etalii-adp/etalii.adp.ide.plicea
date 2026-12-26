/* The rules of the hierarchy that a page and the program's service both go by, each written once: the name an element
   has on disk and its path, the linked repository it is in, a setting a level has from the level above, how a kind
   reads inside a sentence, and what the New Project wizard offers and was told. Each side has its own form of an item,
   so a rule is handed how to read one. Nothing here keeps anything or knows a backend. */
import { present } from '../platform/present';
import { asText } from '../platform/as-text';

/* the files a folder has beside its elements: its settings, what a person set for themselves, and what a tool keeps to
   show it faster */
export const SETTINGS_FILE = '.adp';
export const USER_SETTINGS_FILE = '.user.adp';
export const PREVIEW_FILE = 'preview.cache';
/* A document that is an .adp of its own (project-format.md, section 11): a file with a name before that ending, which
   holds what identifies it beside what it is. The file that is named by the ending alone is the settings of a folder,
   and .user.adp what a person set for themselves. */
export const isAdpDocument = (name: string): boolean =>
  name.endsWith(SETTINGS_FILE) && name !== SETTINGS_FILE && name !== USER_SETTINGS_FILE;
/* true for a kind whose file is such a document: its ending is .adp, or ends in it, as .structure.adp */
export const isOwnAdp = (kind: { readonly storedSuffix?: string }): boolean =>
  !!kind.storedSuffix?.endsWith(SETTINGS_FILE);
/* A registration (etalii.adp FBL, the .adp registration): a file with that ending too, beside the file of another format
   that a tool reads and writes, whose first line names the tool type alone, as etalii/hierarchical-requirement. It is
   no document of its own and no settings of Plicea: a file beside the elements, which its tool reads with its
   document. */
export const isRegistration = (text: string): boolean =>
  /^\uFEFF?[a-z0-9][a-z0-9.-]*\/[a-z0-9][a-z0-9.-]*[ \t]*(\r?\n|$)/.test(text);

/* a name made into a file name */
export const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/* a folder in a folder, as the computer that names the outer one writes it */
export const folderIn = (folder: string, name: string): string =>
  folder + (folder.includes('\\') && !folder.includes('/') ? '\\' : '/') + name;

/* What the folder of a clone is called where the person names none: the last name of the address, without the ".git"
   a repository on a server ends with and without what no folder's name can hold, or the host where the address names
   nothing after it. */
export function cloneFolderName(address: string): string {
  const last =
    address
      .trim()
      .split(/[\\/:]+/)
      .filter(Boolean)
      .at(-1) ?? '';
  const name = last
    .replace(/\.git$/i, '')
    .replace(/[<>"|?*\0-\x1f]+/g, ' ')
    .trim()
    .replace(/(?<![. ])[. ]+$/, '');
  return name || 'repository';
}

/* how a kind keeps its elements: with an ending when it is one file, as the files of a folder, or inside the file of
   its parent */
export interface Kept {
  readonly suffix: string;
  readonly files: readonly string[];
  readonly inside: boolean;
}
/* an element as these rules read it: its name, the name it was given on disk, whether it holds elements, how its kind
   is kept, and the repository it is linked in from, with the folder in that repository where it names one */
export interface Element {
  readonly name: string;
  readonly file?: string;
  readonly folder: boolean;
  readonly kept: Kept;
  readonly repository?: string;
  readonly root?: string;
}
/* what a link names the repository its project is in by */
export const OWN_REPOSITORY = '.';
/* the way from one folder of a repository to another, each given from the repository's root */
export function wayTo(from: string, to: string): string {
  const a = from.split('/').filter(Boolean);
  const b = to.split('/').filter(Boolean);
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) {
    same++;
  }
  return [...a.slice(same).map(() => '..'), ...b.slice(same)].join('/') || '.';
}
/* a path without the steps that lead nowhere: "." and a folder that is left again at once */
export const tidied = (path: string): string =>
  path
    .split('/')
    .reduce<string[]>((parts, part) => {
      if (part === '..' && parts.length && !['', '..'].includes(parts[parts.length - 1])) {
        return parts.slice(0, -1);
      }
      return part === '.' ? parts : [...parts, part];
    }, [])
    .join('/');
/* The name of a file a kind is kept as, in the folder of an element of it: a '*' at its start stands for the name of
   that folder, as a .NET project is the folder Atlas.Grid around its project file Atlas.Grid/Atlas.Grid.csproj; a './'
   at its start names a file of one name that the element wraps the folder of, as a Node.js project is the folder of its
   package.json. */
export const keptName = (file: string, folder: string): string =>
  file.startsWith('*') ? folder + file.slice(1) : file.startsWith('./') ? file.slice(2) : file;
export const keptNames = (files: readonly string[], folder: string): string[] =>
  files.map(file => keptName(file, folder));
/* true where the first file a kind is kept as is named after the folder or starts with './': the element wraps its
   document's folder, and what else the folder holds is under it (a .NET project, a Node.js project) */
export const wrapsFolder = (files: readonly string[]): boolean =>
  !!files[0] && (files[0].startsWith('*') || files[0].startsWith('./'));
/* the name an element has on disk: the one it was given, or one made from its name */
export const diskOf = (element: Element): string =>
  element.file ||
  (element.folder || element.kept.files.length ? slug(element.name) : slug(element.name) + element.kept.suffix);

/* one form of an item, as a rule needs it: how its parent is found, how it reads as an element, where its root is,
   and where that root is in its repository, when that is known */
export interface Form<T> {
  parentOf: (item: T) => T | null | undefined;
  read: (item: T) => Element;
  root: () => string;
  rootIn?: () => string;
}
/* where an item is on disk; a linked repository is beside the project, and what is kept inside a file is named after
   it */
export const pathOf = <T>(item: T, form: Form<T>): string => {
  const parent = form.parentOf(item);
  if (!parent) {
    return form.root();
  }
  const element = form.read(item);
  if (element.kept.inside) {
    return pathOf(parent, form) + '/' + (form.read(parent).kept.files[0] ?? '') + '#' + element.name;
  }
  /* what is linked from the project's own repository is where its root folder is, as seen from the project's folder;
     another repository is drawn as a clone beside the project */
  if (element.repository === OWN_REPOSITORY) {
    const way = wayTo(form.rootIn?.() ?? '', element.root ?? '');
    return way.startsWith('..') ? way : way === '.' ? form.root() : form.root() + '/' + way;
  }
  if (element.repository) {
    return (
      '../shared/' +
      present(element.repository.split('/').pop(), "element.repository.split('/').pop()").replace('.git', '')
    );
  }
  return pathOf(parent, form) + '/' + diskOf(element);
};
/* the linked repository an item is, or is in. What makes an item read-only is the one its parent is, or is in: not one
   it is itself */
export const linkOf = <T>(
  item: T | null | undefined,
  parentOf: (item: T) => T | null | undefined,
  linked: (item: T) => boolean,
): T | undefined => (!item ? undefined : linked(item) ? item : linkOf(parentOf(item), parentOf, linked));

/* a setting of a level: its own, or else that of the level above, or else what every level starts with */
export const inherited = <T, V>(
  item: T | null | undefined,
  parentOf: (item: T) => T | null | undefined,
  own: (item: T) => V | undefined,
  otherwise: V,
): V => (!item ? otherwise : (own(item) ?? inherited(parentOf(item), parentOf, own, otherwise)));

/* a kind's label as it reads inside a sentence: without its capital, unless it starts with a name */
export const inSentence = (label: string): string =>
  /^(?:[A-Z][A-Z0-9#]+|Gartner|Markdown|Python|TypeScript|Wardley) /.test(label)
    ? label
    : label[0].toLowerCase() + label.slice(1);

/* whether the New Project wizard offers a recipe for a size and the options that were chosen */
export const fits = (
  recipe: { readonly sizes: readonly string[]; readonly needs: readonly string[] },
  sizeId: string,
  chosen: ReadonlySet<string>,
): boolean => (!recipe.sizes.length || recipe.sizes.includes(sizeId)) && recipe.needs.every(id => chosen.has(id));
/* the name of a project as it is kept: without space around it, and one space between its words */
export const projectNameOf = (given: string): string => given.trim().replace(/\s+/g, ' ');
/* Why a name cannot be a project's, in words, or nothing: it is empty, it holds what no folder's name can, or one of
   the projects that are there has it already. The page says it while the name is typed, and the service refuses the
   same names in the same words. */
export function projectNameRefusal(given: string, taken: readonly string[] = []): string {
  const name = projectNameOf(given);
  if (!name) {
    return 'A project needs a name.';
  }
  if (/[\\/:*?"<>|]/.test(name)) {
    return 'A name cannot contain \\ / : * ? " < > |';
  }
  if (taken.some(one => one.toLowerCase() === name.toLowerCase())) {
    return `There is already a project called "${name}".`;
  }
  return '';
}
/* what the wizard was told: every question that has an answer, with the options that were chosen for it */
export const answersOf = (
  questions: ReadonlyArray<{
    readonly title: string;
    readonly options: ReadonlyArray<{ readonly id: string; readonly label: string }>;
  }>,
  chosen: ReadonlySet<string>,
): Array<readonly [title: string, labels: string[]]> =>
  questions
    .map(
      question =>
        [question.title, question.options.filter(option => chosen.has(option.id)).map(option => option.label)] as const,
    )
    .filter(([, labels]) => labels.length);

/* The settings of the agent a person connects (etalii.adp spec 114): option A, a model reached through its API, and
   option B, a coding agent Plicea hosts through the Agent Client Protocol. Each is set at the levels of the Settings
   dialog it allows, and nowhere else, which the page and the program both go by (FR-026): a command that runs on a
   person's computer, an address a key is sent to, and the key itself are never taken from a project's files, which are
   committed and cloned, and a key is kept only at the host instance and with the person, by the program, never in a
   file that is shared (FR-016, FR-024, FR-025). None of them has a value where no level sets it (FR-027). */
export type AgentLevel = 'host' | 'user' | 'workspace' | 'project';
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
/* What the mouse does on every canvas (src/core/client/common/tool/shared/gestures.ts): what a left drag on the empty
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
