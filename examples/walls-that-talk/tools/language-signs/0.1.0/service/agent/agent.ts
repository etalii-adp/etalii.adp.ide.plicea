/* What Sign by Sign offers the agent: the writing system in words, and the functions that read with it and change it as
   a person does on the page. It cannot look at a picture: which sign a box holds is for a person to say, or for the
   page, which holds what it sees against the signs. */
import { nth } from '../../../../../../core/platform/present';
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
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
import type { Box, Mark, Rule, Sign, Text, ToolDocument, Word } from '../../document';
import {
  addMark,
  addPiece,
  addRule,
  addSign,
  addText,
  addWord,
  moveMark,
  nameMark,
  putInOrder,
  remove,
  setRule,
  setSign,
  setText,
  setWord,
  whole,
} from '../../model/edits';
import { findingsOf } from '../../model/findings';
import { guessesOf } from '../../model/guess';
import { CLASSES, isRuleKind, isSignKind, RULE_KINDS, SIGN_KINDS } from '../../model/kinds';
import { readText } from '../../model/read';

type Args = Readonly<Record<string, unknown>>;
const said = (description: string) => ({ type: 'string', description }) as const;
const flagged = (description: string) => ({ type: 'boolean', description }) as const;
const SIGN = said('The sign, by its code, its name or its id.');
const WORD = said('The word, by what it means or its id.');
const RULE = said('The rule, by its name or its id.');
const TEXT = said('The text, by its name or its id.');
const CODE = said('How the books call the sign, as G17 of the list of Gardiner.');
const NAME = said('What it is called.');
const KIND = { type: 'string', enum: SIGN_KINDS.map(one => one.kind), description: SIGN_KINDS.map(one => `${one.kind}: ${one.about}`).join(' ') } as const; // prettier-ignore
const SAYS = said('What it says, in the letters the books write it with.');
const ALSO = said('The sound it stands for in a foreign name, where that is another one.');
const NOTE = said('What there is to know about it, with where that is written.');
const MEANS = said('What it means, in plain words.');
const CLASS = said(`What kind of word it is, as the word orders name it: ${CLASSES.join(', ')} or another one.`);
const SIGNS = { type: 'array', items: { type: 'string' }, description: 'Its signs, in the order they are read, each by its code, its name or its id.' } as const; // prettier-ignore
const SOURCE = said('The book or the page that says so. Never name one that was not read.');
const IS = { type: 'string', enum: RULE_KINDS.map(one => one.is), description: RULE_KINDS.map(one => `${one.is}: ${one.about}`).join(' ') } as const; // prettier-ignore
const CLASSES_OF = { type: 'array', items: { type: 'string' }, description: 'Of an order: the kinds of words, in the order they are written.' } as const; // prettier-ignore
const READS = { type: 'array', items: { type: 'integer', minimum: 1 }, description: 'Of an order: which of its words is read first, second and so on, from 1.' } as const; // prettier-ignore
const TOGETHER = said('Of an order: what its words mean together, with {1} for the first as it is written.');
const FROM = said('Of a swap: the sound the writing has no sign for.');
const TO = said('Of a swap: the sound that stands in for it.');
const ABOUT = said('What it does, in a sentence.');
const RUNS = { type: 'string', enum: ['left', 'right'], description: 'Where its lines run to.' } as const;
const PLACE = { type: 'integer', minimum: 1, description: 'Which sign of the text, counted as they are read, from 1.' } as const; // prettier-ignore

const signOf = (doc: ToolDocument, named: string): Sign =>
  doc.signs.find(one => one.code === named) ??
  nth(
    doc.signs,
    namedIn(
      doc.signs,
      named,
      'sign',
      one => one.id,
      one => one.name,
    ),
  );
const wordOf = (doc: ToolDocument, named: string): Word =>
  nth(
    doc.words,
    namedIn(
      doc.words,
      named,
      'word',
      one => one.id,
      one => one.means,
    ),
  );
const ruleOf = (doc: ToolDocument, named: string): Rule =>
  nth(
    doc.rules,
    namedIn(
      doc.rules,
      named,
      'rule',
      one => one.id,
      one => one.name,
    ),
  );
const textOf = (doc: ToolDocument, named: string): Text =>
  nth(
    doc.texts,
    namedIn(
      doc.texts,
      named,
      'text',
      one => one.id,
      one => one.name,
    ),
  );
