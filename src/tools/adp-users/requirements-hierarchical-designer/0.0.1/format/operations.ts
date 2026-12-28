/* What changes a requirement document: one operation a gesture, as the designer's definition declares them (etalii.adp
   definitions/designers/hierarchical-requirement.md, "Gestures and operations"). Each is a plain function of the texts
   of the Markdown file and of its registration, and answers the texts it changed, or why it is refused with nothing
   changed. An edit changes only the lines of the entries it concerns, of the entries it numbers, and line 2. Nothing
   here knows a page, a disk or Plicea. */
import { ASSESSMENT_KINDS, type Line, lowerAscii, sameName, textOf } from './body';
import { type Applied, CATEGORIES, DRIFTED, type Params, STATES, TAGS, type Texts, refused } from './members-of';
import { readBody } from './read-body';
import { inserted, settled, start, structure } from './structure';
import { clearWord, detailLines, listEdit, registrationText, setDescription, setTitle, setWord } from './entries';
import { blockFor, copyOf, entryOf, readRegistration } from './registration';
import { nonEmpty, nth } from '../../../../../core/platform/present';

const kindOf = (typed: string | undefined): string | undefined =>
  ASSESSMENT_KINDS.find(kind => sameName(kind, typed ?? ''));

function assessment(texts: Texts, operation: string, targetId: string, params: Params): Applied {
  const text = (params.text ?? '').replace(/(?<!\s)\s*\n\s*/g, ' ').trim();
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
        [...(end > 0 && nth(body.lines, end - 1).text.trim() !== '' ? [''] : []), '## Assessments', '', line],
      ];
    } else {
      at = body.assessmentsEnd;
      while (at > body.assessmentsAt + 1 && nth(body.lines, at - 1).text.trim() === '') {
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
  const self = nth(body.assessments, index);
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
      const written = nth(body.lines, self.line).text;
      const at = written.indexOf(`[${self.box}]`) + 1;
      lines[self.line] = {
        ...nth(lines, self.line),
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
        ? nth(body.lines, self.line)
        : { text: head(self.box, kind, text), eol: nth(body.lines, self.line).eol || body.eol };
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
    block.entries = block.entries.filter(
      entry => nonEmpty(entry.raw) ?? (numbers.has(entry.key) && entry.key !== target.number),
    );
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
