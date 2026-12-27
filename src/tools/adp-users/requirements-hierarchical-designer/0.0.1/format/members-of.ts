/* What an operation on the requirements is given, and the items and requirements it may name. */
import { type Body, type Word, lowerAscii } from './body';
import { COLOURS, INITIAL, type Registration, blockOf } from './registration';
import { present } from '../../../../../core/platform/present';

export interface Texts {
  body: string;
  /* the text of the registration, or undefined where there is none */
  registration: string | undefined;
  /* the name of the Markdown file, which a new registration names */
  bodyName: string;
  /* true where the registration is not at hand, as for an agent: a category or a state is then taken as it is named,
     and no list is written */
  open?: boolean;
}

export interface Applied {
  /* the texts that changed; absent where they did not */
  body?: string | undefined;
  registration?: string | undefined;
  /* why nothing was changed, or absent */
  refusal?: string;
  /* what the change is called in Undo */
  label: string;
  /* false where the change is no step of the history: what is collapsed */
  history: boolean;
  /* the id of the entry an add made */
  added?: string;
}

export type Params = Readonly<Record<string, string>>;

export const DRIFTED = 'The file changed since this was shown. It was read again; make the change once more.';
export const refused = (refusal: string): Applied => ({ refusal, label: '', history: true });

/* the three lists of a document: their block, the word their members are written with, and what they are called */
export interface List {
  block: 'tags' | 'categories' | 'states';
  kind: Word['kind'];
  id: string;
  word: (name: string) => string;
  one: string;
}
export const TAGS: List = { block: 'tags', kind: 'tag', id: 'tag', word: name => `#${name}`, one: 'tag' };
export const CATEGORIES: List = {
  block: 'categories',
  kind: 'category',
  id: 'category',
  word: name => `category:${name}`,
  one: 'category',
};
export const STATES: List = {
  block: 'states',
  kind: 'state',
  id: 'state',
  word: name => `state:${name}`,
  one: 'state',
};
export const LISTS = { tags: TAGS, categories: CATEGORIES, states: STATES } as const;

export interface Member {
  id: string;
  name: string;
  colour: string;
  /* carried by an entry and not held by the list */
  implicit: boolean;
}

/* The members of a list: those its block holds (or the ones it starts with), then those an entry carries that it
   does not hold, in the order they first appear in the file, with the colour default. */
export function membersOf(body: Body, registration: Registration, block: List['block']): Member[] {
  const list = LISTS[block];
  const stored = blockOf(registration, block)
    ?.entries.filter(entry => !entry.raw)
    .map(entry => [entry.key, entry.value] as const);
  const members: Member[] = [];
  const seen = new Set<string>();
  const add = (name: string, colour: string, implicit: boolean): void => {
    const key = lowerAscii(name);
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    members.push({
      id: `${list.id}/${key}`,
      name,
      colour: (COLOURS as readonly string[]).includes(colour) ? colour : 'default',
      implicit,
    });
  };
  for (const [name, colour] of stored ?? present(INITIAL[block], 'INITIAL[block]')) {
    add(name, colour, false);
  }
  for (const entry of body.entries) {
    for (const word of entry.words) {
      if (word.kind === list.kind && word.name) {
        add(word.name, 'default', true);
      }
    }
  }
  return members;
}

/* a name as a tag, a category or a state is written: no whitespace, and no # in a tag */
export const named = (text: string | undefined, list: List): string =>
  (text ?? '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(list.kind === 'tag' ? /#/g : /^$/, '');
