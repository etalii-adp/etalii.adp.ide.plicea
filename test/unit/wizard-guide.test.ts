/* What a description becomes in the New Project wizard (etalii.adp spec 127, contracts/proposals.md): the tools that fit
   it, each with the typed words that made it fit, in an order that is always the same. The rules are held with tools
   made up here; the twenty descriptions that were written beforehand are held against the tools of the build. */
import { leading, nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  fields as fieldsOf,
  questions as questionsOf,
  tools as toolsOf,
} from '../../src/core/service/common/catalogue/wizard';
import {
  FIRST,
  proposalsOf,
  proposalsOfAnswers,
  questionsOf as helpOf,
  type GuideChoice,
  type GuideField,
  type GuideFieldTool,
  type GuideTool,
} from '../../src/core/client/wizard/wizard-guide';
import './support';

const tool = (id: string, label: string, about: string, keywords: string[], here = true): GuideTool => ({
  id,
  label,
  about,
  keywords,
  here,
});
const MADE: GuideTool[] = [
  tool('score', 'Score Designer', 'Write sheet music on the page, and hear it played.', [
    'music',
    'sheet music',
    'notation',
  ]),
  tool('tab', 'Tablature', 'Write guitar music as fingerings on six strings.', ['guitar', 'music', 'frets']),
  tool('map', 'Map view', 'Show everything that has a place on a map.', ['geography', 'routes', 'places']),
  tool('molecule', 'Molecule Designer', 'Draw a molecule and the bonds between its atoms.', ['chemistry', 'formula']),
  tool('weather', 'Weather chart', 'Chart rain and wind over the days of a week.', ['forecast', 'climate']),
];
const CHOICES: GuideChoice[] = [
  { id: 'python', label: 'Python', about: 'Scripts, services and data.' },
  { id: 'csharp', label: 'C# on .NET', about: 'Applications and services.' },
];
const ids = (description: string, tools = MADE, choices = CHOICES): string[] =>
  proposalsOf(description, tools, choices).map(one => one.tool ?? `choice:${one.choice}`);

test('a tool is proposed for a keyword, a word of its name or two words of its sentence, and never without the words that made it fit (rules 1 to 3)', () => {
  /* a keyword, whatever its case, its plural or its punctuation; a word that says nothing does not count */
  assert.deepEqual(ids('I want a project for my Chemistry!'), ['molecule']);
  assert.deepEqual(ids('the route to the office'), ['map']);
  /* a word of its name */
  assert.deepEqual(ids('tablature'), ['tab']);
  /* a keyword of several words fits where they are typed next to each other, and counts for more than one word */
  assert.deepEqual(ids('sheet music for a quartet'), ['score', 'tab']);
  assert.deepEqual(ids('music on one sheet'), ['score', 'tab'], 'equal fits keep the order of the catalogue');
  /* two words of its sentence, but not one */
  assert.deepEqual(ids('how much rain and wind there was'), ['weather']);
  assert.deepEqual(ids('rain'), []);
  /* the reasons are the typed words that fit, as they were typed and in that order */
  const [first] = leading(proposalsOf('Sheet  MUSIC, in notation', MADE, []), 1);
  assert.deepEqual([first.tool, first.reasons], ['score', ['sheet', 'music', 'notation']]);
  for (const one of proposalsOf('music chemistry maps and routes of places', MADE, CHOICES)) {
    assert.ok(one.reasons.length >= 1, `${one.tool} is proposed for nothing`);
  }
});

test('a word many tools share counts for less, a tool that does not run here comes last, and the same words give the same answer (rules 4 to 6)', () => {
  /* music is of two tools and guitar of one: the tool of both words is first */
  assert.deepEqual(ids('guitar music'), ['tab', 'score']);
  /* the better fit that does not run here comes after every one that does */
  const away = MADE.map(one => (one.id === 'tab' ? { ...one, here: false } : one));
  assert.deepEqual(ids('guitar music', away), ['score', 'tab']);
  const said = 'music for guitar, on a map of places, with a formula and a forecast';
  assert.deepEqual(proposalsOf(said, MADE, CHOICES), proposalsOf(said, MADE, CHOICES));
  /* six at most */
  const many = Array.from({ length: 9 }, (_, i) => tool(`t${i}`, `Thing ${i}`, 'It does a thing.', ['widget']));
  assert.equal(proposalsOf('widget', many, []).length, 6);
  assert.deepEqual(
    proposalsOf('widget', many, []).map(one => one.tool),
    ['t0', 't1', 't2', 't3', 't4', 't5'],
  );
});

