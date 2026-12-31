/* What the agent does with the diagram a person looks at, which is kept beside the item (kept.ts): saying where its cards
   stand, moving them, laying them out by itself again, and reading the source into it again. Each is a change of that
   file, as the same change on the page is, so one Undo takes it back. */
import type { ToolCall, ToolCalls } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import type { Analysis } from '../analysis';
import { cardsOf, composed, compositionsOf, type Pick } from '../composition';
import { noteCalls } from './note-calls';
import {
  FREE_NOTES,
  LEVELS,
  readAgain,
  readDependencies,
  writeDependencies,
  type DependenciesDocument,
  type Level,
} from '../kept';
import type { DependenciesLanguage } from '../language';
import { laidOut } from './layout/laid-out';
import { placedIn } from './layout/order';
import type { Laid } from './layout';
import { pickOf } from '../said';
import { nth } from '../../../../../core/platform/present';

/* the most a card is moved off, either way */
const FARTHEST = 100_000;

interface Shown {
  readonly level?: Level;
  readonly only_used?: boolean;
  readonly choices?: ReadonlyArray<{ readonly switch: string; readonly value: string }>;
}
interface Move {
  readonly card: string;
  readonly x: number;
  readonly y: number;
}

/** The values of the switches of a program the agent may name, as a parameter. */
export const choicesAsked = (description: string) =>
  ({
    type: 'array',
    maxItems: 20,
    description,
    items: {
      type: 'object',
      properties: {
        switch: { type: 'string', description: 'The name of the switch, as an answer without choices lists it.' },
        value: { type: 'string', description: 'One of its values.' },
      },
      required: ['switch', 'value'],
    },
  }) as const;

/* the picture that is meant, which each function takes: every one has places of its own */
const SHOWN = {
  level: {
    type: 'string',
    enum: LEVELS,
    description: 'The level of the diagram, each with places of its own: both, where it is left out.',
  },
  only_used: {
    type: 'boolean',
    description:
      'True for the picture without what the choices leave unused, which has places of its own; false or left out for the one with everything.',
  },
  choices: choicesAsked('With only_used, the values of the switches that are chosen.'),
} as const;

