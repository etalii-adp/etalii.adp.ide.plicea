/* The library of the dependencies: what is put together under each choice of a program, what is wrong in it and under
   which choice, how it is laid out, and the file that keeps it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import type { Analysis } from '../analysis';
import { dependenciesChecks } from '../checks';
import { dependenciesCalls } from '../service/calls/calls';
import { cardsOf, composed, compositionsOf } from '../composition';
import { examined, problemSaid } from '../composition/examined';
import { readAgain, readDependencies, writeDependencies, type DependenciesDocument, type Level } from '../kept';
import type { DependenciesLanguage } from '../language';
import { along } from '../arranging/layout/order';
import { laidOut } from '../arranging/layout/laid-out';
import { analysisSaid } from '../said';
import { keptBeside } from '../client/program-sheet';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { standIn } from '../../../../../../test/support/stand-in';
import { leading, nth, present } from '../../../../../core/platform/present';

const language: DependenciesLanguage = {
  id: 'test',
  name: 'Test',
  tool: 'adp/test',
  lives: { singleton: 'Singleton', scoped: 'Scoped', transient: 'Transient', unknown: 'Unknown' },
  means: { singleton: 'one', scoped: 'one a scope', transient: 'always new', unknown: 'not said' },
  service: { one: 'Interface', many: 'Interfaces', letter: 'I' },
  type: { one: 'Class', many: 'Classes' },
  ways: { constructor: 'Constructor parameter', property: 'Property', field: 'Field' },
  needs: 'nothing',
};
const LIVE = [{ switch: 'live', values: ['Yes'] }];
const SAMPLE = [{ switch: 'live', values: ['No'] }];
const type = (name: string, form: string, takes?: Analysis['types'][number]['takes']) => ({
  name: `App.${name}`,
  label: name,
  form,
  ...(takes ? { takes } : {}),
});
const registered = (
  service: string,
  by: string,
  life: Analysis['registrations'][number]['life'],
  more: Partial<Analysis['registrations'][number]> = {},
) => ({ service: `App.${service}`, type: `App.${by}`, life, how: 'type', ...more });

/* a program that reads live or from a sample: its live source needs a clock that is registered for the sample alone */
const PROGRAM: DependenciesDocument = {
  language: 'test',
  read: '2026-12-24',
  types: [
    type('Program', 'program', [{ name: 'app', type: 'App.App', by: 'asked' }]),
    type('App', 'class', [
      { name: 'source', type: 'App.ISource' },
      { name: 'rules', type: 'App.IRule', many: true },
      { name: 'title', type: 'string', value: true },
    ]),
    type('ISource', 'interface'),
    type('LiveSource', 'class', [{ name: 'clock', type: 'App.IClock', by: 'property' }]),
    type('SampleSource', 'class'),
    type('IClock', 'interface'),
    type('Clock', 'class'),
    type('IRule', 'interface'),
    type('Over', 'class'),
    type('Under', 'class'),
  ],
  registrations: [
    registered('App', 'App', 'singleton'),
    registered('ISource', 'LiveSource', 'scoped', { when: LIVE }),
    registered('ISource', 'SampleSource', 'singleton', { when: SAMPLE }),
    registered('IClock', 'Clock', 'singleton', { when: SAMPLE }),
    registered('IRule', 'Over', 'transient'),
    registered('IRule', 'Under', 'transient'),
  ],
  roots: [{ type: 'App.Program' }],
  switches: [
    {
      id: 'live',
      label: 'Live',
      code: 'args.Contains("--live")',
      values: [
        { id: 'Yes', label: 'Yes' },
        { id: 'No', label: 'No' },
      ],
    },
  ],
  notes: [],
  places: [],
};
const cards = cardsOf(PROGRAM);
const labelOf = (id: string): string => cards.get(id)?.label ?? id;

test('a choice of the program puts together what is registered under it, and nothing of the other', () => {
  assert.deepEqual(compositionsOf(PROGRAM.switches), [{ live: 'Yes' }, { live: 'No' }]);
  const used = (live: string): string[] => [...composed(PROGRAM, cards, { live }).used].map(labelOf).sort();
  assert.deepEqual(used('Yes'), ['App', 'LiveSource', 'Over', 'Program', 'Under']);
  assert.deepEqual(used('No'), ['App', 'Over', 'Program', 'SampleSource', 'Under']);
});

