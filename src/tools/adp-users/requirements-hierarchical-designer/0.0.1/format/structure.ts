/* Moves an item or a requirement of the hierarchy, and writes its number and its indent anew. */
import { type Body, type Entry, type Line, type Word, countOf, numberOf, textOf } from './body';
import { readBody } from './read-body';
import { childrenOf, within } from './with-link';
import { type Applied, DRIFTED, type Params, type Texts, refused } from './members-of';
import { nth, present } from '../../../../../core/platform/present';

/* --- the lines of the Markdown file --- */

export const headOf = (
  entry: Entry,
  number = entry.number,
  title = entry.title,
  words: readonly Word[] = entry.words,
): string =>
  `${entry.indent}${entry.marker}${entry.gap}${number}${title ? ' ' + title : ''}${words.map(word => ' ' + word.text).join('')}`;

/* every line but the last ends in a line ending */
export function settled(lines: Line[], eol: string): Line[] {
  lines.forEach((line, at) => {
    if (at < lines.length - 1 && line.eol === '') {
      line.eol = eol;
    }
  });
  return lines;
}

/* The text with lines put in at a place. */
export function inserted(lines: Line[], at: number, texts: readonly string[], eol: string): Line[] {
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
    nth(lines, entry.line).text = headOf(entry, numberOf(entry.item, ++last[kind]));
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
    if (nth(lines, body.mark.line).text !== mark) {
      nth(lines, body.mark.line).text = mark;
    }
    return { lines, given };
  }
  return { lines: inserted(lines, 1, [mark], body.eol), given };
}

/* the document with its placeholders numbered, and a number given: every operation that writes the file starts here */
export function start(text: string, give: 'item' | 'requirement' | null = null): { body: Body; given: string } {
  const read = readBody(text);
  const { lines, given } = numbered(read, give);
  return { body: readBody(textOf(lines)), given };
}

/* the entry of a reading that stood at the same place in the reading before it was numbered */
export const same = (before: Body, after: Body, entry: Entry | null): Entry | null =>
  entry ? (after.entries[before.entries.indexOf(entry)] ?? null) : null;

export const spaces = (count: number): string => ' '.repeat(Math.max(0, count));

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
    const blank = end > 0 && nth(body.lines, end - 1).text.trim() !== '' ? [''] : [];
    return { at: end, texts: [...blank, '## Requirements', '', `- ${number} ${title}`] };
  }
  let at = body.requirementsEnd;
  while (at > body.requirementsAt + 1 && nth(body.lines, at - 1).text.trim() === '') {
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

/* Moves, adds or removes an entry. */
export function structure(texts: Texts, operation: string, targetId: string, params: Params): Applied {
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
      const at = lastRequirement ? lastRequirement.end : items.length ? nth(items, 0).line : present(self, 'self').end;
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
        [at, beside] = [nth(ofItsKind, 0).line, ofItsKind[0]];
      } else if (present(self, 'self').item) {
        const last = siblings[siblings.length - 1];
        [at, beside] = [into ? into.end : last ? last.end : atTop(body, '', '').at, last];
      } else if (ofItsKind.length) {
        [at, beside] = [nth(ofItsKind, ofItsKind.length - 1).end, ofItsKind[ofItsKind.length - 1]];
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
