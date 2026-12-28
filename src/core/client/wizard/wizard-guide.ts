/* What a description becomes in the New Project wizard (etalii.adp spec 127, contracts/proposals.md): a person types
   what they want to do, and the tools that fit are proposed, each with the typed words that made it fit. A proposal is
   made of what the tools say of themselves, their names, their sentences and their keywords, and of nothing else: here,
   on the person's own device, with no network and no model, so the same words always give the same answer. Nothing
   here names a tool, draws or keeps anything: the description is an argument, and is gone when the function returns. */
import { nth } from '../../platform/present';

/* what is read of a tool, and of a choice of the detailed way */
export interface GuideTool {
  readonly id: string;
  readonly label: string;
  readonly about: string;
  readonly keywords: readonly string[];
  /* false where it does not run here */
  readonly here: boolean;
}
export interface GuideChoice {
  readonly id: string;
  readonly label: string;
  readonly about: string;
}
/* a tool or a choice that fits, the typed words that made it fit, and how well it fits */
export interface Proposal {
  readonly tool?: string;
  readonly choice?: string;
  readonly reasons: readonly string[];
  readonly fit: number;
}

/* how many proposals are shown at most */
const MOST = 6;
/* what a match counts for: a keyword or a word of its name, a keyword of several words that is typed whole, a word of
   its sentence, and the name of a choice */
const KEYWORD = 3;
const WHOLE = 5;
const SENTENCE = 1;
const CHOICE = 4;

/* the words that say nothing of what a person wants to do */
const NOTHING = new Set(
  (
    'a an the and or of for to in on at by with from into over under about as is are was were be been it its this that ' +
    'these those i me my we us our you your they them their he she his her what which who how why when where there ' +
    'want wants need needs like would should could can will must make makes made do does did get gets got have has had ' +
    'use uses used some any all each every more most much many new old own one two project projects thing things tool ' +
    'tools something anything not no so than then also just only up down out off each other keep'
  ).split(' '),
);

/* A word as it is compared: in lower case, without an ending that only says how many or that it is being done, so
   that "scores", "score" and "scoring" are one word. The same is done to what is typed and to what a tool says, so it
   only has to be the same both times. */
export function stem(word: string): string {
  let stemmed = word.toLowerCase();
  if (stemmed.length > 5 && stemmed.endsWith('ing')) {
    stemmed = stemmed.slice(0, -3);
    /* mapping is map, planning is plan */
    if (stemmed.length > 2 && stemmed.at(-1) === stemmed.at(-2)) {
      stemmed = stemmed.slice(0, -1);
    }
  } else if (stemmed.length > 3 && stemmed.endsWith('s') && !stemmed.endsWith('ss')) {
    stemmed = stemmed.slice(0, -1);
  }
  if (stemmed.length > 3 && stemmed.endsWith('e')) {
    stemmed = stemmed.slice(0, -1);
  }
  return stemmed;
}

/* the words of a text, as they were written in lower case: letters and digits, and the # and + a name can end in */
const wordsOf = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}#+]*/gu) ?? [];
/* those that say something, each as it is compared */
const stemsOf = (text: string): string[] =>
  wordsOf(text)
    .filter(word => !NOTHING.has(word))
    .map(stem);

/* where a run of words is typed, each next to the one before it: the place of its first word, or -1 */
function runAt(typed: readonly string[], run: readonly string[]): number {
  for (let at = 0; at + run.length <= typed.length; at++) {
    if (run.every((word, i) => typed[at + i] === word)) {
      return at;
    }
  }
  return -1;
}

/** The tools and the choices that fit a description, the best first and six at most. A tool is proposed only where a
    typed word is one of its keywords or a word of its name, or two typed words are in its sentence; a word that many
    tools have counts for less than one few have; a tool that does not run here comes after every one that does; equal
    fits keep the order they were given in. A choice is proposed where a word of its name is typed. */