test('a choice of the detailed way is proposed by its name, and nothing is proposed for nothing (rules 7 and 8)', () => {
  assert.deepEqual(ids('a script in python'), ['choice:python']);
  assert.deepEqual(ids('a service in C# for the office'), ['choice:csharp']);
  assert.deepEqual(nth(proposalsOf('a script in Python', MADE, CHOICES), 0).reasons, ['python']);
  /* a word of a name that says nothing proposes no choice */
  assert.deepEqual(ids('music on a map'), ['map', 'score', 'tab']);
  assert.deepEqual(ids(''), []);
  assert.deepEqual(ids('   '), []);
  assert.deepEqual(ids('xyzzy plugh'), []);
  assert.deepEqual(ids('I want a project for the thing I need'), []);
});

/* the twenty descriptions, against what the tools of the build say of themselves */
interface Described {
  readonly work: string;
  readonly text: string;
  readonly tools?: readonly string[];
  readonly choices?: readonly string[];
}
test('of the twenty descriptions that were written beforehand, eighteen find a tool that fits among the first three (SC-003)', () => {
  const { descriptions } = JSON.parse(readFileSync('test/unit/fixtures/wizard-descriptions.json', 'utf8')) as {
    descriptions: Described[];
  };
  assert.equal(descriptions.length, 20);
  const tools: GuideTool[] = toolsOf().map(one => ({
    id: one.id ?? '',
    label: one.label ?? '',
    about: one.about ?? '',
    keywords: one.keywords ?? [],
    here: one.here !== false,
  }));
  const choices: GuideChoice[] = questionsOf().flatMap(question =>
    (question.options ?? []).map(option => ({
      id: option.id ?? '',
      label: option.label ?? '',
      about: option.about ?? '',
    })),
  );
  const missed: string[] = [];
  let held = 0;
  for (const described of descriptions) {
    /* a description whose tools are not in this build says nothing of the guidance */
    const wanted = [
      ...(described.tools ?? []).filter(id => tools.some(one => one.id === id)),
      ...(described.choices ?? []).filter(id => choices.some(one => one.id === id)).map(id => `choice:${id}`),
    ];
    if (!wanted.length) {
      continue;
    }
    held++;
    const first = proposalsOf(described.text, tools, choices)
      .slice(0, 3)
      .map(one => one.tool ?? `choice:${one.choice}`);
    if (!first.some(id => wanted.includes(id))) {
      missed.push(`${described.work}: "${described.text}" gave ${first.join(', ') || 'nothing'}`);
    }
  }
  console.log(`SC-003: ${held - missed.length} of ${held} descriptions find a tool that fits among the first three`);
  for (const miss of missed) {
    console.log(`  missed ${miss}`);
  }
  assert.ok(missed.length <= Math.floor(held / 10), missed.join('\n'));
});

/* the questions for a person who is unsure, with fields and tools made up here */
const FIELDS: GuideField[] = [
  { id: 'sound', label: 'Sound', about: 'Music and what is heard.' },
  { id: 'place', label: 'Places', about: 'Everything that is somewhere.' },
  { id: 'matter', label: 'Matter', about: 'What things are made of.' },
  { id: 'sky', label: 'Sky', about: 'Weather and stars.' },
  { id: 'none', label: 'Nothing', about: 'A field no tool is of.' },
];
const OF: Record<string, [string, boolean]> = {
  score: ['sound', true],
  tab: ['sound', false],
  map: ['place', true],
  molecule: ['matter', false],
  weather: ['sky', true],
};
const FIELD_TOOLS: GuideFieldTool[] = MADE.map(one => ({
  ...one,
  field: present(OF[one.id], 'OF[one.id]')[0],
  usual: present(OF[one.id], 'OF[one.id]')[1],
}));

