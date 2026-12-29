/* The operations of a knowledge table (spec 098, FR-012, FR-015 to FR-021, FR-030): one function a gesture of the
   definition's "Gestures and operations" (definitions/designers/knowledge.md, knowledge.des), each compared here with
   what the definition says the gesture leaves. An operation that is refused changes nothing and says why. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PROJECT,
  type KnowledgeTableDocument,
  type TableCell,
  type TablePropertyKind,
  type TableView,
} from '../document';
import * as on from '../format/operations';
import { nth, present } from '../../../../../core/platform/present';
import type { Named } from '../format/query/values';

/* a table of risks: a view with nothing of its own, and one with everything a view can have */
const risks = (): KnowledgeTableDocument => ({
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    {
      id: 'severity',
      name: 'Severity',
      type: 'selection',
      options: [
        { id: 'high', name: 'High', colour: 'red' },
        { id: 'low', name: 'Low' },
      ],
    },
    { id: 'chance', name: 'Chance in 5', type: 'number' },
    { id: 'handled', name: 'Handled', type: 'checkbox' },
  ],
  views: [
    { id: 'all', name: 'All risks' },
    {
      id: 'open',
      name: 'Open risks',
      columns: [{ property: 'chance', width: 96 }],
      sorts: [{ property: 'severity' }, { property: 'chance', direction: 'descending' }],
      filterMatch: 'any',
      filter: [
        { property: 'handled', operator: 'is-not-checked' },
        {
          match: 'all',
          conditions: [
            { property: 'chance', operator: 'at-least', number: 3 },
            { match: 'any', conditions: [{ property: 'severity', operator: 'is', option: 'high' }] },
          ],
        },
      ],
      groupBy: 'severity',
      hideEmptyGroups: true,
      freeze: 'name',
      groupOrder: ['low', 'high'],
      hiddenGroups: ['none'],
      collapsed: ['low'],
    },
  ],
  rows: [{ id: 'no-tariff', cells: [{ property: 'name', text: 'No tariff by the hour' }] }],
});
const view = (doc: KnowledgeTableDocument, id: string): TableView => {
  const found = doc.views.find(one => one.id === id);
  assert.ok(found, `the view ${id} is in the table`);
  return found;
};
const ids = (doc: KnowledgeTableDocument): string[] => doc.views.map(one => one.id);
/* an operation that is refused: it says why, and the table is as it was */
function refused(by: (doc: KnowledgeTableDocument) => on.Outcome, why: string, of = risks()): void {
  const was = structuredClone(of);
  assert.deepEqual(by(of), { refused: why });
  assert.deepEqual(of, was);
}
const GONE = 'That is no longer in the table.';
/* what an operation made: a new ShortGuid (src/core/platform/ids.ts) */
function made(outcome: on.Outcome): string {
  assert.ok('made' in outcome && outcome.made, JSON.stringify(outcome));
  assert.match(outcome.made, /^[0-9a-z]{25}$/);
  return outcome.made;
}

test('addView: a new view with no settings, after the others, made the one the table is left in', () => {
  const doc = risks();
  const view3 = made(on.addView(doc));
  assert.deepEqual(doc.views[2], { id: view3, name: 'View 3' });
  assert.equal(doc.activeView, view3);
  const view4 = made(on.addView(doc, 'Handled'));
  assert.deepEqual(doc.views[3], { id: view4, name: 'Handled' });
  assert.equal(doc.activeView, view4);
  /* an id and a name the table has already are not given a second time */
  doc.views.push({ id: 'view6', name: 'View 6' });
  const view7 = made(on.addView(doc));
  assert.equal(view(doc, view7).name, 'View 7');
});

test('renameView: the name, and nothing else; a view keeps a name', () => {
  const doc = risks();
  const was = structuredClone(view(doc, 'open'));
  assert.deepEqual(on.renameView(doc, 'open', '  Risks nobody handles '), {});
  assert.deepEqual(view(doc, 'open'), { ...was, name: 'Risks nobody handles' });
  refused(doc => on.renameView(doc, 'open', '  '), 'A view has a name.');
  refused(doc => on.renameView(doc, 'gone', 'Other'), GONE);
});

test('duplicateView: the copy holds every setting of the original, after it, and the table stays in its view', () => {
  const doc = risks();
  const original = structuredClone(view(doc, 'open'));
  const view3 = made(on.duplicateView(doc, 'all'));
  assert.deepEqual(ids(doc), ['all', view3, 'open']);
  assert.deepEqual(view(doc, view3), { id: view3, name: 'All risks copy' });
  const view4 = made(on.duplicateView(doc, 'open'));
  assert.deepEqual(ids(doc), ['all', view3, 'open', view4]);
  assert.deepEqual(view(doc, view4), { ...original, id: view4, name: 'Open risks copy' });
  assert.equal(doc.activeView, undefined);
  /* the copy is its own: what changes in it does not change the original */
  on.removeSort(doc, view4, 0);
  on.removeCondition(doc, view4, [1, 1, 0]);
  on.unsetGroup(doc, view4, 'collapsed', 'low');
  assert.deepEqual(view(doc, 'open'), original);
  refused(doc => on.duplicateView(doc, 'gone'), GONE);
});

test('deleteView: refused on the only view; the table is left in the first other view when it was in this one', () => {
  const doc = risks();
  on.switchView(doc, 'open');
  assert.deepEqual(on.deleteView(doc, 'open'), {});
  assert.deepEqual(ids(doc), ['all']);
  assert.equal(doc.activeView, undefined);
  refused(doc => on.deleteView(doc, 'all'), 'A table keeps at least one view.', doc);

  /* the first view goes while the table is in it: it is in the view that is first then */
  const first = risks();
  const view3 = made(on.addView(first));
  on.switchView(first, 'all');
  assert.deepEqual(on.deleteView(first, 'all'), {});
  assert.deepEqual(ids(first), ['open', view3]);
  assert.equal(first.activeView, undefined);

  /* a view the table is not in goes: it stays in its view, which is written when it is not the first */
  const other = risks();
  const added = made(on.addView(other));
  assert.deepEqual(on.deleteView(other, 'open'), {});
  assert.equal(other.activeView, added);
  on.deleteView(other, 'all');
  assert.equal(other.activeView, undefined);
  refused(doc => on.deleteView(doc, 'gone'), GONE);
});

test('moveView: after another view, or first; the table stays in the view it was in', () => {
  const doc = risks();
  const view3 = made(on.addView(doc));
  on.switchView(doc, 'all');
  assert.deepEqual(on.moveView(doc, view3), {});
  assert.deepEqual(ids(doc), [view3, 'all', 'open']);
  /* the table was in its first view, which is written now that another is first */
  assert.equal(doc.activeView, 'all');
  assert.deepEqual(on.moveView(doc, view3, 'open'), {});
  assert.deepEqual(ids(doc), ['all', 'open', view3]);
  assert.equal(doc.activeView, undefined);
  assert.deepEqual(on.moveView(doc, 'all', 'open'), {});
  assert.deepEqual(ids(doc), ['open', 'all', view3]);
  assert.equal(doc.activeView, 'all');
  /* where it is already, nothing moves */
  const was = structuredClone(doc);
  assert.deepEqual(on.moveView(doc, 'open'), {});
  assert.deepEqual(on.moveView(doc, 'all', 'open'), {});
  assert.deepEqual(on.moveView(doc, 'all', 'all'), {});
  assert.deepEqual(doc, was);
  refused(doc => on.moveView(doc, 'gone'), GONE);
  refused(doc => on.moveView(doc, 'all', 'gone'), GONE);
});

test('switchView: the view the table is left in is kept with it, and written when it is not the first', () => {
  const doc = risks();
  assert.deepEqual(on.switchView(doc, 'open'), {});
  assert.equal(doc.activeView, 'open');
  assert.equal(on.activeView(doc), 'open');
  assert.deepEqual(on.switchView(doc, 'all'), {});
  assert.equal('activeView' in doc, false);
  assert.equal(on.activeView(doc), 'all');
  /* a table that names a view that is gone is in its first */
  doc.activeView = 'gone';
  assert.equal(on.activeView(doc), 'all');
  refused(doc => on.switchView(doc, 'gone'), GONE);
});

test('addSort, setSortDirection, moveSort, removeSort: the sorts of a view, the first first', () => {
  const doc = risks();
  assert.deepEqual(on.addSort(doc, 'all', 'chance'), {});
  assert.deepEqual(on.addSort(doc, 'all', 'severity', 'descending'), {});
  assert.deepEqual(on.addSort(doc, 'all', 'handled', 'ascending'), {});
  assert.deepEqual(view(doc, 'all').sorts, [
    { property: 'chance' },
    { property: 'severity', direction: 'descending' },
    { property: 'handled' },
  ]);
  assert.deepEqual(on.setSortDirection(doc, 'all', 0, 'descending'), {});
  assert.deepEqual(on.setSortDirection(doc, 'all', 1, 'ascending'), {});
  assert.deepEqual(view(doc, 'all').sorts, [
    { property: 'chance', direction: 'descending' },
    { property: 'severity' },
    { property: 'handled' },
  ]);
  /* after another sort, or first */
  assert.deepEqual(on.moveSort(doc, 'all', 0, 2), {});
  assert.deepEqual(
    view(doc, 'all').sorts?.map(sort => sort.property),
    ['severity', 'handled', 'chance'],
  );
  assert.deepEqual(on.moveSort(doc, 'all', 1), {});
  assert.deepEqual(
    view(doc, 'all').sorts?.map(sort => sort.property),
    ['handled', 'severity', 'chance'],
  );
  assert.deepEqual(on.moveSort(doc, 'all', 2, 0), {});
  assert.deepEqual(
    view(doc, 'all').sorts?.map(sort => sort.property),
    ['handled', 'chance', 'severity'],
  );
  assert.deepEqual(on.removeSort(doc, 'all', 1), {});
  assert.deepEqual(on.removeSort(doc, 'all', 0), {});
  assert.deepEqual(view(doc, 'all').sorts, [{ property: 'severity' }]);
  assert.deepEqual(on.removeSort(doc, 'all', 0), {});
  /* a view without a sort has no list of them */
  assert.deepEqual(view(doc, 'all'), { id: 'all', name: 'All risks' });

  refused(doc => on.addSort(doc, 'all', 'gone'), GONE);
  refused(doc => on.addSort(doc, 'gone', 'chance'), GONE);
  refused(doc => on.setSortDirection(doc, 'open', 2, 'descending'), GONE);
  refused(doc => on.moveSort(doc, 'open', 2), GONE);
  refused(doc => on.moveSort(doc, 'open', 0, 2), GONE);
  refused(doc => on.removeSort(doc, 'all', 0), GONE);
});

test('addCondition: a condition with its comparison and the value under its key, in a view or in a group', () => {
  const doc = risks();
  assert.deepEqual(on.addCondition(doc, 'all', [], { property: 'chance', operator: 'at-least', number: 3 }), {});
  assert.deepEqual(on.addCondition(doc, 'all', [], { property: 'handled', operator: 'is-checked' }), {});
  assert.deepEqual(view(doc, 'all').filter, [
    { property: 'chance', operator: 'at-least', number: 3 },
    { property: 'handled', operator: 'is-checked' },
  ]);
  assert.deepEqual(on.addCondition(doc, 'open', [1], { property: 'name', operator: 'contains', text: 'tariff' }), {});
  assert.deepEqual(
    on.addCondition(doc, 'open', [1, 1], { property: 'severity', operator: 'is-not', option: 'low' }),
    {},
  );
  assert.deepEqual(view(doc, 'open').filter?.[1], {
    match: 'all',
    conditions: [
      { property: 'chance', operator: 'at-least', number: 3 },
      {
        match: 'any',
        conditions: [
          { property: 'severity', operator: 'is', option: 'high' },
          { property: 'severity', operator: 'is-not', option: 'low' },
        ],
      },
      { property: 'name', operator: 'contains', text: 'tariff' },
    ],
  });
  refused(doc => on.addCondition(doc, 'all', [], { property: 'gone', operator: 'is-empty' }), GONE);
  /* a condition is no group to add to, and neither is a place nothing is at */
  refused(doc => on.addCondition(doc, 'open', [0], { property: 'chance', operator: 'is-empty' }), GONE);
  refused(doc => on.addCondition(doc, 'open', [4], { property: 'chance', operator: 'is-empty' }), GONE);
  refused(doc => on.addCondition(doc, 'all', [0], { property: 'chance', operator: 'is-empty' }), GONE);
});

