/* What a map view offers the agent a person set (src/core/platform/service/agent.ts; an experiment): the map in words, its
   layers in the order they are drawn (the first over the others), each with the GeoJSON data it shows, its color
   and its filter, and where the map opens; and the functions that add, change, order and take away layers and say
   where the map opens and over which base layer. The features themselves are in the GeoJSON data, whose own
   functions change them. A filter is checked as the map reads it, once the language of filters is loaded. Nothing
   here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  copyOf,
  namedIn,
  numberArg,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { LAYER_COLORS, newLayerId, type MapDocument, type MapLayer } from '../../document';
import { BASE_IDS } from '../../../../../libraries/library-geo/0.0.1/public';
import { loaded, parse, ready } from '../../format/filter';
import { meta } from './meta';
import { present } from '../../../../../../core/platform/present';
import { spelledNow } from '../../../../../../core/platform/texts/former-keys';

type Doc = MapDocument;
type Args = Readonly<Record<string, unknown>>;

const layerAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.layers,
    named,
    'layer',
    one => one.id,
    one => one.name,
  );
/* a filter as the map reads it: refused in the words the map would show where the language is loaded, which it is
   from the first time a filter is asked for */
function filterOf(args: Args): string | undefined {
  if (typeof args.filter !== 'string') {
    return undefined;
  }
  const filter = args.filter.trim();
  if (!filter) {
    return '';
  }
  if (ready()) {
    parse(filter);
  } else {
    void loaded();
  }
  return filter;
}
const flag = (args: Args, name: string): boolean | undefined =>
  typeof args[name] === 'boolean' ? args[name] : undefined;

/* What the agent is told of the document: the layers of the analysis map, the first drawn over the others. */
export function describe(doc: Doc): string {
  const lines = [`Layers (${doc.layers.length}), the first drawn over the others:`];
  for (const layer of doc.layers) {
    const said = [
      layer.data ? `shows the data of item ${layer.data}` : 'shows no data yet',
      `color ${layer.color}`,
      layer.labels ? 'with names' : '',
      layer.filled ? 'areas filled' : '',
      layer.hidden ? 'hidden' : '',
      layer.filter ? `filter ${JSON.stringify(layer.filter)}` : '',
    ].filter(Boolean);
    lines.push(`- "${layer.name}"${layer.id ? ` (id ${layer.id})` : ''}: ${said.join(', ')}`);
  }
  lines.push(
    '',
    doc.at
      ? `It opens at longitude ${doc.at[0]}, latitude ${doc.at[1]}, zoom ${doc.zoom ?? 'as fits'}.`
      : 'It opens on everything it shows.',
    `It shows as ${doc.shows ?? 'map'}, over the base layer ${doc.base ?? 'the Settings choose'}.`,
  );
  return lines.join('\n');
}