const markOf = (text: Text, args: Args): Mark => {
  const at = numberArg(args, 'place', true) ?? 0;
  const mark = text.marks?.[at - 1];
  if (!mark) {
    throw new Error(`“${text.name}” has ${text.marks?.length ?? 0} signs in its picture, so there is no ${at}.`);
  }
  return mark;
};
/* the texts a call gives, each only where it is given; an empty one takes a part away */
const given = <K extends string>(args: Args, ...names: readonly K[]): Partial<Record<K, string>> =>
  Object.fromEntries(names.flatMap(name => (typeof args[name] === 'string' ? [[name, args[name]]] : []))) as Partial<Record<K, string>>; // prettier-ignore
const kindIn = (args: Args): Sign['kind'] => {
  const kind = textArg(args, 'kind');
  if (!isSignKind(kind)) {
    throw new Error(`“${kind}” is no kind of sign.`);
  }
  return kind;
};
const ruleParts = (args: Args): Partial<Rule> => {
  const reads = Array.isArray(args.reads) ? args.reads.filter(one => typeof one === 'number') : [];
  const classes = textsArg(args, 'classes');
  return {
    ...given(args, 'about', 'source', 'means', 'from', 'to'),
    ...(classes.length ? { classes } : {}),
    ...(reads.length ? { reads } : {}),
    ...(typeof args.off === 'boolean' ? { off: args.off } : {}),
  };
};
const readingSaid = (doc: ToolDocument, text: Text): string => {
  const reading = readText(doc, text);
  return [
    `“${text.name}” says: ${reading.says || 'nothing yet'}`,
    `It means: ${reading.means || 'nothing yet'}`,
    ...reading.signs.map(
      (one, at) =>
        `${at + 1}. ${one.sign ? `${one.sign.code} ${one.sign.name}` : 'not named yet'}: ${one.used === 'said' ? one.says || 'says nothing yet' : one.used}${text.marks?.[at] && !text.marks[at].sure ? ' (a guess, no person said so)' : ''}`,
    ),
    ...reading.words.map(
      one => `Word of signs ${one.from + 1} to ${one.to}: ${one.says} = ${one.means || 'not known'}${one.class ? ` (${one.class})` : ''}`,
    ),
    ...reading.rules.map(one => `Rule used: ${one.rule.name}`),
    ...(text.known ? [`According to a source it says: ${text.known}`] : []),
  ].join('\n'); // prettier-ignore
};
/** The writing system in words, for the agent. */
export function describe(held: ToolDocument): string {
  const doc = whole(held);
  const codes = new Map(doc.signs.map(one => [one.id, one.code]));
  return [
    `The writing system “${doc.script}”. Its lines run to the ${doc.runs}.${doc.about ? ` ${doc.about}` : ''}`,
    `Signs (${doc.signs.length}):`,
    ...doc.signs.map(
      one =>
        `- ${one.code} ${one.name} (id ${one.id}), ${one.kind}${one.says ? `, says ${one.says}` : ''}${one.also ? `, in a foreign name ${one.also}` : ''}${one.shape ? '' : ', without an outline'}`,
    ),
    `Words (${doc.words.length}):`,
    ...doc.words.map(
      one =>
        `- “${one.means}” (id ${one.id}), ${one.class}: ${one.says}, written ${one.signs.map(id => codes.get(id) ?? '?').join(' ')}`,
    ),
    `Rules (${doc.rules.length}):`,
    ...doc.rules.map(
      one =>
        `- “${one.name}” (id ${one.id}), ${one.is}${one.off ? ', turned off' : ''}${one.classes ? `: ${one.classes.join(' + ')}, read ${(one.reads ?? []).join(' ')}, means “${one.means ?? ''}”` : ''}${one.from ? `: ${one.from} is written as ${one.to ?? '?'}` : ''}`,
    ),
    `Texts (${doc.texts.length}):`,
    ...doc.texts.map(one => {
      const reading = readText(doc, one);
      return `- “${one.name}” (id ${one.id}), ${one.pieces ? 'a sentence that was written here' : `a picture (${one.picture ?? 'none yet'}) with ${one.marks?.length ?? 0} signs marked`}: ${reading.says || 'nothing read yet'} = ${reading.means || 'not known'}`;
    }),
    ...findingsOf(doc).map(one => `Wrong: ${one}`),
  ].join('\n'); // prettier-ignore
}