test('of an if on two switches and its else, one answers in every combination, and both while they are open', () => {
  const [live, debug] = leading(
    ['live', 'debug'].map(id => ({ id, label: id, values: nth(PROGRAM.switches, 0).values })),
    2,
  );
  const yes = (id: string) => ({ switch: id, values: ['Yes'] });
  const no = (id: string) => ({ switch: id, values: ['No'] });
  const program: Analysis = {
    types: [
      type('App', 'class', [{ name: 'run', type: 'App.IRun' }]),
      type('IRun', 'interface'),
      type('DebugRun', 'class'),
      type('Run', 'class'),
    ],
    registrations: [
      registered('App', 'App', 'singleton'),
      registered('IRun', 'DebugRun', 'singleton', { when: [yes('live'), yes('debug')] }),
      registered('IRun', 'Run', 'singleton', { when: [{ any: [[no('live')], [no('debug')]] }] }),
    ],
    roots: [{ type: 'App.App' }],
    switches: [live, debug],
    notes: [],
  };
  const all = cardsOf(program);
  const used = (pick: Record<string, string>): string[] =>
    [...composed(program, all, pick).used].map(id => all.get(id)?.label ?? id).filter(one => one !== 'App');
  assert.deepEqual(
    compositionsOf(program.switches).map(pick => used(pick)),
    [['DebugRun'], ['Run'], ['Run'], ['Run']],
  );
  assert.deepEqual(used({}).sort(), ['DebugRun', 'Run']);
  assert.deepEqual(used({ live: 'No' }), ['Run']);
});

test('what is wrong is said with the choice it goes wrong under, and what is fine under another is not', () => {
  const found = examined(PROGRAM, cards, language.lives);
  const said = found.problems
    .filter(one => one.severity !== 'info')
    .map(one => `${one.severity}: ${problemSaid(one, PROGRAM, found)}`);
  assert.equal(said.length, 2, said.join('\n'));
  assert.match(said.join('\n'), /error: .*IClock/);
  assert.match(said.join('\n'), /warning: .*App.*LiveSource/i);
  assert.ok(
    said.every(one => /live/i.test(one)),
    said.join('\n'),
  );
  /* the same as the Problems have it, of the text of the file */
  const listed: unknown = dependenciesChecks(language)(standIn({ text: writeDependencies(PROGRAM) }));
  assert.deepEqual((listed as ReadonlyArray<{ severity: string }>).map(one => one.severity).sort(), [
    'error',
    'warning',
  ]);
});

test('classes that need each other are said once, as the circle they are', () => {
  const circle: Analysis = {
    ...PROGRAM,
    types: [type('A', 'class', [{ name: 'b', type: 'App.B' }]), type('B', 'class', [{ name: 'a', type: 'App.A' }])],
    registrations: [registered('A', 'A', 'singleton'), registered('B', 'B', 'singleton')],
    roots: [{ type: 'App.A' }],
    switches: [],
  };
  const found = examined(circle, cardsOf(circle), language.lives);
  const errors = found.problems.filter(one => one.severity === 'error');
  assert.equal(errors.length, 1);
  assert.match(problemSaid(nth(errors, 0), circle, found), /A.*B/);
});

test('every level lays the program out from left to right, with nothing over anything else', () => {
  for (const level of ['interfaces', 'both', 'classes'] satisfies Level[]) {
    const laid = laidOut(PROGRAM, level, []);
    const boxes = [...laid.frames, ...[...laid.cards.values()].filter(one => one.frame === undefined)];
    for (const [at, one] of boxes.entries()) {
      assert.ok(
        one.x >= 0 && one.y >= 0 && one.x + one.width <= laid.width && one.y + one.height <= laid.height,
        level,
      );
      for (const other of boxes.slice(at + 1)) {
        const apart =
          one.x + one.width <= other.x ||
          other.x + other.width <= one.x ||
          one.y + one.height <= other.y ||
          other.y + other.height <= one.y;
        assert.ok(apart, `${level}: two of them lie over each other`);
      }
    }
    assert.ok(laid.lines.length > 0, level);
  }
});

test('with only what a choice uses, the rest leaves no gap, no frame and no or behind', () => {
  const labels = (pick: Record<string, string>): string[] =>
    [...laidOut(PROGRAM, 'both', [], pick).cards.values()].map(one => one.card.label).sort();
  assert.deepEqual(labels({ live: 'No' }), ['App', 'Over', 'Program', 'SampleSource', 'Under']);
  const whole = laidOut(PROGRAM, 'both');
  const sample = laidOut(PROGRAM, 'both', [], { live: 'No' });
  assert.deepEqual(
    [whole.frames.map(one => one.all).sort(), sample.frames.map(one => one.all)],
    [[false, true], [true]],
  );
  assert.ok(sample.height < whole.height && sample.width <= whole.width);
  /* a card that is moved in the one picture stays where it was in the other */
  const app = [...cards.keys()].find(id => labelOf(id) === 'App') ?? '';
  const places = [{ level: 'both' as const, card: app, x: 700, y: 900, used: { live: 'No' } }];
  assert.equal(laidOut(PROGRAM, 'both', places, { live: 'No' }).cards.get(app)?.y, 900);
  assert.deepEqual(laidOut(PROGRAM, 'both', places).cards.get(app), whole.cards.get(app));
  assert.deepEqual(readDependencies(writeDependencies({ ...PROGRAM, places })).document.places, places);
});

