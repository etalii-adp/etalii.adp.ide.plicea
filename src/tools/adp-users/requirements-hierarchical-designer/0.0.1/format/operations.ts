/* What changes a requirement document: one operation a gesture, as the designer's definition declares them (etalii.adp
   definitions/designers/hierarchical-requirement.md, "Gestures and operations"). Each is a plain function of the texts
   of the Markdown file and of its registration, and answers the texts it changed, or why it is refused with nothing
   changed. An edit changes only the lines of the entries it concerns, of the entries it numbers, and line 2. Nothing
   here knows a page, a disk or Plicea. */
import {
  ASSESSMENT_KINDS,
  type Assessment,
  type Body,
  childrenOf,
  countOf,
  type Entry,
  type Line,
  lowerAscii,
  numberOf,
  readBody,
  sameName,
  textOf,
  within,
  type Word,
} from './body';
import {
  type Block,
  blockFor,
  blockOf,
  COLOURS,
  copyOf,
  entryOf,
  INITIAL,
  readRegistration,
  type Registration,
  writeRegistration,
} from './registration';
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
  body?: string;
  registration?: string;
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
const refused = (refusal: string): Applied => ({ refusal, label: '', history: true });

/* the three lists of a document: their block, the word their members are written with, and what they are called */
interface List {
  block: 'tags' | 'categories' | 'states';
  kind: Word['kind'];
  id: string;
  word: (name: string) => string;
  one: string;
}
const TAGS: List = { block: 'tags', kind: 'tag', id: 'tag', word: name => `#${name}`, one: 'tag' };
const CATEGORIES: List = {
  block: 'categories',
  kind: 'category',
  id: 'category',
  word: name => `category:${name}`,
  one: 'category',
};
const STATES: List = { block: 'states', kind: 'state', id: 'state', word: name => `state:${name}`, one: 'state' };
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
  for (const [name, colour] of stored ?? INITIAL[block]) {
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
const named = (text: string | undefined, list: List): string =>
  (text ?? '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(list.kind === 'tag' ? /#/g : /^$/, '');

/* --- the lines of the Markdown file --- */

const headOf = (
  entry: Entry,
  number = entry.number,
  title = entry.title,
  words: readonly Word[] = entry.words,
): string =>
  `${entry.indent}${entry.marker}${entry.gap}${number}${title ? ' ' + title : ''}${words.map(word => ' ' + word.text).join('')}`;

/* every line but the last ends in a line ending */
function settled(lines: Line[], eol: string): Line[] {
  lines.forEach((line, at) => {
    if (at < lines.length - 1 && line.eol === '') {
      line.eol = eol;
    }
  });
  return lines;
}

function inserted(lines: Line[], at: number, texts: readonly string[], eol: string): Line[] {
  const next = [...lines];
  next.splice(at, 0, ...texts.map(text => ({ text, eol })));
  return settled(next, eol);
}

/* Numbers every placeholder of a document and gives a new number of a kind where one is asked, setting line 2 to the
   last number of each kind in the same edit. */
function numbered(body: Body, give: 'item' | 'requirement' | null): { lines: Line[]; given: string } {
  const lines = body.lines.map(line => ({ ...line }));
  const last = { item: countOf(body.mark?.lastItem), requirement: countOf(body.mark?.lastRequirement) };
  for (const entry of body.entries) {
    const kind = entry.item ? 'item' : 'requirement';
    last[kind] = Math.max(last[kind], countOf(entry.number));
  }
  let changed = false;
  for (const entry of body.entries) {
    if (!entry.placeholder) {
      continue;
    }
    const kind = entry.item ? 'item' : 'requirement';
    lines[entry.line].text = headOf(entry, numberOf(entry.item, ++last[kind]));
    changed = true;
  }
  let given = '';
  if (give) {
    given = numberOf(give === 'item', ++last[give]);
    changed = true;
  }
  if (!changed) {
    return { lines, given };
  }
  const mark = `<!-- last: ${numberOf(true, last.item)} ${numberOf(false, last.requirement)} -->`;
  if (body.mark) {
    if (lines[body.mark.line].text !== mark) {
      lines[body.mark.line].text = mark;
    }
    return { lines, given };
  }
  return { lines: inserted(lines, 1, [mark], body.eol), given };
}

/* the document with its placeholders numbered, and a number given: every operation that writes the file starts here */
function start(text: string, give: 'item' | 'requirement' | null = null): { body: Body; given: string } {
  const read = readBody(text);
  const { lines, given } = numbered(read, give);
  return { body: readBody(textOf(lines)), given };
}

/* the entry of a reading that stood at the same place in the reading before it was numbered */
const same = (before: Body, after: Body, entry: Entry | null): Entry | null =>
  entry ? (after.entries[before.entries.indexOf(entry)] ?? null) : null;

const spaces = (count: number): string => ' '.repeat(Math.max(0, count));

/* the bullet of a new entry, written as the sibling it goes beside is, else under its item at the item's text column */
function bulletOf(beside: Entry | undefined, parent: Entry | null, number: string, title: string): string {
  if (beside) {
    return `${beside.indent}${beside.marker}${beside.gap}${number} ${title}`;
  }
  return `${parent ? spaces(parent.textColumn) : ''}- ${number} ${title}`;
}

/* where a new top item goes, and the lines it is written as: after the last top bullet, or under a heading
   Requirements that is appended where the file has none */
function atTop(body: Body, number: string, title: string): { at: number; texts: string[] } {
  const tops = childrenOf(body, null);
  const last = tops[tops.length - 1];
  if (last) {
    return { at: last.end, texts: [bulletOf(last, null, number, title)] };
  }
  if (body.requirementsAt < 0) {
    const end = body.lines.length;
    const blank = end > 0 && body.lines[end - 1].text.trim() !== '' ? [''] : [];
    return { at: end, texts: [...blank, '## Requirements', '', `- ${number} ${title}`] };
  }
  let at = body.requirementsEnd;
  while (at > body.requirementsAt + 1 && body.lines[at - 1].text.trim() === '') {
    at--;
  }
  return { at, texts: ['', `- ${number} ${title}`] };
}

/* a block of lines indented as far as another column */
function reindented(block: readonly Line[], from: number, to: number): Line[] {
  const by = to - from;
  return block.map(line => {
    if (line.text.trim() === '' || by === 0) {
      return { ...line };
    }
    if (by > 0) {
      return { ...line, text: spaces(by) + line.text };
    }
    let at = 0;
    let column = 0;
    while (at < line.text.length && column < -by && (line.text[at] === ' ' || line.text[at] === '\t')) {
      column += line.text[at] === '\t' ? 4 : 1;
      at++;
    }
    return { ...line, text: line.text.slice(at) };
  });
}

/* --- the operations that change the structure --- */

const ITEM_TITLE = 'New item';
const REQUIREMENT_TITLE = 'New requirement';

function structure(texts: Texts, operation: string, targetId: string, params: Params): Applied {
  const before = readBody(texts.body);
  const find = (id: string | undefined): Entry | null =>
    id ? (before.entries.find(entry => entry.id === id) ?? null) : null;
  const target = find(targetId);
  if (operation !== 'addTopItem' && !target) {
    return refused(DRIFTED);
  }
  const item = find(params.item);
  const after = find(params.after);
  if ((params.item && !item) || (params.after && !after)) {
    return refused(DRIFTED);
  }
  if (
    ['addItem', 'addItemBelow', 'addRequirement', 'moveItem'].includes(operation) &&
    !present(target, 'target').item
  ) {
    return refused(`'${operation}' is for an item.`);
  }
  if (['addRequirementBelow', 'moveRequirement'].includes(operation) && present(target, 'target').item) {
    return refused(`'${operation}' is for a requirement.`);
  }
  if (operation === 'addRequirementBelow' && !present(target, 'target').parent) {
    return refused('This requirement stands in no item. Indent it under one first.');
  }
  if (item && !item.item) {
    return refused(`${item.number} is a requirement, which holds nothing.`);
  }
  if (operation === 'moveRequirement' && !item) {
    return refused('A requirement is moved into an item.');
  }
  if (after && (after.item !== present(target, 'target').item || after.parent !== item)) {
    return refused(DRIFTED);
  }
  if (operation === 'moveItem' && within(item, present(target, 'target'))) {
    return refused(`${present(target, 'target').number} cannot be moved into itself or into anything it holds.`);
  }
  if (
    operation === 'renumberDuplicate' &&
    (present(target, 'target').placeholder || present(target, 'target').id === present(target, 'target').number)
  ) {
    return refused(`${present(target, 'target').number} is the only entry with its number, which it keeps.`);
  }

  const adds = operation.startsWith('add');
  const addsItem = operation === 'addTopItem' || operation === 'addItem' || operation === 'addItemBelow';
  const give = adds
    ? addsItem
      ? 'item'
      : 'requirement'
    : operation === 'renumberDuplicate'
      ? present(target, 'target').item
        ? 'item'
        : 'requirement'
      : null;
  const { body, given } = start(texts.body, give);
  const self = same(before, body, target);
  const into = same(before, body, item);
  const behind = same(before, body, after);
  let lines = body.lines;

  switch (operation) {
    case 'renumberDuplicate':
      lines = lines.map((line, at) =>
        at === present(self, 'self').line ? { ...line, text: headOf(present(self, 'self'), given) } : line,
      );
      return { body: textOf(lines), label: `Number ${given}`, history: true };
    case 'addTopItem': {
      const { at, texts: added } = atTop(body, given, ITEM_TITLE);
      return { body: textOf(inserted(lines, at, added, body.eol)), label: 'Add item', history: true, added: given };
    }
    case 'addItem': {
      const children = childrenOf(body, self);
      const text = bulletOf(children[children.length - 1], self, given, ITEM_TITLE);
      return {
        body: textOf(inserted(lines, present(self, 'self').end, [text], body.eol)),
        label: 'Add item',
        history: true,
        added: given,
      };
    }
    case 'addRequirement': {
      const children = childrenOf(body, self);
      const requirements = children.filter(child => !child.item);
      const items = children.filter(child => child.item);
      const lastRequirement = requirements[requirements.length - 1];
      const at = lastRequirement ? lastRequirement.end : items.length ? items[0].line : present(self, 'self').end;
      const text = bulletOf(lastRequirement ?? items[0], self, given, REQUIREMENT_TITLE);
      return {
        body: textOf(inserted(lines, at, [text], body.eol)),
        label: 'Add requirement',
        history: true,
        added: given,
      };
    }
    case 'addItemBelow':
    case 'addRequirementBelow': {
      const text = bulletOf(
        present(self, 'self'),
        present(self, 'self').parent,
        given,
        addsItem ? ITEM_TITLE : REQUIREMENT_TITLE,
      );
      return {
        body: textOf(inserted(lines, present(self, 'self').end, [text], body.eol)),
        label: addsItem ? 'Add item' : 'Add requirement',
        history: true,
        added: given,
      };
    }
    case 'deleteEntry': {
      lines = [...lines.slice(0, present(self, 'self').line), ...lines.slice(present(self, 'self').end)];
      return { body: textOf(lines), label: `Delete ${present(self, 'self').number}`, history: true };
    }
    default: {
      /* a move: after a sibling, or without one to the front of its kind in its own item, and after the last of its
         kind in another */
      const siblings = childrenOf(body, into).filter(
        child => into !== null || child.item === present(self, 'self').item,
      );
      const ofItsKind = siblings.filter(child => child !== self && child.item === present(self, 'self').item);
      let at: number;
      let beside: Entry | undefined;
      if (behind) {
        [at, beside] = [behind.end, behind];
      } else if (present(self, 'self').parent === into) {
        if (!ofItsKind.length) {
          return { label: '', history: true };
        }
        [at, beside] = [ofItsKind[0].line, ofItsKind[0]];
      } else if (present(self, 'self').item) {
        const last = siblings[siblings.length - 1];
        [at, beside] = [into ? into.end : last ? last.end : atTop(body, '', '').at, last];
      } else if (ofItsKind.length) {
        [at, beside] = [ofItsKind[ofItsKind.length - 1].end, ofItsKind[ofItsKind.length - 1]];
      } else {
        const first = siblings.find(child => child.item);
        [at, beside] = [first ? first.line : present(into, 'into').end, first];
      }
      if (at > present(self, 'self').line && at < present(self, 'self').end) {
        return refused(DRIFTED);
      }
      const column = beside ? beside.column : into ? into.textColumn : 0;
      const block = reindented(
        lines.slice(present(self, 'self').line, present(self, 'self').end),
        present(self, 'self').column,
        column,
      ).map(line => ({
        ...line,
        eol: line.eol || body.eol,
      }));
      if (at === present(self, 'self').line || at === present(self, 'self').end) {
        if (column === present(self, 'self').column) {
          return { label: '', history: true };
        }
        lines = [...lines.slice(0, present(self, 'self').line), ...block, ...lines.slice(present(self, 'self').end)];
      } else {
        const without = [...lines.slice(0, present(self, 'self').line), ...lines.slice(present(self, 'self').end)];
        const to = at > present(self, 'self').line ? at - (present(self, 'self').end - present(self, 'self').line) : at;
        lines = [...without.slice(0, to), ...block, ...without.slice(to)];
      }
      return { body: textOf(settled(lines, body.eol)), label: `Move ${present(self, 'self').number}`, history: true };
    }
  }
}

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

function setTitle(texts: Texts, targetId: string, params: Params): Applied {
  const title = (params.title ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();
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

function setDescription(texts: Texts, targetId: string, params: Params): Applied {
  const typed = (params.description ?? '').replace(/\r\n?/g, '\n').replace(/\s+$/, '').split('\n');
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

const registrationText = (registration: Registration, texts: Texts): string | undefined => {
  const text = writeRegistration(registration, texts.bodyName);
  return text === texts.registration ? undefined : text;
};

/* a tag an entry carries from now on, or a category or a state it has from now on */
function setWord(texts: Texts, list: List, targetId: string, typed: string | undefined): Applied {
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

function clearWord(texts: Texts, list: List, targetId: string, typed?: string): Applied {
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

function listEdit(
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
  const colour = (COLOURS as readonly string[]).includes(params.colour) ? params.colour : '';
  let lines = body.lines;
  let label = '';
  if (operation === 'add') {
    if (!name) {
      return refused(`A ${list.one} has a name.`);
    }
    if (entryOf(block, name)) {
      return refused(`${name} is a ${list.one} of this document already.`);
    }
    block.entries.push({ key: name, value: colour || 'default' });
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
      lines[entry.line].text = headOf(entry, entry.number, entry.title, words);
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

const detailLines = (
  assessment: Pick<Assessment, 'indent' | 'textColumn' | 'column'>,
  detail: string,
  eol: string,
): Line[] => {
  const typed = detail.replace(/\r\n?/g, '\n').replace(/\s+$/, '');
  const indent = assessment.indent + spaces(assessment.textColumn - assessment.column);
  return typed === ''
    ? []
    : typed.split('\n').map(line => ({ text: line.trim() === '' ? '' : indent + line.trimEnd(), eol }));
};

const kindOf = (typed: string | undefined): string | undefined =>
  ASSESSMENT_KINDS.find(kind => sameName(kind, typed ?? ''));

function assessment(texts: Texts, operation: string, targetId: string, params: Params): Applied {
  const text = (params.text ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();
  if (operation === 'addAssessment') {
    const before = readBody(texts.body);
    const target = before.entries.find(entry => entry.id === targetId);
    if (!target) {
      return refused(DRIFTED);
    }
    if (target.id !== target.number) {
      return refused(`${target.number} cannot be named yet: it has no number of its own.`);
    }
    const kind = kindOf(params.kind);
    if (!kind) {
      return refused(`${params.kind} is no kind of assessment: one of ${ASSESSMENT_KINDS.join(', ')}.`);
    }
    if (!text) {
      return refused('An assessment says something.');
    }
    const { body } = start(texts.body);
    const last = body.assessments[body.assessments.length - 1];
    const line = `${last ? `${last.indent}${last.marker}${last.gap}` : '- '}[ ] ${kind} ${target.number}: ${text}`;
    let at: number;
    let added: string[];
    if (last) {
      [at, added] = [last.end, [line]];
    } else if (body.assessmentsAt < 0) {
      const end = body.lines.length;
      [at, added] = [
        end,
        [...(end > 0 && body.lines[end - 1].text.trim() !== '' ? [''] : []), '## Assessments', '', line],
      ];
    } else {
      at = body.assessmentsEnd;
      while (at > body.assessmentsAt + 1 && body.lines[at - 1].text.trim() === '') {
        at--;
      }
      added = ['', line];
    }
    return {
      body: textOf(inserted(body.lines, at, added, body.eol)),
      label: `Add ${lowerAscii(kind)} about ${target.number}`,
      history: true,
    };
  }
  const before = readBody(texts.body);
  const index = before.assessments.findIndex(one => one.id === targetId);
  if (index < 0) {
    return refused(DRIFTED);
  }
  const { body } = start(texts.body);
  const self = body.assessments[index];
  const head = (box: string | null, kind: string, said: string): string =>
    `${self.indent}${self.marker}${self.gap}${box === null ? '' : `[${box}] `}${kind} ${self.about}: ${said}`;
  let lines: Line[];
  let label: string;
  if (operation === 'removeAssessment') {
    lines = [...body.lines.slice(0, self.line), ...body.lines.slice(self.end)];
    label = `Remove ${lowerAscii(self.kind)} about ${self.about}`;
  } else if (operation === 'resolveAssessment') {
    lines = body.lines.map((line, at) =>
      at === self.line ? { ...line, text: head(self.resolved ? ' ' : 'x', self.kind, self.text) } : line,
    );
    /* resolving replaces one character where the assessment is written with a checkbox */
    if (self.box !== null) {
      const written = body.lines[self.line].text;
      const at = written.indexOf(`[${self.box}]`) + 1;
      lines[self.line] = {
        ...lines[self.line],
        text: written.slice(0, at) + (self.resolved ? ' ' : 'x') + written.slice(at + 1),
      };
    }
    label = `${self.resolved ? 'Reopen' : 'Resolve'} ${lowerAscii(self.kind)} about ${self.about}`;
  } else {
    const kind = kindOf(params.kind ?? self.kind);
    if (!kind) {
      return refused(`${params.kind} is no kind of assessment: one of ${ASSESSMENT_KINDS.join(', ')}.`);
    }
    if (!text) {
      return refused('An assessment says something.');
    }
    const detail =
      params.detail === undefined
        ? body.lines.slice(self.line + 1, self.end)
        : detailLines(self, params.detail, body.eol);
    const first =
      kind === self.kind && text === self.text
        ? body.lines[self.line]
        : { text: head(self.box, kind, text), eol: body.lines[self.line].eol || body.eol };
    lines = settled([...body.lines.slice(0, self.line), first, ...detail, ...body.lines.slice(self.end)], body.eol);
    label = `Change ${lowerAscii(kind)} about ${self.about}`;
  }
  const next = textOf(lines);
  return next === texts.body ? { label: '', history: true } : { body: next, label, history: true };
}

/* --- what only the registration keeps: what is collapsed, the stored filters, the widths of the columns --- */

export const FILTER_ID = 'filter/';
export const WIDTH_ID = 'width/';
export const WIDTH_MIN = 120;
export const WIDTH_MAX = 2000;

function kept(texts: Texts, operation: string, targetId: string, params: Params): Applied {
  const body = readBody(texts.body);
  if (body.readOnly) {
    return refused(body.readOnly);
  }
  const registration = copyOf(readRegistration(texts.registration));
  let label = '';
  let history = true;
  if (operation === 'toggleCollapsed') {
    const target = body.entries.find(entry => entry.id === targetId);
    if (!target || target.id !== target.number) {
      return refused(DRIFTED);
    }
    const block = blockFor(registration, 'collapsed', () => []);
    const numbers = new Set(body.entries.map(entry => entry.number));
    const held = !!entryOf(block, target.number);
    block.entries = block.entries.filter(entry => entry.raw || (numbers.has(entry.key) && entry.key !== target.number));
    if (!held) {
      block.entries.push({ key: target.number, value: 'yes' });
    }
    block.entries.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    history = false;
    label = `${held ? 'Expand' : 'Collapse'} ${target.number}`;
  } else if (operation.endsWith('Filter')) {
    const block = blockFor(registration, 'filters', () => []);
    const name = (params.name ?? '').replace(/\s+/g, ' ').trim();
    const stored = entryOf(block, targetId.startsWith(FILTER_ID) ? targetId.slice(FILTER_ID.length) : '');
    if (operation !== 'removeFilter' && (!name || name.includes(': ') || name.endsWith(':'))) {
      return refused('A stored filter has a name, without a colon followed by a space.');
    }
    if (operation === 'storeFilter') {
      const query = (params.query ?? '').replace(/\s+/g, ' ').trim();
      if (!query) {
        return refused('There is no filter to store.');
      }
      if (query.includes(': ')) {
        return refused('A filter that holds a colon followed by a space cannot be stored.');
      }
      if (entryOf(block, name)) {
        return refused(`A filter is stored as ${name} already.`);
      }
      block.entries.push({ key: name, value: query });
      label = `Store filter ${name}`;
    } else if (!stored) {
      return refused(DRIFTED);
    } else if (operation === 'renameFilter') {
      if (block.entries.some(entry => entry !== stored && !entry.raw && sameName(entry.key, name))) {
        return refused(`A filter is stored as ${name} already.`);
      }
      label = `Rename filter ${stored.key}`;
      stored.key = name;
    } else {
      block.entries = block.entries.filter(entry => entry !== stored);
      label = `Remove filter ${stored.key}`;
    }
  } else {
    const block = blockFor(registration, 'widths', () => []);
    const level = operation === 'addColumnWidth' ? (params.level ?? '') : targetId.slice(WIDTH_ID.length);
    const stored = entryOf(block, level);
    const width = Math.round(Number(params.width));
    if (operation !== 'resetColumnWidth' && !(width >= WIDTH_MIN && width <= WIDTH_MAX)) {
      return refused(`A column is between ${WIDTH_MIN} and ${WIDTH_MAX} pixels wide.`);
    }
    if (operation === 'addColumnWidth') {
      if (!/^[1-9]\d*$/.test(level)) {
        return refused('A column of items is named by its depth: 1 for the top items.');
      }
      if (stored) {
        return refused(DRIFTED);
      }
      block.entries.push({ key: level, value: String(width) });
    } else if (!stored) {
      return refused(DRIFTED);
    } else if (operation === 'setColumnWidth') {
      stored.value = String(width);
    } else {
      block.entries = block.entries.filter(entry => entry !== stored);
    }
    label = `Width of column ${level}`;
  }
  return { registration: registrationText(registration, texts), label, history };
}

/* --- every operation by its name --- */

const STRUCTURE = new Set([
  'addTopItem',
  'addItem',
  'addItemBelow',
  'addRequirement',
  'addRequirementBelow',
  'moveItem',
  'moveRequirement',
  'deleteEntry',
  'renumberDuplicate',
]);
const ASSESSMENT = new Set(['addAssessment', 'changeAssessment', 'resolveAssessment', 'removeAssessment']);
const KEPT = new Set([
  'toggleCollapsed',
  'storeFilter',
  'renameFilter',
  'removeFilter',
  'addColumnWidth',
  'setColumnWidth',
  'resetColumnWidth',
]);
const LIST = /^(add|rename|recolour|move|delete)(Tag|Category|State)$/;
const LIST_OF = { Tag: TAGS, Category: CATEGORIES, State: STATES } as const;

export const OPERATIONS: readonly string[] = [
  ...STRUCTURE,
  'setTitle',
  'setDescription',
  'addTag',
  'removeTag',
  ...['Tag', 'Category', 'State'].flatMap(list => ['rename', 'recolour', 'move', 'delete'].map(verb => verb + list)),
  'addCategory',
  'addState',
  'setCategory',
  'clearCategory',
  'setState',
  'clearState',
  ...ASSESSMENT,
  ...KEPT,
];

/* Applies one operation to the texts of a requirement document. */
export function apply(texts: Texts, operation: string, targetId: string, params: Params = {}): Applied {
  const read = readBody(texts.body);
  if (read.readOnly) {
    return refused(read.readOnly);
  }
  if (STRUCTURE.has(operation)) {
    return structure(texts, operation, targetId, params);
  }
  if (operation === 'setTitle') {
    return setTitle(texts, targetId, params);
  }
  if (operation === 'setDescription') {
    return setDescription(texts, targetId, params);
  }
  if (operation === 'addTag') {
    return setWord(texts, TAGS, targetId, params.name);
  }
  if (operation === 'removeTag') {
    return clearWord(texts, TAGS, targetId, params.name ?? '');
  }
  if (operation === 'setCategory') {
    return setWord(texts, CATEGORIES, targetId, params.category);
  }
  if (operation === 'clearCategory') {
    return clearWord(texts, CATEGORIES, targetId);
  }
  if (operation === 'setState') {
    return setWord(texts, STATES, targetId, params.state);
  }
  if (operation === 'clearState') {
    return clearWord(texts, STATES, targetId);
  }
  if (ASSESSMENT.has(operation)) {
    return assessment(texts, operation, targetId, params);
  }
  if (KEPT.has(operation)) {
    return kept(texts, operation, targetId, params);
  }
  const list = LIST.exec(operation);
  if (list) {
    return listEdit(texts, LIST_OF[list[2] as keyof typeof LIST_OF], list[1] as 'add', targetId, params);
  }
  return refused(`${operation} is no operation of the designer.`);
}
