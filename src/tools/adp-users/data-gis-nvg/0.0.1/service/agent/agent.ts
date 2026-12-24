/* What NATO Vector Graphics data offers the agent a person set (src/core/platform/service/agent.ts; etalii.adp spec 117,
   contracts/agent.md): its elements as a list, each by its key, and functions that change one element each as a splice
   of the file's text (nvg/write.ts), so that the rest of the file, its comments and what NVG does not know of, stays
   as it was. Nothing here reads a disk. */
import type { AgentContext, AgentFunction, AgentForm } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import { newShortGuid } from '../../../../../../core/platform/ids';
import type { NvgText } from '../../document';
import { allOf, readNvg, type NvgDocument, type NvgElement } from '../../format/read';
import { applied, attributeSet, elementOf, escaped, inserted, removed } from '../../format/write';
import {
  MODIFIER_FIELDS,
  modifierField,
  modifierRefused,
  namedSymbols,
} from '../../../../../libraries/library-mil-sym/0.0.1/public';
import { symbolRefused, symbolSetFor } from '../../format/symbol-set';
import { meta } from './meta';
import { present } from '../../../../../../core/platform/present';

type Doc = NvgText;
type Args = Readonly<Record<string, unknown>>;

/* the document of a text, refused where the text is not well-formed */
function readable(text: string): NvgDocument {
  const document = readNvg(text);
  if (document.fault) {
    throw new Error(
      `The file is not well-formed XML at line ${document.fault.line}, column ${document.fault.column} (${document.fault.message}): it is changed as text until it is.`,
    );
  }
  return document;
}
/* an element by its key, refused where none has it */
function elementAt(document: NvgDocument, key: string): NvgElement {
  const element = elementOf(document, key);
  if (!element) {
    throw new Error(
      `No element has the key "${key}". The keys are: ${
        allOf(document.elements)
          .slice(0, 40)
          .map(one => one.key)
          .join(', ') || 'none'
      }.`,
    );
  }
  return element;
}

/* a longitude and latitude, each within its bounds */
function placeArg(value: unknown, name: string): [number, number] {
  const place = value as { longitude?: unknown; latitude?: unknown } | null;
  const longitude = place?.longitude;
  const latitude = place?.latitude;
  if (typeof longitude !== 'number' || longitude < -180 || longitude > 180) {
    throw new Error(`${name}.longitude is a number from -180 to 180.`);
  }
  if (typeof latitude !== 'number' || latitude < -90 || latitude > 90) {
    throw new Error(`${name}.latitude is a number from -90 to 90.`);
  }
  return [longitude, latitude];
}
/* a symbol as the agent gives it, refused where it is no scheme and code, or not of the document's symbol set (its
   entry's, else the tool's setting, else APP-6B: format/symbol-set.ts) */
function symbolArg(value: string, context: AgentContext | undefined): string {
  const set = symbolSetFor(context?.keys, context?.settings);
  const found = /^([a-zA-Z0-9]+):(.+)$/.exec(value);
  if (!found) {
    throw new Error(`symbol is a scheme and a code of the document's symbol set, as ${EXAMPLE[set] ?? EXAMPLE.app6b}.`);
  }
  const wrong = symbolRefused(set, present(found[1], 'found[1]'), present(found[2], 'found[2]'));
  if (wrong) {
    throw new Error(`${wrong} find_symbols gives the code of a symbol in both sets.`);
  }
  return value;
}
const EXAMPLE: Readonly<Record<string, string>> = {
  app6b: 'app6b:SFGPUCI----D---',
  app6d: 'app6d:10031000001211000000',
};
/* the attributes every element may have that the agent gives: its uri, label and symbol; NVG needs a uri of every
   element it draws, so one is made where none is given */
function namedAttributes(args: Args, context: AgentContext | undefined): string {
  const said: string[] = [];
  for (const name of ['uri', 'label', 'symbol'] as const) {
    const value = textArg(args, name, true) || (name === 'uri' ? `urn:plicea:${newShortGuid()}` : '');
    if (!value) {
      continue;
    }
    said.push(` ${name}="${escaped(name === 'symbol' ? symbolArg(value, context) : value)}"`);
  }
  return said.join('');
}
const number = (value: number): string => String(Math.round(value * 1e7) / 1e7);