const offered: ReadonlyArray<AgentFunction<ToolDocument>> = [
  agentFunction(
    'read_text',
    'Reads a text sign by sign with the rules, and says what it says and means. It changes nothing.',
    { text: TEXT },
    ['text'],
    (before, args) => {
      const doc = whole(before);
      return { said: readingSaid(doc, textOf(doc, textArg(args, 'text'))) };
    },
  ),
  agentFunction(
    'compare_sign',
    'Says which signs a sign in a picture looks like, the likeliest first. It changes nothing.',
    { text: TEXT, place: PLACE },
    ['text', 'place'],
    (before, args) => {
      const doc = whole(before);
      const text = textOf(doc, textArg(args, 'text'));
      const guesses = guessesOf(doc, text, markOf(text, args));
      return {
        said: guesses.length
          ? guesses
              .map(one => {
                const sign = signOf(doc, one.sign);
                return `- ${sign.code} ${sign.name}: ${Math.round(one.like * 100)}% alike${one.found ? ', as one that a person named' : ''}`;
              })
              .join('\n')
          : 'It is not alike to any sign of the set.',
      };
    },
  ),
  agentFunction(
    'set_writing_system',
    'Changes what the writing system is called, what is said of it and where its lines run to.',
    { name: NAME, about: ABOUT, source: SOURCE, runs: RUNS },
    [],
    (before, args) => {
      const document = copyOf(whole(before));
      document.script = textArg(args, 'name', true) || document.script;
      Object.assign(document, given(args, 'about', 'source'));
      const runs = textArg(args, 'runs', true);
      document.runs = runs === 'left' || runs === 'right' ? runs : document.runs;
      return { document, said: `Changed the writing system “${document.script}”.`, label: 'Change Writing System' };
    },
  ),
  agentFunction(
    'add_signs',
    'Adds signs to the set.',
    {
      signs: {
        type: 'array',
        description: 'The signs.',
        items: {
          type: 'object',
          properties: { code: CODE, name: NAME, kind: KIND, says: SAYS, also: ALSO, note: NOTE },
          required: ['code', 'name', 'kind'],
        },
      },
    },
    ['signs'],
    (before, args) => {
      const document = copyOf(whole(before));
      const { taken, refused } = importEach(args, 'signs', (entry: Args) => {
        const code = textArg(entry, 'code');
        if (document.signs.some(one => one.code === code)) {
          throw new Error(`the set has a sign ${code} already`);
        }
        addSign(document, { code, name: textArg(entry, 'name'), kind: kindIn(entry), ...given(entry, 'says', 'also', 'note') }); // prettier-ignore
      });
      return { document, said: `Added ${taken} signs.${refusedSaid(refused)}`, label: 'Add Signs' };
    },
  ),
  agentFunction(
    'set_sign',
    'Changes a sign. What is left out stays as it is.',
    { sign: SIGN, code: CODE, name: NAME, kind: KIND, says: SAYS, also: ALSO, note: NOTE },
    ['sign'],
    (before, args) => {
      const document = copyOf(whole(before));
      const sign = signOf(document, textArg(args, 'sign'));
      setSign(document, sign.id, {
        ...given(args, 'code', 'name', 'says', 'also', 'note'),
        ...(args.kind === undefined ? {} : { kind: kindIn(args) }),
      });
      return { document, said: `Changed ${sign.code} ${sign.name}.`, label: 'Change Sign' };
    },
  ),
  agentFunction(
    'add_words',
    'Adds words to the list, each with the signs it is written with.',
    {
      words: {
        type: 'array',
        description: 'The words.',
        items: {
          type: 'object',
          properties: { signs: SIGNS, says: SAYS, means: MEANS, class: CLASS, source: SOURCE },
          required: ['signs', 'says', 'means', 'class'],
        },
      },
    },
    ['words'],
    (before, args) => {
      const document = copyOf(whole(before));
      const { taken, refused } = importEach(args, 'words', (entry: Args) => {
        const signs = textsArg(entry, 'signs').map(one => signOf(document, one).id);
        if (!signs.length) {
          throw new Error('a word has one sign at least');
        }
        addWord(document, { signs, says: textArg(entry, 'says'), means: textArg(entry, 'means'), class: textArg(entry, 'class'), ...given(entry, 'source') }); // prettier-ignore
      });
      return { document, said: `Added ${taken} words.${refusedSaid(refused)}`, label: 'Add Words' };
    },
  ),
  agentFunction(
    'set_word',
    'Changes a word. What is left out stays as it is.',
    { word: WORD, signs: SIGNS, says: SAYS, means: MEANS, class: CLASS, source: SOURCE },
    ['word'],
    (before, args) => {
      const document = copyOf(whole(before));
      const word = wordOf(document, textArg(args, 'word'));
      const signs = textsArg(args, 'signs').map(one => signOf(document, one).id);
      setWord(document, word.id, {
        ...given(args, 'says', 'means', 'class', 'source'),
        ...(signs.length ? { signs } : {}),
      });
      return { document, said: `Changed the word “${word.means}”.`, label: 'Change Word' };
    },
  ),
  agentFunction(
    'add_rule',
    'Adds a rule the texts are read and written by.',
    { name: NAME, is: IS, about: ABOUT, source: SOURCE, classes: CLASSES_OF, reads: READS, means: TOGETHER, from: FROM, to: TO }, // prettier-ignore
    ['name', 'is'],
    (before, args) => {
      const document = copyOf(whole(before));
      const is = textArg(args, 'is');
      if (!isRuleKind(is)) {
        throw new Error(`“${is}” is no kind of rule.`);
      }
      const { name, id } = addRule(document, { ...ruleParts(args), name: textArg(args, 'name'), is });
      return { document, said: `Added the rule “${name}” (id ${id}).`, label: 'Add Rule' };
    },
  ),
  agentFunction(
    'set_rule',
    'Changes a rule, or turns it on or off. What is left out stays as it is.',
    { rule: RULE, name: NAME, off: flagged('Whether it is turned off.'), about: ABOUT, source: SOURCE, classes: CLASSES_OF, reads: READS, means: TOGETHER, from: FROM, to: TO }, // prettier-ignore
    ['rule'],
    (before, args) => {
      const document = copyOf(whole(before));
      const rule = ruleOf(document, textArg(args, 'rule'));
      const { off, ...rest } = ruleParts(args);
      const name = textArg(args, 'name', true);
      setRule(document, rule.id, { ...rest, ...(name ? { name } : {}), ...(off === undefined ? {} : { off: off || undefined }) }); // prettier-ignore
      return { document, said: `Changed the rule “${rule.name}”.`, label: 'Change Rule' };
    },
  ),
  agentFunction(
    'add_picture',
    'Adds a picture that is a file beside this one, to be read.',
    {
      name: NAME,
      picture: said('The picture, by its path from the folder of this file, as pictures/wall.jpg.'),
      runs: RUNS,
      down: flagged('Whether its signs stand in columns, read from the top down.'),
      known: said('What it says according to somebody who can know.'),
      credit: said('Who made the picture, and what is allowed with it.'),
    },
    ['name', 'picture'],
    (before, args) => {
      const document = copyOf(whole(before));
      const runs = textArg(args, 'runs', true);
      const { name, id } = addText(document, {
        name: textArg(args, 'name'),
        picture: textArg(args, 'picture'),
        runs: runs === 'left' || runs === 'right' ? runs : document.runs,
        ...(args.down === true ? { down: true } : {}),
        ...given(args, 'known', 'credit'),
        marks: [],
      });
      return { document, said: `Added the picture “${name}” (id ${id}).`, label: 'Add Picture' };
    },
  ),
  agentFunction(
    'add_box',
    'Puts a box around a sign in a picture, where a person said it is.',
    {
      text: TEXT,
      x: { type: 'number', description: 'How far from the left of the picture, in its pixels.' },
      y: { type: 'number', description: 'How far from the top, in pixels.' },
      wide: { type: 'number', minimum: 1, description: 'How wide the box is.' },
      high: { type: 'number', minimum: 1, description: 'How high the box is.' },
      sign: SIGN,
    },
    ['text', 'x', 'y', 'wide', 'high'],
    (before, args) => {
      const document = copyOf(whole(before));
      const text = textOf(document, textArg(args, 'text'));
      if (text.pieces) {
        throw new Error(`“${text.name}” is a sentence that was written here, not a picture.`);
      }
      const named = textArg(args, 'sign', true);
      const at = ['x', 'y', 'wide', 'high'].map(name => numberArg(args, name) ?? 0) as Box;
      addMark(document, text.id, { at, ...(named ? { sign: signOf(document, named).id } : {}) });
      return { document, said: `Put a box in “${text.name}”.`, label: 'Add Box' };
    },
  ),
  agentFunction(
    'name_sign',
    'Says which sign a sign in a picture is. Only for what a person said or a source says of this very text.',
    { text: TEXT, place: PLACE, sign: SIGN },
    ['text', 'place', 'sign'],
    (before, args) => {
      const document = copyOf(whole(before));
      const text = textOf(document, textArg(args, 'text'));
      const mark = markOf(text, args);
      const sign = signOf(document, textArg(args, 'sign'));
      nameMark(document, mark.id, sign.id);
      return { document, said: `That is ${sign.code} ${sign.name}.`, label: 'Name Sign' };
    },
  ),
  agentFunction(
    'move_sign',
    'Moves a sign of a picture to another place in the order they are read.',
    { text: TEXT, place: PLACE, to: { type: 'integer', minimum: 1, description: 'The place it gets, from 1.' } },
    ['text', 'place', 'to'],
    (before, args) => {
      const document = copyOf(whole(before));
      const text = textOf(document, textArg(args, 'text'));
      const mark = markOf(text, args);
      moveMark(document, mark.id, (numberArg(args, 'to', true) ?? 1) - (numberArg(args, 'place', true) ?? 1));
      return { document, said: 'Moved the sign.', label: 'Move Sign' };
    },
  ),
  agentFunction(
    'write_sentence',
    'Writes a new sentence with words of the list and with names, which are spelled by their sounds.',
    {
      name: NAME,
      parts: {
        type: 'array',
        description: 'Its parts, in the order they are written.',
        items: {
          type: 'object',
          properties: { word: WORD, spelled: said('A name to spell by its sounds, as Mila.'), sign: SIGN },
        },
      },
      runs: RUNS,
    },
    ['name', 'parts'],
    (before, args) => {
      const document = copyOf(whole(before));
      const runs = textArg(args, 'runs', true);
      const text = addText(document, { name: textArg(args, 'name'), runs: runs === 'left' || runs === 'right' ? runs : document.runs, pieces: [] }); // prettier-ignore
      const { refused } = importEach(args, 'parts', (entry: Args) => {
        const [word, name, sign] = [textArg(entry, 'word', true), textArg(entry, 'spelled', true), textArg(entry, 'sign', true)]; // prettier-ignore
        if (!word && !name && !sign) {
          throw new Error('a part is a word, a name that is spelled, or a sign');
        }
        addPiece(document, text.id, word ? { word: wordOf(document, word).id } : name ? { name } : { sign: signOf(document, sign).id }); // prettier-ignore
      });
      return { document, said: `${readingSaid(document, text)}${refusedSaid(refused)}`, label: 'Write Sentence' };
    },
  ),
  agentFunction(
    'put_in_order',
    'Puts the words of a new sentence in the order the rule for such words asks.',
    { text: TEXT },
    ['text'],
    (before, args) => {
      const document = copyOf(whole(before));
      const text = textOf(document, textArg(args, 'text'));
      const rule = putInOrder(document, text.id);
      if (!rule) {
        throw new Error(`No rule asks another order for the words of “${text.name}”.`);
      }
      return { document, said: `Put the words in the order of “${rule}”.`, label: 'Put in Order' };
    },
  ),
  agentFunction(
    'set_text',
    'Changes the name of a text, where its lines run to, or what is known of it.',
    { text: TEXT, name: NAME, runs: RUNS, down: flagged('Whether its signs stand in columns.'), known: said('What it says according to somebody who can know.'), credit: said('Who made the picture, and what is allowed with it.') }, // prettier-ignore
    ['text'],
    (before, args) => {
      const document = copyOf(whole(before));
      const text = textOf(document, textArg(args, 'text'));
      const [runs, name] = [textArg(args, 'runs', true), textArg(args, 'name', true)];
      setText(document, text.id, {
        ...given(args, 'known', 'credit'),
        ...(name ? { name } : {}),
        ...(runs === 'left' || runs === 'right' ? { runs } : {}),
        ...(typeof args.down === 'boolean' ? { down: args.down || undefined } : {}),
      });
      return { document, said: `Changed “${text.name}”.`, label: 'Change Text' };
    },
  ),
  agentFunction(
    'remove',
    'Takes a sign, a word, a rule or a text away.',
    { sign: SIGN, word: WORD, rule: RULE, text: TEXT },
    [],
    (before, args) => {
      const document = copyOf(whole(before));
      const ids = [
        ...(args.sign === undefined ? [] : [signOf(document, textArg(args, 'sign')).id]),
        ...(args.word === undefined ? [] : [wordOf(document, textArg(args, 'word')).id]),
        ...(args.rule === undefined ? [] : [ruleOf(document, textArg(args, 'rule')).id]),
        ...(args.text === undefined ? [] : [textOf(document, textArg(args, 'text')).id]),
      ];
      if (!ids.length) {
        throw new Error('Say which sign, word, rule or text is taken away.');
      }
      remove(document, ids);
      return { document, said: `Took ${ids.length} away.`, label: 'Remove' };
    },
  ),
];