/* what the agent says for a base layer to forget the map view's own choice of one */
const AS_SETTINGS = 'settings';
const LAYER = { type: 'string', description: 'A layer: its name, or its id.' } as const;
const SETS = {
  data: {
    type: 'string',
    description: 'The id of the GeoJSON data or NATO Vector Graphics data item it shows, as list_items gives it.',
  },
  color: { type: 'string', description: 'Its color.', enum: LAYER_COLORS },
  labels: { type: 'boolean', description: 'Whether its features show their names.' },
  filled: {
    type: 'boolean',
    description: 'Whether its areas are filled strongly and without an outline, as those of a heat map are.',
  },
  hidden: { type: 'boolean', description: 'Whether it is hidden.' },
  filter: {
    type: 'string',
    description:
      "What its features are kept to, as status = 'open' AND homes >= 50; also name CONTAINS 'x', within 'an area's name', near 'a name' 2 km. Empty keeps them all.",
  },
} as const;
/* what the arguments set of a layer */
function setOn(layer: MapLayer, args: Args): void {
  const data = textArg(args, 'data', true);
  if (data) {
    layer.data = data;
  }
  const color = textArg(args, 'color', true);
  if (color) {
    layer.color = color;
  }
  const labels = flag(args, 'labels');
  if (labels !== undefined) {
    if (labels) {
      layer.labels = true;
    } else {
      delete layer.labels;
    }
  }
  const filled = flag(args, 'filled');
  if (filled !== undefined) {
    if (filled) {
      layer.filled = true;
    } else {
      delete layer.filled;
    }
  }
  const hidden = flag(args, 'hidden');
  if (hidden !== undefined) {
    if (hidden) {
      layer.hidden = true;
    } else {
      delete layer.hidden;
    }
  }
  const filter = filterOf(args);
  if (filter !== undefined) {
    if (filter) {
      layer.filter = filter;
    } else {
      delete layer.filter;
    }
  }
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_layer',
    'Adds a layer that shows GeoJSON data, over the others.',
    { name: { type: 'string', description: 'What the layer is called.' }, ...SETS },
    ['name', 'data'],
    (before, args) => {
      const doc = copyOf(before);
      const name = textArg(args, 'name');
      const layer: MapLayer = {
        id: newLayerId(),
        name,
        color: present(
          LAYER_COLORS[doc.layers.length % LAYER_COLORS.length],
          'LAYER_COLORS[doc.layers.length % LAYER_COLORS.length]',
        ),
      };
      setOn(layer, args);
      doc.layers.unshift(layer);
      return { document: doc, said: `Added the layer "${name}" (id ${layer.id}).`, label: `Add layer ${name}` };
    },
  ),
  fn(
    'change_layer',
    'Changes a layer: its name, data, color, names, whether it is hidden, or its filter. Only what is given changes.',
    { layer: LAYER, name: { type: 'string', description: 'Its new name.' }, ...SETS },
    ['layer'],
    (before, args) => {
      const doc = copyOf(before);
      const layer = present(
        doc.layers[layerAt(doc, textArg(args, 'layer'))],
        "doc.layers[layerAt(doc, textArg(args, 'layer'))]",
      );
      const was = layer.name;
      const name = textArg(args, 'name', true);
      if (name) {
        layer.name = name;
      }
      setOn(layer, args);
      return { document: doc, said: `Changed the layer "${was}".`, label: `Change layer ${was}` };
    },
  ),
  fn(
    'move_layer',
    'Puts a layer at a place in the order: 1 is drawn over all others.',
    { layer: LAYER, place: { type: 'integer', minimum: 1, description: 'Its place from the top, from 1.' } },
    ['layer', 'place'],
    (before, args) => {
      const doc = copyOf(before);
      const [layer] = doc.layers.splice(layerAt(doc, textArg(args, 'layer')), 1);
      const place = Math.min(doc.layers.length, Math.max(0, (numberArg(args, 'place', true) ?? 1) - 1));
      doc.layers.splice(place, 0, present(layer, 'layer'));
      return {
        document: doc,
        said: `"${present(layer, 'layer').name}" is layer ${place + 1}.`,
        label: `Move layer ${present(layer, 'layer').name}`,
      };
    },
  ),
  fn('remove_layer', 'Takes a layer away; the data it showed stays.', { layer: LAYER }, ['layer'], (before, args) => {
    const doc = copyOf(before);
    const [layer] = doc.layers.splice(layerAt(doc, textArg(args, 'layer')), 1);
    return {
      document: doc,
      said: `Took the layer "${present(layer, 'layer').name}" away.`,
      label: `Remove layer ${present(layer, 'layer').name}`,
    };
  }),
  fn(
    'set_view',
    'Says where the map opens, whether it shows as a map or a table, and over which base layer. Only what is given changes; open_on_all forgets where it opens, so that it opens on everything.',
    {
      longitude: { type: 'number', minimum: -180, maximum: 180, description: 'The middle, east of Greenwich.' },
      latitude: { type: 'number', minimum: -90, maximum: 90, description: 'The middle, north of the equator.' },
      zoom: { type: 'number', minimum: 3, maximum: 18, description: 'How close: 3 (far) to 18 (close).' },
      open_on_all: { type: 'boolean', description: 'true opens it on everything it shows.' },
      shows: { type: 'string', description: 'How it shows what its layers keep.', enum: ['map', 'table'] },
      base: {
        type: 'string',
        description: `The base layer this map view is drawn over, in place of the one the Settings (Maps) choose: ${BASE_IDS.join(', ')} (own is the tiles whose address the Settings name). ${AS_SETTINGS} forgets its own choice, so that it shows what the Settings say.`,
        enum: [...BASE_IDS, AS_SETTINGS],
      },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const [longitude, latitude, zoom] = [
        numberArg(args, 'longitude'),
        numberArg(args, 'latitude'),
        numberArg(args, 'zoom'),
      ];
      if ((longitude === undefined) !== (latitude === undefined)) {
        throw new Error('longitude and latitude go together.');
      }
      if (longitude !== undefined && latitude !== undefined) {
        if (Math.abs(latitude) > 85 || Math.abs(longitude) > 180) {
          throw new Error('That place is not on the map.');
        }
        doc.at = [longitude, latitude];
      }
      if (zoom !== undefined) {
        doc.zoom = Math.min(18, Math.max(3, zoom));
      }
      if (args.open_on_all === true) {
        delete doc.at;
        delete doc.zoom;
      }
      const shows = textArg(args, 'shows', true);
      if (shows === 'table') {
        doc.shows = 'table';
      } else if (shows === 'map') {
        delete doc.shows;
      }
      const base = textArg(args, 'base', true);
      if (base === AS_SETTINGS) {
        delete doc.base;
      } else if (base) {
        doc.base = base;
      }
      return { document: doc, said: describe(doc).split('\n').slice(-2).join(' '), label: 'Change map view' };
    },
  ),
];

const isDocument = (value: unknown): value is Doc =>
  typeof value === 'object' && value !== null && Array.isArray((value as Doc).layers);

export const agent: AgentForm<Doc> = {
  name: 'map_view',
  about:
    'A map view draws layers over a base map; each layer shows the features of a GeoJSON data item of the project, in a color, kept to what its filter says. To show something on a map, find or add the GeoJSON data first (list_items, add_item with kind geodata), fill it with its own functions, then add a layer that shows it.',
  read: source => {
    const doc: unknown = source.trim() ? spelledNow(JSON.parse(source)) : { layers: [] };
    if (!isDocument(doc)) {
      throw new Error('A map view has layers.');
    }
    return doc;
  },
  write: doc => JSON.stringify(doc, null, 2) + '\n',
  describe,
  functions: withMeta(functions, meta),
};
