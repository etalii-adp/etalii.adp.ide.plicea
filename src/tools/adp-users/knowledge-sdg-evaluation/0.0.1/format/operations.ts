/* What is done to an SDG evaluation, by the pages and the agent alike. Each changes a document and answers the element to
   mark afterwards: what it is and which, as "p:" and the id of a passage, "v:" of a verdict, "x:" of a tension, "t:" and
   the number of a target, "g:" of a goal, "s:" and the id of a section. Nothing here reads a file or draws. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import { newShortGuid } from '../../../../../core/platform/ids';
import { type PdfRange, quoteOf } from '../../../../libraries/library-pdf-reader/0.0.1/public';
import type { Direction, SdgDocument, SdgPassage, SdgTension, SdgVerdict } from '../document';
import { MOST_SCORE } from '../disk/values';
import { inOrder, placeOf } from './locate';
import type { Source } from './reading/source';

const LETTERS = ['p', 'v', 'x', 't', 'g', 's'] as const;
export type Letter = (typeof LETTERS)[number];
/** What an element is, and its id, number or section; nothing for what is none. */
export function partOf(element: string): { what: Letter; id: string } | undefined {
  const what = LETTERS.find(letter => element.startsWith(`${letter}:`));
  return what && { what, id: element.slice(2) };
}
/** Every element that Select All selects. */
export const elementsOf = (doc: DeepReadonly<SdgDocument>): string[] => doc.passages.map(one => `p:${one.id}`);

const MOST_NAME = 60;
/** What a passage is called where nobody said: its first words, as many as fit a name. */
export function nameOf(quote: string): string {
  const said = quote.replace(/\s+/g, ' ').trim();
  if (said.length <= MOST_NAME) {
    return said.replace(/[.,;:]$/, '');
  }
  const cut = said.slice(0, MOST_NAME);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 20)).replace(/[\s.,;:]$/, '') + '…';
}

/** Marks a stretch of a page of the document as a passage; the one there is where the same stretch is marked already. */
export function markPassage(
  doc: SdgDocument,
  source: Source,
  { page: number, from, to }: PdfRange & { page: number },
  name = '',
): string {
  const page = source.pages.find(one => one.number === number);
  const quoted = page && quoteOf(page, { from, to });
  if (!quoted?.quote.trim()) {
    return '';
  }
  const { page: on, ...said } = quoted;
  const made: SdgPassage = {
    id: newShortGuid(),
    name: name.trim() || nameOf(said.quote),
    ...(source.type === 'pdf' ? { page: on } : {}),
    ...said,
  };
  const place = placeOf(source, made);
  const same = doc.passages.find(one => one.quote === made.quote && inOrder(placeOf(source, one), place) === 0);
  if (same) {
    same.name = name.trim() || same.name;
    return `p:${same.id}`;
  }
  const after = doc.passages.findIndex(one => inOrder(placeOf(source, one), place) > 0);
  doc.passages.splice(after < 0 ? doc.passages.length : after, 0, made);
  return `p:${made.id}`;
}
/** Calls a passage something else; an empty name leaves it as it is called. */
export function renamePassage(doc: SdgDocument, element: string, name: string): void {
  const passage = doc.passages.find(one => `p:${one.id}` === element);
  if (passage && name.trim()) {
    passage.name = name.trim();
  }
}

/** Whose change it is: a person's counts at once, the agent's is proposed. */
export interface Who {
  readonly by: string;
  readonly proposed?: boolean;
}
const signedBy = ({ by, proposed }: Who): Who => ({ ...(by ? { by } : { by: '' }), ...(proposed ? { proposed } : {}) });
const weighedNow = (doc: SdgDocument, target: string): void => {
  doc.noConnection = doc.noConnection.filter(one => one.target !== target);
};

/** Says what a passage does for a target. A person has one verdict on the two, which is changed where it is there; what
    the agent proposed on them gives way to a person's; and another person's stays beside it, as seen differently. */