test('setCondition: the comparison with its value in one step; the value of another key goes', () => {
  const doc = risks();
  assert.deepEqual(on.setCondition(doc, 'open', [1, 0], 'less-than', { number: 2 }), {});
  assert.deepEqual(on.setCondition(doc, 'open', [1, 1, 0], 'is-empty'), {});
  assert.deepEqual(on.setCondition(doc, 'open', [0], 'is-checked'), {});
  assert.deepEqual(view(doc, 'open').filter, [
    { property: 'handled', operator: 'is-checked' },
    {
      match: 'all',
      conditions: [
        { property: 'chance', operator: 'less-than', number: 2 },
        { match: 'any', conditions: [{ property: 'severity', operator: 'is-empty' }] },
      ],
    },
  ]);
  /* a value that was held under the key of another type goes with the change */
  view(doc, 'open').filter = [{ property: 'chance', operator: 'equals', number: 3, text: 'three' }];
  assert.deepEqual(on.setCondition(doc, 'open', [0], 'at-most', { number: 4 }), {});
  assert.deepEqual(view(doc, 'open').filter, [{ property: 'chance', operator: 'at-most', number: 4 }]);
  refused(doc => on.setCondition(doc, 'open', [1], 'is-empty'), GONE);
  refused(doc => on.setCondition(doc, 'open', [2], 'is-empty'), GONE);
  refused(doc => on.setCondition(doc, 'all', [0], 'is-empty'), GONE);
});

test('conditionAt: the condition at a path as the table has it now, and nothing for a group or for no condition', () => {
  const doc = risks();
  assert.deepEqual(on.conditionAt(doc, 'open', [0]), { property: 'handled', operator: 'is-not-checked' });
  assert.deepEqual(on.conditionAt(doc, 'open', [1, 0]), { property: 'chance', operator: 'at-least', number: 3 });
  assert.equal(on.conditionAt(doc, 'open', [1]), undefined);
  assert.equal(on.conditionAt(doc, 'open', [2]), undefined);
  assert.equal(on.conditionAt(doc, 'open', []), undefined);
  assert.equal(on.conditionAt(doc, 'all', [0]), undefined);
  assert.equal(on.conditionAt(doc, 'none', [0]), undefined);
  /* it is of the table as it is now: a comparison that was set a moment ago is the one a value is set with next */
  on.setCondition(doc, 'open', [1, 0], 'equals', { number: 3 });
  on.setCondition(doc, 'open', [1, 0], on.conditionAt(doc, 'open', [1, 0])?.operator ?? 'at-least', { number: 4 });
  assert.deepEqual(on.conditionAt(doc, 'open', [1, 0]), { property: 'chance', operator: 'equals', number: 4 });
});

test('removeCondition: a condition, or a group with its conditions', () => {
  const doc = risks();
  assert.deepEqual(on.removeCondition(doc, 'open', [1, 1, 0]), {});
  /* a group that holds nothing any more stays until it is removed itself */
  assert.deepEqual(view(doc, 'open').filter?.[1], {
    match: 'all',
    conditions: [
      { property: 'chance', operator: 'at-least', number: 3 },
      { match: 'any', conditions: [] },
    ],
  });
  assert.deepEqual(on.removeCondition(doc, 'open', [1]), {});
  assert.deepEqual(view(doc, 'open').filter, [{ property: 'handled', operator: 'is-not-checked' }]);
  assert.deepEqual(on.removeCondition(doc, 'open', [0]), {});
  /* a view without a condition has no filter; whether all or any match is the view's and stays */
  assert.equal('filter' in view(doc, 'open'), false);
  assert.equal(view(doc, 'open').filterMatch, 'any');
  refused(doc => on.removeCondition(doc, 'open', [2]), GONE);
  refused(doc => on.removeCondition(doc, 'open', []), GONE);
  refused(doc => on.removeCondition(doc, 'open', [0, 0]), GONE);
});

test('addFilterGroup: a group that matches all or any; groups nest to three levels, counting the list of the view', () => {
  const doc = risks();
  assert.deepEqual(on.addFilterGroup(doc, 'all', []), {});
  assert.deepEqual(on.addFilterGroup(doc, 'all', [0], 'any'), {});
  assert.deepEqual(view(doc, 'all').filter, [{ match: 'all', conditions: [{ match: 'any', conditions: [] }] }]);
  refused(doc => on.addFilterGroup(doc, 'all', [0, 0]), 'Filter groups nest to three levels.', doc);
  refused(doc => on.addFilterGroup(doc, 'open', [1, 1]), 'Filter groups nest to three levels.');
  refused(doc => on.addFilterGroup(doc, 'open', [0]), GONE);
  refused(doc => on.addFilterGroup(doc, 'gone', []), GONE);
});

test('setMatch: whether all or any match, of the list of a view and of a group', () => {
  const doc = risks();
  assert.deepEqual(on.setMatch(doc, 'open', [], 'all'), {});
  assert.equal('filterMatch' in view(doc, 'open'), false);
  assert.deepEqual(on.setMatch(doc, 'open', [], 'any'), {});
  assert.equal(view(doc, 'open').filterMatch, 'any');
  assert.deepEqual(on.setMatch(doc, 'open', [1], 'any'), {});
  assert.deepEqual(on.setMatch(doc, 'open', [1, 1], 'all'), {});
  const group = view(doc, 'open').filter?.[1];
  assert.ok(group && 'conditions' in group);
  assert.equal(group.match, 'any');
  assert.deepEqual(group.conditions[1], {
    match: 'all',
    conditions: [{ property: 'severity', operator: 'is', option: 'high' }],
  });
  refused(doc => on.setMatch(doc, 'open', [0], 'any'), GONE);
  refused(doc => on.setMatch(doc, 'gone', [], 'any'), GONE);
});

test('groupBy, ungroup: the settings of the groups belong to the grouping, and go with it', () => {
  const doc = risks();
  assert.deepEqual(on.groupBy(doc, 'open', 'handled'), {});
  const grouped = view(doc, 'open');
  assert.equal(grouped.groupBy, 'handled');
  assert.equal(grouped.hideEmptyGroups, true);
  assert.equal('groupOrder' in grouped || 'hiddenGroups' in grouped || 'collapsed' in grouped, false);

  const other = risks();
  const {
    groupBy: _by,
    hideEmptyGroups: _hide,
    groupOrder: _order,
    hiddenGroups: _hidden,
    collapsed: _folded,
    ...rest
  } = structuredClone(view(other, 'open'));
  assert.deepEqual(on.ungroup(other, 'open'), {});
  assert.deepEqual(view(other, 'open'), rest);
  /* a view that is not grouped stays as it is */
  assert.deepEqual(on.ungroup(other, 'all'), {});
  assert.deepEqual(view(other, 'all'), { id: 'all', name: 'All risks' });
  refused(doc => on.groupBy(doc, 'open', 'gone'), GONE);
  refused(doc => on.groupBy(doc, 'gone', 'handled'), GONE);
  refused(doc => on.ungroup(doc, 'gone'), GONE);
});

test('hideEmptyGroups: written where empty groups are hidden', () => {
  const doc = risks();
  assert.deepEqual(on.hideEmptyGroups(doc, 'open', false), {});
  assert.equal('hideEmptyGroups' in view(doc, 'open'), false);
  assert.deepEqual(on.hideEmptyGroups(doc, 'open', true), {});
  assert.equal(view(doc, 'open').hideEmptyGroups, true);
  refused(doc => on.hideEmptyGroups(doc, 'gone', true), GONE);
});

test('setGroup, unsetGroup: a group hidden or folded once, and shown or unfolded again', () => {
  const doc = risks();
  assert.deepEqual(on.setGroup(doc, 'open', 'hiddenGroups', 'high'), {});
  assert.deepEqual(on.setGroup(doc, 'open', 'hiddenGroups', 'high'), {});
  assert.deepEqual(on.setGroup(doc, 'open', 'collapsed', 'high'), {});
  assert.deepEqual(on.setGroup(doc, 'open', 'groupOrder', 'none'), {});
  assert.deepEqual(view(doc, 'open').hiddenGroups, ['none', 'high']);
  assert.deepEqual(view(doc, 'open').collapsed, ['low', 'high']);
  assert.deepEqual(view(doc, 'open').groupOrder, ['low', 'high', 'none']);
  assert.deepEqual(on.unsetGroup(doc, 'open', 'hiddenGroups', 'none'), {});
  assert.deepEqual(on.unsetGroup(doc, 'open', 'hiddenGroups', 'high'), {});
  assert.deepEqual(on.unsetGroup(doc, 'open', 'collapsed', 'low'), {});
  assert.equal('hiddenGroups' in view(doc, 'open'), false);
  assert.deepEqual(view(doc, 'open').collapsed, ['high']);
  /* what is not set is not unset, and that is nothing to refuse */
  const was = structuredClone(doc);
  assert.deepEqual(on.unsetGroup(doc, 'open', 'hiddenGroups', 'none'), {});
  assert.deepEqual(doc, was);
  refused(doc => on.setGroup(doc, 'gone', 'collapsed', 'low'), GONE);
  refused(doc => on.unsetGroup(doc, 'gone', 'collapsed', 'low'), GONE);
});

test('moveGroup: the place of a group among the groups as they show, after another or first', () => {
  const doc = risks();
  /* the groups show in the order the view lists, and the ones it does not list after them */
  const shown = ['low', 'high', 'none'];
  assert.deepEqual(on.moveGroup(doc, 'open', 'none', shown), {});
  assert.deepEqual(view(doc, 'open').groupOrder, ['none', 'low', 'high']);
  assert.deepEqual(on.moveGroup(doc, 'open', 'none', ['none', 'low', 'high'], 'high'), {});
  assert.deepEqual(view(doc, 'open').groupOrder, ['low', 'high', 'none']);
  assert.deepEqual(on.moveGroup(doc, 'open', 'low', ['low', 'high', 'none'], 'high'), {});
  assert.deepEqual(view(doc, 'open').groupOrder, ['high', 'low', 'none']);
  /* a view that lists no order gets one when a group moves */
  on.groupBy(doc, 'all', 'handled');
  assert.deepEqual(on.moveGroup(doc, 'all', 'false', ['true', 'false']), {});
  assert.deepEqual(view(doc, 'all').groupOrder, ['false', 'true']);
  refused(doc => on.moveGroup(doc, 'open', 'gone', shown), GONE);
  refused(doc => on.moveGroup(doc, 'open', 'low', shown, 'gone'), GONE);
  refused(doc => on.moveGroup(doc, 'gone', 'low', shown), GONE);
});

