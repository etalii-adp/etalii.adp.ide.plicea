/* What the example agent (agent.ts) says to the questions Plicea is there for, which a new conversation offers to start
   with (src/tools/ide/ide-agent, STARTERS): how the parts of a project connect, what is not known yet, what a change
   reaches, and which diagram makes something clearer. It answers from the items the documents of the project share
   and hold, as Edit › Link lists them, and from the kinds of diagram there are. */
import { plural } from '../../../storage/text';
import type { Answer } from '../agent/conversations';

/** An item of a document that can be linked, as the program lists it (Content.readLinkables). */
export interface HeldItem {
  readonly id: string;
  readonly name: string;
  readonly what: string;
}
/** A document of the project with the items it holds. */
export interface Holder {
  readonly itemId: string;
  readonly name: string;
  readonly items: readonly HeldItem[];
}
/** What a question is answered from. */
export interface Known {
  readonly project: string;
  /* the item the question is asked of, with the ids of it and of all that is under it; none for the whole project */
  readonly about?: { readonly name: string; readonly ids: ReadonlySet<string> } | undefined;
  readonly holders: () => Promise<readonly Holder[]>;
  /* the labels of the kinds there are */
  readonly kinds: ReadonlySet<string>;
  readonly named: (names: string[]) => string;
}

/* how many things an answer names */
const NAMED = 6;
/* a question of fewer words is a step in a diagram, as "Valid?", and nothing a person still has to find out */
const WORDS = 4;
/* what each kind of diagram makes clear */
const CLEARER: ReadonlyArray<readonly [label: string, shows: string]> = [
  ['Mind map', 'what belongs to a subject, while you are still finding out'],
  ['Causal loop diagram', 'what strengthens or weakens what, and where that goes round'],
  ['Dependency graph', 'what needs what, and in which order'],
  ['Cascading dependency graph', 'how far a failure or a change travels'],
  ['Knowledge table', 'facts, sources and how sure you are of them, side by side'],
  ['Tension graph', 'what people want of the same things, and who is left out'],
  ['Timeline', 'what happened when, and what comes next'],
  ['Wardley map', 'what is common by now and what still sets you apart'],
];

/* an item that several documents hold, with those documents */
interface Shared {
  readonly name: string;
  readonly in: Holder[];
}
function sharedOf(holders: readonly Holder[]): Shared[] {
  const byId = new Map<string, Shared>();
  for (const holder of holders) {
    for (const item of holder.items) {
      if (!item.id) {
        continue;
      }
      const shared = byId.get(item.id) ?? { name: line(item.name), in: [] };
      if (!shared.in.includes(holder)) {
        shared.in.push(holder);
      }
      byId.set(item.id, shared);
    }
  }
  return [...byId.values()].filter(one => one.in.length > 1).sort((a, b) => b.in.length - a.in.length);
}
/* a name on one line: a drawing breaks the longer ones */
const line = (name: string): string => name.replace(/\s+/g, ' ').trim();
const ids = (holders: Iterable<Holder>): string[] => [...new Set([...holders].map(one => one.itemId))].slice(0, NAMED);
const more = (count: number): string => (count > NAMED ? `\n- and ${count - NAMED} more` : '');

async function connected(known: Known): Promise<Answer> {
  const steps = ['Read which items the documents share'];
  const shared = sharedOf(await known.holders());
  if (!shared.length) {
    return {
      text: `No two documents of ${known.project} share an item yet. Edit › Link makes one item of the same thing in two documents, and from then on I can follow it from one to the other.`,
      itemIds: [],
      steps,
    };
  }
  const shown = shared.slice(0, NAMED);
  const lines = shown.map(one => `- ${one.name}: ${known.named(one.in.map(holder => holder.name))}`);
  return {
    text: `${plural(shared.length, 'item is', 'items are')} shared by more than one document of ${known.project}, which is where its parts meet. Those in the most documents:\n${lines.join('\n')}${more(shared.length)}`,
    itemIds: ids(shown.flatMap(one => one.in)),
    steps,
  };
}

async function unknown(known: Known): Promise<Answer> {
  const steps = ['Looked for questions in the documents'];
  const open = (await known.holders()).flatMap(holder =>
    holder.items
      .filter(
        item =>
          item.name.trim().endsWith('?') &&
          item.name.trim().split(/\s+/).length >= WORDS &&
          /* what an agent asks its user is no question of the project */
          item.what !== 'Ask the user',
      )
      .map(item => ({ holder, name: line(item.name) })),
  );
  if (!open.length) {
    return {
      text: `No document of ${known.project} holds an open question. That may mean that nobody wrote them down: a mind map with what you assume, what you doubt and what you still have to find out is a good place to begin.`,
      itemIds: [],
      steps,
    };
  }
  const shown = open.slice(0, NAMED);
  return {
    text: `These questions are written down in ${known.project}, and I cannot tell that they were answered:\n${shown.map(one => `- ${one.name} (${one.holder.name})`).join('\n')}${more(open.length)}\n\nWhat is assumed without being written down is not in this list.`,
    itemIds: ids(shown.map(one => one.holder)),
    steps,
  };
}

async function affected(known: Known): Promise<Answer> {
  const about = known.about;
  if (!about) {
    return {
      text: 'Select an item in the Explorer and ask again: I then tell you which other documents share something with it.',
      itemIds: [],
      steps: [],
    };
  }
  const steps = [`Followed what ${about.name} shares with other documents`];
  const inside = (holder: Holder): boolean => about.ids.has(holder.itemId);
  const reached = new Map<Holder, string[]>();
  for (const shared of sharedOf(await known.holders()).filter(one => one.in.some(inside))) {
    for (const holder of shared.in.filter(one => !inside(one))) {
      reached.set(holder, [...(reached.get(holder) ?? []), shared.name]);
    }
  }
  if (!reached.size) {
    return {
      text: `${about.name} shares no item with another document, so no link says that a change to it reaches further. What it affects without a link I cannot see.`,
      itemIds: [],
      steps,
    };
  }
  const shown = [...reached].slice(0, NAMED);
  return {
    text: `A change to ${about.name} can reach ${plural(reached.size, 'other document')}, through what they share:\n${shown.map(([holder, names]) => `- ${holder.name}: ${known.named(names)}`).join('\n')}${more(reached.size)}`,
    itemIds: ids(shown.map(([holder]) => holder)),
    steps,
  };
}

function clearer(known: Known): Answer {
  const there = CLEARER.filter(([label]) => known.kinds.has(label));
  return {
    text: `That depends on what you want to see${known.about ? ` of ${known.about.name}` : ''}:\n${there.map(([label, shows]) => `- ${label}: ${shows}`).join('\n')}\n\nThe same item can be in several of them, linked, so each shows another side of it.`,
    itemIds: [],
    steps: ['Read which diagrams there are'],
  };
}

/** The answer to a question about understanding the project, in lower case; undefined for any other question. */
export function understood(question: string, known: Known): Promise<Answer> | undefined {
  if (/\baffects?\b|\bimpact\b/.test(question)) {
    return affected(known);
  }
  if (/\bconnect(s|ed)?\b|\bhang together\b/.test(question)) {
    return connected(known);
  }
  if (/\bassum(e|ed|ptions?)\b|\bnot know\b|\bopen questions?\b/.test(question)) {
    return unknown(known);
  }
  if (/\b(which|what) diagram\b/.test(question)) {
    return Promise.resolve(clearer(known));
  }
  return undefined;
}
