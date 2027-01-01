/* What a person and the agent change of the documents of the generic designers: the form, what is checked row by row and
   the diagram of steps, each by the same functions; and how each is shared with others. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../../../../../test/support/no-page';
import { sharedFormOf } from '../../../collaborate/0.0.1/service/public';
import { present } from '../../../../../core/platform/present';
import { yamlForm } from '../../../../../core/disk/yaml-document';
import type { AgentForm } from '../../../../../core/platform/service/agent';
import type { Shared, SharedForm } from '../../../../../core/platform/service/sharing';
import { emptyCheck, type CheckDocument } from '../check/document';
import * as rows from '../check/edits';
import { emptyFlow, type FlowDocument } from '../flow/document';
import * as steps from '../flow/edits';
import { emptyForm, type FormDocument } from '../form/document';
import * as form from '../form/edits';
import { checkAgent, flowAgent, formAgent, formChecks } from '../public';

const formFile = yamlForm<FormDocument>({ identified: false, empty: emptyForm });
const checkFile = yamlForm<CheckDocument>({ identified: false, empty: emptyCheck });
const flowFile = yamlForm<FlowDocument>({ identified: false, empty: emptyFlow });

const agentForm = (): FormDocument => ({
  sections: [
    [
      'Agent',
      [
        ['Model', 'sel', 'Large'],
        ['Tools', 'chips', ['Search', 'Notify']],
      ],
    ],
    ['Limits', [['Hands over', 'tog', true]]],
  ],
});

test('a form gets sections and settings, and a setting keeps its value as far as another kind can hold it', async () => {
  const doc = emptyForm();
  const made = form.addField(doc, form.fieldOf('Tools', 'text', 'Search, Notify'));
  assert.deepEqual([made, doc.sections.at(0)?.[0]], ['f.0.0', 'General']);
  form.setKind(doc, made, 'chips');
  assert.deepEqual(doc.sections.at(0)?.[1].at(0), ['Tools', 'chips', ['Search', 'Notify']]);
  form.setKind(doc, made, 'text');
  assert.equal(doc.sections.at(0)?.[1].at(0)?.[2], 'Search, Notify');
  form.setKind(doc, made, 'sel');
  form.setChoices(doc, made, ['One', ' Two ', 'One', '']);
  form.setValue(doc, made, 'Two');
  assert.deepEqual(doc.sections.at(0)?.[1].at(0), ['Tools', 'sel', 'Two', ['One', 'Two']]);
  assert.deepEqual(await formChecks({ text: '', document: doc }), []);
  form.rename(doc, made, '  ');
  assert.equal(doc.sections.at(0)?.[1].at(0)?.[0], 'Tools', 'an empty name is not taken');
});

test('a setting moves through the whole form, and a section goes with its settings', () => {
  const doc = agentForm();
  assert.equal(form.move(doc, 'f.1.0', -1), 'f.0.2');
  assert.equal(form.move(doc, 'f.0.2', 1), 'f.1.0');
  assert.equal(form.move(doc, 'f.0.0', -1), 'f.0.0', 'the first one stays');
  assert.equal(form.move(doc, 's.1', -1), 's.0');
  assert.deepEqual(
    doc.sections.map(([title]) => title),
    ['Limits', 'Agent'],
  );
  form.removeAll(doc, ['s.0', 'f.1.1']);
  assert.deepEqual(doc.sections, [['Agent', [['Model', 'sel', 'Large']]]]);
});

test('a checklist gets rows that were not run, and a new run takes every result away', () => {
  const doc = emptyCheck();
  rows.addRow(doc, 'Opens');
  rows.addRow(doc, 'Closes', 'QA');
  assert.equal(rows.addRow(doc, 'Saves', '', 'r.0'), 'r.1', 'behind the one that is chosen');
  rows.setRow(doc, 'r.0', { result: 'Passed', what: '' });
  assert.deepEqual(doc.rows[0], ['Opens', 'Passed', '']);
  assert.equal(rows.tally(doc), '1 passed, 0 failed, 2 not run');
  rows.newRun(doc, rows.runSaid(new Date(2027, 0, 1, 9, 5)));
  assert.equal(rows.tally(doc), '0 passed, 0 failed, 3 not run');
  assert.equal(doc.lastRun, 'started 2027-01-01 09:05');
  rows.removeRows(doc, ['r.0', 'r.2']);
  assert.deepEqual(doc.rows, [['Saves', 'Not run', '']]);
});

test('a step goes behind another on a free place, and its arrows go with it', () => {
  const doc = emptyFlow();
  const [read, check] = [steps.addStep(doc, 'Source', { name: 'Read' }), steps.addStep(doc, 'Validate')];
  const other = steps.addStep(doc, 'Sink', { name: 'Write', after: read });
  assert.deepEqual(
    doc.nodes.map(({ n, x, y }) => [n, x, y]),
    [
      ['Read', 0, 0],
      ['New validate', 1, 0],
      ['Write', 1, 1],
    ],
  );
  assert.deepEqual(doc.edges, [
    [0, 1],
    [0, 2],
  ]);
  assert.equal(steps.connect(doc, read, check), undefined, 'there is one already');
  assert.equal(steps.connect(doc, check, check), undefined);
  assert.equal(steps.connect(doc, check, other), 2);
  steps.setStep(doc, check, { retries: 3, onError: 'Stop' });
  steps.setStep(doc, check, { onError: '' });
  assert.deepEqual([doc.nodes[check]?.retries, doc.nodes[check]?.onError], [3, undefined]);
  steps.removeElements(doc, ['n.0']);
  assert.deepEqual(doc.edges, [[0, 1]], 'the arrow between the two that stay, by their new places');
});

/* what the agent's function of a name makes of a document, which it leaves as it was */
function asked<D>(agent: AgentForm<D>, doc: D, name: string, args: Record<string, unknown>): D {
  const before = JSON.stringify(doc);
  const done = agent.functions.find(one => one.name === name)?.run(doc, args);
  assert.equal(JSON.stringify(doc), before, `${name} changed the document it was given`);
  assert.ok(done?.document, `${name} changed nothing`);
  return done.document;
}

