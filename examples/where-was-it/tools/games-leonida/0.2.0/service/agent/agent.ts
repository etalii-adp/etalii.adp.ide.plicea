/* What Leonida Scout offers the agent: the map in words, and the functions that ask it and change it as a person does on
   the page. */
import { nth } from '../../../../../../core/platform/present';
import type { AgentContext, AgentFiles, AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  importEach,
  namedIn,
  numberArg,
  refusedSaid,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import { type At, type Place, TALL, type ToolDocument, WIDTH } from '../../document';
import { answerTo, regionAt } from '../../model/ask';
import {
  addHeight,
  addPlace,
  addRoute,
  keepQuestion,
  remove,
  setBase,
  setPlace,
  stopsOf,
  whole,
} from '../../model/edits';
import { type Base, toGame, toSketch } from '../../model/base';
import { based, baseFrom, frameOf, layFor } from '../../model/based';
import { findingsOf } from '../../model/findings';
import { cellOf, groundFor, heightAt } from '../../model/ground';
import { isKind, isSure, KINDS, SURE } from '../../model/kinds';
import { apart, kmSaid } from '../../model/shapes';
import { EYES, sightFrom } from '../../model/sight';
import { type By, isBy, TRAVEL, tripOf } from '../../model/travel';

const text = (description: string) => ({ type: 'string', description }) as const;
const X = {
  type: 'number',
  description: `How far east: in the meters of the game where the map has a base map, and else on the sketch, from 0 to ${WIDTH}.`,
} as const;
const Y = {
  type: 'number',
  description: `In the meters of the game, to the north, where the map has a base map; and else how far south on the sketch, from 0 to ${TALL}.`,
} as const;
const KIND = { type: 'string', enum: KINDS.map(one => one.kind), description: 'What it is.' } as const;
const SURENESS = {
  type: 'string',
  enum: Object.keys(SURE),
  description:
    'How sure it is: seen by the person, heard from somebody, or a sketch of what might be there. Never say seen for what the person did not say they saw.',
} as const;
const WHEN = { type: 'string', enum: ['day', 'night', 'always'], description: 'When it is there.' } as const;
const STARS = { type: 'integer', minimum: 0, maximum: 5, description: 'How good it is, in stars.' } as const;
const NAME = text('What it is called.');
const NOTE = text('What there is to know about it, in a sentence or two.');
const TAGS = { type: 'array', items: { type: 'string' }, description: 'Words to find it by.' } as const;
const TALLNESS = {
  type: 'number',
  minimum: 0,
  description: 'How many meters it stands above the ground, as a tower does.',
} as const;
const PLACE = text('The place, by its name or its id.');
const ASK = text(
  'The question: words, and clues with a space between them: kind:wildlife, in:Ambrosia, near:"Old pier"<2 (kilometers), height>300 (meters), sees:Lighthouse, when:night, sure:seen, stars>3, by:Mila. A minus before one turns it round.',
);
const PLACED = {
  name: NAME,
  kind: KIND,
  x: X,
  y: Y,
  sure: SURENESS,
  note: NOTE,
  tags: TAGS,
  when: WHEN,
  stars: STARS,
  tall: TALLNESS,
};

const placeOf = (doc: ToolDocument, named: string): Place =>
  nth(
    doc.places,
    namedIn(
      doc.places,
      named,
      'place',
      one => one.id,
      one => one.name,
    ),
  );
/* A place as the agent says and hears it: in the meters of the game where the map says where it lies there (x to the
   east, y to the north), and else on the sketch. */
const spotIn = (doc: ToolDocument, args: Readonly<Record<string, unknown>>): At => {
  const [x, y] = [numberArg(args, 'x'), numberArg(args, 'y')];
  if (x === undefined || y === undefined) {
    throw new Error('A place needs an x and a y.');
  }
  const frame = frameOf(doc);
  return frame ? toSketch(frame, [x, y]) : [x, y];
};
const where = (doc: ToolDocument, spot: readonly [number, number]): string => {
  const frame = frameOf(doc);
  return `[${(frame ? toGame(frame, spot) : spot).join(', ')}]`;
};
/* a place with another x or y, said as the agent says them */
function movedTo(doc: ToolDocument, from: At, x: number | undefined, y: number | undefined): At {
  const frame = frameOf(doc);
  if (!frame) {
    return [x ?? from[0], y ?? from[1]];
  }
  const was = toGame(frame, from);
  return x === undefined && y === undefined ? from : toSketch(frame, [x ?? was[0], y ?? was[1]]);
}
/* the parts of a folder beside the map, as texts */
const partsOf = async (folder: string, files: AgentFiles): Promise<readonly string[]> => {
  const parts = files.under ? (await files.under(folder)).filter(path => path.endsWith('.geojson')).sort() : [];
  return Promise.all(parts.map(async path => new TextDecoder().decode(await files.bytes(path))));
};
/* the base map of a map, read before a function runs that asks about the ground or the roads */
const reads = async (doc: ToolDocument, _args: unknown, files: AgentFiles): Promise<readonly string[]> => {
  const folder = whole(doc).base;
  if (!folder || !files.under) {
    return [];
  }
  const parts = (await files.under(folder)).filter(path => path.endsWith('.geojson')).sort();
  return Promise.all(parts.map(async path => new TextDecoder().decode(await files.bytes(path))));
};
const baseIn = (doc: ToolDocument, context: AgentContext | undefined): Base | undefined =>
  Array.isArray(context?.prepared) ? baseFrom(doc, context.prepared as string[]) : undefined;
const facts = (args: Readonly<Record<string, unknown>>): Partial<Omit<Place, 'id' | 'at' | 'name' | 'kind'>> => {
  const [sure, when, note, tags] = [
    textArg(args, 'sure', true),
    textArg(args, 'when', true),
    textArg(args, 'note', true),
    textsArg(args, 'tags'),
  ];
  const [stars, tall] = [numberArg(args, 'stars', true), numberArg(args, 'tall')];
  return {
    ...(isSure(sure) ? { sure } : {}),
    ...(when === 'day' || when === 'night' ? { when } : {}),
    ...(note ? { note } : {}),
    ...(tags.length ? { tags } : {}),
    ...(stars ? { stars } : {}),
    ...(tall ? { tall } : {}),
  };
};
function put(doc: ToolDocument, args: Readonly<Record<string, unknown>>): Place {
  const kind = textArg(args, 'kind');
  if (!isKind(kind)) {
    throw new Error(`"${kind}" is no kind of place.`);
  }
  return addPlace(doc, { sure: 'heard', ...facts(args), name: textArg(args, 'name'), kind, at: spotIn(doc, args) });
}
function said(doc: ToolDocument, place: Place): string {
  const high = Math.round(heightAt(groundFor(doc), place.at));
  const more = [
    place.when ? `at ${place.when}` : '',
    place.stars ? `${place.stars} stars` : '',
    place.tall ? `${place.tall} m tall` : '',
    place.by ? `by ${place.by}` : '',
  ].filter(Boolean);
  return `"${place.name}" (id ${place.id}): ${place.kind} at ${where(doc, place.at)} in ${regionAt(doc.regions, place.at)?.name ?? 'no part'}, ${high} m high, ${SURE[place.sure].toLowerCase()}${more.length ? ', ' + more.join(', ') : ''}${place.note ? `. ${place.note}` : ''}`;
}
/** The map in words, for the agent. */
export function describe(held: ToolDocument): string {
  const doc = whole(held);
  const ground = groundFor(doc);
  return [
    doc.origin
      ? `A map of the world of a game on the base map "${doc.base ?? ''}", which has its coast, roads, buildings, towns and peaks. Every place is in the meters of the game: x goes east and y goes north, from [${where(doc, [0, TALL]).slice(1, -1)}] to [${where(doc, [WIDTH, 0]).slice(1, -1)}]. A question can name a street, a town or a peak of the base map as it names a place.`
      : `A sketch of the map of a game, ${doc.wide} km wide: x goes east from 0 to ${WIDTH}, y goes south from 0 to ${TALL}. Heights and distances are as good as what people put in.`,
    'Parts:',
    ...doc.regions.map(one => `- ${one.name}, around ${where(doc, one.at)} (id ${one.id})`),
    `Heights (${doc.heights.length}):`,
    ...doc.heights.map(
      one => `- ${one.meters} m at ${where(doc, one.at)}, ${SURE[one.sure].toLowerCase()} (id ${one.id})`,
    ),
    `Places (${doc.places.length}):`,
    ...doc.places.map(one => '- ' + said(doc, one)),
    `Routes (${doc.routes.length}):`,
    ...doc.routes.map(one => {
      const trip = tripOf(ground, one.by, stopsOf(doc, one));
      return `- "${one.name}" (id ${one.id}), by ${one.by}: ${kmSaid(trip.km)}, ${trip.climbs} m up, ${one.stops.length} stops`;
    }),
    `Questions (${doc.questions.length}):`,
    ...doc.questions.map(one => `- "${one.name}": ${one.ask} (id ${one.id})`),
    ...findingsOf(doc).map(one => 'Wrong: ' + one),
  ].join('\n');
}

const offered: ReadonlyArray<AgentFunction<ToolDocument>> = [
  agentFunction(
    'ask',
    'Asks the map a question, and says which places it finds and where on the ground its clues are all true. It changes nothing.',
    { question: ASK },
    ['question'],
    (before, args, context) => {
      const own = whole(before);
      const doc = based(own, baseIn(own, context));
      const found = answerTo(textArg(args, 'question'), doc);
      if (found.faults.length) {
        throw new Error(found.faults.join(' '));
      }
      return {
        said: [
          `It finds ${found.places.length} of the ${doc.places.length} places.`,
          ...found.places.map(one => '- ' + said(doc, one)),
          ...(found.named ?? [])
            .slice(0, 20)
            .map(one => `- On the base map: ${one.name}, a ${one.kind} at ${where(doc, one.at)}`),
          ...(found.where
            ? [
                `Its clues about the ground are true on ${found.land.toFixed(2)} square kilometers${found.heart ? `, most of it around ${where(doc, found.heart)} in ${regionAt(doc.regions, found.heart)?.name ?? 'no part'}` : ''}.`,
              ]
            : []),
        ].join('\n'),
      };
    },
  ),
  agentFunction(
    'look_from',
    'Says which places can be seen from a place, over the ground as it is known. It changes nothing.',
    { place: PLACE },
    ['place'],
    (before, args, context) => {
      const own = whole(before);
      const doc = based(own, baseIn(own, context));
      const place = placeOf(doc, textArg(args, 'place'));
      const sight = sightFrom(groundFor(doc), place.at, (place.tall ?? 0) + EYES);
      const seen = doc.places.filter(one => one !== place && sight[cellOf(one.at)]);
      return {
        said: [
          `From "${place.name}", ${seen.length} other places can be seen:`,
          ...seen.map(one => `- ${one.name}, ${kmSaid((apart(one.at, place.at) * doc.wide) / WIDTH)} away`),
        ].join('\n'),
      };
    },
  ),
  agentFunction(
    'add_places',
    'Puts places on the map, all as one step of Undo. Say of each how sure it is, as the person said it.',
    {
      places: {
        type: 'array',
        items: { type: 'object', properties: PLACED, required: ['name', 'kind', 'x', 'y', 'sure'] },
        description: 'The places.',
      },
    },
    ['places'],
    (before, args) => {
      const document = copyOf(whole(before));
      const { taken, refused } = importEach(args, 'places', entry => {
        put(document, entry);
      });
      return { document, said: `Put ${taken} places on the map.${refusedSaid(refused)}`, label: 'Add Places' };
    },
  ),
  agentFunction(
    'set_place',
    'Changes a place. What is left out stays as it is.',
    { place: PLACE, ...PLACED },
    ['place'],
    (before, args) => {
      const document = copyOf(whole(before));
      const { id, at, sure } = placeOf(document, textArg(args, 'place'));
      const kind = textArg(args, 'kind', true);
      setPlace(document, id, {
        sure,
        ...facts(args),
        ...(isKind(kind) ? { kind } : {}),
        ...(args.name === undefined ? {} : { name: textArg(args, 'name') }),
        ...(args.when === 'always' ? { when: undefined } : {}),
        at: movedTo(document, at, numberArg(args, 'x'), numberArg(args, 'y')),
      });
      return { document, said: `Changed ${said(document, placeOf(document, id))}.`, label: 'Change Place' };
    },
  ),
  agentFunction(
    'add_heights',
    'Says how high the ground is at some places, all as one step of Undo. The ground around them rises along.',
    {
      heights: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            x: X,
            y: Y,
            meters: { type: 'number', minimum: 0, maximum: 5000, description: 'How high the ground is, in meters.' },
            sure: SURENESS,
          },
          required: ['x', 'y', 'meters', 'sure'],
        },
        description: 'The heights.',
      },
    },
    ['heights'],
    (before, args) => {
      const document = copyOf(whole(before));
      const { taken, refused } = importEach(args, 'heights', (entry: Readonly<Record<string, unknown>>) => {
        const sure = textArg(entry, 'sure');
        addHeight(document, spotIn(document, entry), numberArg(entry, 'meters') ?? 0, isSure(sure) ? sure : 'sketch');
      });
      return { document, said: `Added ${taken} heights.${refusedSaid(refused)}`, label: 'Add Heights' };
    },
  ),
  agentFunction(
    'add_route',
    'Makes a route along places, over the ground as it is known: a boat stays on the water, and a car goes over the roads of the base map where the map has one, and else round what is steep.',
    {
      places: {
        type: 'array',
        items: { type: 'string' },
        description: 'The places, by their names or ids, beginning with the first.',
      },
      by: { type: 'string', enum: TRAVEL.map(one => one.by), description: 'What to travel with.' },
      name: NAME,
      in_this_order: {
        type: 'boolean',
        description: 'Whether to keep this order; else the order that goes the least back and forth.',
      },
    },
    ['places', 'by'],
    (before, args, context) => {
      const document = copyOf(whole(before));
      const ids = textsArg(args, 'places').map(named => placeOf(document, named).id);
      const by = textArg(args, 'by');
      if (ids.length < 2 || !isBy(by)) {
        throw new Error('A route needs two places or more, and what to travel with.');
      }
      const route = addRoute(document, ids, by satisfies By, textArg(args, 'name', true), args.in_this_order === true);
      const base = baseIn(document, context);
      const trip = tripOf(groundFor(based(document, base)), by, stopsOf(document, route), base);
      return {
        document,
        said: `Made "${route.name}" (id ${route.id}): ${kmSaid(trip.km)}, about ${Math.round(trip.minutes)} minutes${trip.over?.length ? `, over ${trip.over.slice(0, 4).join(', ')}` : `, ${trip.climbs} m up`}.`,
        label: 'Add Route',
      };
    },
  ),
  agentFunction(
    'keep_question',
    'Keeps a question on the map, to ask it again.',
    { question: ASK, name: NAME },
    ['question'],
    (before, args) => {
      const document = copyOf(whole(before));
      const ask = textArg(args, 'question');
      const { faults } = answerTo(ask, document);
      if (faults.length) {
        throw new Error(faults.join(' '));
      }
      const kept = keepQuestion(document, ask, textArg(args, 'name', true));
      return { document, said: `Kept "${kept.name}".`, label: 'Keep Question' };
    },
  ),
  agentFunction(
    'set_base',
    'Lays a base map under the map: a folder of GeoJSON files beside it, with the coast, roads, buildings and names of the game in its own meters. The sketch then lies on it so that all of it shows. Without a folder the map has no base map anymore.',
    { folder: text('The name of the folder beside the map, such as leonida.') },
    [],
    (before, args, context) => {
      const document = copyOf(whole(before));
      const folder = textArg(args, 'folder', true) ?? '';
      if (!folder) {
        setBase(document, undefined);
        return { document, said: 'The map has no base map anymore.', label: 'Take Base Map Away' };
      }
      if (!/^[\w -]+$/u.test(folder)) {
        throw new Error('A base map is a folder beside the map: give its name, without a path.');
      }
      const lay = layFor(folder, Array.isArray(context?.prepared) ? (context.prepared as string[]) : []);
      if (!lay) {
        throw new Error(`There is no folder "${folder}" with GeoJSON files beside the map.`);
      }
      setBase(document, lay);
      return {
        document,
        said: `The map lies on the base map "${folder}": ${lay.wide} km wide, with its north-west corner at x ${lay.origin[0]}, y ${lay.origin[1]} in the meters of the game.`,
        label: 'Lay Base Map',
      };
    },
  ),
  agentFunction(
    'remove',
    'Takes something off the map: a place, a height, a route, a question or a part.',
    { what: text('Its name or its id.') },
    ['what'],
    (before, args) => {
      const document = copyOf(whole(before));
      const all = [
        ...document.places,
        ...document.routes,
        ...document.questions,
        ...document.regions,
        ...document.heights.map(one => ({ id: one.id, name: one.id })),
      ];
      const { id, name } = nth(
        all,
        namedIn(
          all,
          textArg(args, 'what'),
          'part of the map',
          one => one.id,
          one => one.name,
        ),
      );
      remove(document, [id]);
      return { document, said: `Took "${name}" off the map.`, label: 'Remove' };
    },
  ),
];
/* those that ask about the ground or the roads read the base map first */
const laid = async (_doc: ToolDocument, args: unknown, files: AgentFiles): Promise<readonly string[]> => {
  const folder = (args as { folder?: unknown } | undefined)?.folder;
  return typeof folder === 'string' && /^[\w -]+$/u.test(folder) ? partsOf(folder, files) : [];
};
const functions: ReadonlyArray<AgentFunction<ToolDocument>> = offered.map(one => {
  if (one.name === 'set_base') {
    return { ...one, prepares: laid };
  }
  return ['ask', 'look_from', 'add_route'].includes(one.name) ? { ...one, prepares: reads } : one;
});