export function setVerdict(
  doc: SdgDocument,
  passage: string,
  target: string,
  direction: Direction,
  who: Who,
  more: Pick<SdgVerdict, 'substance' | 'reason' | 'missing'> = {},
): string {
  const pair = doc.verdicts.filter(one => one.passage === passage && one.target === target);
  const mine = who.proposed
    ? pair.find(one => one.proposed && one.by === who.by)
    : (pair.find(one => (one.by ?? '') === who.by || one.accepted === who.by) ?? pair.find(one => one.proposed));
  if (mine) {
    mine.direction = direction;
    changeVerdict(doc, mine.id, more);
    if (!who.proposed && mine.proposed) {
      delete mine.proposed;
      mine.accepted = who.by;
    }
    if (direction === 'named') {
      delete mine.substance;
    } else {
      mine.substance ??= 'partly';
    }
    return `v:${mine.id}`;
  }
  weighedNow(doc, target);
  const { substance = 'partly', reason, missing } = more;
  const made: SdgVerdict = {
    id: newShortGuid(),
    passage,
    target,
    direction,
    ...(direction === 'named' ? {} : { substance }),
    ...(reason ? { reason } : {}),
    ...(missing ? { missing } : {}),
    ...signedBy(who),
  };
  doc.verdicts.push(made);
  return `v:${made.id}`;
}
/** Sets what is given of a verdict; an empty text takes it away. */
export function changeVerdict(
  doc: SdgDocument,
  id: string,
  to: Partial<Pick<SdgVerdict, 'direction' | 'substance' | 'reason' | 'missing'>>,
): void {
  const verdict = doc.verdicts.find(one => one.id === id);
  if (!verdict) {
    return;
  }
  Object.assign(verdict, to.direction && { direction: to.direction }, to.substance && { substance: to.substance });
  if (verdict.direction === 'named') {
    delete verdict.substance;
  } else {
    verdict.substance ??= 'partly';
  }
  for (const what of ['reason', 'missing'] as const) {
    const said = to[what]?.trim();
    if (said) {
      verdict[what] = said;
    } else if (said === '') {
      Reflect.deleteProperty(verdict, what);
    }
  }
}

/** Says that the document has nothing to do with targets; one it does touch is left as it is. Answers how many it said. */
export function setNoConnection(doc: SdgDocument, targets: readonly string[], who: Who): number {
  const touched = new Set(doc.verdicts.map(one => one.target));
  let said = 0;
  for (const target of targets) {
    const had = doc.noConnection.find(one => one.target === target);
    if (touched.has(target) || (had && (who.proposed || !had.proposed))) {
      continue;
    }
    weighedNow(doc, target);
    doc.noConnection.push({ target, ...signedBy(who) });
    said++;
  }
  return said;
}
/** Takes back that targets were weighed and left without a connection. */
export const openAgain = (doc: SdgDocument, targets: readonly string[]): void => {
  targets.forEach(target => {
    weighedNow(doc, target);
  });
};

/** Why two targets cannot be tied; nothing where they can. */
export function whyNotTension(doc: DeepReadonly<SdgDocument>, a: string, b: string): string | null {
  if (a === b) {
    return 'A target cannot be tied to itself.';
  }
  const bare = [a, b].find(target => !doc.verdicts.some(one => one.target === target));
  return bare ? `Only targets the document touches can be tied, and no passage touches ${bare}.` : null;
}
export const clampScore = (score: number): number =>
  Math.max(-MOST_SCORE, Math.min(MOST_SCORE, Math.round(score) || 0));
