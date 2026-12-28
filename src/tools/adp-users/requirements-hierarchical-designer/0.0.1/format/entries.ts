/* Edits of a requirement: its title, its description, its words and its lists. */
import { type Applied, DRIFTED, type List, type Params, type Texts, membersOf, named, refused } from './members-of';
import { type Assessment, type Body, type Entry, type Line, type Word, sameName, textOf } from './body';
import { readBody } from './read-body';
import { headOf, same, settled, spaces, start } from './structure';
import { nonEmpty, nth, present } from '../../../../../core/platform/present';
import {
  type Block,
  COLOURS,
  type Registration,
  blockFor,
  copyOf,
  entryOf,
  readRegistration,
  writeRegistration,
} from './registration';

/* --- the operations on the text and the trailing words of one entry --- */

function entryEdit(
  texts: Texts,
  targetId: string,
  label: (entry: Entry) => string,
  change: (entry: Entry, body: Body) => Line[] | string,
): Applied {
  const before = readBody(texts.body);
  const target = before.entries.find(entry => entry.id === targetId);
  if (!target) {
    return refused(DRIFTED);
  }
  const { body } = start(texts.body);
  const self = present(same(before, body, target), 'same(before, body, target)');
  const changed = change(self, body);
  if (typeof changed === 'string') {
    return refused(changed);
  }
  const text = textOf(changed);
  return text === texts.body ? { label: '', history: true } : { body: text, label: label(self), history: true };
}

const withHead = (body: Body, entry: Entry, head: string): Line[] =>
  body.lines.map((line, at) => (at === entry.line ? { ...line, text: head } : line));

/* Gives an entry another title. */
export function setTitle(texts: Texts, targetId: string, params: Params): Applied {
  const title = (params.title ?? '').replace(/(?<!\s)\s*\n\s*/g, ' ').trim();
  if (!title) {
    return refused('A title cannot be empty.');
  }
  return entryEdit(
    texts,
    targetId,
    entry => `Rename ${entry.number}`,
    (entry, body) => withHead(body, entry, headOf(entry, entry.number, title)),
  );
}

/* Gives an entry another description. */
export function setDescription(texts: Texts, targetId: string, params: Params): Applied {
  const typed = (params.description ?? '').replace(/\r\n?/g, '\n').trimEnd().split('\n');
  const described = typed.length === 1 && typed[0] === '' ? [] : typed;
  if (described.some(line => /^\s*[-*+]\s/.test(line))) {
    return refused('A description holds no list: a line that starts with -, * or + would be read as an entry.');
  }
  return entryEdit(
    texts,
    targetId,
    entry => `Describe ${entry.number}`,
    (entry, body) => {
      const indent = entry.indent + spaces(entry.textColumn - entry.column);
      const lines = described.map(line => ({ text: line.trim() === '' ? '' : indent + line.trimEnd(), eol: body.eol }));
      return settled([...body.lines.slice(0, entry.line + 1), ...lines, ...body.lines.slice(entry.ownEnd)], body.eol);
    },
  );
}

/* the trailing words of an entry with a word of a kind put in: a tag after the last tag, a category after the tags,
   a state last; a category or a state takes the place of the first one written */
function wordsWith(entry: Entry, list: List, name: string): Word[] {
  const word: Word = { kind: list.kind, name, text: list.word(name) };
  const words = [...entry.words];
  const first = words.findIndex(one => one.kind === list.kind);
  if (list.kind !== 'tag' && first >= 0) {
    words[first] = word;
    return words;
  }
  const lastTag = words.map(one => one.kind).lastIndexOf('tag');
  const state = words.findIndex(one => one.kind === 'state');
  const at =
    list.kind === 'tag'
      ? lastTag + 1
      : list.kind === 'category'
        ? lastTag >= 0
          ? lastTag + 1
          : state >= 0
            ? state
            : words.length
        : words.length;
  words.splice(list.kind === 'tag' && lastTag < 0 ? 0 : at, 0, word);
  return words;
}

/* the registration with a list written whole: what its block holds, then what the entries carry beside it */
function listWritten(body: Body, registration: Registration, list: List): { registration: Registration; block: Block } {
  const next = copyOf(registration);
  const members = membersOf(body, registration, list.block);
  const block = blockFor(next, list.block, () => []);
  block.entries = [
    ...block.entries.filter(entry => entry.raw),
    ...members.map(member => ({ key: member.name, value: member.colour })),
  ];
  return { registration: next, block };
}

export const registrationText = (registration: Registration, texts: Texts): string | undefined => {
  const text = writeRegistration(registration, texts.bodyName);
  return text === texts.registration ? undefined : text;
};