export const agent: AgentForm<ToolDocument> = {
  name: 'gamesleonida',
  about:
    'Keeps a map of the world of a game that a person sketches and fills in: its heights, finds and routes, and answers questions such as where it is high, close to a lake and in sight of a tower.',
  read: source => form.text.read(source) as ToolDocument,
  write: (doc, was) => form.text.write(doc, was),
  describe,
  functions: withMeta(functions, {
    ask: {
      title: 'Ask the map',
      effect: { does: 'reads' },
      examples: [{ question: 'kind:wildlife when:night' }, { question: 'height>300 sees:Lighthouse' }],
    },
    look_from: { title: 'Look around from a place', effect: { does: 'reads' }, examples: [{ place: 'Lighthouse' }] },
    add_places: {
      title: 'Add places',
      effect: { does: 'adds' },
      examples: [
        { places: [{ name: 'Old pier', kind: 'water', x: 640, y: 1040, sure: 'heard', note: 'Good for fishing.' }] },
      ],
    },
    set_place: {
      title: 'Change a place',
      effect: { does: 'changes' },
      examples: [{ place: 'Old pier', sure: 'seen', stars: 4 }],
    },
    add_heights: {
      title: 'Add heights',
      effect: { does: 'adds' },
      examples: [{ heights: [{ x: 420, y: 170, meters: 600, sure: 'sketch' }] }],
    },
    add_route: {
      title: 'Add a route',
      effect: { does: 'adds' },
      examples: [{ places: ['Old pier', 'Lighthouse'], by: 'boat' }],
    },
    keep_question: {
      title: 'Keep a question',
      effect: { does: 'adds' },
      examples: [{ question: 'kind:viewpoint stars>3', name: 'Best views' }],
    },
    set_base: { title: 'Lay a base map under the map', effect: { does: 'changes' }, examples: [{ folder: 'leonida' }] },
    remove: { title: 'Take something off the map', effect: { does: 'removes' }, examples: [{ what: 'Old pier' }] },
  }),
};