const PLACE = {
  type: 'object',
  description: 'A place: its longitude and latitude in degrees.',
  properties: {
    longitude: { type: 'number', minimum: -180, maximum: 180, description: 'Degrees east, -180 to 180.' },
    latitude: { type: 'number', minimum: -90, maximum: 90, description: 'Degrees north, -90 to 90.' },
  },
  required: ['longitude', 'latitude'],
} as const;
const NAMED = {
  uri: { type: 'string', description: 'Its uri, which keys it; one is made where none is given.' },
  label: { type: 'string', description: 'Its label, shown beside it.' },
  symbol: {
    type: 'string',
    description:
      "Its symbol, as a scheme and a code, in the document's symbol set only: APP-6B where nothing else is said, app6b and a letter-based code of 15 characters (app6b:SFGPUCI----D---); or APP-6D where the document's entry (Symbol set) or the person's Settings of NATO Vector Graphics data say so, app6d and a numeric code of 20 digits (app6d:10031000001211000000). A symbol of the other set is refused. find_symbols gives the code of a symbol in both.",
  },
  into: { type: 'string', description: 'The key of the group (g or composite) it is added to; the root where none.' },
} as const;

/* adds an element of this XML into a group or the root, and says what it did */
function added(before: Doc, xml: string, args: Args, what: string): { document: Doc; said: string; label: string } {
  const document = readable(before);
  const into = textArg(args, 'into', true);
  if (into) {
    elementAt(document, into);
  }
  return {
    document: applied(before, inserted(document, xml, into || undefined)),
    said: `Added ${what}.`,
    label: 'Add element',
  };
}

/* What the agent is told of the document: every element of the NVG drawing, with its type, label and place. */
export function describe(text: Doc): string {
  const document = readNvg(text);
  const lines = allOf(document.elements).map(element => {
    const parts = [`- ${element.key}: ${element.type}`];
    if (element.label) {
      parts.push(`label "${element.label}"`);
    }
    if (element.symbol) {
      parts.push(`symbol ${element.symbol.scheme}:${element.symbol.code}`);
    }
    if (Object.keys(element.modifiers).length) {
      parts.push(
        `modifiers ${Object.entries(element.modifiers)
          .map(([name, value]) => `${name}=${value}`)
          .join(', ')}`,
      );
    }
    if (element.places.length) {
      parts.push(
        `at ${element.places
          .slice(0, 4)
          .map(([x, y]) => `${x},${y}`)
          .join(' ')}${element.places.length > 4 ? ' …' : ''}`,
      );
    }
    return parts.join(', ');
  });
  return [
    `NVG ${document.version ?? '(no version said)'}, ${lines.length} elements${document.fault ? `; not well-formed XML at line ${document.fault.line}: ${document.fault.message}` : ''}:`,
    ...lines,
  ].join('\n');
}

