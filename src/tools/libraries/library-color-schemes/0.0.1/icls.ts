/* The file format IntelliJ IDEA keeps a color scheme in (.icls): read into a scheme (scheme.ts), and written so that
   IntelliJ IDEA imports it. A file holds the scheme of every language and window of the IDE; what is asked for is read
   of it, and the rest is left. */
import { attributeOf, elementsOf, readXml, textOf, type XmlElement } from '../../library-xml/0.0.1/public';
import { EFFECTS, EDITOR_COLOR_KEYS, INHERITS, type EditorColor, type Held, type Look, type Scheme } from './scheme';
import { nonEmpty } from '../../../../core/platform/present';

/* the version of the format IntelliJ IDEA writes today */
const VERSION = '142';

/** A color as a file writes it, which leaves zeros at its start out, as six or eight hexadecimal digits; nothing where
    it is no color. */
export function colorIn(value: string | undefined): string | undefined {
  const text = value?.trim().replace(/^#/, '').toLowerCase() ?? '';
  return /^[0-9a-f]{1,8}$/.test(text) ? text.padStart(text.length > 6 ? 8 : 6, '0') : undefined;
}

const options = (of: XmlElement): XmlElement[] => elementsOf(of).filter(one => one.name === 'option');
const childOf = (of: XmlElement, name: string): XmlElement | undefined => elementsOf(of).find(one => one.name === name);

/* the look a <value> says */
function lookOf(value: XmlElement): Look {
  const said = new Map(options(value).map(one => [attributeOf(one, 'name'), attributeOf(one, 'value')]));
  const fg = colorIn(said.get('FOREGROUND'));
  const bg = colorIn(said.get('BACKGROUND'));
  const font = Number(said.get('FONT_TYPE') ?? 0);
  const effectColor = colorIn(said.get('EFFECT_COLOR'));
  const effect = EFFECTS[Number(said.get('EFFECT_TYPE') ?? 0)];
  return {
    ...(fg ? { fg } : {}),
    ...(bg ? { bg } : {}),
    ...(font === 1 || font === 3 ? { bold: true as const } : {}),
    ...(font === 2 || font === 3 ? { italic: true as const } : {}),
    /* an effect without a color is not drawn */
    ...(effect && effectColor ? { effect, effectColor } : {}),
  };
}

/** What the options of an <attributes>, or of the list a plugin adds to a scheme, say of their keys. */
export function attributesIn(of: XmlElement, wanted: (key: string) => boolean): Record<string, Held> {
  const said: Record<string, Held> = {};
  for (const option of options(of)) {
    const key = attributeOf(option, 'name') ?? '';
    if (!wanted(key)) {
      continue;
    }
    const value = childOf(option, 'value');
    if (value) {
      said[key] = lookOf(value);
    } else if (attributeOf(option, 'baseAttributes') !== undefined) {
      said[key] = INHERITS;
    }
  }
  return said;
}

/** The scheme a <scheme> says, with the keys that are wanted of it. */
export function schemeIn(root: XmlElement, wanted: (key: string) => boolean): Scheme {
  const colors: Partial<Record<EditorColor, string>> = {};
  const listed = childOf(root, 'colors');
  for (const option of listed ? options(listed) : []) {
    const key = EDITOR_COLOR_KEYS.find(one => one === attributeOf(option, 'name'));
    const color = colorIn(attributeOf(option, 'value'));
    if (key && color) {
      colors[key] = color;
    }
  }
  const attributes = childOf(root, 'attributes');
  const parent = attributeOf(root, 'parent_scheme');
  /* a scheme that was made of one that comes with the IDE is kept with a mark before its name, and that one's */
  const meta = childOf(root, 'metaInfo');
  const original = meta && elementsOf(meta).find(one => attributeOf(one, 'name') === 'originalScheme');
  const name = (attributeOf(root, 'name') ?? '').trim();
  return {
    name: name.startsWith('_@user_') ? (nonEmpty(original && textOf(original).trim()) ?? name.slice(7)) : name,
    ...(parent ? { parent } : {}),
    colors,
    attributes: attributes ? attributesIn(attributes, wanted) : {},
  };
}

/** Reads the text of an .icls file, or says in words why it is none. */
export function readIcls(text: string, wanted: (key: string) => boolean): Scheme | string {
  const { root, fault } = readXml(text.replace(/^\uFEFF/, ''));
  if (fault) {
    return `it is not well-formed at line ${fault.line}, column ${fault.column}: ${fault.message}`;
  }
  if (root?.name !== 'scheme') {
    return 'it holds no color scheme.';
  }
  const scheme = schemeIn(root, wanted);
  return scheme.name ? scheme : 'its color scheme has no name.';
}

const quoted = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const option = (name: string, value: string): string => `<option name="${name}" value="${quoted(value)}" />`;

/* the lines of a key's look, as a file writes it */
function valueOf({ fg, bg, bold, italic, effect, effectColor }: Look): string[] {
  const font = (bold ? 1 : 0) + (italic ? 2 : 0);
  const said = [
    ...(fg ? [option('FOREGROUND', fg)] : []),
    ...(bg ? [option('BACKGROUND', bg)] : []),
    ...(font ? [option('FONT_TYPE', String(font))] : []),
    ...(effect && effectColor
      ? [option('EFFECT_COLOR', effectColor), option('EFFECT_TYPE', String(EFFECTS.indexOf(effect)))]
      : []),
  ];
  return said.length ? ['      <value>', ...said.map(one => `        ${one}`), '      </value>'] : ['      <value />'];
}

/** The text of an .icls file of a scheme; fallbackOf says what a key that says nothing itself falls back to. */
export function writeIcls(scheme: Scheme, fallbackOf: (key: string) => string | undefined): string {
  const colors = EDITOR_COLOR_KEYS.flatMap(key => {
    const color = scheme.colors[key];
    return color ? [`    ${option(key, color)}`] : [];
  });
  const attributes = Object.entries(scheme.attributes)
    .sort(([one], [other]) => (one < other ? -1 : 1))
    .flatMap(([key, held]) =>
      held === INHERITS
        ? [`    <option name="${quoted(key)}" baseAttributes="${quoted(fallbackOf(key) ?? '')}" />`]
        : [`    <option name="${quoted(key)}">`, ...valueOf(held), '    </option>'],
    );
  return [
    `<scheme name="${quoted(scheme.name)}" version="${VERSION}" parent_scheme="${quoted(scheme.parent ?? 'Default')}">`,
    ...(colors.length ? ['  <colors>', ...colors, '  </colors>'] : []),
    ...(attributes.length ? ['  <attributes>', ...attributes, '  </attributes>'] : []),
    '</scheme>',
    '',
  ].join('\n');
}