test('setColumn: a column hidden and shown; the view lists what differs from a column as it starts, and a column that is listed for the first time stays where it shows', () => {
  const doc = risks();
  /* the columns that show before it are listed with it, so that it is still the third when it shows again */
  assert.deepEqual(on.setColumn(doc, 'all', 'chance', { visible: false }), {});
  assert.deepEqual(view(doc, 'all').columns, [
    { property: 'name' },
    { property: 'severity' },
    { property: 'chance', visible: false },
  ]);
  assert.deepEqual(on.setColumn(doc, 'all', 'handled', { visible: false }), {});
  assert.deepEqual(on.setColumn(doc, 'all', 'chance', { visible: true }), {});
  /* a column that says nothing of itself any more stays in the list, for its place among the columns */
  assert.deepEqual(view(doc, 'all').columns, [
    { property: 'name' },
    { property: 'severity' },
    { property: 'chance' },
    { property: 'handled', visible: false },
  ]);
  /* one that is shown already and was not listed is not listed for that */
  const plain = risks();
  assert.deepEqual(on.setColumn(plain, 'all', 'severity', { visible: true }), {});
  assert.equal(view(plain, 'all').columns, undefined);
  /* what a column has beside it stays */
  assert.deepEqual(on.setColumn(doc, 'open', 'chance', { visible: false }), {});
  assert.deepEqual(view(doc, 'open').columns, [{ property: 'chance', visible: false, width: 96 }]);
  assert.deepEqual(on.setColumn(doc, 'open', 'chance', { visible: true }), {});
  assert.deepEqual(view(doc, 'open').columns, [{ property: 'chance', width: 96 }]);

  refused(doc => on.setColumn(doc, 'all', 'name', { visible: false }), 'The column that names a row is always there.');
  /* showing it is nothing to refuse */
  assert.deepEqual(on.setColumn(risks(), 'all', 'name', { visible: true }), {});
  refused(doc => on.setColumn(doc, 'all', 'gone', { visible: false }), GONE);
  refused(doc => on.setColumn(doc, 'gone', 'chance', { visible: false }), GONE);
});

test('setColumn: a width is a whole number of pixels, "at least 32", and a column wraps or does not', () => {
  const doc = risks();
  /* in the view that lists chance first, severity shows third: name, which shows before it, is listed with it */
  assert.deepEqual(on.setColumn(doc, 'open', 'severity', { width: 181.6 }), {});
  assert.deepEqual(view(doc, 'open').columns, [
    { property: 'chance', width: 96 },
    { property: 'name' },
    { property: 'severity', width: 182 },
  ]);
  assert.deepEqual(on.setColumn(doc, 'open', 'severity', { width: 7 }), {});
  assert.equal(view(doc, 'open').columns?.[2]?.width, on.NARROWEST);
  assert.equal(on.NARROWEST, 32);
  assert.deepEqual(on.setColumn(doc, 'open', 'chance', { wrap: true }), {});
  assert.deepEqual(view(doc, 'open').columns?.[0], { property: 'chance', width: 96, wrap: true });
  assert.deepEqual(on.setColumn(doc, 'open', 'chance', { wrap: false }), {});
  assert.deepEqual(view(doc, 'open').columns?.[0], { property: 'chance', width: 96 });
  /* a column that does not wrap and was not listed is not listed for that */
  const plain = risks();
  assert.deepEqual(on.setColumn(plain, 'all', 'severity', { wrap: false }), {});
  assert.equal(view(plain, 'all').columns, undefined);
  /* the column that names a row is as wide as it is dragged, and wraps */
  assert.deepEqual(on.setColumn(plain, 'all', 'name', { width: 300, wrap: true }), {});
  assert.deepEqual(view(plain, 'all').columns, [{ property: 'name', width: 300, wrap: true }]);
});

test('moveColumn: the order of the columns is that of the view; the column that is moved and each before its new place are listed where they were not', () => {
  const doc = risks();
  /* as the view shows them: name, severity, chance, handled */
  assert.deepEqual(on.moveColumn(doc, 'all', 'handled', 'name'), {});
  assert.deepEqual(view(doc, 'all').columns, [{ property: 'name' }, { property: 'handled' }]);
  assert.deepEqual(
    on.columnsOf(doc, 'all').map(one => one.property),
    ['name', 'handled', 'severity', 'chance'],
  );
  /* first */
  assert.deepEqual(on.moveColumn(doc, 'all', 'chance'), {});
  assert.deepEqual(view(doc, 'all').columns, [{ property: 'chance' }, { property: 'name' }, { property: 'handled' }]);
  /* after one that is not listed: severity, the last */
  assert.deepEqual(on.moveColumn(doc, 'all', 'name', 'severity'), {});
  assert.deepEqual(
    on.columnsOf(doc, 'all').map(one => one.property),
    ['chance', 'handled', 'severity', 'name'],
  );
  /* what a column says of itself moves with it, and a move to where it is leaves the view as it is */
  const open = risks();
  assert.deepEqual(on.moveColumn(open, 'open', 'chance', 'severity'), {});
  assert.deepEqual(view(open, 'open').columns, [
    { property: 'name' },
    { property: 'severity' },
    { property: 'chance', width: 96 },
  ]);
  const still = risks();
  assert.deepEqual(on.moveColumn(still, 'all', 'severity', 'name'), {});
  assert.deepEqual(still, risks());
  /* the properties are in the order they were */
  assert.deepEqual(
    doc.properties.map(one => one.id),
    ['name', 'severity', 'chance', 'handled'],
  );
  refused(doc => on.moveColumn(doc, 'all', 'gone'), GONE);
  refused(doc => on.moveColumn(doc, 'all', 'chance', 'gone'), GONE);
  refused(doc => on.moveColumn(doc, 'gone', 'chance'), GONE);
});

test('resetColumn: back to a column as it starts: shown, as wide as any, not wrapped, with no calculation, and where the table has it', () => {
  const doc = risks();
  view(doc, 'open').columns = [
    { property: 'chance', width: 96, wrap: true, calculate: 'sum' },
    { property: 'handled', visible: false },
  ];
  assert.deepEqual(on.resetColumn(doc, 'open', 'chance'), {});
  assert.deepEqual(view(doc, 'open').columns, [{ property: 'handled', visible: false }]);
  assert.deepEqual(on.resetColumn(doc, 'open', 'handled'), {});
  assert.equal('columns' in view(doc, 'open'), false);
  /* a column the view lists nothing of is as it starts already */
  assert.deepEqual(on.resetColumn(doc, 'open', 'severity'), {});
  refused(doc => on.resetColumn(doc, 'gone', 'chance'), GONE);
});

test('freeze, unfreeze: the columns up to and including a property stay in sight, or none', () => {
  const doc = risks();
  assert.deepEqual(on.freeze(doc, 'all', 'severity'), {});
  assert.equal(view(doc, 'all').freeze, 'severity');
  assert.deepEqual(on.unfreeze(doc, 'all'), {});
  assert.equal('freeze' in view(doc, 'all'), false);
  assert.deepEqual(on.unfreeze(doc, 'open'), {});
  assert.equal('freeze' in view(doc, 'open'), false);
  refused(doc => on.freeze(doc, 'all', 'gone'), GONE);
  refused(doc => on.freeze(doc, 'gone', 'severity'), GONE);
  refused(doc => on.unfreeze(doc, 'gone'), GONE);
});

/* ---- the properties ---- */

const properties = (doc: KnowledgeTableDocument): string[] => doc.properties.map(one => one.id);

test('uniqueName: the name where no other has it, ignoring case, and else the name with the smallest number from 2 that is free', () => {
  assert.equal(on.uniqueName('Owner', ['Name', 'Severity']), 'Owner');
  assert.equal(on.uniqueName('name', ['Name', 'Severity']), 'name 2');
  assert.equal(on.uniqueName('Name', ['Name', 'NAME 2', 'Name 4']), 'Name 3');
});

test('addProperty: a property of a type "after the column to the left", or last, with a name no other has', () => {
  const doc = risks();
  const property5 = made(on.addProperty(doc, ' Owner ', 'text', 'severity'));
  assert.deepEqual(properties(doc), ['name', 'severity', property5, 'chance', 'handled']);
  assert.deepEqual(doc.properties[2], { id: property5, name: 'Owner', type: 'text' });
  /* last where it is after none, and with a number where the name is taken, ignoring case */
  const property6 = made(on.addProperty(doc, 'owner', 'selection'));
  assert.deepEqual(doc.properties[5], { id: property6, name: 'owner 2', type: 'selection' });
  /* nothing else of the table changed */
  const was = risks();
  assert.deepEqual(doc.views, was.views);
  assert.deepEqual(doc.rows, was.rows);
  refused(doc => on.addProperty(doc, '  ', 'text'), 'A property has a name.');
  refused(doc => on.addProperty(doc, 'Owner', 'text', 'gone'), GONE);
});

test('renameProperty: the name, and nothing else; refused for no name and for "a name another property has, ignoring case"', () => {
  const doc = risks();
  assert.deepEqual(on.renameProperty(doc, 'chance', ' Likelihood '), {});
  assert.equal(nth(doc.properties, 2).name, 'Likelihood');
  /* its own name in other letters is no other property's */
  assert.deepEqual(on.renameProperty(doc, 'chance', 'LIKELIHOOD'), {});
  assert.equal(nth(doc.properties, 2).name, 'LIKELIHOOD');
  refused(doc => on.renameProperty(doc, 'chance', 'severity'), 'Another property is called Severity.');
  refused(doc => on.renameProperty(doc, 'chance', ' '), 'A property has a name.');
  refused(doc => on.renameProperty(doc, 'gone', 'Any'), GONE);
});

test('duplicateProperty: the property and its options, right after it, with a name of its own; the values are not copied', () => {
  const doc = risks();
  nth(doc.rows, 0).cells?.push({ property: 'severity', option: 'high' });
  const property5 = made(on.duplicateProperty(doc, 'severity'));
  assert.deepEqual(properties(doc), ['name', 'severity', property5, 'chance', 'handled']);
  assert.deepEqual(doc.properties[2], {
    id: property5,
    name: 'Severity 2',
    type: 'selection',
    options: [
      { id: 'high', name: 'High', colour: 'red' },
      { id: 'low', name: 'Low' },
    ],
  });
  /* the options are the copy's own */
  assert.notEqual(doc.properties[2].options, nth(doc.properties, 1).options);
  assert.deepEqual(doc.rows, [
    {
      id: 'no-tariff',
      cells: [
        { property: 'name', text: 'No tariff by the hour' },
        { property: 'severity', option: 'high' },
      ],
    },
  ]);
  /* a copy of the property that names a row is a text as any other, and a relation keeps what it names */
  const property6 = made(on.duplicateProperty(doc, 'name'));
  assert.deepEqual(doc.properties[1], { id: property6, name: 'Name 2', type: 'text' });
  doc.properties.push({ id: 'under', name: 'Under', type: 'relation', limit: 'one', parent: true, target: 'other' });
  const property8 = made(on.duplicateProperty(doc, 'under'));
  assert.deepEqual(doc.properties.at(-1), {
    id: property8,
    name: 'Under 2',
    type: 'relation',
    limit: 'one',
    target: 'other',
  });
  refused(doc => on.duplicateProperty(doc, 'gone'), GONE);
});

test('deleteProperty: it "takes its cells, columns, sorts, conditions, grouping and freeze with it", and is refused for the title property', () => {
  const doc = risks();
  doc.rows.push({ id: 'second', cells: [{ property: 'severity', option: 'low' }] });
  nth(doc.rows, 0).cells?.push({ property: 'severity', option: 'high' }, { property: 'chance', number: 4 });
  view(doc, 'open').freeze = 'severity';
  view(doc, 'open').columns?.push({ property: 'severity', wrap: true });
  assert.deepEqual(on.deleteProperty(doc, 'severity'), {});
  assert.deepEqual(properties(doc), ['name', 'chance', 'handled']);
  assert.deepEqual(doc.rows, [
    {
      id: 'no-tariff',
      cells: [
        { property: 'name', text: 'No tariff by the hour' },
        { property: 'chance', number: 4 },
      ],
    },
    /* a row that had no other value has no cells */
    { id: 'second' },
  ]);
  assert.deepEqual(view(doc, 'all'), { id: 'all', name: 'All risks' });
  assert.deepEqual(view(doc, 'open'), {
    id: 'open',
    name: 'Open risks',
    columns: [{ property: 'chance', width: 96 }],
    sorts: [{ property: 'chance', direction: 'descending' }],
    filterMatch: 'any',
    /* the condition by it goes, to any depth; the group it was in stays, as the definition's cascade leaves it */
    filter: [
      { property: 'handled', operator: 'is-not-checked' },
      {
        match: 'all',
        conditions: [
          { property: 'chance', operator: 'at-least', number: 3 },
          { match: 'any', conditions: [] },
        ],
      },
    ],
    /* "a view grouped by it is ungrouped first", and what says whether empty groups show is not of the grouping */
    hideEmptyGroups: true,
  });
  /* the last of a kind takes the list with it */
  assert.deepEqual(on.deleteProperty(doc, 'chance'), {});
  assert.equal('columns' in view(doc, 'open'), false);
  assert.equal('sorts' in view(doc, 'open'), false);
  refused(doc => on.deleteProperty(doc, 'name'), 'The property that names a row cannot be deleted.');
  refused(doc => on.deleteProperty(doc, 'gone'), GONE);
});

