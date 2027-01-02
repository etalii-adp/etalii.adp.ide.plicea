/* Writes a settings file, one line per thing. */
import { type Read, fail, headerOf } from './pairs-of';
import {
  type CanvasLine,
  type Entry,
  type PlaceLine,
  type SectionLine,
  type Settings,
  type UserSettings,
  isFlow,
  isPlace,
} from '../platform/adp-file';
import { SHARED, keptSettingsOf, reading, split } from './quick-root-of';
import { acceptsOnce, accountOf, flag, iconColor, linesOf, linkOf, list, once, text, toolsOf, view } from './settings';
import { typeNow } from '../platform/formerly';
import { entryKeysOf } from '../loader/entry-keys';
import { present } from '../platform/present';

/* what an .adp holds, from its text */
export const readSettings = (source: string): Read<Settings> =>
  reading(() => {
    const { keys: pairs, lists, lineOf } = split(source);
    const keys = once(pairs, 'The file', SHARED);
    const { children, canvas, sections } = linesOf(lists, false, lineOf);
    const settings: Settings = {
      header: headerOf(source),
      id: text(keys.get('id'), 'id'),
      name: text(keys.get('name'), 'name'),
      kind: typeNow(text(keys.get('kind'), 'kind')),
      children,
      canvas,
    };
    if (keys.has('icon')) {
      settings.icon = text(keys.get('icon'), 'icon');
    }
    if (keys.has('color')) {
      settings.color = iconColor(keys.get('color'), 'color');
    }
    if (keys.has('view')) {
      settings.view = view(keys.get('view'), 'view');
    }
    if (keys.has('showAllFiles')) {
      settings.showAllFiles = flag(keys.get('showAllFiles'), 'showAllFiles');
    }
    if (keys.has('accepts')) {
      settings.accepts = acceptsOnce(
        list(keys.get('accepts'), 'accepts').map((item, at) => typeNow(text(item, `accepts, ${at + 1}`))),
      );
    }
    if (keys.has('tools')) {
      settings.tools = toolsOf(keys.get('tools'), 'tools');
    }
    if (keys.has('link')) {
      settings.link = linkOf(keys.get('link'));
    }
    if (keys.has('from')) {
      settings.from = text(keys.get('from'), 'from');
    }
    if (keys.has('components')) {
      settings.components = list(keys.get('components'), 'components').map((item, at) =>
        text(item, `components, ${at + 1}`),
      );
    }
    if (sections.length) {
      settings.sections = sections;
    }
    if (keys.has('account')) {
      settings.account = accountOf(keys.get('account'));
    }
    if (keys.has('settings')) {
      settings.settings = keptSettingsOf(keys.get('settings'));
    }
    return { settings, plain: plainOf(settings) };
  });

/* what a .user.adp holds, from its text; a file with nothing in it holds nothing */
export const readUserSettings = (source: string): Read<UserSettings> =>
  reading(() => {
    const { keys: pairs, lists, lineOf } = split(source);
    const keys = once(pairs, 'The file', ['view', 'showAllFiles']);
    if (lists.some(([key]) => key !== 'canvas')) {
      fail('A .user.adp lists no elements: they are in the .adp beside it.');
    }
    const settings: UserSettings = {
      header: headerOf(source),
      canvas: linesOf(lists, true, lineOf).canvas as PlaceLine[],
    };
    if (keys.has('view')) {
      settings.view = view(keys.get('view'), 'view');
    }
    if (keys.has('showAllFiles')) {
      settings.showAllFiles = flag(keys.get('showAllFiles'), 'showAllFiles');
    }
    return { settings, plain: plainOfUser(settings) };
  });

/* ---- as a plain value, for the schema of a kind ---------------------------------------------------------------- */

