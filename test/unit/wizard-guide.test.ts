/* What a description becomes in the New Project wizard (etalii.adp spec 127, contracts/proposals.md): the tools that fit
   it, each with the typed words that made it fit, in an order that is always the same. The rules are held with tools
   made up here; the twenty descriptions that were written beforehand are held against the tools of the build. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { questions as questionsOf, tools as toolsOf } from '../../src/core/service/common/catalogue/wizard';
import { proposalsOf, type GuideChoice, type GuideTool } from '../../src/core/client/wizard/wizard-guide';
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
  const [first] = proposalsOf('Sheet  MUSIC, in notation', MADE, []);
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
  assert.deepEqual(proposalsOf('a script in Python', MADE, CHOICES)[0].reasons, ['python']);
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
