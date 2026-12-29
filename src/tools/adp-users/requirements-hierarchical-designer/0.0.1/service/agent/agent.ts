/* What the Hierarchical requirement designer offers the agent a person set (src/core/platform/service/agent.ts): the
   document in words, its items and requirements as the hierarchy they make with the assessments about them, and the
   functions that add, change, move and take away entries and assessments, as a person does them on the page. Each is
   an operation of the designer's definition, applied to the text of the file as the page applies it (format/
   operations.ts), so that what an agent writes is what the designer writes: numbers are given by the designer and
   never used again, and the mark line follows. An entry is named by its number, and a category or a state an entry is
   given is taken as it is named. The lists of tags, categories and states and the stored filters are in the registration
   beside the file, which the functions of changes.ts read and change. What a
   function is given is checked before anything changes, and a mistake is answered in words. Nothing here reads a
   disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction, textArg, textsArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import { changeFunctions } from './changes';
import { meta } from './meta';
import { ASSESSMENT_KINDS, sameName, type Body, type Entry } from '../../format/body';
import { childrenOf } from '../../format/with-link';
import { readBody } from '../../format/read-body';
import { textNow } from '../../format/former';
import { registrationPath } from '../../format/registration';
import { apply } from '../../format/operations';
import type { Params } from '../../format/members-of';
import { present } from '../../../../../../core/platform/present';

type Doc = string;
type Args = Readonly<Record<string, unknown>>;

/* one operation of the designer on the text; a refusal is thrown, in the designer's words */
function done(
  text: Doc,
  operation: string,
  target: string,
  params: Params = {},
): { text: Doc; added?: string | undefined } {
  const applied = apply({ body: text, registration: undefined, bodyName: '', open: true }, operation, target, params);
  if (applied.refusal) {
    throw new Error(applied.refusal);
  }
  return { text: applied.body ?? text, added: applied.added };
}

/* the entry a number names */
function entryNamed(body: Body, number: string, what = 'entry'): Entry {
  const found = body.entries.find(entry => entry.id === entry.number && sameName(entry.number, number));
  if (!found) {
    throw new Error(`No ${what} has the number "${number}". Read the document for the numbers of its entries.`);
  }
  return found;
}
const itemNamed = (body: Body, number: string): Entry => {
  const found = entryNamed(body, number, 'item');
  if (!found.item) {
    throw new Error(`${found.number} is a requirement, and holds nothing. Name an item (ITEM-).`);
  }
  return found;
};