test('the lines of a card that is moved keep the style of the others, wherever it is put', () => {
  const app = [...cards.keys()].find(id => labelOf(id) === 'App') ?? '';
  for (const [x, y] of [
    [300, 400],
    [1500, 20],
    [0, 700],
  ] as const) {
    const laid = laidOut(PROGRAM, 'both', [{ level: 'both', card: app, x, y }]);
    assert.ok(laid.lines.some(line => line.from === app));
    for (const line of laid.lines) {
      assert.doesNotMatch(line.d, /C/, 'a line that curves');
    }
  }
  /* what leads back goes around, and arrives from the left as any other */
  const back = along({ x: 500, y: 10 }, { x: 100, y: 300 }, [], 150);
  assert.deepEqual(
    back.map(one => [one.x, one.y]),
    [
      [500, 10],
      [520, 10],
      [520, 150],
      [80, 150],
      [80, 300],
      [100, 300],
    ],
  );
});

test('the file has an entry to a line, is read back as it was, and says what of it cannot be read', () => {
  const written = writeDependencies(PROGRAM);
  assert.deepEqual(readDependencies(written), { document: PROGRAM, wrong: [] });
  assert.equal(written.split('\n').filter(line => line.startsWith('  - {')).length, 10 + 6 + 1 + 1);
  const { document, wrong } = readDependencies('language: test\ntypes:\n  - { label: Nameless }\nswitches: 3\n');
  assert.deepEqual([document.types, document.switches], [[], []]);
  assert.equal(wrong.length, 2, wrong.join('\n'));
  assert.equal(readDependencies('types: [').wrong.length, 1);
  assert.deepEqual(readDependencies('').wrong, []);
});

test('reading the source again keeps where a person put the cards that are still there', () => {
  const places = [
    { level: 'both', card: nth([...cards.keys()], 1), x: 10, y: 20 },
    { level: 'both', card: 'gone', x: 1, y: 2 },
  ] as const;
  const { language: _, read: __, places: ___, ...analysis } = PROGRAM;
  const now = readAgain({ ...PROGRAM, places }, 'test', analysis, '2026-12-25', one => new Set(cardsOf(one).keys()));
  assert.deepEqual(now.places, [places[0]]);
});

test('the agent is told what answers under a choice, and which switches there are where it names one that is none', () => {
  const said = analysisSaid(PROGRAM, language, [{ switch: 'Live', value: 'No' }]);
  assert.match(said, /SampleSource/);
  assert.throws(() => analysisSaid(PROGRAM, language, [{ switch: 'Color', value: 'No' }]), /Live/);
});