export function proposalsOf(
  description: string,
  tools: readonly GuideTool[],
  choices: readonly GuideChoice[],
): Proposal[] {
  /* the typed words that say something, as typed and as compared, in the order typed */
  const typed = wordsOf(description).filter(word => !NOTHING.has(word));
  const stems = typed.map(stem);
  if (!stems.length) {
    return [];
  }
  /* what each tool says, as it is compared */
  const said = tools.map(tool => ({
    tool,
    keywords: tool.keywords.map(stemsOf).filter(words => words.length),
    name: stemsOf(tool.label),
    sentence: stemsOf(tool.about),
  }));
  /* how many tools have a word, in a keyword, their name or their sentence */
  const having = new Map<string, number>();
  for (const one of said) {
    for (const word of new Set([...one.keywords.flat(), ...one.name, ...one.sentence])) {
      having.set(word, (having.get(word) ?? 0) + 1);
    }
  }
  const rare = (word: string): number => 1 / (having.get(word) ?? 1);

  const found: Array<Proposal & { readonly here: boolean; readonly at: number }> = [];
  for (const [at, one] of said.entries()) {
    /* the places of the typed words that fit, and what they count for; a typed word counts once, for the most */
    const counted = new Map<number, number>();
    const count = (place: number, weight: number): void => {
      counted.set(place, Math.max(counted.get(place) ?? 0, weight * rare(nth(stems, place))));
    };
    let named = false;
    for (const keyword of one.keywords) {
      const place = runAt(stems, keyword);
      if (place >= 0) {
        named = true;
        keyword.forEach((_, i) => {
          count(place + i, keyword.length > 1 ? WHOLE : KEYWORD);
        });
      }
    }
    for (const [place, word] of stems.entries()) {
      if (one.name.includes(word) || one.keywords.some(keyword => keyword.length > 1 && keyword.includes(word))) {
        named ||= one.name.includes(word);
        count(place, one.name.includes(word) ? KEYWORD : SENTENCE);
      }
    }
    const inSentence = [...stems.entries()].filter(([, word]) => one.sentence.includes(word));
    for (const [place] of inSentence) {
      count(place, SENTENCE);
    }
    if (!named && new Set(inSentence.map(([, word]) => word)).size < 2) {
      continue;
    }
    const places = [...counted.keys()].sort((a, b) => a - b);
    found.push({
      tool: one.tool.id,
      reasons: [...new Set(places.map(place => nth(typed, place)))],
      fit: [...counted.values()].reduce((sum, weight) => sum + weight, 0),
      here: one.tool.here,
      at,
    });
  }
  for (const [at, choice] of choices.entries()) {
    /* the words of its name that say something: "on" in a name is none */
    const name = new Set(stemsOf(choice.label));
    const places = [...stems.keys()].filter(place => name.has(nth(stems, place)));
    if (places.length) {
      found.push({
        choice: choice.id,
        reasons: [...new Set(places.map(place => nth(typed, place)))],
        fit: CHOICE * new Set(places.map(place => stems[place])).size,
        here: true,
        at: tools.length + at,
      });
    }
  }
  return found
    .sort((a, b) => Number(b.here) - Number(a.here) || b.fit - a.fit || a.at - b.at)
    .slice(0, MOST)
    .map(({ here: _here, at: _at, ...proposal }) => proposal);
}

/* The questions for a person who does not know what to type (etalii.adp spec 127, research R6). They are made of the
   catalogue, so a tool that is added is asked about by itself: the first asks what the person wants to do, and its
   answers are the fields' own sentences; each field that was answered, three at most, then asks which of its tools'
   sentences comes closest, without the tools' names. Every question can be passed. */
export interface GuideField {
  readonly id: string;
  readonly label: string;
  readonly about: string;
}
export interface GuideFieldTool extends GuideTool {
  readonly field: string;
  readonly usual: boolean;
}
export interface GuideQuestion {
  /* FIRST, or the field it asks about */
  readonly id: string;
  readonly title: string;
  readonly answers: ReadonlyArray<{ readonly id: string; readonly text: string }>;
}
/* the first question, and how many fields are asked about and answers are offered at most */
export const FIRST = 'fields';
const FIELDS_MOST = 3;
const ANSWERS_MOST = 8;

/* the fields that were answered and are asked about: in the order of the catalogue, three at most */
const askedFields = (fields: readonly GuideField[], said: Readonly<Record<string, readonly string[]>>): GuideField[] =>
  fields.filter(field => (said[FIRST] ?? []).includes(field.id)).slice(0, FIELDS_MOST);
/* the tools of a field that run here, those that are usual for it first */
const toolsFor = (field: string, tools: readonly GuideFieldTool[]): GuideFieldTool[] => {
  const mine = tools.filter(tool => tool.field === field && tool.here);
  return [...mine.filter(tool => tool.usual), ...mine.filter(tool => !tool.usual)];
};

/** The questions, for what was answered so far: the first, and one for each field that was answered and has tools
    that run here. Four at most. */
export function questionsOf(
  fields: readonly GuideField[],
  tools: readonly GuideFieldTool[],
  said: Readonly<Record<string, readonly string[]>> = {},
): GuideQuestion[] {
  return [
    {
      id: FIRST,
      title: 'What do you want to do?',
      answers: fields.map(field => ({ id: field.id, text: field.about })),
    },
    ...askedFields(fields, said).flatMap(field => {
      const answers = toolsFor(field.id, tools)
        .slice(0, ANSWERS_MOST)
        .map(tool => ({ id: tool.id, text: tool.about }));
      return answers.length ? [{ id: field.id, title: `${field.label}: what comes closest?`, answers }] : [];
    }),
  ];
}

/** What the answers propose: for each field that was answered, the tools whose sentences were chosen, and where its
    question was passed the tools that are usual for it. The reason of each is its field. Six at most, the answered
    before the usual. */
export function proposalsOfAnswers(
  said: Readonly<Record<string, readonly string[]>>,
  fields: readonly GuideField[],
  tools: readonly GuideFieldTool[],
): Proposal[] {
  const found: Proposal[] = [];
  for (const field of askedFields(fields, said)) {
    const mine = toolsFor(field.id, tools);
    const chosen = mine.filter(tool => (said[field.id] ?? []).includes(tool.id));
    for (const tool of chosen.length ? chosen : mine.filter(one => one.usual)) {
      found.push({ tool: tool.id, reasons: [field.label], fit: chosen.length ? 2 : 1 });
    }
  }
  /* a sort keeps the order of what is equal */
  return found.sort((a, b) => b.fit - a.fit).slice(0, MOST);
}
