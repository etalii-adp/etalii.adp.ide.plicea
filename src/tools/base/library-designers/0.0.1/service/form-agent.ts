/* What a tool whose document is a form offers the agent a person set (src/core/platform/service/agent.ts): its sections
   and settings in words, and the functions that add, fill in, change, move and take them away, as a person does on the
   form and in the Properties. */
import {
  copyOf,
  agentFunction as fn,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../core/platform/service/agent-kit';
import type { AgentForm, AgentFunction } from '../../../../../core/platform/service/agent';
import { nth } from '../../../../../core/platform/present';
import { FIELD_KINDS, type FieldKind, type FormDocument, type FormField } from '../form/document';
import {
  addField,
  addSection,
  elementsOf,
  fieldElement,
  fieldOf,
  move,
  placeOf,
  removeAll,
  rename,
  sectionElement,
  setChoices,
  setKind,
  setValue,
  valueText,
} from '../form/edits';
import type { AgentOf } from './agent-of';

type Args = Readonly<Record<string, unknown>>;
const SETTING = {
  type: 'string',
  description: 'The setting, by its name, or as "Section / Name" where two sections have one of that name.',
} as const;
const SECTION = { type: 'string', description: 'The section, by its title.' } as const;
const NAME = { type: 'string', description: 'What it is called.' } as const;
const KIND = {
  type: 'string',
  enum: FIELD_KINDS.map(([kind]) => kind),
  description: `What kind of setting it is: ${FIELD_KINDS.map(([kind, label]) => `${kind} (${label.toLowerCase()})`).join(', ')}.`,
} as const;
const VALUE = {
  type: 'string',
  description:
    'Its value: "yes" or "no" for tog, words between commas for chips, the name of the item for ref (with item_id), and for secret where the secret is kept, never the secret itself.',
} as const;
const CHOICES = {
  type: 'array',
  items: { type: 'string' },
  description: 'What can be chosen, for a setting of the kind sel.',
} as const;
const ITEM = { type: 'string', description: 'The id of the item a ref names, as list_items gives it.' } as const;

const said = (field: FormField): string => `"${field[0]}"`;
/* the element of a section, by its title */
function sectionOf(doc: FormDocument, title: string): string {
  const at = doc.sections.findIndex(([one]) => one.toLowerCase() === title.toLowerCase());
  if (at < 0) {
    const titles = doc.sections.map(([one]) => `"${one}"`).join(', ');
    throw new Error(`No section is called "${title}". The sections are: ${titles || 'none yet'}.`);
  }
  return sectionElement(at);
}
/* the element of a setting, by its name alone or with its section before it */
function settingOf(doc: FormDocument, named: string): string {
  const wanted = named.toLowerCase();
  const settings = doc.sections.flatMap(([title, fields], section) =>
    fields.map(([label], at) => ({ element: fieldElement(section, at), label, whole: `${title} / ${label}` })),
  );
  const found = settings.filter(one => one.whole.toLowerCase() === wanted);
  const called = found.length ? found : settings.filter(one => one.label.toLowerCase() === wanted);
  if (called.length === 1) {
    return nth(called, 0).element;
  }
  const all = (called.length ? called : settings).map(one => `"${one.whole}"`).join(', ');
  throw new Error(
    called.length
      ? `${called.length} settings are called "${named}": ${all}.`
      : `No setting is called "${named}". The settings are: ${all || 'none yet'}.`,
  );
}
function fieldIn(doc: FormDocument, element: string): FormField {
  const place = placeOf(doc, element);
  return nth(nth(doc.sections, place?.section ?? -1)[1], place?.field ?? -1);
}
/* refuses a name another setting of the section has: two of one name cannot be told apart */
function free(doc: FormDocument, section: number, name: string, own = ''): void {
  nth(doc.sections, section)[1].forEach(([label], at) => {
    if (label.toLowerCase() === name.toLowerCase() && fieldElement(section, at) !== own) {
      throw new Error(`The section has a setting called "${label}" already: change that one.`);
    }
  });
}
/* fills a setting in with what was given for its kind, and refuses what its kind cannot hold */
function fill(doc: FormDocument, element: string, args: Args): void {
  const value = args.value === undefined ? undefined : textArg(args, 'value', true);
  const itemId = textArg(args, 'item_id', true);
  const field = fieldIn(doc, element);
  if (field[1] === 'ref' && value && !itemId) {
    throw new Error('A setting of the kind ref needs the item_id of the item it names.');
  }
  if (field[1] === 'tog' && value !== undefined && !/^(yes|no|true|false)$/i.test(value)) {
    throw new Error('The value of a setting of the kind tog is "yes" or "no".');
  }
  if (field[1] === 'num' && value && !Number.isFinite(Number(value))) {
    throw new Error('The value of a setting of the kind num is a number.');
  }
  if (args.choices !== undefined) {
    setChoices(doc, element, textsArg(args, 'choices'));
  }
  const choices = field[1] === 'sel' ? (fieldIn(doc, element)[3] as string[] | undefined) : undefined;
  if (value && choices?.length && !choices.includes(value)) {
    throw new Error(`"${value}" is none of its choices: ${choices.join(', ')}.`);
  }
  if (value !== undefined) {
    setValue(doc, element, value, itemId);
  }
}

const functions: ReadonlyArray<AgentFunction<FormDocument>> = [
  fn(
    'add_section',
    'Adds a section, behind the one that is named or as the last.',
    { title: NAME, after: SECTION },
    ['title'],
    (before, args) => {
      const document = copyOf(before);
      const title = textArg(args, 'title');
      if (document.sections.some(([one]) => one.toLowerCase() === title.toLowerCase())) {
        throw new Error(`There is a section called "${title}" already.`);
      }
      const after = textArg(args, 'after', true);
      addSection(document, title, after ? placeOf(document, sectionOf(document, after))?.section : undefined);
      return { document, said: `Added the section "${title}".`, label: 'Add Section' };
    },
  ),
  fn(
    'rename_section',
    'Gives a section another title.',
    { section: SECTION, title: NAME },
    ['section', 'title'],
    (before, args) => {
      const document = copyOf(before);
      const title = textArg(args, 'title');
      rename(document, sectionOf(document, textArg(args, 'section')), title);
      return { document, said: `The section is called "${title}".`, label: 'Rename Section' };
    },
  ),
  fn(
    'remove_section',
    'Removes a section with every setting in it.',
    { section: SECTION },
    ['section'],
    (before, args) => {
      const document = copyOf(before);
      const element = sectionOf(document, textArg(args, 'section'));
      const [title, fields] = nth(document.sections, placeOf(document, element)?.section ?? -1);
      removeAll(document, [element]);
      return { document, said: `Removed "${title}" and its ${fields.length} settings.`, label: 'Remove Section' };
    },
  ),
  fn(
    'add_setting',
    'Adds a setting at the end of a section, with its value.',
    { section: SECTION, name: NAME, kind: KIND, value: VALUE, choices: CHOICES, item_id: ITEM },
    ['section', 'name', 'kind'],
    (before, args) => {
      const document = copyOf(before);
      const element = sectionOf(document, textArg(args, 'section'));
      const section = placeOf(document, element)?.section ?? 0;
      const name = textArg(args, 'name');
      free(document, section, name);
      const last = nth(document.sections, section)[1].length - 1;
      const made = addField(
        document,
        fieldOf(name, textArg(args, 'kind') as FieldKind),
        last < 0 ? element : fieldElement(section, last),
      );
      fill(document, made, args);
      return { document, said: `Added ${said(fieldIn(document, made))}.`, label: 'Add Setting' };
    },
  ),
  fn(
    'set_setting',
    'Gives a setting a value, another name, another kind or other choices. What is left out stays as it is.',
    { setting: SETTING, value: VALUE, item_id: ITEM, name: NAME, kind: KIND, choices: CHOICES },
    ['setting'],
    (before, args) => {
      const document = copyOf(before);
      const element = settingOf(document, textArg(args, 'setting'));
      const kind = textArg(args, 'kind', true);
      const name = textArg(args, 'name', true);
      if (kind) {
        setKind(document, element, kind as FieldKind);
      }
      if (name) {
        free(document, placeOf(document, element)?.section ?? 0, name, element);
        rename(document, element, name);
      }
      fill(document, element, args);
      const field = fieldIn(document, element);
      return { document, said: `${said(field)} is ${valueText(field) || 'empty'}.`, label: 'Change Setting' };
    },
  ),
  fn(
    'move_setting',
    'Moves a setting one place up or down; past the end of its section it goes into the next one.',
    { setting: SETTING, to: { type: 'string', enum: ['up', 'down'], description: 'Which way it goes.' } },
    ['setting', 'to'],
    (before, args) => {
      const document = copyOf(before);
      const element = settingOf(document, textArg(args, 'setting'));
      const to = textArg(args, 'to');
      const moved = move(document, element, to === 'up' ? -1 : 1);
      if (moved === element) {
        throw new Error(`It is the ${to === 'up' ? 'first' : 'last'} setting already.`);
      }
      return { document, said: `Moved ${said(fieldIn(document, moved))} ${to}.`, label: 'Move Setting' };
    },
  ),
  fn('remove_setting', 'Removes a setting.', { setting: SETTING }, ['setting'], (before, args) => {
    const document = copyOf(before);
    const element = settingOf(document, textArg(args, 'setting'));
    const gone = said(fieldIn(document, element));
    removeAll(document, [element]);
    return { document, said: `Removed ${gone}.`, label: 'Remove Setting' };
  }),
];

function describe(doc: FormDocument): string {
  const lines = doc.sections.flatMap(([title, fields]) => [
    `Section "${title}":`,
    ...fields.map(field => {
      const choices = field[1] === 'sel' && field[3] ? `; choices: ${field[3].join(', ')}` : '';
      const item = field[1] === 'ref' ? `; item id ${field[3]}` : '';
      return `- "${field[0]}" (${field[1]}${item}${choices}): ${valueText(field) || 'empty'}`;
    }),
  ]);
  return elementsOf(doc).length ? lines.join('\n') : 'It has no sections yet.';
}

/** What a tool whose document is a form offers the agent. */
export const formAgent = ({ name, about, file }: AgentOf<FormDocument>): AgentForm<FormDocument> => ({
  name,
  about,
  read: source => file.text.read(source) as FormDocument,
  write: (document, was) => file.text.write(document, was),
  describe,
  functions: withMeta(functions, {
    add_section: {
      title: 'Add a section to a form',
      effect: { does: 'adds' },
      examples: [{ title: 'Limits' }],
    },
    rename_section: { title: 'Rename a section of a form', effect: { does: 'changes' } },
    remove_section: { title: 'Remove a section of a form', effect: { does: 'removes' } },
    add_setting: {
      title: 'Add a setting to a form',
      effect: { does: 'adds' },
      when: 'For a setting the form does not have yet; one it has is filled in with set_setting.',
      examples: [
        { section: 'Limits', name: 'Time limit', kind: 'num', value: '30' },
        { section: 'Limits', name: 'Tone', kind: 'sel', value: 'Calm', choices: ['Calm', 'Brisk'] },
      ],
    },
    set_setting: {
      title: 'Change a setting of a form',
      effect: { does: 'changes' },
      examples: [{ setting: 'Time limit', value: '60' }],
    },
    move_setting: { title: 'Move a setting of a form', effect: { does: 'changes', repeatable: false } },
    remove_setting: { title: 'Remove a setting of a form', effect: { does: 'removes' } },
  }),
});