test('the agent says where the cards stand, moves them, arranges them again and refreshes the diagram', async () => {
  /* a program of its own, as the file and the reader have it: nothing in it is shared between two entries */
  const program = JSON.parse(JSON.stringify(PROGRAM)) as DependenciesDocument;
  const files: Record<string, string> = { 'app/.dependencies.adp': writeDependencies(program) };
  const labels: string[] = [];
  const host = standIn<ToolServiceHost>({
    keeps: 'app/.dependencies.adp',
    where: { root: '/', file: '/app' },
    offered: { processes: true },
    text: (address: string) => Promise.resolve(files[address]),
    rewrite: (label: string, texts: Record<string, string>) => {
      labels.push(label);
      Object.assign(files, texts);
      return Promise.resolve();
    },
  });
  const { language: _, read: _read, places: _places, ...source } = program;
  const calls = dependenciesCalls(language, () => Promise.resolve(source));
  const run = async (name: string, args: Record<string, unknown> = {}, on = host): Promise<string> =>
    present(calls[name], 'calls[name]').agent?.said(await present(calls[name], 'calls[name]').run(args, on), args) ??
    '';
  const kept = (): DependenciesDocument =>
    readDependencies(present(files['app/.dependencies.adp'], "files['app/.dependencies.adp']")).document;

  assert.match(await run('read_places'), /- App: x \d+, y \d+/);
  assert.match(await run('move_cards', { cards: [{ card: 'app', x: 500.4, y: 40 }] }), /App: x 500, y 40/);
  assert.match(await run('read_places'), /- App: x 500, y 40/);
  assert.doesNotMatch(await run('read_places', { level: 'classes' }), /x 500, y 40/);
  /* a card in a frame moves its frame, and the picture with only what a choice uses has places of its own */
  const live = { only_used: true, choices: [{ switch: 'Live', value: 'yes' }] };
  await run('move_cards', { cards: [{ card: 'Under', x: 7, y: 9 }], ...live });
  assert.deepEqual(nth(kept().places, 1).used, { live: 'Yes' });
  assert.match(await run('read_places', live), /IRule \(Over, Under\): x 7, y 9/);
  await assert.rejects(run('read_places', { choices: live.choices }), /only with only_used/);
  await assert.rejects(run('move_cards', { cards: [{ card: 'Nothing', x: 0, y: 0 }] }), /no card called Nothing/);

  assert.match(await run('arrange', live), /1 moved card stands/);
  assert.match(await run('arrange'), /1 moved card stands/);
  assert.match(await run('arrange'), /already/);
  assert.deepEqual(kept().places, []);
  assert.match(await run('refresh'), /as it was read on 2026-12-24/);
  assert.deepEqual(labels.length, 4);
  await assert.rejects(run('read_places', {}, { ...host, keeps: 'other/.dependencies.adp' }), /not calculated yet/);
});

test('notes put beside the cards are kept in the file and through a reading, and the agent adds and changes them', async () => {
  const program = structuredClone(PROGRAM);
  const files: Record<string, string> = { 'app/.dependencies.adp': writeDependencies(program) };
  assert.doesNotMatch(present(files['app/.dependencies.adp'], 'the file'), /freeNotes/, 'none is written as none');
  const host = standIn<ToolServiceHost>({
    keeps: 'app/.dependencies.adp',
    where: { root: '/', file: '/app' },
    offered: { processes: true },
    text: (address: string) => Promise.resolve(files[address]),
    rewrite: (_: string, texts: Record<string, string>) => {
      Object.assign(files, texts);
      return Promise.resolve();
    },
  });
  const { language: _, read: _read, places: _places, ...source } = program;
  const calls = dependenciesCalls(language, () => Promise.resolve(source));
  const run = (name: string, args: Record<string, unknown> = {}): Promise<unknown> =>
    Promise.resolve(present(calls[name], name).run(args, host));
  const kept = (): DependenciesDocument =>
    readDependencies(present(files['app/.dependencies.adp'], 'the file')).document;

  assert.equal(await run('read_notes'), 'There are no notes.');
  await run('add_note', { text: 'Why **two**?\n- [ ] "Ask": the team', x: 4, y: -200 });
  const [note] = leading(present(kept().freeNotes, 'the notes'), 1);
  assert.deepEqual([note.text, note.x, note.y, note.author], ['Why **two**?\n- [ ] "Ask": the team', 4, -200, 'Agent']);
  assert.match(String(await run('read_notes')), /at 4, -200.*Why/);
  await run('refresh');
  assert.deepEqual(kept().freeNotes, [note], 'reading the source again keeps it');
  await run('change_note', { note: note.id, colour: 'red' });
  assert.equal(present(kept().freeNotes, 'the notes')[0]?.colour, 'red');
  await run('remove_note', { note: note.id });
  assert.equal(files['app/.dependencies.adp'], writeDependencies(kept()));
  assert.doesNotMatch(present(files['app/.dependencies.adp'], 'the file'), /freeNotes/);
});

test('a source file is opened by its path from the root of the project, also of a project with a folder of its own', () => {
  const root = standIn<Item>({ id: 'root', kind: 'solution', children: [] });
  const program = standIn<Item>({ id: 'program', kind: 'netproj', children: [], parent: root });
  const host = (addresses: Record<string, string>): ToolHost =>
    standIn<ToolHost>({
      hierarchy: standIn<ToolHost['hierarchy']>({
        addressOf: (_: Item, to: Item) => present(addresses[to.id], 'an address'),
        kind: () => standIn<ReturnType<ToolHost['hierarchy']['kind']>>({ stored: '' }),
      }),
    });

  assert.equal(keptBeside(host({ root: 'cafe', program: 'cafe/bookings' }), program).folder, 'bookings');
  assert.equal(keptBeside(host({ root: '', program: 'bookings' }), program).folder, 'bookings');
});