export const agent: AgentForm<ToolDocument> = {
  name: 'signs',
  about: 'a writing system with its signs, rules and texts',
  read: source => form.text.read(source) as ToolDocument,
  write: (doc, was) => form.text.write(doc, was),
  describe,
  functions: withMeta(offered, {
    read_text: { title: 'Read a text', effect: { does: 'reads' }, examples: [{ text: 'Ptolemy' }] },
    compare_sign: { title: 'Compare a sign', effect: { does: 'reads' }, examples: [{ text: 'Ptolemy', place: 3 }] },
    set_writing_system: { title: 'Change the writing system', effect: { does: 'changes' }, examples: [{ name: 'Linear B', runs: 'right' }] }, // prettier-ignore
    add_signs: { title: 'Add signs', effect: { does: 'adds' }, examples: [{ signs: [{ code: 'G17', name: 'Owl', kind: 'sound', says: 'm' }] }] }, // prettier-ignore
    set_sign: { title: 'Change a sign', effect: { does: 'changes' }, examples: [{ sign: 'E23', also: 'l' }] },
    add_words: { title: 'Add words', effect: { does: 'adds' }, examples: [{ words: [{ signs: ['M17', 'Y5', 'N35'], says: 'imn', means: 'Amun', class: 'god' }] }] }, // prettier-ignore
    set_word: { title: 'Change a word', effect: { does: 'changes' }, examples: [{ word: 'Amun', class: 'god' }] },
    add_rule: { title: 'Add a rule', effect: { does: 'adds' }, examples: [{ name: 'The quality comes first', is: 'order', classes: ['quality', 'name'], reads: [1, 2], means: '{2} is {1}' }] }, // prettier-ignore
    set_rule: { title: 'Change a rule', effect: { does: 'changes' }, examples: [{ rule: 'Echo', off: true }] },
    add_picture: { title: 'Add a picture', effect: { does: 'adds' }, examples: [{ name: 'The wall', picture: 'pictures/wall.jpg', runs: 'left' }] }, // prettier-ignore
    add_box: { title: 'Add a box', effect: { does: 'adds' }, examples: [{ text: 'The wall', x: 10, y: 20, wide: 60, high: 80 }] }, // prettier-ignore
    name_sign: { title: 'Name a sign', effect: { does: 'changes' }, examples: [{ text: 'The wall', place: 2, sign: 'Y5' }] }, // prettier-ignore
    move_sign: { title: 'Move a sign', effect: { does: 'changes' }, examples: [{ text: 'The wall', place: 2, to: 3 }] },
    write_sentence: { title: 'Write a sentence', effect: { does: 'adds' }, examples: [{ name: 'Mila is good', parts: [{ word: 'good' }, { spelled: 'Mila' }] }] }, // prettier-ignore
    put_in_order: { title: 'Put words in order', effect: { does: 'changes' }, examples: [{ text: 'Mila is good' }] },
    set_text: { title: 'Change a text', effect: { does: 'changes' }, examples: [{ text: 'The wall', runs: 'left' }] },
    remove: { title: 'Take something away', effect: { does: 'removes' }, examples: [{ word: 'Amun' }] },
  }),
};