test('moveProperty: after another property, or first; the columns a view lists stay as it lists them', () => {
  const doc = risks();
  assert.deepEqual(on.moveProperty(doc, 'handled', 'name'), {});
  assert.deepEqual(properties(doc), ['name', 'handled', 'severity', 'chance']);
  assert.deepEqual(on.moveProperty(doc, 'chance'), {});
  assert.deepEqual(properties(doc), ['chance', 'name', 'handled', 'severity']);
  assert.deepEqual(on.moveProperty(doc, 'chance', 'severity'), {});
  assert.deepEqual(properties(doc), ['name', 'handled', 'severity', 'chance']);
  assert.deepEqual(doc.views, risks().views);
  const still = risks();
  assert.deepEqual(on.moveProperty(still, 'severity', 'name'), {});
  assert.deepEqual(still, risks());
  refused(doc => on.moveProperty(doc, 'gone'), GONE);
  refused(doc => on.moveProperty(doc, 'chance', 'gone'), GONE);
});

/* ---- a change of type ---- */

/* a table with one property of a type beside its title, and rows that each have one value for it */
function typed(type: TablePropertyKind, cells: Record<string, Omit<TableCell, 'property'>>): KnowledgeTableDocument {
  return {
    properties: [
      { id: 'name', name: 'Name', type: 'text', title: true },
      {
        id: 'it',
        name: 'It',
        type,
        ...(type === 'selection' || type === 'multipleSelection'
          ? {
              options: [
                { id: 'open', name: 'Open', colour: 'orange' },
                { id: 'closed', name: 'Closed' },
              ],
            }
          : {}),
      },
    ],
    views: [{ id: 'all', name: 'All' }],
    rows: Object.entries(cells).map(([id, cell]) => ({
      id,
      cells: [
        { property: 'name', text: `Row ${id}` },
        { property: 'it', ...cell },
      ],
    })),
  };
}
/* the options of the property as their names: an option that is made is given a new ShortGuid */
const optionNames = (doc: KnowledgeTableDocument): Record<string, unknown> => {
  const name = new Map(nth(doc.properties, 1).options?.map(one => [one.id, one.name]));
  const named = (id: string): string => (name.has(id) && !/^(open|closed)$/.test(id) ? `#${name.get(id)}` : id);
  return JSON.parse(
    JSON.stringify(after(doc), (key, value: unknown) =>
      key === 'option' && typeof value === 'string' ? named(value) : value,
    ),
  ) as Record<string, unknown>;
};
/* what each row has for the property after a change of type: its cell without the property, or nothing */
const after = (doc: KnowledgeTableDocument): Record<string, unknown> =>
  Object.fromEntries(
    doc.rows.map(row => {
      const cell = row.cells?.find(one => one.property === 'it');
      const { property: _, ...value } = cell ?? { property: 'it' };
      return [row.id, cell ? value : undefined];
    }),
  );
/* what the table names outside itself: a row of another table and an item, each by a name */
const NAMED: Named = {
  row: (_, id) => (id === 'far' ? 'Far away' : undefined),
  item: id => (id === 'plan' ? 'The plan' : undefined),
};
/* A change of type of the one property, and what the rows have for it afterwards. */
function changed(
  from: TablePropertyKind,
  to: TablePropertyKind,
  cells: Record<string, Omit<TableCell, 'property'>>,
  expected: Record<string, unknown>,
): KnowledgeTableDocument {
  const doc = typed(from, cells);
  assert.deepEqual(on.changePropertyType(doc, 'it', to, NAMED), {});
  assert.equal(nth(doc.properties, 1).type, to);
  assert.deepEqual(after(doc), expected, `${from} to ${to}`);
  /* the title of a row is as it was */
  assert.deepEqual(
    doc.rows.map(row => row.cells?.[0]),
    Object.keys(cells).map(id => ({ property: 'name', text: `Row ${id}` })),
  );
  return doc;
}
/* a change the definition says keeps every value: each stays under its old key */
function kept(from: TablePropertyKind, to: TablePropertyKind, cell: Omit<TableCell, 'property'>): void {
  changed(from, to, { a: cell }, { a: cell });
}

test('changePropertyType, text to number: "parsed"; a text that is no number keeps its old key', () => {
  changed(
    'text',
    'number',
    { a: { text: '12.5' }, b: { text: ' -3 ' }, c: { text: 'twelve' }, d: { text: '1e3' }, e: { text: '12 km' } },
    { a: { number: 12.5 }, b: { number: -3 }, c: { text: 'twelve' }, d: { number: 1000 }, e: { text: '12 km' } },
  );
});
test('changePropertyType, text to checkbox: "true", "false"; a box that is not ticked has no cell', () => {
  changed(
    'text',
    'checkbox',
    { a: { text: 'true' }, b: { text: 'false' }, c: { text: 'yes' }, d: { text: 'TRUE' } },
    { a: { checked: true }, b: undefined, c: { text: 'yes' }, d: { checked: true } },
  );
});
test('changePropertyType, text to a date, a date and time and a time: "parsed as ISO 8601"', () => {
  changed(
    'text',
    'date',
    { a: { text: '2026-10-08' }, b: { text: '8 October' }, c: { text: '2026-13-40' }, d: { text: ' 2026-01-05 ' } },
    { a: { date: '2026-10-08' }, b: { text: '8 October' }, c: { text: '2026-13-40' }, d: { date: '2026-01-05' } },
  );
  changed(
    'text',
    'dateTime',
    { a: { text: '2026-10-08T09:30:00+02:00' }, b: { text: '2026-10-08T09:30:00Z' }, c: { text: '2026-10-08' } },
    {
      a: { dateTime: '2026-10-08T09:30:00+02:00' },
      b: { dateTime: '2026-10-08T09:30:00Z' },
      c: { text: '2026-10-08' },
    },
  );
  changed(
    'text',
    'time',
    { a: { text: '09:30' }, b: { text: '09:30:15' }, c: { text: '25:00' }, d: { text: 'noon' } },
    { a: { time: '09:30' }, b: { time: '09:30:15' }, c: { text: '25:00' }, d: { text: 'noon' } },
  );
});
test('changePropertyType, text to selection: "the option of that name, ignoring case, created when there is none", in the same step', () => {
  const doc = typed('text', {
    a: { text: 'In doubt' },
    b: { text: 'in doubt' },
    c: { text: 'Done' },
    d: { text: 'IN DOUBT' },
  });
  assert.deepEqual(on.changePropertyType(doc, 'it', 'selection', NAMED), {});
  assert.deepEqual(optionNames(doc), {
    a: { option: '#In doubt' },
    b: { option: '#In doubt' },
    c: { option: '#Done' },
    d: { option: '#In doubt' },
  });
  assert.deepEqual(
    nth(doc.properties, 1).options?.map(one => one.name),
    ['In doubt', 'Done'],
  );
  assert.ok(nth(doc.properties, 1).options?.every(one => /^[0-9a-z]{25}$/.test(one.id)));
  /* a property that had options before keeps them, and an option that is there is not made again */
  const again = typed('selection', { a: { option: 'open' } });
  assert.deepEqual(on.changePropertyType(again, 'it', 'text', NAMED), {});
  again.rows.push(
    { id: 'b', cells: [{ property: 'it', text: 'CLOSED' }] },
    { id: 'c', cells: [{ property: 'it', text: 'Open!' }] },
  );
  assert.deepEqual(on.changePropertyType(again, 'it', 'selection', NAMED), {});
  assert.deepEqual(optionNames(again), { a: { option: 'open' }, b: { option: 'closed' }, c: { option: '#Open!' } });
  assert.deepEqual(nth(again.properties, 1).options?.slice(0, 2), [
    { id: 'open', name: 'Open', colour: 'orange' },
    { id: 'closed', name: 'Closed' },
  ]);
  assert.equal(nth(again.properties, 1).options?.[2]?.name, 'Open!');
});
test('changePropertyType, text to multiple selection: "as selection, one item"', () => {
  const doc = typed('text', { a: { text: 'Grid' }, b: { text: 'grid' }, c: { text: 'Grid, tariff' } });
  assert.deepEqual(on.changePropertyType(doc, 'it', 'multipleSelection', NAMED), {});
  assert.deepEqual(optionNames(doc), {
    a: { options: [{ option: '#Grid' }] },
    b: { options: [{ option: '#Grid' }] },
    c: { options: [{ option: '#Grid, tariff' }] },
  });
  assert.deepEqual(
    nth(doc.properties, 1).options?.map(one => one.name),
    ['Grid', 'Grid, tariff'],
  );
});
test('changePropertyType, text to relation: "kept"', () => {
  kept('text', 'relation', { text: 'Far away' });
});
test('changePropertyType, number to text: "its written form"; to any other type: "kept"', () => {
  changed(
    'number',
    'text',
    { a: { number: 12.5 }, b: { number: 0 }, c: { number: -3 } },
    {
      a: { text: '12.5' },
      b: { text: '0' },
      c: { text: '-3' },
    },
  );
  for (const to of ['checkbox', 'date', 'dateTime', 'time', 'selection', 'multipleSelection', 'relation'] as const) {
    kept('number', to, { number: 1 });
  }
});
test('changePropertyType, checkbox to text: "true"; to any other type: "kept"', () => {
  changed('checkbox', 'text', { a: { checked: true } }, { a: { text: 'true' } });
  for (const to of ['number', 'date', 'dateTime', 'time', 'selection', 'multipleSelection', 'relation'] as const) {
    kept('checkbox', to, { checked: true });
  }
});
test('changePropertyType, a date, a date and time and a time to text: "its written form"; "kept (each to another)" and to any other type', () => {
  changed('date', 'text', { a: { date: '2026-10-08' } }, { a: { text: '2026-10-08' } });
  changed(
    'dateTime',
    'text',
    { a: { dateTime: '2026-10-08T09:30:00+02:00' } },
    { a: { text: '2026-10-08T09:30:00+02:00' } },
  );
  changed('time', 'text', { a: { time: '09:30' } }, { a: { text: '09:30' } });
  const moments = {
    date: { date: '2026-10-08' },
    dateTime: { dateTime: '2026-10-08T09:30:00Z' },
    time: { time: '09:30' },
  };
  for (const from of ['date', 'dateTime', 'time'] as const) {
    for (const to of [
      'number',
      'checkbox',
      'date',
      'dateTime',
      'time',
      'selection',
      'multipleSelection',
      'relation',
    ] as const) {
      if (from !== to) {
        kept(from, to, moments[from]);
      }
    }
  }
});
test('changePropertyType, selection to text: "the option\'s name"; to multiple selection: "the option as the only item"; else "kept"', () => {
  const text = changed(
    'selection',
    'text',
    { a: { option: 'open' }, b: { option: 'closed' }, c: { option: 'gone' } },
    /* an option the property does not have has no name: it keeps its old key */
    { a: { text: 'Open' }, b: { text: 'Closed' }, c: { option: 'gone' } },
  );
  /* "A change of type keeps … a selection's options until the property is deleted" */
  assert.equal(nth(text.properties, 1).options?.length, 2);
  changed(
    'selection',
    'multipleSelection',
    { a: { option: 'open' }, b: { option: 'gone' } },
    { a: { options: [{ option: 'open' }] }, b: { options: [{ option: 'gone' }] } },
  );
  for (const to of ['number', 'checkbox', 'date', 'dateTime', 'time', 'relation'] as const) {
    kept('selection', to, { option: 'open' });
  }
});
test('changePropertyType, multiple selection to text: "the names, joined by `, `"; to selection: "the only item, when there is one"; else "kept"', () => {
  changed(
    'multipleSelection',
    'text',
    { a: { options: [{ option: 'open' }, { option: 'closed' }] }, b: { options: [{ option: 'closed' }] } },
    { a: { text: 'Open, Closed' }, b: { text: 'Closed' } },
  );
  changed(
    'multipleSelection',
    'selection',
    { a: { options: [{ option: 'open' }, { option: 'closed' }] }, b: { options: [{ option: 'closed' }] } },
    { a: { options: [{ option: 'open' }, { option: 'closed' }] }, b: { option: 'closed' } },
  );
  for (const to of ['number', 'checkbox', 'date', 'dateTime', 'time', 'relation'] as const) {
    kept('multipleSelection', to, { options: [{ option: 'open' }] });
  }
});
test('changePropertyType, relation to text: "the related rows\' titles, joined by `, `"; items of the project to text: their names; else "kept"', () => {
  /* rows of this table by their title here */
  changed(
    'relation',
    'text',
    { a: { rows: [{ row: 'b' }, { row: 'a' }] }, b: { rows: [{ row: 'gone' }] } },
    { a: { text: 'Row b, Row a' }, b: { rows: [{ row: 'gone' }] } },
  );
  /* rows of another table as the project names them */
  const far = typed('relation', { a: { rows: [{ row: 'far' }] } });
  nth(far.properties, 1).target = 'other';
  nth(far.properties, 1).limit = 'one';
  assert.deepEqual(on.changePropertyType(far, 'it', 'text', NAMED), {});
  assert.deepEqual(after(far), { a: { text: 'Far away' } });
  /* "keeps the property's target, limit … until the type changes back or the property is deleted" */
  assert.deepEqual(far.properties[1], { id: 'it', name: 'It', type: 'text', target: 'other', limit: 'one' });
  const project = typed('relation', { a: { rows: [{ row: 'plan' }] }, b: { rows: [{ row: 'gone' }] } });
  nth(project.properties, 1).target = PROJECT;
  assert.deepEqual(on.changePropertyType(project, 'it', 'text', NAMED), {});
  assert.deepEqual(after(project), { a: { text: 'The plan' }, b: { rows: [{ row: 'gone' }] } });
  for (const to of ['number', 'checkbox', 'date', 'dateTime', 'time', 'selection', 'multipleSelection'] as const) {
    kept('relation', to, { rows: [{ row: 'a' }] });
  }
});
test('changePropertyType: "the title property\'s type does not change", a value under another key stays as it is, and the type it has already changes nothing', () => {
  refused(doc => on.changePropertyType(doc, 'name', 'number', NAMED), 'The property that names a row stays a text.');
  refused(doc => on.changePropertyType(doc, 'gone', 'number', NAMED), GONE);
  /* a number that was left under a text property by an earlier change is not parsed a second time */
  changed('text', 'checkbox', { a: { number: 4 } }, { a: { number: 4 } });
  const same = typed('number', { a: { number: 4 } });
  assert.deepEqual(on.changePropertyType(same, 'it', 'number', NAMED), {});
  assert.deepEqual(same, typed('number', { a: { number: 4 } }));
});