test('the agent fills a form in, and is refused what a kind of setting cannot hold', () => {
  const agent = formAgent({ name: 'form', about: '', file: formFile });
  let doc = asked(agent, agentForm(), 'set_setting', { setting: 'hands over', value: 'no' });
  doc = asked(agent, doc, 'add_setting', {
    section: 'Limits',
    name: 'Tone',
    kind: 'sel',
    value: 'Calm',
    choices: ['Calm', 'Brisk'],
  });
  assert.deepEqual(doc.sections.at(1)?.[1], [
    ['Hands over', 'tog', false],
    ['Tone', 'sel', 'Calm', ['Calm', 'Brisk']],
  ]);
  assert.match(agent.describe(doc), /"Tone" \(sel; choices: Calm, Brisk\): Calm/);
  const refused: Array<[string, Record<string, unknown>, RegExp]> = [
    ['set_setting', { setting: 'Hands over', value: 'perhaps' }, /"yes" or "no"/],
    ['set_setting', { setting: 'Tone', value: 'Loud' }, /none of its choices/],
    ['set_setting', { setting: 'Colour' }, /No setting is called "Colour"/],
    ['add_setting', { section: 'Limits', name: 'tone', kind: 'text' }, /already/],
    ['add_setting', { section: 'Limits', name: 'Set', kind: 'ref', value: 'Golden set' }, /item_id/],
    ['add_section', { title: 'limits' }, /already/],
  ];
  for (const [name, args, why] of refused) {
    assert.throws(() => asked(agent, doc, name, args), why);
  }
});