/* a text that may be empty, where one is given; undefined where none is */
function givenText(args: Args, name: string): string | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error(`${name} is a text; "" takes it away.`);
  }
  return value.trim();
}
/* a name of a tag, a category or a state: one word */
function word(value: string, what: string): string {
  const name = value.replace(/^#/, '').trim();
  if (!name || /\s/.test(name)) {
    throw new Error(`A ${what} is one word without spaces; "${value}" is not.`);
  }
  return name;
}

/* sets what an entry says beside its place, as given, and answers what was set */
function setDetails(text: Doc, id: string, args: Args, said: string[]): Doc {
  let now = text;
  const entry = (): Entry =>
    present(
      readBody(now).entries.find(one => one.id === id),
      'readBody(now).entries.find(one => one.id === id)',
    );
  const title = givenText(args, 'title');
  if (title !== undefined) {
    if (!title) {
      throw new Error('title is a text that is not empty.');
    }
    if (title !== entry().title) {
      now = done(now, 'setTitle', id, { title }).text;
      said.push('its title set');
    }
  }
  const description = givenText(args, 'description');
  if (description !== undefined && description !== entry().description) {
    now = done(now, 'setDescription', id, { description }).text;
    said.push(description ? 'its description set' : 'its description taken away');
  }
  if (args.tags !== undefined && args.tags !== null) {
    const wanted = textsArg(args, 'tags').map(tag => word(tag, 'tag'));
    for (const tag of entry().tags) {
      if (!wanted.some(one => sameName(one, tag))) {
        now = done(now, 'removeTag', id, { name: tag }).text;
      }
    }
    for (const tag of wanted) {
      if (!entry().tags.some(one => sameName(one, tag))) {
        now = done(now, 'addTag', id, { name: tag }).text;
      }
    }
    said.push(wanted.length ? `its tags are ${wanted.map(tag => `#${tag}`).join(' ')}` : 'its tags taken away');
  }
  for (const [key, set, clear] of [
    ['category', 'setCategory', 'clearCategory'],
    ['state', 'setState', 'clearState'],
  ] as const) {
    const value = givenText(args, key);
    if (value === undefined) {
      continue;
    }
    now = value ? done(now, set, id, { [key]: word(value, key) }).text : done(now, clear, id).text;
    said.push(value ? `its ${key} is ${value}` : `its ${key} cleared`);
  }
  return now;
}

/* the document as the agent reads it: its entries as an outline, and the assessments about them */
function describe(text: Doc): string {
  const body = readBody(text);
  if (body.readOnly) {
    return `It cannot be read as a requirement document: ${body.readOnly}`;
  }
  const lines: string[] = [];
  const write = (entries: readonly Entry[], depth: number): void => {
    for (const entry of entries) {
      const words = [
        ...entry.tags.map(tag => `#${tag}`),
        ...(entry.category ? [`category:${entry.category}`] : []),
        ...(entry.state ? [`state:${entry.state}`] : []),
      ];
      lines.push(`${'  '.repeat(depth)}- ${entry.number} ${entry.title}${words.length ? ` ${words.join(' ')}` : ''}`);
      if (entry.description) {
        for (const line of entry.description.split(/\r?\n/)) {
          lines.push(`${'  '.repeat(depth + 1)}${line}`);
        }
      }
      write(childrenOf(body, entry), depth + 1);
    }
  };
  write(childrenOf(body, null), 0);
  const assessments = body.assessments.map(
    (one, at) => `${at + 1}. ${one.resolved ? '[resolved] ' : ''}${one.kind} about ${one.about}: ${one.text}`,
  );
  return [
    `${body.title || 'The document'} holds ${body.entries.filter(entry => entry.item).length} items and ${body.entries.filter(entry => !entry.item).length} requirements.`,
    lines.length ? lines.join('\n') : 'It has no entries yet.',
    assessments.length ? `Assessments, by their place:\n${assessments.join('\n')}` : 'It has no assessments.',
    ...(body.findings.length
      ? [`Problems: ${body.findings.map(finding => `line ${finding.line}: ${finding.message}`).join(' ')}`]
      : []),
  ].join('\n\n');
}

const ENTRY = { type: 'string', description: 'An entry, by its number, as ITEM-0002 or REQ-0007.' } as const;
const ITEM = { type: 'string', description: 'An item, by its number, as ITEM-0002.' } as const;
const TITLE = { type: 'string', description: 'Its title, on one line.', minLength: 1, maxLength: 400 } as const;
const DESCRIPTION = {
  type: 'string',
  description:
    'Its description: one or more lines, none of them a bullet. Refer to another entry by its number in square brackets, as [REQ-0001]. "" takes it away.',
} as const;
const TAGS = {
  type: 'array',
  description: 'Its tags, each one word without #; they take the place of the tags it has.',
  items: { type: 'string', minLength: 1, maxLength: 60 },
  maxItems: 30,
} as const;
const CATEGORY = {
  type: 'string',
  description: 'Its category, one word, as functional, non-functional or technical. "" clears it.',
} as const;
const STATE = {
  type: 'string',
  description: 'Its state, one word, as proposed, accepted, rejected or done. "" clears it.',
} as const;
const PLACE = {
  type: 'integer',
  description: 'An assessment, by its place in the list of assessments, counted from 1.',
  minimum: 1,
} as const;

function assessmentAt(body: Body, args: Args): string {
  const place = args.assessment;
  const found = typeof place === 'number' ? body.assessments[Math.round(place) - 1] : undefined;
  if (!found) {
    throw new Error(`No assessment is at that place; the document has ${body.assessments.length}.`);
  }
  return found.id;
}

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_item',
    'Adds an item: a part of the subject, which holds requirements and further items. It is added at the end of the item it goes into, or of the top, and is given the next number.',
    {
      into: { ...ITEM, description: 'The item it goes into, by its number; at the top where none is given.' },
      title: TITLE,
      description: DESCRIPTION,
      tags: TAGS,
    },
    ['title'],
    (before, args) => {
      const into = textArg(args, 'into', true);
      const target = into ? itemNamed(readBody(before), into).id : '';
      const added = done(before, into ? 'addItem' : 'addTopItem', target);
      const said: string[] = [];
      const text = setDetails(added.text, added.added ?? '', args, said);
      return { document: text, said: `Added the item ${added.added} "${textArg(args, 'title')}".`, label: 'Add item' };
    },
  ),
  agentFunction<Doc>(
    'add_requirement',
    'Adds a requirement to an item, at the end of the requirements it has. It is given the next number.',
    {
      into: { ...ITEM, description: 'The item it goes into, by its number.' },
      title: TITLE,
      description: DESCRIPTION,
      tags: TAGS,
      category: CATEGORY,
      state: STATE,
    },
    ['into', 'title'],
    (before, args) => {
      const target = itemNamed(readBody(before), textArg(args, 'into')).id;
      const added = done(before, 'addRequirement', target);
      const said: string[] = [];
      const text = setDetails(added.text, added.added ?? '', args, said);
      return {
        document: text,
        said: `Added the requirement ${added.added} "${textArg(args, 'title')}".`,
        label: 'Add requirement',
      };
    },
  ),
  agentFunction<Doc>(
    'change_entry',
    'Changes what an item or a requirement says: its title, its description, its tags, and of a requirement its category and its state. What is not given stays as it is.',
    { entry: ENTRY, title: TITLE, description: DESCRIPTION, tags: TAGS, category: CATEGORY, state: STATE },
    ['entry'],
    (before, args) => {
      const entry = entryNamed(readBody(before), textArg(args, 'entry'));
      const said: string[] = [];
      const text = setDetails(before, entry.id, args, said);
      if (!said.length) {
        throw new Error('Say what to change: title, description, tags, category or state.');
      }
      return { document: text, said: `Changed ${entry.number}: ${said.join(', ')}.`, label: `Change ${entry.number}` };
    },
  ),
  agentFunction<Doc>(
    'move_entry',
    'Moves an item or a requirement, with everything in it, into another item or to the top, after an entry there or to the start. A requirement is always in an item.',
    {
      entry: ENTRY,
      into: { ...ITEM, description: 'The item it goes into, by its number; the top where none is given.' },
      after: { ...ENTRY, description: 'The entry there it comes after, by its number; the start where none is given.' },
    },
    ['entry'],
    (before, args) => {
      const body = readBody(before);
      const entry = entryNamed(body, textArg(args, 'entry'));
      const into = textArg(args, 'into', true);
      const after = textArg(args, 'after', true);
      const moved = done(before, entry.item ? 'moveItem' : 'moveRequirement', entry.id, {
        item: into ? itemNamed(body, into).id : '',
        after: after ? entryNamed(body, after).id : '',
      });
      return { document: moved.text, said: `Moved ${entry.number}.`, label: `Move ${entry.number}` };
    },
  ),
  agentFunction<Doc>(
    'remove_entry',
    'Takes an item or a requirement away, with everything in it. Its number is not used again; references to it and assessments about it stay, and are reported as problems.',
    { entry: ENTRY },
    ['entry'],
    (before, args) => {
      const entry = entryNamed(readBody(before), textArg(args, 'entry'));
      return {
        document: done(before, 'deleteEntry', entry.id).text,
        said: `${entry.number} "${entry.title}" is gone.`,
        label: `Delete ${entry.number}`,
      };
    },
  ),
  agentFunction<Doc>(
    'add_assessment',
    'Adds an assessment about an entry: a question, a remark, a warning or an idea, kept under Assessments and shown on the entry until it is resolved.',
    {
      entry: ENTRY,
      kind: { type: 'string', description: 'What it is.', enum: ASSESSMENT_KINDS },
      text: { type: 'string', description: 'What it says, on one line.', minLength: 1, maxLength: 600 },
      detail: { type: 'string', description: 'More about it, in lines of its own.' },
    },
    ['entry', 'kind', 'text'],
    (before, args) => {
      const entry = entryNamed(readBody(before), textArg(args, 'entry'));
      const kind = textArg(args, 'kind');
      const text = done(before, 'addAssessment', entry.id, {
        kind,
        text: textArg(args, 'text'),
        detail: givenText(args, 'detail') ?? '',
      }).text;
      return { document: text, said: `Added a ${kind.toLowerCase()} about ${entry.number}.`, label: 'Add assessment' };
    },
  ),
  agentFunction<Doc>(
    'resolve_assessment',
    'Resolves an assessment, or reopens one that is resolved: calling it on a resolved assessment opens it again.',
    { assessment: PLACE },
    ['assessment'],
    (before, args) => {
      const id = assessmentAt(readBody(before), args);
      const text = done(before, 'resolveAssessment', id).text;
      const now = readBody(text).assessments.find(one => one.id === id);
      return {
        document: text,
        said: `The assessment is ${now?.resolved ? 'resolved' : 'open again'}.`,
        label: now?.resolved ? 'Resolve assessment' : 'Reopen assessment',
      };
    },
  ),
  agentFunction<Doc>(
    'remove_assessment',
    'Takes an assessment away.',
    { assessment: PLACE },
    ['assessment'],
    (before, args) => ({
      document: done(before, 'removeAssessment', assessmentAt(readBody(before), args)).text,
      said: 'The assessment is gone.',
      label: 'Remove assessment',
    }),
  ),
  ...changeFunctions,
];

export const agent: AgentForm<Doc> = {
  name: 'requirements',
  about:
    'A requirement document holds the requirements of one subject as a hierarchy: items (ITEM-0001), which are the parts of the subject and hold requirements and further items, and requirements (REQ-0001), each one statement of what is required, always in an item. An entry has a title and may have a description; it carries tags, and a requirement one category (as functional, non-functional, technical) and one state (as proposed, accepted, rejected, done). Assessments are questions, remarks, warnings and ideas about one entry. Numbers are given by the designer, never changed and never used again; name an entry by its number. Read a document before you change it.',
  beside: registrationPath,
  read: source => textNow(source),
  write: text => text,
  describe,
  functions: withMeta(functions, meta),
};