/* The settings of an .adp as the plain value its text holds, with nothing for what is not said. */
export function plainOf(settings: Settings): Record<string, unknown> {
  const plain: Record<string, unknown> = { id: settings.id, name: settings.name, kind: settings.kind };
  if (settings.icon !== undefined) {
    plain.icon = settings.icon;
  }
  if (settings.color !== undefined) {
    plain.color = settings.color;
  }
  if (settings.view !== undefined) {
    plain.view = settings.view;
  }
  if (settings.showAllFiles !== undefined) {
    plain.showAllFiles = settings.showAllFiles;
  }
  if (settings.accepts) {
    plain.accepts = settings.accepts;
  }
  if (settings.tools) {
    plain.tools = settings.tools;
  }
  if (settings.link) {
    plain.link = settings.link;
  }
  /* the keys of a kind on an entry are checked as they are read (entry-keys.ts), and are not of the common form */
  if (settings.children.length) {
    plain.children = settings.children.map(({ keys: _keys, ...entry }) => entry);
  }
  if (settings.canvas.length) {
    plain.canvas = settings.canvas;
  }
  if (settings.from) {
    plain.from = settings.from;
  }
  if (settings.components?.length) {
    plain.components = settings.components;
  }
  if (settings.sections?.length) {
    plain.sections = settings.sections;
  }
  if (settings.account) {
    plain.account = settings.account;
  }
  if (settings.settings && Object.keys(settings.settings).length) {
    plain.settings = settings.settings;
  }
  return plain;
}
/* The plain object a person's settings are written as, without what is left to the default. */
export function plainOfUser(settings: UserSettings): Record<string, unknown> {
  const plain: Record<string, unknown> = {};
  if (settings.view !== undefined) {
    plain.view = settings.view;
  }
  if (settings.showAllFiles !== undefined) {
    plain.showAllFiles = settings.showAllFiles;
  }
  if (settings.canvas.length) {
    plain.canvas = settings.canvas;
  }
  return plain;
}

/* ---- writing --------------------------------------------------------------------------------------------------- */

/* a word that YAML reads as a text when it stands by itself: an id, a kind, a name on disk. An id of digits alone, or
   one that reads as a number in another notation, is not such a word and is written between quotes */
const PLAIN = /^[A-Za-z0-9_][A-Za-z0-9._@/+-]*$/;
const NOT_A_TEXT = /^(true|false|null|yes|no|on|off|y|n|nan|inf)$/i;
const A_NUMBER = /^([0-9]+(\.[0-9]*)?([eE][-+]?[0-9]+)?|0o[0-7]+|0x[0-9a-fA-F]+)$/;
/* the characters some tools take for the end of a line, which a text between quotes may hold and a line may not */
const BREAKS = new RegExp(`[${[0x85, 0x2028, 0x2029, 0xfeff].map(code => String.fromCharCode(code)).join('')}]`, 'g');
/* a text between quotes, on one line whatever it holds */
export const quoted = (value: string): string =>
  JSON.stringify(value).replace(BREAKS, found => '\\u' + found.charCodeAt(0).toString(16).padStart(4, '0'));
export const word = (value: string): string =>
  PLAIN.test(value) && !NOT_A_TEXT.test(value) && !A_NUMBER.test(value) ? value : quoted(value);

/* one child, on one line */
const entryLine = (entry: Entry): string =>
  entry.folder !== undefined
    ? `  - { id: ${word(entry.id)}, folder: ${word(entry.folder)} }`
    : entry.name === undefined && entry.kind === undefined
      ? `  - { id: ${word(entry.id)}, file: ${word(entry.file ?? '')} }`
      : `  - { id: ${word(entry.id)}, file: ${word(entry.file ?? '')}, name: ${quoted(entry.name ?? '')}, kind: ${word(entry.kind ?? '')}${entry.icon ? `, icon: ${word(entry.icon)}` : ''}${entry.color ? `, color: ${word(entry.color)}` : ''}${entry.tools?.length ? `, tools: [${entry.tools.map(word).join(', ')}]` : ''}${keysOf(entry)} }`;