/* a card, or a frame of the cards that answer for one service, which is moved as one */
interface Unit {
  readonly id: string;
  readonly label: string;
  readonly holds: readonly string[];
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
function unitsOf(laid: Laid): Unit[] {
  const labelOf = (id: string): string => laid.cards.get(id)?.card.label ?? id;
  return [
    ...laid.frames.map(({ id, caps, cards, x, y, width, height }) => ({
      id,
      label: caps.map(cap => cap.label).join(', '),
      holds: cards.map(labelOf),
      ...{ x, y, width, height },
    })),
    ...[...laid.cards]
      .filter(([, one]) => one.frame === undefined)
      .map(([id, one]) => ({
        id,
        label: one.body ? one.card.label : one.caps.map(cap => cap.label).join(', '),
        holds: one.body ? one.caps.map(cap => cap.label) : [],
        ...{ x: one.x, y: one.y, width: one.width, height: one.height },
      })),
  ];
}
function unitNamed(units: readonly Unit[], name: string): Unit {
  const same = (one: string): boolean => one.toLowerCase() === name.toLowerCase();
  const byId = units.find(one => one.id === name);
  const labelled = units.filter(one => same(one.label));
  const found = byId ? [byId] : labelled.length ? labelled : units.filter(one => one.holds.some(same));
  if (found.length !== 1) {
    throw new Error(
      found.length
        ? `${name} is the name of ${found.length} cards: name one by its id, ${found.map(one => one.id).join(' or ')}.`
        : `The picture has no card called ${name}. read_places lists them.`,
    );
  }
  return nth(found, 0);
}

/* the choice whose cards alone show, as the page has it: none where nothing is left out */
function onlyOf(analysis: Analysis, { only_used, choices = [] }: Shown): Pick | undefined {
  if (!only_used) {
    if (choices.length) {
      throw new Error('choices say which picture is meant only with only_used.');
    }
    return undefined;
  }
  const pick = pickOf(analysis, choices);
  const cards = cardsOf(analysis);
  const used = new Set(
    compositionsOf(analysis.switches, pick).flatMap(one => [...composed(analysis, cards, one).used]),
  );
  return [...cards.keys()].every(id => used.has(id)) ? undefined : pick;
}

interface Kept {
  readonly address: string;
  readonly document: DependenciesDocument;
}
async function keptOf(host: ToolServiceHost, language: DependenciesLanguage): Promise<Kept> {
  const address = host.keeps;
  const text = address === undefined ? undefined : await host.text?.(address);
  if (address === undefined || !text?.trim()) {
    throw new Error(
      `The diagram of this item was not calculated yet, so it has no places. It is once a person opens Dependencies of the item.`,
    );
  }
  const { document, wrong } = readDependencies(text);
  if (wrong.length) {
    throw new Error(`${address} is not understood, and is left as it is: ${wrong[0]}.`);
  }
  if (document.language !== language.id) {
    throw new Error(`${address} is the diagram of another language than ${language.name}, and is left as it is.`);
  }
  return { address, document };
}
async function save(host: ToolServiceHost, label: string, address: string, to: DependenciesDocument): Promise<void> {
  if (!host.rewrite) {
    throw new Error('Nothing of this project can be changed here.');
  }
  await host.rewrite(label, { [address]: writeDependencies(to) });
}

const placesSaid = (units: readonly Unit[]): string =>
  units
    .map(
      ({ id, label, holds, x, y, width, height }) =>
        `- ${label}${holds.length ? ` (${holds.join(', ')})` : ''}: x ${x}, y ${y}, ${width} by ${height}, id ${id}`,
    )
    .join('\n');

/** The calls that work on the diagram of an item, with what reads its source now (calls.ts). */
export function arrangingCalls(
  language: DependenciesLanguage,
  analyzed: (host: ToolServiceHost) => Promise<Analysis>,
): ToolCalls {
  const read_places: ToolCall<Shown, Unit[]> = {
    title: `Say where the cards of the ${language.name} diagram stand`,
    arguments: { type: 'object', properties: SHOWN },
    run: async (asked, host) => {
      const { document } = await keptOf(host, language);
      return unitsOf(laidOut(document, asked.level ?? 'both', document.places, onlyOf(document, asked)));
    },
    agent: {
      description:
        'Says where each card and each frame of the diagram of the dependencies stands, by its top left corner, and how large it is, in pixels from the top left.',
      meta: { title: `Read the ${language.name} diagram's places`, effect: { does: 'reads' } },
      said: units => (units.length ? placesSaid(units) : 'The picture has no cards.'),
    },
  };
  const move_cards: ToolCall<Shown & { cards: readonly Move[] }, Unit[]> = {
    title: `Move cards of the ${language.name} diagram`,
    arguments: {
      type: 'object',
      properties: {
        cards: {
          type: 'array',
          minItems: 1,
          maxItems: 200,
          description: 'The cards to move, and where to.',
          items: {
            type: 'object',
            properties: {
              card: {
                type: 'string',
                description:
                  'The id or the name of a card or a frame, as read_places says them. A frame moves with all its cards, and a card in one moves its frame.',
              },
              x: {
                type: 'number',
                minimum: -FARTHEST,
                maximum: FARTHEST,
                description: 'Its left side, in pixels.',
              },
              y: { type: 'number', minimum: -FARTHEST, maximum: FARTHEST, description: 'Its top, in pixels.' },
            },
            required: ['card', 'x', 'y'],
          },
        },
        ...SHOWN,
      },
      required: ['cards'],
    },
    run: async (asked, host) => {
      const { address, document } = await keptOf(host, language);
      const level = asked.level ?? 'both';
      const only = onlyOf(document, asked);
      const units = unitsOf(laidOut(document, level, document.places, only));
      const moved = new Map(
        asked.cards.map(({ card, x, y }) => {
          const unit = unitNamed(units, card);
          return [unit.id, { ...unit, x: Math.round(x), y: Math.round(y) }] as const;
        }),
      );
      const places = [
        ...document.places.filter(one => !moved.has(one.card) || !placedIn(one, level, only)),
        ...[...moved].map(([card, { x, y }]) => ({ level, card, x, y, ...(only ? { used: only } : {}) })),
      ];
      await save(host, `Move ${moved.size === 1 ? 'a card' : 'cards'} of the dependencies`, address, {
        ...document,
        places,
      });
      return [...moved.values()];
    },
    agent: {
      description:
        'Moves cards of the diagram of the dependencies to where they read best; the lines follow. The places are kept for each level apart.',
      meta: { title: `Move cards of the ${language.name} diagram`, effect: { does: 'changes' } },
      said: units => `Moved:\n${placesSaid(units)}`,
    },
  };
  const arrange: ToolCall<Shown, number> = {
    title: `Arrange the ${language.name} diagram automatically`,
    arguments: { type: 'object', properties: SHOWN },
    run: async (asked, host) => {
      const { address, document } = await keptOf(host, language);
      const only = onlyOf(document, asked);
      const places = document.places.filter(one => !placedIn(one, asked.level ?? 'both', only));
      const count = document.places.length - places.length;
      if (count) {
        await save(host, 'Arrange the dependencies automatically', address, { ...document, places });
      }
      return count;
    },
    agent: {
      description:
        'Lays the cards of the diagram of the dependencies out by itself again, on one level: where they were moved to is forgotten.',
      meta: { title: `Arrange the ${language.name} diagram automatically`, effect: { does: 'changes' } },
      said: count =>
        count
          ? `Arranged: ${count} moved ${count === 1 ? 'card stands' : 'cards stand'} where the diagram puts ${count === 1 ? 'it' : 'them'} again.`
          : 'No card was moved in this picture, so it is arranged automatically already.',
    },
  };
  const refresh: ToolCall<Record<string, never>, { changed: boolean; read: string }> = {
    title: `Read the source into the ${language.name} diagram again`,
    arguments: { type: 'object', properties: {} },
    run: async (_, host) => {
      const { address, document } = await keptOf(host, language);
      const now = readAgain(document, language.id, await analyzed(host), new Date().toISOString().slice(0, 10), one => {
        return new Set(cardsOf(one).keys());
      });
      if (now !== document) {
        await save(host, 'Refresh the dependencies', address, now);
      }
      return { changed: now !== document, read: now.read };
    },
    agent: {
      description: `Reads the ${language.name} source again and brings the diagram of the dependencies up to date with it, as Refresh does; the cards stay where they were put.`,
      meta: { title: `Refresh the ${language.name} diagram`, effect: { does: 'changes' } },
      said: ({ changed, read }) =>
        changed ? 'The diagram shows the source as it is now.' : `The source is as it was read on ${read}.`,
    },
  };
  const notes = noteCalls<DependenciesDocument>({
    notes: FREE_NOTES,
    called: `${language.name} diagram`,
    zero: 'the top left corner of the diagram, as the places of the cards are, the same on every level',
    read: async host => (await keptOf(host, language)).document,
    save: async (host, label, document) => {
      const { address } = await keptOf(host, language);
      await save(host, label, address, document);
    },
  });
  return { read_places, move_cards, arrange, refresh, ...notes };
}
