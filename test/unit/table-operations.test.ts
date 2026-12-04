/* The operations of a knowledge table (spec 098, FR-012, FR-015, FR-016, FR-030): one function a gesture of the
   definition's "Gestures and operations" (definitions/designers/knowledge.md, knowledge.des), each compared here with
   what the definition says the gesture leaves. An operation that is refused changes nothing and says why. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KnowledgeTableDocument, TableView } from '../../src/storage/documents';
import * as on from '../../src/tools/adp/knowledge-designer/tools-operations';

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

test('addView: a new view with no settings, after the others, made the one the table is left in', () => {
  const doc = risks();
  assert.deepEqual(on.addView(doc), { made: 'view3' });
  assert.deepEqual(doc.views[2], { id: 'view3', name: 'View 3' });
  assert.equal(doc.activeView, 'view3');
  assert.deepEqual(on.addView(doc, 'Handled'), { made: 'view4' });
  assert.deepEqual(doc.views[3], { id: 'view4', name: 'Handled' });
  assert.equal(doc.activeView, 'view4');
  /* an id and a name the table has already are not given a second time */
  doc.views.push({ id: 'view6', name: 'View 6' });
  assert.deepEqual(on.addView(doc), { made: 'view7' });
  assert.equal(view(doc, 'view7').name, 'View 7');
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
  assert.deepEqual(on.duplicateView(doc, 'all'), { made: 'view3' });
  assert.deepEqual(ids(doc), ['all', 'view3', 'open']);
  assert.deepEqual(view(doc, 'view3'), { id: 'view3', name: 'All risks copy' });
  assert.deepEqual(on.duplicateView(doc, 'open'), { made: 'view4' });
  assert.deepEqual(ids(doc), ['all', 'view3', 'open', 'view4']);
  assert.deepEqual(view(doc, 'view4'), { ...original, id: 'view4', name: 'Open risks copy' });
  assert.equal(doc.activeView, undefined);
  /* the copy is its own: what changes in it does not change the original */
  on.removeSort(doc, 'view4', 0);
  on.removeCondition(doc, 'view4', [1, 1, 0]);
  on.unsetGroup(doc, 'view4', 'collapsed', 'low');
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
  on.addView(first);
  on.switchView(first, 'all');
  assert.deepEqual(on.deleteView(first, 'all'), {});
  assert.deepEqual(ids(first), ['open', 'view3']);
  assert.equal(first.activeView, undefined);

  /* a view the table is not in goes: it stays in its view, which is written when it is not the first */
  const other = risks();
  on.addView(other);
  assert.deepEqual(on.deleteView(other, 'open'), {});
  assert.equal(other.activeView, 'view3');
  on.deleteView(other, 'all');
  assert.equal(other.activeView, undefined);
  refused(doc => on.deleteView(doc, 'gone'), GONE);
});

test('moveView: after another view, or first; the table stays in the view it was in', () => {
  const doc = risks();
  on.addView(doc);
  on.switchView(doc, 'all');
  assert.deepEqual(on.moveView(doc, 'view3'), {});
  assert.deepEqual(ids(doc), ['view3', 'all', 'open']);
  /* the table was in its first view, which is written now that another is first */
  assert.equal(doc.activeView, 'all');
  assert.deepEqual(on.moveView(doc, 'view3', 'open'), {});
  assert.deepEqual(ids(doc), ['all', 'open', 'view3']);
  assert.equal(doc.activeView, undefined);
  assert.deepEqual(on.moveView(doc, 'all', 'open'), {});
  assert.deepEqual(ids(doc), ['open', 'all', 'view3']);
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

test('setColumn: a column hidden and shown; the view lists what differs from a column as it starts', () => {
  const doc = risks();
  assert.deepEqual(on.setColumn(doc, 'all', 'chance', { visible: false }), {});
  assert.deepEqual(view(doc, 'all').columns, [{ property: 'chance', visible: false }]);
  assert.deepEqual(on.setColumn(doc, 'all', 'handled', { visible: false }), {});
  assert.deepEqual(on.setColumn(doc, 'all', 'chance', { visible: true }), {});
  /* a column that says nothing of itself any more stays in the list, for its place among the columns */
  assert.deepEqual(view(doc, 'all').columns, [{ property: 'chance' }, { property: 'handled', visible: false }]);
  /* one that is shown already and was not listed is not listed for that */
  assert.deepEqual(on.setColumn(doc, 'all', 'severity', { visible: true }), {});
  assert.deepEqual(view(doc, 'all').columns, [{ property: 'chance' }, { property: 'handled', visible: false }]);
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