/* the keys of its kind an entry carries, in the order its kind lists them, then any its kind no longer names */
function keysOf(entry: Entry): string {
  if (!entry.keys) {
    return '';
  }
  const order = entryKeysOf(entry.kind).map(one => one.key);
  const keys = Object.keys(entry.keys).sort(
    (a, b) => (order.indexOf(a) + 1 || order.length + 1) - (order.indexOf(b) + 1 || order.length + 1),
  );
  return keys
    .map(
      key =>
        `, ${word(key)}: ${word(present(present(entry.keys, 'entry.keys')[key], "present(entry.keys, 'entry.keys')[key]"))}`,
    )
    .join('');
}
/* one thing on the canvas, on one line */
const canvasLine = (line: CanvasLine): string =>
  isPlace(line)
    ? `  - { place: ${word(line.place)}, x: ${line.x}, y: ${line.y} }`
    : isFlow(line)
      ? `  - { from: ${word(line.from)}, to: ${word(line.to)} }`
      : `  - { note: ${word(line.note)}${line.of !== undefined ? `, of: ${word(line.of)}` : ''}, by: ${quoted(line.by)}, at: ${quoted(line.at)}, color: ${word(line.color)}, box: { x: ${line.box.x}, y: ${line.box.y}, width: ${line.box.width}, height: ${line.box.height} }${line.of !== undefined ? '' : `, text: ${quoted(line.text)}`} }`;

/* what is known of one section of a web page, on one line */
const sectionLine = (section: SectionLine): string =>
  `  - { id: ${word(section.id)}, name: ${quoted(section.name)}` +
  (section.type ? `, type: ${section.type}` : '') +
  (section.component ? `, component: ${word(section.component)}` : '') +
  (section.binding ? `, binding: ${quoted(section.binding)}` : '') +
  (section.refresh ? `, refresh: ${quoted(section.refresh)}` : '') +
  (section.unbound ? ', unbound: true' : '') +
  ' }';

/* the text of an .adp */
export function writeSettings(settings: Settings): string {
  const lines = [
    ...settings.header,
    `id: ${word(settings.id)}`,
    `name: ${quoted(settings.name)}`,
    `kind: ${word(settings.kind)}`,
  ];
  if (settings.icon) {
    lines.push(`icon: ${word(settings.icon)}`);
  }
  if (settings.color) {
    lines.push(`color: ${word(settings.color)}`);
  }
  if (settings.account) {
    lines.push(
      `account: { email: ${quoted(settings.account.email)}, state: ${settings.account.state}, created: ${quoted(settings.account.created)} }`,
    );
  }
  if (settings.settings && Object.keys(settings.settings).length) {
    lines.push(
      `settings: { ${Object.entries(settings.settings)
        .map(([key, value]) => `${word(key)}: ${typeof value === 'string' ? word(value) : value}`)
        .join(', ')} }`,
    );
  }
  if (settings.view && settings.view !== 'logical') {
    lines.push(`view: ${settings.view}`);
  }
  if (settings.showAllFiles) {
    lines.push('showAllFiles: true');
  }
  if (settings.accepts) {
    lines.push(`accepts: [${acceptsOnce(settings.accepts).map(word).join(', ')}]`);
  }
  if (settings.tools?.length) {
    lines.push(`tools: [${settings.tools.map(word).join(', ')}]`);
  }
  if (settings.link) {
    lines.push('link:', `  repository: ${word(settings.link.repository)}`);
    if (settings.link.ref) {
      lines.push(`  ref: ${word(settings.link.ref)}`);
    }
    if (settings.link.root) {
      lines.push(`  root: ${word(settings.link.root)}`);
    }
  }
  if (settings.children.length) {
    lines.push('children:', ...settings.children.map(entryLine));
  }
  if (settings.canvas.length) {
    lines.push('canvas:', ...settings.canvas.map(canvasLine));
  }
  if (settings.from) {
    lines.push(`from: ${quoted(settings.from)}`);
  }
  if (settings.components?.length) {
    lines.push(`components: [${settings.components.map(quoted).join(', ')}]`);
  }
  if (settings.sections?.length) {
    lines.push('sections:', ...settings.sections.map(sectionLine));
  }
  return lines.join('\n') + '\n';
}

/* the text of a .user.adp */
export function writeUserSettings(settings: UserSettings): string {
  const lines = [...settings.header];
  if (settings.view) {
    lines.push(`view: ${settings.view}`);
  }
  if (settings.showAllFiles !== undefined) {
    lines.push(`showAllFiles: ${settings.showAllFiles}`);
  }
  if (settings.canvas.length) {
    lines.push('canvas:', ...settings.canvas.map(canvasLine));
  }
  return lines.length ? lines.join('\n') + '\n' : '';
}