/* a tag an entry carries from now on, or a category or a state it has from now on */
export function setWord(texts: Texts, list: List, targetId: string, typed: string | undefined): Applied {
  const name = named(typed, list);
  if (!name) {
    return refused(`A ${list.one} has a name.`);
  }
  const read = readBody(texts.body);
  const registration = readRegistration(texts.registration);
  const member = membersOf(read, registration, list.block).find(one => sameName(one.name, name));
  if (!member && list.kind !== 'tag' && !texts.open) {
    return refused(`${name} is no ${list.one} of this document. Add it to the list first.`);
  }
  const written = member?.name ?? name;
  const applied = entryEdit(
    texts,
    targetId,
    entry => `Set ${list.one} of ${entry.number}`,
    (entry, body) => {
      if (list.kind === 'tag' && entry.tags.some(tag => sameName(tag, written))) {
        return body.lines;
      }
      if (list.kind !== 'tag' && entry.item) {
        return `An item has no ${list.one}.`;
      }
      if (list.kind !== 'tag' && sameName((list.kind === 'category' ? entry.category : entry.state) ?? '', written)) {
        return body.lines;
      }
      return withHead(body, entry, headOf(entry, entry.number, entry.title, wordsWith(entry, list, written)));
    },
  );
  if (applied.refusal || member || !applied.body || texts.open) {
    return applied;
  }
  /* a new tag is stored in its list with the others */
  const after = listWritten(readBody(applied.body), registration, list);
  return { ...applied, registration: registrationText(after.registration, texts), label: `Add ${list.one} ${written}` };
}

/* Takes a word of an entry away. */
export function clearWord(texts: Texts, list: List, targetId: string, typed?: string): Applied {
  return entryEdit(
    texts,
    targetId,
    entry => `Clear ${list.one} of ${entry.number}`,
    (entry, body) => {
      const at = entry.words.findIndex(
        word => word.kind === list.kind && (typed === undefined || sameName(word.name, named(typed, list))),
      );
      if (at < 0) {
        return body.lines;
      }
      return withHead(
        body,
        entry,
        headOf(
          entry,
          entry.number,
          entry.title,
          entry.words.filter((_, index) => index !== at),
        ),
      );
    },
  );
}

/* --- the operations on a list: a member added, renamed, recoloured, put elsewhere or deleted --- */

/* Changes one member of a list, or adds one, in the texts of the document and its registration, and answers both as they
   are then; refused where the list cannot be written or the member is not there. */
export function listEdit(
  texts: Texts,
  list: List,
  operation: 'add' | 'rename' | 'recolour' | 'move' | 'delete',
  targetId: string,
  params: Params,
): Applied {
  const { body } =
    operation === 'rename' || operation === 'delete' ? start(texts.body) : { body: readBody(texts.body) };
  if (body.readOnly) {
    return refused(body.readOnly);
  }
  const { registration, block } = listWritten(body, readRegistration(texts.registration), list);
  const key = targetId.startsWith(`${list.id}/`) ? targetId.slice(list.id.length + 1) : targetId;
  const member = entryOf(block, key);
  const name = named(params.name, list);
  const colour = COLOURS.find(one => one === params.colour) ?? '';
  let lines = body.lines;
  let label = '';
  if (operation === 'add') {
    if (!name) {
      return refused(`A ${list.one} has a name.`);
    }
    if (entryOf(block, name)) {
      return refused(`${name} is a ${list.one} of this document already.`);
    }
    block.entries.push({ key: name, value: nonEmpty(colour) ?? 'default' });
    label = `Add ${list.one} ${name}`;
  } else if (!member) {
    return refused(DRIFTED);
  } else if (operation === 'recolour') {
    if (!colour) {
      return refused(`${params.colour} is no colour: one of ${COLOURS.join(', ')}.`);
    }
    member.value = colour;
    label = `Colour ${list.one} ${member.key}`;
  } else if (operation === 'move') {
    const after = params.after ? entryOf(block, params.after.replace(`${list.id}/`, '')) : undefined;
    if (params.after && !after) {
      return refused(DRIFTED);
    }
    block.entries = block.entries.filter(entry => entry !== member);
    block.entries.splice(after ? block.entries.indexOf(after) + 1 : 0, 0, member);
    label = `Move ${list.one} ${member.key}`;
  } else {
    const renames = operation === 'rename';
    if (renames && !name) {
      return refused(`A ${list.one} has a name.`);
    }
    if (renames && block.entries.some(entry => entry !== member && !entry.raw && sameName(entry.key, name))) {
      return refused(`${name} is a ${list.one} of this document already.`);
    }
    const was = member.key;
    lines = lines.map(line => ({ ...line }));
    for (const entry of body.entries) {
      if (!entry.words.some(word => word.kind === list.kind && sameName(word.name, was))) {
        continue;
      }
      const words = entry.words.flatMap(word =>
        word.kind !== list.kind || !sameName(word.name, was)
          ? [word]
          : renames
            ? [{ ...word, name, text: list.word(name) }]
            : [],
      );
      nth(lines, entry.line).text = headOf(entry, entry.number, entry.title, words);
    }
    if (renames) {
      member.key = name;
    } else {
      block.entries = block.entries.filter(entry => entry !== member);
    }
    label = renames ? `Rename ${list.one} ${was}` : `Delete ${list.one} ${was}`;
  }
  const text = textOf(lines);
  return {
    body: text === texts.body ? undefined : text,
    registration: registrationText(registration, texts),
    label,
    history: true,
  };
}

/* --- the assessments --- */

export const detailLines = (
  assessment: Pick<Assessment, 'indent' | 'textColumn' | 'column'>,
  detail: string,
  eol: string,
): Line[] => {
  const typed = detail.replace(/\r\n?/g, '\n').trimEnd();
  const indent = assessment.indent + spaces(assessment.textColumn - assessment.column);
  return typed === ''
    ? []
    : typed.split('\n').map(line => ({ text: line.trim() === '' ? '' : indent + line.trimEnd(), eol }));
};