/* ---- the options ---- */

const options = (doc: KnowledgeTableDocument): unknown => doc.properties.find(one => one.id === 'severity')?.options;

test('addOption: an option of a selection, after the others, in a colour or in none; only a selection has options', () => {
  const doc = risks();
  const inBetween = made(on.addOption(doc, 'severity', ' In between '));
  const high2 = made(on.addOption(doc, 'severity', 'High!', 'purple'));
  const none2 = made(on.addOption(doc, 'severity', 'None', 'default'));
  assert.deepEqual(options(doc), [
    { id: 'high', name: 'High', colour: 'red' },
    { id: 'low', name: 'Low' },
    { id: inBetween, name: 'In between' },
    { id: high2, name: 'High!', colour: 'purple' },
    /* none is the key of the group of rows without a value: no option has it as its id */
    { id: none2, name: 'None' },
  ]);
  refused(doc => on.addOption(doc, 'severity', 'HIGH'), 'Another option is called High.');
  refused(doc => on.addOption(doc, 'severity', ' '), 'An option has a name.');
  refused(doc => on.addOption(doc, 'chance', 'Any'), 'Only a selection has options.');
  refused(doc => on.addOption(doc, 'gone', 'Any'), GONE);
});

test('renameOption, recolourOption: the name or the colour, and nothing else: "cells and conditions store the option\'s id"', () => {
  const doc = risks();
  assert.deepEqual(on.renameOption(doc, 'severity', 'high', ' Severe '), {});
  assert.deepEqual(on.recolourOption(doc, 'severity', 'low', 'green'), {});
  assert.deepEqual(options(doc), [
    { id: 'high', name: 'Severe', colour: 'red' },
    { id: 'low', name: 'Low', colour: 'green' },
  ]);
  /* the colour every option starts with is not written */
  assert.deepEqual(on.recolourOption(doc, 'severity', 'high', 'default'), {});
  assert.deepEqual(options(doc), [
    { id: 'high', name: 'Severe' },
    { id: 'low', name: 'Low', colour: 'green' },
  ]);
  assert.deepEqual(doc.views, risks().views);
  assert.deepEqual(on.renameOption(doc, 'severity', 'high', 'SEVERE'), {});
  refused(doc => on.renameOption(doc, 'severity', 'high', 'low'), 'Another option is called Low.');
  refused(doc => on.renameOption(doc, 'severity', 'high', ''), 'An option has a name.');
  refused(doc => on.renameOption(doc, 'severity', 'gone', 'Any'), GONE);
  refused(doc => on.recolourOption(doc, 'severity', 'gone', 'red'), GONE);
  refused(doc => on.recolourOption(doc, 'gone', 'high', 'red'), GONE);
});

test('moveOption: after another option of its property, or first', () => {
  const doc = risks();
  const middle = made(on.addOption(doc, 'severity', 'Middle'));
  assert.deepEqual(on.moveOption(doc, 'severity', middle, 'high'), {});
  assert.deepEqual(
    nth(doc.properties, 1).options?.map(one => one.id),
    ['high', middle, 'low'],
  );
  assert.deepEqual(on.moveOption(doc, 'severity', 'low'), {});
  assert.deepEqual(
    nth(doc.properties, 1).options?.map(one => one.id),
    ['low', 'high', middle],
  );
  refused(doc => on.moveOption(doc, 'severity', 'gone'), GONE);
  refused(doc => on.moveOption(doc, 'severity', 'low', 'gone'), GONE);
});

test('deleteOption: it "takes the values and the group settings that name it in the same step", and the conditions that name it', () => {
  const doc = risks();
  doc.properties.push({
    id: 'tags',
    name: 'Tags',
    type: 'multipleSelection',
    options: [
      { id: 'high', name: 'High' },
      { id: 'grid', name: 'Grid' },
    ],
  });
  doc.rows = [
    {
      id: 'a',
      cells: [
        { property: 'severity', option: 'high' },
        { property: 'tags', options: [{ option: 'high' }, { option: 'grid' }] },
      ],
    },
    { id: 'b', cells: [{ property: 'severity', option: 'low' }] },
    { id: 'c', cells: [{ property: 'severity', option: 'high' }] },
  ];
  view(doc, 'all').filter = [{ property: 'tags', operator: 'contains', options: [{ option: 'high' }] }];
  assert.equal(on.usesOf(doc, 'severity', 'high'), 2);
  assert.equal(on.usesOf(doc, 'tags', 'high'), 1);
  assert.equal(on.usesOf(doc, 'severity', 'gone'), 0);
  assert.deepEqual(on.deleteOption(doc, 'severity', 'high'), {});
  assert.deepEqual(options(doc), [{ id: 'low', name: 'Low' }]);
  assert.deepEqual(doc.rows, [
    /* the option of that id of another property is another option */
    { id: 'a', cells: [{ property: 'tags', options: [{ option: 'high' }, { option: 'grid' }] }] },
    { id: 'b', cells: [{ property: 'severity', option: 'low' }] },
    { id: 'c' },
  ]);
  const open = view(doc, 'open');
  assert.deepEqual(open.filter, [
    { property: 'handled', operator: 'is-not-checked' },
    {
      match: 'all',
      conditions: [
        { property: 'chance', operator: 'at-least', number: 3 },
        { match: 'any', conditions: [] },
      ],
    },
  ]);
  assert.deepEqual(
    [open.groupBy, open.groupOrder, open.hiddenGroups, open.collapsed],
    ['severity', ['low'], ['none'], ['low']],
  );
  assert.deepEqual(view(doc, 'all').filter, [
    { property: 'tags', operator: 'contains', options: [{ option: 'high' }] },
  ]);
  /* one of several: the others stay, in a cell and in a condition; the last takes the list with it */
  view(doc, 'all').filter = [
    { property: 'tags', operator: 'contains', options: [{ option: 'high' }, { option: 'grid' }] },
  ];
  assert.deepEqual(on.deleteOption(doc, 'tags', 'high'), {});
  assert.deepEqual(doc.rows[0], { id: 'a', cells: [{ property: 'tags', options: [{ option: 'grid' }] }] });
  assert.deepEqual(view(doc, 'all').filter, [
    { property: 'tags', operator: 'contains', options: [{ option: 'grid' }] },
  ]);
  assert.deepEqual(on.deleteOption(doc, 'tags', 'grid'), {});
  assert.deepEqual(doc.rows[0], { id: 'a' });
  assert.equal('filter' in view(doc, 'all'), false);
  assert.equal('options' in nth(doc.properties, 4), false);
  /* a group setting that names the option goes, and a list that holds nothing else with it */
  assert.deepEqual(on.deleteOption(doc, 'severity', 'low'), {});
  assert.deepEqual(
    [open.groupBy, open.groupOrder, open.hiddenGroups, open.collapsed],
    ['severity', undefined, ['none'], undefined],
  );
  assert.equal('groupOrder' in open, false);
  refused(doc => on.deleteOption(doc, 'severity', 'gone'), GONE);
  refused(doc => on.deleteOption(doc, 'gone', 'high'), GONE);
});

/* ---- the rows and the cells (spec 098, FR-022, FR-023, FR-030) ---- */

/* a table with a property of every type, a relation to itself among them, and three rows */
const sheet = (): KnowledgeTableDocument => ({
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    { id: 'note', name: 'Note', type: 'text' },
    { id: 'chance', name: 'Chance', type: 'number' },
    { id: 'handled', name: 'Handled', type: 'checkbox' },
    { id: 'since', name: 'Since', type: 'date' },
    { id: 'seen', name: 'Seen', type: 'dateTime' },
    { id: 'at', name: 'At', type: 'time' },
    {
      id: 'severity',
      name: 'Severity',
      type: 'selection',
      options: [
        { id: 'high', name: 'High', colour: 'red' },
        { id: 'low', name: 'Low' },
      ],
    },
    {
      id: 'tags',
      name: 'Tags',
      type: 'multipleSelection',
      options: [
        { id: 'grid', name: 'Grid' },
        { id: 'market', name: 'Market' },
      ],
    },
    { id: 'after', name: 'After', type: 'relation' },
    { id: 'one', name: 'Under', type: 'relation', limit: 'one' },
    { id: 'shown', name: 'Shown in', type: 'relation', target: PROJECT, limit: 'one' },
  ],
  views: [
    { id: 'all', name: 'All' },
    { id: 'sorted', name: 'Sorted', sorts: [{ property: 'chance' }] },
  ],
  rows: [
    { id: 'a', cells: [{ property: 'name', text: 'A' }] },
    {
      id: 'b',
      cells: [
        { property: 'name', text: 'B' },
        { property: 'after', rows: [{ row: 'a' }] },
        { property: 'tags', options: [{ option: 'grid' }] },
      ],
    },
    { id: 'c' },
  ],
});
const rowOf = (doc: KnowledgeTableDocument, id: string): TableCell[] | undefined =>
  doc.rows.find(one => one.id === id)?.cells;