test("the questions for a person who is unsure are made of the fields' and the tools' own sentences, four at most, and name no tool (FR-012)", () => {
  /* the first asks what the person wants to do, with the sentence of every field */
  const first = helpOf(FIELDS, FIELD_TOOLS);
  assert.equal(first.length, 1);
  assert.deepEqual(
    [nth(first, 0).id, nth(first, 0).answers.map(answer => answer.id)],
    [FIRST, FIELDS.map(field => field.id)],
  );
  assert.deepEqual(nth(first, 0).answers[0], { id: 'sound', text: 'Music and what is heard.' });
  /* each field that was answered asks which of its tools' sentences comes closest: the usual first, no name */
  const two = helpOf(FIELDS, FIELD_TOOLS, { [FIRST]: ['place', 'sound'] });
  assert.deepEqual(
    two.map(question => question.id),
    [FIRST, 'sound', 'place'],
  );
  assert.deepEqual(nth(two, 1).answers, [
    { id: 'score', text: 'Write sheet music on the page, and hear it played.' },
    { id: 'tab', text: 'Write guitar music as fingerings on six strings.' },
  ]);
  for (const question of two.slice(1)) {
    for (const answer of question.answers) {
      const tool = present(
        MADE.find(one => one.id === answer.id),
        'MADE.find(one => one.id === answer.id)',
      );
      assert.ok(!answer.text.includes(tool.label), `${answer.text} names ${tool.label}`);
    }
  }
  /* four questions at most, whatever is answered; a field without a tool that runs here asks nothing */
  const all = helpOf(FIELDS, FIELD_TOOLS, { [FIRST]: FIELDS.map(field => field.id) });
  assert.deepEqual(
    all.map(question => question.id),
    [FIRST, 'sound', 'place', 'matter'],
  );
  const away = FIELD_TOOLS.map(one => (one.field === 'place' ? { ...one, here: false } : one));
  assert.deepEqual(
    helpOf(FIELDS, away, { [FIRST]: ['place', 'none'] }).map(question => question.id),
    [FIRST],
  );
  /* nine tools of a field are eight answers */
  const many = Array.from({ length: 9 }, (_, i) => ({ ...nth(FIELD_TOOLS, 0), id: `t${i}`, usual: false }));
  assert.equal(nth(helpOf(FIELDS, many, { [FIRST]: ['sound'] }), 1).answers.length, 8);
});

test('the answers propose the tools whose sentences were chosen, and the usual tools of a field whose question was passed (FR-012, FR-013)', () => {
  const tools = (said: Record<string, string[]>): Array<string | undefined> =>
    proposalsOfAnswers(said, FIELDS, FIELD_TOOLS).map(one => one.tool);
  /* nothing answered, or every question passed: nothing */
  assert.deepEqual(tools({}), []);
  assert.deepEqual(tools({ [FIRST]: [] }), []);
  /* a field whose question was passed proposes what is usual for it; one that has nothing usual proposes nothing */
  assert.deepEqual(tools({ [FIRST]: ['sound'] }), ['score']);
  assert.deepEqual(tools({ [FIRST]: ['matter'] }), []);
  /* what was answered comes before what is only usual, and each says its field as its reason */
  const both = proposalsOfAnswers({ [FIRST]: ['sound', 'place'], place: ['map'], sound: [] }, FIELDS, FIELD_TOOLS);
  assert.deepEqual(
    both.map(one => [one.tool, one.reasons]),
    [
      ['map', ['Places']],
      ['score', ['Sound']],
    ],
  );
  assert.deepEqual(tools({ [FIRST]: ['sound'], sound: ['tab'] }), ['tab']);
  /* an answer of a field that was not chosen, or of no tool, is nothing */
  assert.deepEqual(tools({ [FIRST]: ['sound'], place: ['map'], sound: ['nobody'] }), ['score']);
  /* the same answers, the same proposals; and with the catalogue of the build, every field with a usual tool proposes */
  const real: GuideFieldTool[] = toolsOf().map(one => ({
    id: one.id ?? '',
    label: one.label ?? '',
    about: one.about ?? '',
    keywords: one.keywords ?? [],
    here: one.here !== false,
    field: one.field ?? '',
    usual: !!one.usual,
  }));
  const fields: GuideField[] = fieldsOf().map(one => ({
    id: one.id ?? '',
    label: one.label ?? '',
    about: one.about ?? '',
  }));
  for (const field of fields.filter(one => real.some(tool => tool.field === one.id && tool.usual && tool.here))) {
    const said = { [FIRST]: [field.id] };
    assert.ok(helpOf(fields, real, said).length === 2, `${field.id} asks nothing`);
    assert.ok(proposalsOfAnswers(said, fields, real).length >= 1, `${field.id} proposes nothing`);
    assert.deepEqual(proposalsOfAnswers(said, fields, real), proposalsOfAnswers(said, fields, real));
  }
});
