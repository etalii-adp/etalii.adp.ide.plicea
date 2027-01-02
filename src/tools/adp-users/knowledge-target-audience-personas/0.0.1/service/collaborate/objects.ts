/* A target audience personas diagram as the parts a collaboration shares it in (spec 102): each topic, persona, opinion,
   entry and text one of its own, so that two people who change two of them, or two things of one, both keep what they
   changed, and two who write in one text keep both. What another person's change left without what it is about, as an
   opinion whose persona is gone, is left out. */
import type { DocumentPart } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type {
  Persona,
  PersonaAspect,
  PersonaOpinion,
  PersonasDocument,
  PersonaText,
  PersonaTopic,
} from '../../document';
import { COLORS, ICON, ID, SORTS } from '../../disk/values';

type Test = (value: unknown) => boolean;
const MOST_TEXT = 100_000;
const text: Test = value => typeof value === 'string' && value.length <= MOST_TEXT;
const id: Test = value => typeof value === 'string' && ID.test(value);
const place: Test = value => typeof value === 'number' && Number.isFinite(value);
const orNone =
  (test: Test): Test =>
  value =>
    value === undefined || test(value);
const oneOf =
  (words: readonly unknown[]): Test =>
  value =>
    words.includes(value);
const color = orNone(oneOf(COLORS));

/* the members of each part, and what each is */
const MEMBERS = {
  topics: { id, name: text, x: place, y: place, color, icon: orNone(value => text(value) && ICON.test(String(value))) },
  personas: { id, name: text, x: place, y: place, color },
  opinions: { id, persona: id, topic: id, name: orNone(text), color },
  aspects: { id, of: oneOf(SORTS), name: text },
  texts: { of: id, aspect: id, text },
} as const satisfies Record<string, Readonly<Record<string, Test>>>;
type List = keyof typeof MEMBERS;

const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const fits = (list: List, value: unknown): boolean =>
  isPlain(value) && Object.entries(MEMBERS[list]).every(([name, test]: [string, Test]) => test(value[name]));
const allFit = (list: List, value: unknown): boolean => Array.isArray(value) && value.every(one => fits(list, one));

export const isPersonas = (value: unknown): value is PersonasDocument =>
  isPlain(value) &&
  (['topics', 'personas', 'opinions', 'aspects', 'texts'] as const).every(list => allFit(list, value[list]));

/** The parts of a diagram; a text is known by what it is about and its entry, neither of which has a space. */
export const partsOf = (doc: PersonasDocument): DocumentPart[] => [
  ...(['topics', 'personas', 'opinions', 'aspects'] as const).flatMap(list =>
    doc[list].map(value => ({ list, key: value.id, value })),
  ),
  ...doc.texts.map(one => ({ list: 'texts', key: `${one.of} ${one.aspect}`, value: one.text })),
];
/** The diagram its parts make. */
export function docOf(parts: readonly DocumentPart[]): PersonasDocument {
  const listed = (list: List): unknown[] =>
    parts.flatMap(part => (part.list === list && fits(list, part.value) ? [part.value] : []));
  const [topics, personas] = [listed('topics') as PersonaTopic[], listed('personas') as Persona[]];
  const aspects = listed('aspects') as PersonaAspect[];
  const there = new Set([...topics, ...personas].map(one => one.id));
  const opinions = (listed('opinions') as PersonaOpinion[]).filter(
    one => there.has(one.persona) && there.has(one.topic),
  );
  const described = new Set([...there, ...opinions.map(one => one.id)]);
  const entries = new Set(aspects.map(one => one.id));
  const texts = parts.flatMap(({ list, key, value: text }): PersonaText[] => {
    const [of = '', aspect = ''] = key.split(' ');
    const shows = list === 'texts' && described.has(of) && entries.has(aspect);
    return shows && typeof text === 'string' ? [{ of, aspect, text }] : [];
  });
  return { topics, personas, opinions, aspects, texts };
}