const cellOf = (doc: KnowledgeTableDocument, row: string, property: string): TableCell | undefined =>
  rowOf(doc, row)?.find(one => one.property === property);
const OTHER_TYPE = 'The property holds another type of value.';

test('addRow: a row with no cells, after the others, under a given row, and with the value that puts it in a group', () => {
  const doc = sheet();
  const row4 = made(on.addRow(doc));
  assert.deepEqual(doc.rows.at(-1), { id: row4 });
  const row5 = made(on.addRow(doc, { after: 'a' }));
  assert.deepEqual(
    doc.rows.map(one => one.id),
    ['a', row5, 'b', 'c', row4],
  );
  /* "A row added in a group gets the value that puts it there": by the key of the group */
  const grouped = (property: string, key: string): TableCell[] | undefined => {
    const made = on.addRow(doc, { group: { property, key } }).made;
    assert.ok(made);
    return rowOf(doc, made);
  };
  assert.deepEqual(grouped('severity', 'high'), [{ property: 'severity', option: 'high' }]);
  assert.deepEqual(grouped('tags', 'market'), [{ property: 'tags', options: [{ option: 'market' }] }]);
  assert.deepEqual(grouped('handled', 'true'), [{ property: 'handled', checked: true }]);
  assert.deepEqual(grouped('after', 'b'), [{ property: 'after', rows: [{ row: 'b' }] }]);
  /* the group of the rows without a value, and of the boxes that are not ticked: no cell */
  assert.equal(grouped('severity', 'none'), undefined);
  assert.equal(grouped('handled', 'false'), undefined);
  refused(other => on.addRow(other, { after: 'gone' }), GONE, sheet());
  refused(other => on.addRow(other, { group: { property: 'severity', key: 'gone' } }), GONE, sheet());
  refused(other => on.addRow(other, { group: { property: 'gone', key: 'none' } }), GONE, sheet());
});

test('deleteRows: several rows as one step, and a relation of the table to itself no longer names them', () => {
  const doc = sheet();
  assert.deepEqual(on.deleteRows(doc, ['a', 'c']), {});
  assert.deepEqual(doc.rows, [
    {
      id: 'b',
      cells: [
        { property: 'name', text: 'B' },
        { property: 'tags', options: [{ option: 'grid' }] },
      ],
    },
  ]);
  /* nothing is deleted where one of them is gone */
  refused(other => on.deleteRows(other, ['a', 'gone']), GONE, sheet());
  const same = sheet();
  assert.deepEqual(on.deleteRows(same, []), {});
  assert.deepEqual(same, sheet());
});

test('deleteRows: a view that is grouped by a relation of the table to itself no longer names the rows among its groups', () => {
  const doc = sheet();
  doc.views.push(
    {
      id: 'nested',
      name: 'Nested',
      groupBy: 'one',
      collapsed: ['a', 'b'],
      groupOrder: ['b', 'a'],
      hiddenGroups: ['a'],
    },
    { id: 'other', name: 'Other', groupBy: 'severity', collapsed: ['a'] },
  );
  assert.deepEqual(on.deleteRows(doc, ['a']), {});
  assert.deepEqual(doc.views[2], { id: 'nested', name: 'Nested', groupBy: 'one', collapsed: ['b'], groupOrder: ['b'] });
  /* a key of another grouping that happens to read as the row stays */
  assert.deepEqual(doc.views[3], { id: 'other', name: 'Other', groupBy: 'severity', collapsed: ['a'] });
});

test('moveRow: after another row or first, and refused in a view with a sort, which gives the order', () => {
  const doc = sheet();
  const order = (): string[] => doc.rows.map(one => one.id);
  assert.deepEqual(on.moveRow(doc, 'all', 'a', 'c'), {});
  assert.deepEqual(order(), ['b', 'c', 'a']);
  assert.deepEqual(on.moveRow(doc, 'all', 'a'), {});
  assert.deepEqual(order(), ['a', 'b', 'c']);
  assert.deepEqual(on.moveRow(doc, 'all', 'c', 'a'), {});
  assert.deepEqual(order(), ['a', 'c', 'b']);
  refused(other => on.moveRow(other, 'sorted', 'a', 'c'), 'The sort of the view gives the order of its rows.', sheet());
  refused(other => on.moveRow(other, 'all', 'gone'), GONE, sheet());
  refused(other => on.moveRow(other, 'all', 'a', 'gone'), GONE, sheet());
  refused(other => on.moveRow(other, 'gone', 'a'), GONE, sheet());
});

test('setText, setNumber and setChecked: the value under the key of its type; no text and a box that is not ticked are no cell', () => {
  const doc = sheet();
  assert.deepEqual(on.setText(doc, ['c'], 'name', 'C'), {});
  assert.deepEqual(rowOf(doc, 'c'), [{ property: 'name', text: 'C' }]);
  assert.deepEqual(on.setText(doc, ['c'], 'name', 'See'), {});
  assert.deepEqual(rowOf(doc, 'c'), [{ property: 'name', text: 'See' }]);
  assert.deepEqual(on.setText(doc, ['c'], 'name', ''), {});
  assert.equal(rowOf(doc, 'c'), undefined);
  assert.deepEqual(on.setNumber(doc, ['a'], 'chance', 2.5), {});
  assert.deepEqual(cellOf(doc, 'a', 'chance'), { property: 'chance', number: 2.5 });
  assert.deepEqual(on.setChecked(doc, ['a'], 'handled', true), {});
  assert.deepEqual(cellOf(doc, 'a', 'handled'), { property: 'handled', checked: true });
  assert.deepEqual(on.setChecked(doc, ['a'], 'handled', false), {});
  assert.equal(cellOf(doc, 'a', 'handled'), undefined);
  /* the cells a row has keep their order: a value that changes stays where it was */
  assert.deepEqual(
    rowOf(doc, 'a')?.map(one => one.property),
    ['name', 'chance'],
  );
  refused(other => on.setNumber(other, ['a'], 'chance', Number.NaN), 'That is not a number.', sheet());
  refused(other => on.setNumber(other, ['a'], 'chance', Infinity), 'That is not a number.', sheet());
  refused(other => on.setText(other, ['a'], 'chance', 'three'), OTHER_TYPE, sheet());
  refused(other => on.setNumber(other, ['a'], 'name', 3), OTHER_TYPE, sheet());
  refused(other => on.setChecked(other, ['a'], 'name', true), OTHER_TYPE, sheet());
  refused(other => on.setText(other, ['gone'], 'name', 'x'), GONE, sheet());
  refused(other => on.setText(other, ['a'], 'gone', 'x'), GONE, sheet());
});

test('setDate, setDateTime and setTime: as ISO 8601 writes them, and refused for what is none', () => {
  const doc = sheet();
  assert.deepEqual(on.setDate(doc, ['a'], 'since', '2026-10-08'), {});
  assert.deepEqual(cellOf(doc, 'a', 'since'), { property: 'since', date: '2026-10-08' });
  assert.deepEqual(on.setDateTime(doc, ['a'], 'seen', '2026-10-08T09:30:00+02:00'), {});
  assert.deepEqual(cellOf(doc, 'a', 'seen'), { property: 'seen', dateTime: '2026-10-08T09:30:00+02:00' });
  assert.deepEqual(on.setTime(doc, ['a'], 'at', '09:30'), {});
  assert.deepEqual(cellOf(doc, 'a', 'at'), { property: 'at', time: '09:30' });
  /* nothing typed is no value */
  assert.deepEqual(on.setDate(doc, ['a'], 'since', ''), {});
  assert.equal(cellOf(doc, 'a', 'since'), undefined);
  refused(other => on.setDate(other, ['a'], 'since', '2026-02-30'), 'That is not a date.', sheet());
  refused(other => on.setDate(other, ['a'], 'since', 'tomorrow'), 'That is not a date.', sheet());
  refused(other => on.setDateTime(other, ['a'], 'seen', '2026-10-08 09:30'), 'That is not a date and a time.', sheet());
  refused(other => on.setTime(other, ['a'], 'at', '25:00'), 'That is not a time.', sheet());
  refused(other => on.setDate(other, ['a'], 'at', '2026-10-08'), OTHER_TYPE, sheet());
});

test('setOption and setNewOption: an option that is chosen, and one that is made and chosen in one step', () => {
  const doc = sheet();
  assert.deepEqual(on.setOption(doc, ['a'], 'severity', 'low'), {});
  assert.deepEqual(cellOf(doc, 'a', 'severity'), { property: 'severity', option: 'low' });
  /* "typing a name that is not an option and confirming creates the option", and chooses it */
  const medium = made(on.setNewOption(doc, ['a'], 'severity', 'Medium'));
  assert.deepEqual(nth(doc.properties, 7).options?.at(-1), { id: medium, name: 'Medium' });
  assert.deepEqual(cellOf(doc, 'a', 'severity'), { property: 'severity', option: medium });
  /* a name an option has, ignoring case, is that option, and none is made */
  assert.deepEqual(on.setNewOption(doc, ['b'], 'severity', 'HIGH'), {});
  assert.equal(nth(doc.properties, 7).options?.length, 3);
  assert.deepEqual(cellOf(doc, 'b', 'severity'), { property: 'severity', option: 'high' });
  /* of a multiple selection the new option is one more of the cell */
  const pilot = made(on.setNewOption(doc, ['b'], 'tags', 'Pilot'));
  assert.deepEqual(cellOf(doc, 'b', 'tags'), {
    property: 'tags',
    options: [{ option: 'grid' }, { option: pilot }],
  });
  refused(other => on.setOption(other, ['a'], 'severity', 'gone'), GONE, sheet());
  refused(other => on.setOption(other, ['a'], 'tags', 'grid'), OTHER_TYPE, sheet());
  refused(other => on.setNewOption(other, ['a'], 'severity', '  '), 'An option has a name.', sheet());
  refused(other => on.setNewOption(other, ['a'], 'name', 'x'), OTHER_TYPE, sheet());
});

test('addItem and removeItem: one option or one row more or fewer; a relation to one row holds the one that was added', () => {
  const doc = sheet();
  assert.deepEqual(on.addItem(doc, ['b'], 'tags', 'market'), {});
  assert.deepEqual(cellOf(doc, 'b', 'tags'), {
    property: 'tags',
    options: [{ option: 'grid' }, { option: 'market' }],
  });
  /* what a cell has already is not there twice */
  assert.deepEqual(on.addItem(doc, ['b'], 'tags', 'grid'), {});
  assert.equal(cellOf(doc, 'b', 'tags')?.options?.length, 2);
  assert.deepEqual(on.removeItem(doc, ['b'], 'tags', 'grid'), {});
  assert.deepEqual(cellOf(doc, 'b', 'tags'), { property: 'tags', options: [{ option: 'market' }] });
  assert.deepEqual(on.removeItem(doc, ['b'], 'tags', 'market'), {});
  assert.equal(cellOf(doc, 'b', 'tags'), undefined);
  assert.deepEqual(on.addItem(doc, ['c'], 'after', 'a'), {});
  assert.deepEqual(on.addItem(doc, ['c'], 'after', 'b'), {});
  assert.deepEqual(cellOf(doc, 'c', 'after'), { property: 'after', rows: [{ row: 'a' }, { row: 'b' }] });
  assert.deepEqual(on.addItem(doc, ['c'], 'one', 'a'), {});
  assert.deepEqual(on.addItem(doc, ['c'], 'one', 'b'), {});
  assert.deepEqual(cellOf(doc, 'c', 'one'), { property: 'one', rows: [{ row: 'b' }] });
  refused(other => on.addItem(other, ['b'], 'tags', 'gone'), GONE, sheet());
  /* a relation of the table to itself names a row the table has */
  refused(other => on.addItem(other, ['b'], 'after', 'gone'), GONE, sheet());
  refused(other => on.addItem(other, ['b'], 'severity', 'high'), OTHER_TYPE, sheet());
  refused(other => on.removeItem(other, ['b'], 'name', 'x'), OTHER_TYPE, sheet());
});