test('the agent writes a checklist and a diagram of steps', () => {
  const list = checkAgent({ name: 'list', about: '', file: checkFile });
  let suite = asked(list, emptyCheck(), 'add_rows', {
    rows: [{ what: 'Opens' }, { what: 'Opens' }, { what: 'Saves', owner: 'QA' }],
  });
  suite = asked(list, suite, 'set_row', { row: 'saves', result: 'Failed' });
  suite = asked(list, suite, 'move_row', { row: 'Saves', to: 1 });
  assert.deepEqual(suite.rows, [
    ['Saves', 'Failed', 'QA'],
    ['Opens', 'Not run', ''],
  ]);

  const diagram = flowAgent({ name: 'flow', about: '', file: flowFile, types: ['Source', 'Sink'] });
  let doc = asked(diagram, emptyFlow(), 'add_step', { name: 'Read', type: 'Source' });
  doc = asked(diagram, doc, 'add_step', { name: 'Write', type: 'Sink', after: 'Read', timeout: '5 min' });
  assert.deepEqual(doc.edges, [[0, 1]]);
  assert.match(diagram.describe(doc), /"Read" \(Source.*leads to "Write"/);
  assert.throws(() => asked(diagram, doc, 'connect_steps', { from: 'Read', to: 'Write' }), /already/);
  doc = asked(diagram, doc, 'disconnect_steps', { from: 'Read', to: 'Write' });
  assert.deepEqual(doc.edges, []);
});

/* what two people make of one document, each from what it was: the objects that the first changed or added, where the
   second did not change them, go with those of the second, as the host takes them */
function both<D>(form: SharedForm, doc: D, first: (doc: D) => void, second: (doc: D) => void): unknown {
  const was = form.sharedOf(doc);
  const after = (change: (doc: D) => void): Shared => {
    const own = structuredClone(doc);
    change(own);
    return form.sharedOf(own, was);
  };
  const [one, other] = [after(first), after(second)];
  const line = (shared: Shared, id: string): string | undefined => {
    const found = shared.objects.find(object => object.id === id);
    return found && form.lines.lineOf(found);
  };
  const objects = other.objects
    .filter(({ id }) => line(one, id) !== undefined || line(was, id) === undefined)
    .map(
      object => one.objects.find(own => own.id === object.id && line(was, own.id) === line(other, own.id)) ?? object,
    );
  const added = one.objects.filter(({ id }) => line(was, id) === undefined);
  const shared = { objects: [...objects, ...added] };
  return form.docOf(form.lines.settled?.(shared) ?? shared);
}
const formOf = (kind: string): SharedForm => present(sharedFormOf(kind), kind);

test('two people who change one form, checklist or diagram of steps at once both keep their change', () => {
  assert.deepEqual(
    both(
      formOf('ai-agent'),
      agentForm(),
      doc => {
        form.setValue(doc, 'f.0.0', 'Small');
      },
      doc => {
        form.setValue(doc, 'f.1.0', 'no');
      },
    ),
    {
      sections: [
        [
          'Agent',
          [
            ['Model', 'sel', 'Small'],
            ['Tools', 'chips', ['Search', 'Notify']],
          ],
        ],
        ['Limits', [['Hands over', 'tog', false]]],
      ],
    },
  );
  const suite: CheckDocument = {
    rows: [
      ['Opens', 'Not run', ''],
      ['Saves', 'Not run', ''],
    ],
    lastRun: 'never',
  };
  assert.deepEqual(
    both(
      formOf('quality-test-suite'),
      suite,
      doc => {
        rows.setRow(doc, 'r.0', { result: 'Passed' });
      },
      doc => {
        rows.setRow(doc, 'r.1', { result: 'Failed' });
      },
    ),
    {
      rows: [
        ['Opens', 'Passed', ''],
        ['Saves', 'Failed', ''],
      ],
      lastRun: 'never',
    },
  );
  const line = emptyFlow();
  const read = steps.addStep(line, 'Source', { name: 'Read' });
  const write = steps.addStep(line, 'Sink', { name: 'Write', after: read });
  const merged = both(
    formOf('data-pipeline'),
    line,
    doc => {
      steps.removeElements(doc, ['n.0']);
    },
    doc => {
      steps.setStep(doc, write, { retries: 2 });
    },
  ) as FlowDocument;
  assert.deepEqual([merged.nodes.map(step => [step.n, step.retries]), merged.edges], [[['Write', 2]], []]);
});
