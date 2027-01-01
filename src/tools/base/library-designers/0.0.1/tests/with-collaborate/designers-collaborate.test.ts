/* How the documents of the generic designers are shared with others: two people who change one form, checklist or diagram
   of steps at once both keep their change. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../../../../../../test/support/no-page';
import { sharedFormOf } from '../../../../collaborate/0.0.1/service/public';
import { present } from '../../../../../../core/platform/present';
import type { Shared, SharedForm } from '../../../../../../core/platform/service/sharing';
import type { CheckDocument } from '../../check/document';
import * as rows from '../../check/edits';
import { emptyFlow, type FlowDocument } from '../../flow/document';
import * as steps from '../../flow/edits';
import type { FormDocument } from '../../form/document';
import * as form from '../../form/edits';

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