test('addItem and clearCell: the item of the project a relation names, and a cell that is cleared whatever it holds', () => {
  const doc = sheet();
  assert.deepEqual(on.addItem(doc, ['a'], 'shown', 'item-1'), {});
  assert.deepEqual(on.addItem(doc, ['a'], 'shown', 'item-2'), {});
  assert.deepEqual(cellOf(doc, 'a', 'shown'), { property: 'shown', rows: [{ row: 'item-2' }] });
  assert.deepEqual(on.clearCell(doc, ['a'], 'shown'), {});
  assert.equal(cellOf(doc, 'a', 'shown'), undefined);
  assert.deepEqual(on.clearCell(doc, ['b'], 'after'), {});
  assert.equal(cellOf(doc, 'b', 'after'), undefined);
  /* a cell that holds a value under the key of another type, as after a change of type, is cleared too, and a new
     value takes its place */
  rowOf(doc, 'a')?.push({ property: 'chance', text: 'three' });
  assert.deepEqual(on.setNumber(doc, ['a'], 'chance', 3), {});
  assert.deepEqual(cellOf(doc, 'a', 'chance'), { property: 'chance', number: 3 });
  rowOf(doc, 'a')?.push({ property: 'since', text: 'soon' });
  assert.deepEqual(on.clearCell(doc, ['a'], 'since'), {});
  assert.equal(cellOf(doc, 'a', 'since'), undefined);
  refused(other => on.addItem(other, ['a'], 'name', 'item-1'), OTHER_TYPE, sheet());
  refused(other => on.clearCell(other, ['a'], 'gone'), GONE, sheet());
});

test('one property is set for several rows, and they are cleared, as one step; nothing changes where one of them is gone', () => {
  const doc = sheet();
  assert.deepEqual(on.setOption(doc, ['a', 'b', 'c'], 'severity', 'high'), {});
  assert.deepEqual(
    ['a', 'b', 'c'].map(row => cellOf(doc, row, 'severity')?.option),
    ['high', 'high', 'high'],
  );
  assert.deepEqual(on.setChecked(doc, ['a', 'c'], 'handled', true), {});
  assert.deepEqual(
    ['a', 'b', 'c'].map(row => cellOf(doc, row, 'handled')?.checked),
    [true, undefined, true],
  );
  assert.deepEqual(on.addItem(doc, ['a', 'b'], 'tags', 'market'), {});
  assert.deepEqual(
    ['a', 'b'].map(row => cellOf(doc, row, 'tags')?.options?.map(one => one.option)),
    [['market'], ['grid', 'market']],
  );
  assert.deepEqual(on.clearCell(doc, ['a', 'b', 'c'], 'severity'), {});
  assert.deepEqual(
    ['a', 'b', 'c'].map(row => cellOf(doc, row, 'severity')),
    [undefined, undefined, undefined],
  );
  refused(other => on.setOption(other, ['a', 'gone'], 'severity', 'high'), GONE, sheet());
});

/* ---- the relations (spec 098, FR-005, FR-027) ---- */

const PARENT_ONLY = 'Only a relation to this table can be the parent.';
const UNDER_ITSELF = 'That would put a row under itself.';
const PARENT_HOLDS_ONE = 'The parent relation holds one row.';

test('createRelation: a relation with "the target file" and "one row or no limit", after the others or after a column, with a name no other has', () => {
  const doc = sheet();
  const property13 = made(on.createRelation(doc, 'Owner', { target: 'stak0000', limit: 'one' }));
  assert.deepEqual(doc.properties.at(-1), {
    id: property13,
    name: 'Owner',
    type: 'relation',
    target: 'stak0000',
    limit: 'one',
  });
  /* a relation to the table itself names no table, and one that holds any number of rows no limit */
  const property14 = made(on.createRelation(doc, ' After ', { after: 'name' }));
  assert.deepEqual(doc.properties[1], { id: property14, name: 'After 2', type: 'relation' });
  /* no row has a value for it, and no view says anything of it */
  assert.deepEqual([doc.rows, doc.views], [sheet().rows, sheet().views]);
  refused(other => on.createRelation(other, '  ', { target: 'stak0000' }), 'A property has a name.', sheet());
  refused(other => on.createRelation(other, 'Owner', { after: 'gone' }), GONE, sheet());
});

test('setRelationLimit: whether a cell holds one row or any number; a cell that holds more keeps them, and the parent relation holds one', () => {
  const doc = sheet();
  assert.deepEqual(on.addItem(doc, ['c'], 'after', 'a'), {});
  assert.deepEqual(on.addItem(doc, ['c'], 'after', 'b'), {});
  assert.deepEqual(on.setRelationLimit(doc, 'after', 'one'), {});
  assert.deepEqual(doc.properties[9], { id: 'after', name: 'After', type: 'relation', limit: 'one' });
  assert.deepEqual(cellOf(doc, 'c', 'after'), { property: 'after', rows: [{ row: 'a' }, { row: 'b' }] });
  /* picking a row in a relation limited to one replaces what the cell holds */
  assert.deepEqual(on.addItem(doc, ['c'], 'after', 'b'), {});
  assert.deepEqual(cellOf(doc, 'c', 'after'), { property: 'after', rows: [{ row: 'b' }] });
  assert.deepEqual(on.setRelationLimit(doc, 'after', undefined), {});
  assert.deepEqual(doc.properties[9], { id: 'after', name: 'After', type: 'relation' });
  /* the limit it has already changes nothing */
  const was = structuredClone(doc);
  assert.deepEqual(on.setRelationLimit(doc, 'after', undefined), {});
  assert.deepEqual(doc, was);
  refused(other => on.setRelationLimit(other, 'gone', 'one'), GONE, sheet());
  refused(other => on.setRelationLimit(other, 'note', 'one'), OTHER_TYPE, sheet());
  const nested = sheet();
  assert.deepEqual(on.setParentRelation(nested, 'one'), {});
  refused(other => on.setRelationLimit(other, 'one', undefined), PARENT_HOLDS_ONE, nested);
  assert.deepEqual(on.setRelationLimit(nested, 'one', 'one'), {});
});

test('setRelationTarget: the table a relation names rows of, or this table; what its cells hold stays, and the parent relation stays one to this table', () => {
  const doc = sheet();
  assert.deepEqual(on.setRelationTarget(doc, 'after', 'stak0000'), {});
  assert.deepEqual(doc.properties[9], { id: 'after', name: 'After', type: 'relation', target: 'stak0000' });
  /* the value is not removed: it names a row that is not found in the other table */
  assert.deepEqual(cellOf(doc, 'b', 'after'), { property: 'after', rows: [{ row: 'a' }] });
  assert.deepEqual(on.setRelationTarget(doc, 'after', undefined), {});
  assert.deepEqual(doc.properties[9], { id: 'after', name: 'After', type: 'relation' });
  /* the table by the id of its own item is this table, and is not named */
  assert.deepEqual(on.setRelationTarget(doc, 'after', 'risk0000', 'risk0000'), {});
  assert.deepEqual(doc.properties[9], { id: 'after', name: 'After', type: 'relation' });
  refused(other => on.setRelationTarget(other, 'gone', 'stak0000'), GONE, sheet());
  refused(other => on.setRelationTarget(other, 'note', 'stak0000'), OTHER_TYPE, sheet());
  const nested = sheet();
  assert.deepEqual(on.setParentRelation(nested, 'one'), {});
  refused(other => on.setRelationTarget(other, 'one', 'stak0000'), PARENT_ONLY, nested);
  assert.deepEqual(on.setRelationTarget(nested, 'one', undefined), {});
});

test('setParentRelation: "a relation to this file becomes the parent relation", with the limit one; the one that was is no longer', () => {
  const doc = sheet();
  assert.deepEqual(on.setParentRelation(doc, 'after'), {});
  assert.deepEqual(doc.properties[9], { id: 'after', name: 'After', type: 'relation', limit: 'one', parent: true });
  /* what the cells hold stays */
  assert.deepEqual(cellOf(doc, 'b', 'after'), { property: 'after', rows: [{ row: 'a' }] });
  assert.deepEqual(on.setParentRelation(doc, 'one'), {});
  assert.deepEqual(
    [doc.properties[9], doc.properties[10]],
    [
      { id: 'after', name: 'After', type: 'relation', limit: 'one' },
      { id: 'one', name: 'Under', type: 'relation', limit: 'one', parent: true },
    ],
  );
  /* the parent relation it is already changes nothing */
  const was = structuredClone(doc);
  assert.deepEqual(on.setParentRelation(doc, 'one'), {});
  assert.deepEqual(doc, was);
  /* a relation that names the table by the id of its own item is one to the table itself */
  const own = sheet();
  nth(own.properties, 9).target = 'risk0000';
  assert.deepEqual(on.setParentRelation(own, 'after', 'risk0000'), {});
  assert.equal(nth(own.properties, 9).parent, true);
  /* "only a relation to this file can be the parent" */
  const other = (): KnowledgeTableDocument => {
    const made = sheet();
    nth(made.properties, 9).target = 'stak0000';
    return made;
  };
  refused(made => on.setParentRelation(made, 'after'), PARENT_ONLY, other());
  refused(made => on.setParentRelation(made, 'after', 'risk0000'), PARENT_ONLY, other());
  refused(made => on.setParentRelation(made, 'note'), PARENT_ONLY, sheet());
  refused(made => on.setParentRelation(made, 'gone'), GONE, sheet());
  /* rows that are under each other in a circle by a relation cannot be nested by it */
  const circle = sheet();
  assert.deepEqual(on.addItem(circle, ['a'], 'after', 'b'), {});
  refused(made => on.setParentRelation(made, 'after'), UNDER_ITSELF, circle);
});

test('a row under a parent: "a change that would make a row its own ancestor is refused", for one row and for several', () => {
  const doc = sheet();
  assert.deepEqual(on.setParentRelation(doc, 'one'), {});
  assert.deepEqual(on.addItem(doc, ['b'], 'one', 'a'), {});
  assert.deepEqual(on.addItem(doc, ['c'], 'one', 'b'), {});
  /* a under b under c under ... a */
  refused(other => on.addItem(other, ['a'], 'one', 'a'), UNDER_ITSELF, structuredClone(doc));
  refused(other => on.addItem(other, ['a'], 'one', 'b'), UNDER_ITSELF, structuredClone(doc));
  refused(other => on.addItem(other, ['a'], 'one', 'c'), UNDER_ITSELF, structuredClone(doc));
  refused(other => on.addItem(other, ['c', 'a'], 'one', 'b'), UNDER_ITSELF, structuredClone(doc));
  /* a row is moved under another one that is not under it, and is taken out from under its parent */
  assert.deepEqual(on.addItem(doc, ['c'], 'one', 'a'), {});
  assert.deepEqual(cellOf(doc, 'c', 'one'), { property: 'one', rows: [{ row: 'a' }] });
  assert.deepEqual(on.removeItem(doc, ['c'], 'one', 'a'), {});
  assert.equal(cellOf(doc, 'c', 'one'), undefined);
  /* b is no longer over c, so b can be under c */
  assert.deepEqual(on.removeItem(doc, ['b'], 'one', 'a'), {});
  assert.deepEqual(on.addItem(doc, ['b'], 'one', 'c'), {});
  /* a relation that is not the parent relation is not looked at for it */
  assert.deepEqual(on.addItem(doc, ['a'], 'after', 'a'), {});
  /* a row that is added under a row of a view grouped by the parent relation is under it */
  const row4 = made(on.addRow(doc, { group: { property: 'one', key: 'c' } }));
  assert.deepEqual(cellOf(doc, row4, 'one'), { property: 'one', rows: [{ row: 'c' }] });
});