/* what a modifier holds, said beside its name in the description of set_modifier */
/* the shapes NVG gives by a centre or a line and measures in metres */
const MEASURED_TYPES: readonly string[] = ['circle', 'ellipse', 'rect', 'arcband', 'corridor'];
const KINDS: Readonly<Record<string, string>> = {
  text: '',
  number: ' (a number)',
  time: ' (a date-time group)',
  choice: ' (one of a list)',
  country: ' (a country by its three letters, as NLD)',
};

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'find_symbols',
    'Finds the symbols and tactical graphics whose name holds every word searched for (as infantry battalion, boundary, minefield, hurricane), each with its code in APP-6B and in APP-6D, as a friend that is present; change the affiliation, status and echelon in the code where needed. Changes nothing.',
    {
      search: { type: 'string', description: 'Words of what the symbol stands for, in any order.' },
      most: {
        type: 'integer',
        minimum: 1,
        maximum: 100,
        description: 'At most how many are listed; 30 where none is given.',
      },
    },
    ['search'],
    (_, args) => {
      const search = textArg(args, 'search');
      const most = args.most === undefined ? 30 : args.most;
      if (typeof most !== 'number' || !Number.isInteger(most) || most < 1 || most > 100) {
        throw new Error('most is a whole number from 1 to 100.');
      }
      const found = namedSymbols(search, most);
      return {
        said: found.length
          ? [
              `${found.length} found for "${search}":`,
              ...found.map(
                one =>
                  `- ${one.name}: app6b:${one.app6b}${one.app6d ? `, app6d:${one.app6d}` : ''}${one.graphic ? ' (a tactical graphic: add it with add_shape, with add_measured_shape where it is a circle, an ellipse, a rectangle, a sector or a corridor of measures in metres, or with add_point where it takes one place)' : ''}`,
              ),
            ].join('\n')
          : `No symbol is called "${search}"; try fewer or other words.`,
      };
    },
  ),
  fn(
    'add_point',
    'Adds a point, such as a unit or a piece of equipment with its symbol, at a place.',
    { at: PLACE, ...NAMED },
    ['at'],
    (before, args, context) => {
      const [x, y] = placeArg(args.at, 'at');
      return added(
        before,
        `<point x="${number(x)}" y="${number(y)}"${namedAttributes(args, context)}/>`,
        args,
        'a point',
      );
    },
  ),
  fn(
    'add_shape',
    'Adds a line (polyline) or an area (polygon) through places, such as a boundary or a route, with a tactical graphic as its symbol where it is one.',
    {
      type: { type: 'string', enum: ['polyline', 'polygon'], description: 'polyline for a line, polygon for an area.' },
      places: {
        type: 'array',
        minItems: 2,
        items: PLACE,
        description: 'Its places, in order: at least 2, an area at least 3.',
      },
      ...NAMED,
    },
    ['type', 'places'],
    (before, args, context) => {
      const type = textArg(args, 'type');
      if (type !== 'polyline' && type !== 'polygon') {
        throw new Error('type is polyline or polygon.');
      }
      const given = Array.isArray(args.places) ? args.places : [];
      const places = given.map((place, at) => placeArg(place, `places[${at}]`));
      if (places.length < (type === 'polygon' ? 3 : 2)) {
        throw new Error(`A ${type} has at least ${type === 'polygon' ? 3 : 2} places.`);
      }
      const points = places.map(([x, y]) => `${number(x)},${number(y)}`).join(' ');
      return added(before, `<${type} points="${points}"${namedAttributes(args, context)}/>`, args, `a ${type}`);
    },
  ),
  fn(
    'add_measured_shape',
    'Adds a shape given by a centre or a line and measures in metres: a circle, an ellipse, a rectangle, an arc band (a sector of ranges between two azimuths) or a corridor (a line of a width), such as a circular fire support area, a kill box, a weapon range fan or an air corridor, with a tactical graphic as its symbol.',
    {
      type: {
        type: 'string',
        enum: MEASURED_TYPES,
        description: 'circle, ellipse, rect, arcband or corridor.',
      },
      centre: { ...PLACE, description: 'The centre of a circle, an ellipse, a rect or an arcband.' },
      places: {
        type: 'array',
        minItems: 2,
        items: PLACE,
        description: 'The places of a corridor, in order: at least 2.',
      },
      r: { type: 'number', minimum: 0.1, description: 'The radius of a circle, in metres.' },
      rx: {
        type: 'number',
        minimum: 0.1,
        description: 'Half the width (east) of an ellipse or a rect, in metres.',
      },
      ry: {
        type: 'number',
        minimum: 0.1,
        description: 'Half the height (north) of an ellipse or a rect, in metres.',
      },
      rotation: {
        type: 'number',
        minimum: 0,
        maximum: 360,
        description: 'How far an ellipse or a rect is turned, in degrees clockwise.',
      },
      minr: { type: 'number', minimum: 0, description: 'The inner range of an arcband, in metres.' },
      maxr: { type: 'number', minimum: 0.1, description: 'The outer range of an arcband, in metres.' },
      startangle: {
        type: 'number',
        minimum: 0,
        maximum: 360,
        description: 'Where an arcband starts, in degrees clockwise from north.',
      },
      endangle: {
        type: 'number',
        minimum: 0,
        maximum: 360,
        description: 'Where an arcband ends, in degrees clockwise from north.',
      },
      width: { type: 'number', minimum: 0.1, description: 'The width of a corridor, in metres.' },
      ...NAMED,
    },
    ['type'],
    (before, args, context) => {
      const type = textArg(args, 'type');
      if (!MEASURED_TYPES.includes(type)) {
        throw new Error(`type is one of ${MEASURED_TYPES.join(', ')}.`);
      }
      const metres = (name: string, least: number, most = Infinity, given?: number): string => {
        const value = args[name] === undefined ? given : args[name];
        if (
          typeof value !== 'number' ||
          !Number.isFinite(value) ||
          value < least ||
          value > most ||
          (least > 0 && value <= 0)
        ) {
          throw new Error(
            `${name} of a ${type} is a number${most < Infinity ? ` from ${least} to ${most}` : least > 0 ? ' more than 0' : ` of ${least} or more`}.`,
          );
        }
        return String(Math.round(value * 10) / 10);
      };
      const named = namedAttributes(args, context);
      if (type === 'corridor') {
        const given = Array.isArray(args.places) ? args.places : [];
        const places = given.map((place, at) => placeArg(place, `places[${at}]`));
        if (places.length < 2) {
          throw new Error('A corridor has at least 2 places.');
        }
        const points = places.map(([x, y]) => `${number(x)},${number(y)}`).join(' ');
        return added(
          before,
          `<corridor points="${points}" width="${metres('width', 0.1)}"${named}/>`,
          args,
          'a corridor',
        );
      }
      const [x, y] = placeArg(args.centre, 'centre');
      const at = `cx="${number(x)}" cy="${number(y)}"`;
      const xml =
        type === 'circle'
          ? `<circle ${at} r="${metres('r', 0.1)}"${named}/>`
          : type === 'arcband'
            ? `<arcband ${at} minr="${metres('minr', 0, Infinity, 0)}" maxr="${metres('maxr', 0.1)}" startangle="${metres('startangle', 0, 360)}" endangle="${metres('endangle', 0, 360)}"${named}/>`
            : `<${type} ${at} rx="${metres('rx', 0.1)}" ry="${metres('ry', 0.1)}" rotation="${metres('rotation', 0, 360, 0)}"${named}/>`;
      return added(before, xml, args, `a ${type}`);
    },
  ),
  fn(
    'remove_element',
    'Removes an element, a group with what it holds, by its key.',
    { key: { type: 'string', description: 'The key of the element, as the list of elements gives it.' } },
    ['key'],
    (before, args) => {
      const document = readable(before);
      const key = textArg(args, 'key');
      elementAt(document, key);
      return { document: applied(before, removed(document, key)), said: `Removed ${key}.`, label: 'Remove element' };
    },
  ),
  fn(
    'set_attribute',
    'Sets one attribute of an element, such as its label, symbol, modifiers or style, or removes it where no value is given.',
    {
      key: { type: 'string', description: 'The key of the element, as the list of elements gives it.' },
      name: {
        type: 'string',
        enum: ['label', 'symbol', 'modifiers', 'style', 'uri'],
        description: 'The attribute: label, symbol, modifiers (name:value;name:value), style or uri.',
      },
      value: { type: 'string', description: 'Its new value; where none is given, the attribute is removed.' },
    },
    ['key', 'name'],
    (before, args, context) => {
      const document = readable(before);
      const key = textArg(args, 'key');
      const name = textArg(args, 'name');
      if (!['label', 'symbol', 'modifiers', 'style', 'uri'].includes(name)) {
        throw new Error('name is label, symbol, modifiers, style or uri.');
      }
      const value = textArg(args, 'value', true);
      if (name === 'symbol' && value) {
        symbolArg(value, context);
      }
      elementAt(document, key);
      return {
        document: applied(before, attributeSet(document, key, name, value || undefined)),
        said: value ? `Set the ${name} of ${key}.` : `Removed the ${name} of ${key}.`,
        label: 'Change element',
      };
    },
  ),
  fn(
    'set_modifier',
    `Sets one text modifier of an element's symbol, or removes it where no value is given. The modifiers, by their letters: ${MODIFIER_FIELDS.map(one => `${one.letter} ${one.label}${KINDS[one.input.kind]}`).join(', ')}.`,
    {
      key: { type: 'string', description: 'The key of the element, as the list of elements gives it.' },
      modifier: {
        type: 'string',
        enum: MODIFIER_FIELDS.map(one => one.letter),
        description: 'The letters of the modifier, as T for its designation or W for its date-time group.',
      },
      value: {
        type: 'string',
        description:
          'Its new value, as text: a number for a number, a date-time group as 151200ZDEC2026 for a date and a time, one of the listed values for a choice; where none is given, the modifier is removed.',
      },
    },
    ['key', 'modifier'],
    (before, args) => {
      const document = readable(before);
      const key = textArg(args, 'key');
      const letter = textArg(args, 'modifier');
      const field = modifierField(letter);
      if (!field) {
        throw new Error(`modifier is one of ${MODIFIER_FIELDS.map(one => one.letter).join(', ')}.`);
      }
      const value = textArg(args, 'value', true).trim();
      const wrong = modifierRefused(field, value);
      if (wrong) {
        throw new Error(wrong);
      }
      const element = elementAt(document, key);
      const own = Object.keys(element.modifiers).find(one => one.toUpperCase() === field.letter) ?? field.letter;
      const modifiers = Object.entries({ ...element.modifiers, [own]: value })
        .filter(([, one]) => one !== '')
        .map(([name, one]) => `${name}:${one}`)
        .join(';');
      return {
        document: applied(before, attributeSet(document, key, 'modifiers', modifiers || undefined)),
        said: value ? `Set the ${field.label} of ${key} to ${value}.` : `Removed the ${field.label} of ${key}.`,
        label: 'Change element',
      };
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'nvg',
  about:
    'NATO Vector Graphics data is an overlay of military symbols and shapes on a map, kept as NVG XML. Each element is named by its key: its uri where it has one, else @ and its place. Read the list of elements before you change one; each function changes one element and leaves the rest of the file as it was.',
  read: source => source,
  write: doc => doc,
  describe,
  functions: withMeta(functions, meta),
};