/** Says how two targets work on each other; the tension there is already where there is one. */
export function setTension(
  doc: SdgDocument,
  [a, b]: readonly [string, string],
  who: Who,
  more: Partial<Pick<SdgTension, 'score' | 'reason' | 'source'>> = {},
): string {
  if (whyNotTension(doc, a, b)) {
    return '';
  }
  const had = doc.tensions.find(one => (one.a === a && one.b === b) || (one.a === b && one.b === a));
  if (had) {
    changeTension(doc, had.id, more);
    return `x:${had.id}`;
  }
  const made: SdgTension = { id: newShortGuid(), a, b, score: clampScore(more.score ?? -1), ...signedBy(who) };
  doc.tensions.push(made);
  changeTension(doc, made.id, more);
  return `x:${made.id}`;
}
/** Changes the score, the reason or the source of a tension; an empty text takes the reason or source away. */
export function changeTension(
  doc: SdgDocument,
  id: string,
  to: Partial<Pick<SdgTension, 'score' | 'reason' | 'source'>>,
): void {
  const tension = doc.tensions.find(one => one.id === id);
  if (!tension) {
    return;
  }
  tension.score = to.score === undefined ? tension.score : clampScore(to.score);
  for (const what of ['reason', 'source'] as const) {
    const said = to[what]?.trim();
    if (said) {
      tension[what] = said;
    } else if (said === '') {
      Reflect.deleteProperty(tension, what);
    }
  }
}

/* a tension between targets of which one is no longer touched says nothing anymore */
const tidy = (doc: SdgDocument): void => {
  const touched = new Set(doc.verdicts.map(one => one.target));
  doc.tensions = doc.tensions.filter(one => touched.has(one.a) && touched.has(one.b));
};
/* the ids of elements of one letter */
const idsAmong = (elements: readonly string[], letter: Letter): Set<string> =>
  new Set(elements.flatMap(element => (element.startsWith(`${letter}:`) ? [element.slice(2)] : [])));

/** Takes elements away: a passage with its verdicts, a verdict, a tension, and of a target that it was left without a
    connection. The document that is evaluated stays as it is. */
export function removeElements(doc: SdgDocument, elements: readonly string[]): void {
  const [passages, verdicts, tensions] = [idsAmong(elements, 'p'), idsAmong(elements, 'v'), idsAmong(elements, 'x')];
  doc.passages = doc.passages.filter(one => !passages.has(one.id));
  doc.verdicts = doc.verdicts.filter(one => !verdicts.has(one.id) && !passages.has(one.passage));
  doc.tensions = doc.tensions.filter(one => !tensions.has(one.id));
  openAgain(doc, [...idsAmong(elements, 't')]);
  if (passages.size || verdicts.size) {
    tidy(doc);
  }
}

/** What of elements is only proposed: verdicts and tensions, the verdicts of passages, and targets without a connection. */
export function proposedAmong(doc: DeepReadonly<SdgDocument>, elements: readonly string[]): string[] {
  const [passages, verdicts] = [idsAmong(elements, 'p'), idsAmong(elements, 'v')];
  const [tensions, targets] = [idsAmong(elements, 'x'), idsAmong(elements, 't')];
  return [
    ...doc.verdicts.flatMap(one =>
      one.proposed && (verdicts.has(one.id) || passages.has(one.passage) || targets.has(one.target))
        ? [`v:${one.id}`]
        : [],
    ),
    ...doc.tensions.flatMap(one => (one.proposed && tensions.has(one.id) ? [`x:${one.id}`] : [])),
    ...doc.noConnection.flatMap(one => (one.proposed && targets.has(one.target) ? [`t:${one.target}`] : [])),
  ];
}
/** Makes what was proposed count, by the name of who accepts it. */
export function accept(doc: SdgDocument, elements: readonly string[], by: string): void {
  const [verdicts, tensions, targets] = [idsAmong(elements, 'v'), idsAmong(elements, 'x'), idsAmong(elements, 't')];
  for (const one of [
    ...doc.verdicts.filter(({ id }) => verdicts.has(id)),
    ...doc.tensions.filter(({ id }) => tensions.has(id)),
  ]) {
    if (one.proposed) {
      delete one.proposed;
      one.accepted = by;
    }
  }
  for (const one of doc.noConnection) {
    if (one.proposed && targets.has(one.target)) {
      delete one.proposed;
    }
  }
}