test('addRowNamed: a row that is made from a relation cell is after the others of its table, with the title that was typed', () => {
  const doc = sheet();
  const row4 = made(on.addRowNamed(doc, ' Launch '));
  assert.deepEqual(doc.rows.at(-1), { id: row4, cells: [{ property: 'name', text: 'Launch' }] });
  /* it is related in the same step, where the relation is to the table itself */
  assert.deepEqual(on.addItem(doc, ['a'], 'after', row4), {});
  assert.deepEqual(cellOf(doc, 'a', 'after'), { property: 'after', rows: [{ row: row4 }] });
  refused(other => on.addRowNamed(other, '  '), 'A row that is made from a cell has a title.', sheet());
  /* a table without a property that names its rows gets no row this way */
  const untitled = sheet();
  delete nth(untitled.properties, 0).title;
  refused(other => on.addRowNamed(other, 'Launch'), 'The table has no property that names its rows.', untitled);
});

test('a relation\'s `backlinkName` in a file is "kept as written" through every operation of its property and its cells', () => {
  const doc = sheet();
  Object.assign(nth(doc.properties, 9), { backlinkName: 'Before' });
  Object.assign(nth(doc.properties, 10), { target: 'stak0000', backlinkName: 'Risks' });
  const named: Named = { row: () => undefined, item: () => undefined };
  const steps: Array<(table: KnowledgeTableDocument) => on.Outcome> = [
    table => on.renameProperty(table, 'one', 'Owner'),
    table => on.moveProperty(table, 'one', 'name'),
    table => on.setRelationLimit(table, 'one', undefined),
    table => on.setRelationLimit(table, 'one', 'one'),
    table => on.setRelationTarget(table, 'one', 'mile0000'),
    table => on.addItem(table, ['a', 'b'], 'one', 'far'),
    table => on.removeItem(table, ['a'], 'one', 'far'),
    table => on.clearCell(table, ['b'], 'one'),
    table => on.changePropertyType(table, 'one', 'text', named),
    table => on.changePropertyType(table, 'one', 'relation', named),
    table => on.setParentRelation(table, 'after'),
    table => on.setRelationLimit(table, 'after', 'one'),
    table => on.addItem(table, ['c'], 'after', 'a'),
    table => on.groupBy(table, 'all', 'after'),
    table => on.deleteRows(table, ['a']),
    table => on.addRowNamed(table, 'D'),
    table => on.createRelation(table, 'More', { target: 'stak0000' }),
  ];
  for (const [at, step] of steps.entries()) {
    assert.deepEqual(step(doc).refused, undefined, `step ${at + 1}`);
    assert.deepEqual(
      ['after', 'one'].map(id => doc.properties.find(one => one.id === id)?.backlinkName),
      ['Before', 'Risks'],
      `step ${at + 1}`,
    );
  }
  /* and a relation that is made here has none */
  assert.equal(doc.properties.at(-1)?.backlinkName, undefined);
  /* a copy of the property has it as the property does: "backlinkName": "self.backlinkName" */
  const property14 = made(on.duplicateProperty(doc, 'one'));
  assert.equal(doc.properties.find(one => one.id === property14)?.backlinkName, 'Risks');
});

/* ---- the calculations (spec 098, FR-025) ---- */

test('calculate and removeCalculation: what the line under a column shows is kept with the column of the view, which stays where it shows', () => {
  const doc = risks();
  assert.deepEqual(on.calculate(doc, 'all', 'chance', 'sum'), {});
  /* the column gets its first setting, so the columns before it are listed too and it stays in its place */
  assert.deepEqual(view(doc, 'all').columns, [
    { property: 'name' },
    { property: 'severity' },
    { property: 'chance', calculate: 'sum' },
  ]);
  assert.deepEqual(on.calculate(doc, 'all', 'chance', 'average'), {});
  assert.deepEqual(view(doc, 'all').columns?.[2], { property: 'chance', calculate: 'average' });
  assert.deepEqual(on.calculate(doc, 'open', 'chance', 'max'), {});
  assert.deepEqual(view(doc, 'open').columns, [{ property: 'chance', width: 96, calculate: 'max' }]);
  /* "Choosing None under a column" */
  assert.deepEqual(on.removeCalculation(doc, 'open', 'chance'), {});
  assert.deepEqual(view(doc, 'open').columns, [{ property: 'chance', width: 96 }]);
  /* a column that has none is not listed for it */
  const same = risks();
  assert.deepEqual(on.removeCalculation(same, 'all', 'chance'), {});
  assert.deepEqual(same, risks());
  refused(
    other => on.calculate(other, 'all', 'severity', 'sum'),
    'That calculation does not suit the type of the property.',
  );
  refused(
    other => on.calculate(other, 'all', 'chance', 'earliest'),
    'That calculation does not suit the type of the property.',
  );
  refused(other => on.calculate(other, 'gone', 'chance', 'sum'), GONE);
  refused(other => on.calculate(other, 'all', 'gone', 'count-all'), GONE);
  refused(other => on.removeCalculation(other, 'gone', 'chance'), GONE);
});

/* The table ahead: what an operation is tried on while others are on their way to the storage. */
const boxes = (ticked: readonly string[]): KnowledgeTableDocument => ({
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    { id: 'chosen', name: 'Chosen', type: 'checkbox' },
  ],
  views: [{ id: 'all', name: 'All' }],
  /* a box that is not ticked has no cell, and a row without a cell has no list of them */
  rows: ['hydrogen', 'batteries', 'forecasting'].map(id =>
    ticked.includes(id) ? { id, cells: [{ property: 'chosen', checked: true }] } : { id },
  ),
});
const tick =
  (row: string, checked: boolean) =>
  (table: KnowledgeTableDocument): on.Outcome =>
    on.setChecked(table, [row], 'chosen', checked);
/* tries an operation on a table as the tool does: the table it leaves, or nothing where it changes nothing */
const triedOn = (
  table: KnowledgeTableDocument,
  by: (table: KnowledgeTableDocument) => on.Outcome,
): KnowledgeTableDocument | undefined => {
  const after = structuredClone(table);
  by(after);
  return JSON.stringify(after) === JSON.stringify(table) ? undefined : after;
};
/* the turn of an operation: it is done on the table as it is by then, which the table ahead is told */
const turn = (
  table: KnowledgeTableDocument,
  by: (table: KnowledgeTableDocument) => on.Outcome,
  asked: { done: (table: KnowledgeTableDocument) => void },
): KnowledgeTableDocument => {
  const now = structuredClone(table);
  by(now);
  asked.done(now);
  return now;
};
const tickedOf = (table: KnowledgeTableDocument | undefined): string[] =>
  (table?.rows ?? [])
    .filter(row => row.cells?.some(cell => cell.property === 'chosen' && cell.checked))
    .map(row => row.id);

test('the table ahead is the table as the operations on their way leave it, and none once they are answered', () => {
  const ahead = new on.Ahead<KnowledgeTableDocument>();
  assert.equal(ahead.now(), undefined);
  const held = boxes([]);
  const first = tick('hydrogen', true);
  const asked = ahead.asked(first, present(triedOn(held, first), 'triedOn(held, first)'));
  assert.deepEqual(tickedOf(ahead.now()), ['hydrogen']);
  /* taking away what was just added is no operation that changes nothing */
  assert.ok(triedOn(present(ahead.now(), 'ahead.now()'), tick('hydrogen', false)));
  assert.equal(triedOn(held, tick('hydrogen', false)), undefined);
  turn(held, first, asked);
  assert.deepEqual(tickedOf(ahead.now()), ['hydrogen'], 'while it is written');
  asked.over();
  assert.equal(ahead.now(), undefined);
});

test('a box that was ticked, taken back by Undo and ticked again while another tick is on its way is ticked: the table ahead is the one the Undo left', () => {
  const ahead = new on.Ahead<KnowledgeTableDocument>();
  /* hydrogen is ticked and held so; Undo is asked for, and at once the box of another row */
  const held = boxes(['hydrogen']);
  const other = tick('batteries', true);
  const asked = ahead.asked(other, present(triedOn(held, other), 'triedOn(held, other)'));
  assert.deepEqual(tickedOf(ahead.now()), ['hydrogen', 'batteries'], 'as it was tried: the Undo is not done yet');
  /* the Undo has its turn first and leaves hydrogen not ticked; then the tick of the other row is done on that */
  const undone = boxes([]);
  const written = turn(undone, other, asked);
  assert.deepEqual(tickedOf(written), ['batteries']);
  assert.deepEqual(tickedOf(ahead.now()), ['batteries'], 'the table ahead once the tick had its turn');
  /* hydrogen is ticked again before the other tick is answered */
  const again = triedOn(present(ahead.now(), 'ahead.now()'), tick('hydrogen', true));
  assert.ok(again, 'the tick of hydrogen changes the table ahead');
  assert.deepEqual(tickedOf(again), ['hydrogen', 'batteries']);
  asked.over();
  assert.equal(ahead.now(), undefined);
});

test('the operations that still wait are done on the table an operation before them was done on', () => {
  const ahead = new on.Ahead<KnowledgeTableDocument>();
  const held = boxes(['hydrogen']);
  const [second, third] = [tick('batteries', true), tick('forecasting', true)];
  const one = ahead.asked(second, present(triedOn(held, second), 'triedOn(held, second)'));
  const two = ahead.asked(
    third,
    present(triedOn(present(ahead.now(), 'ahead.now()'), third), "triedOn(present(ahead.now(), 'ahead.now()'), third)"),
  );
  assert.deepEqual(tickedOf(ahead.now()), ['hydrogen', 'batteries', 'forecasting']);
  /* an Undo had its turn before both */
  const afterSecond = turn(boxes([]), second, one);
  assert.deepEqual(tickedOf(ahead.now()), ['batteries', 'forecasting'], 'the third is done on what the second left');
  one.over();
  assert.deepEqual(tickedOf(ahead.now()), ['batteries', 'forecasting'], 'the third is still on its way');
  turn(afterSecond, third, two);
  assert.deepEqual(tickedOf(ahead.now()), ['batteries', 'forecasting']);
  two.over();
  assert.equal(ahead.now(), undefined);
});

test('a table that somebody put ahead is ahead until that is over, and an operation that was not done leaves none', () => {
  const ahead = new on.Ahead<KnowledgeTableDocument>();
  const put = boxes(['batteries']);
  const over = ahead.put(put);
  assert.equal(ahead.now(), put);
  over();
  assert.equal(ahead.now(), undefined);
  /* an operation whose turn never came */
  const never = ahead.asked(tick('hydrogen', true), boxes(['hydrogen']));
  never.over();
  assert.equal(ahead.now(), undefined);
  /* what was put ahead stays while an operation asked after it waits */
  const stays = ahead.put(put);
  const waits = ahead.asked(tick('hydrogen', true), boxes(['hydrogen', 'batteries']));
  stays();
  assert.deepEqual(tickedOf(ahead.now()), ['hydrogen', 'batteries']);
  waits.over();
  assert.equal(ahead.now(), undefined);
});
