/* The canvas of a project's structure in whatever language (operations.ts, client/layout.ts, figures.ts): what is put on
   it and where, how elements are linked and what a type is shown as, the figures and their anchors, what is wrong with a
   canvas, the check of its file against the source, and what a new one starts with. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TextForm } from '../../../../../core/platform/disk';
import { structureChecks } from '../checks';
import { anchorsOf, laidOut } from '../client/layout';
import type { StructureDocument } from '../document';
import { figureName, figureOf, FIGURES } from '../figures/figures';
import { structureItems } from '../items';
import { isSourcePath, type StructureLanguage } from '../language';
import * as ops from '../operations';
import { structureReads } from '../reads';
import { FORMS, moduleNamed, parted, shortName, type SourceDeclaration } from '../source';
import { emptyCanvas, exampleOf } from '../disk/public';
import { standIn } from '../../../../../../test/support/stand-in';
import { leading, nth } from '../../../../../core/platform/present';

/* a language of the test: each line of a file is the form and the name of a type */
const typesIn = (text: string): SourceDeclaration[] =>
  text
    .split('\n')
    .filter(Boolean)
    .map((said, at) => {
      const [form, name] = leading(said.split(' '), 2);
      assert.ok(FORMS.includes(form as SourceDeclaration['form']), form);
      return {
        fullName: `Atlas.${name}`,
        namespace: 'Atlas',
        name,
        form: form as SourceDeclaration['form'],
        modifiers: [],
        bases: [],
        members: ['Length', 'Add()'],
        line: at + 1,
      };
    });
const language: StructureLanguage = {
  kind: 'plan-structure',
  fileKind: 'adp/plan-structure@0.0.1',
  name: 'Plan',
  project: 'a plan',
  sections: [{ title: 'Types', forms: FORMS }],
  files: { kinds: [], endings: ['.plan'], made: /(^|\/)made\// },
  typesIn,
  around: { called: 'In', none: 'Nothing' },
  basesOf: () => 'Of',
  agent: {
    name: 'plan',
    shows: 'the types',
    example: { type: 'A', full: 'A', file: 'a.plan', other: 'B', otherFile: 'b.plan' },
  },
};
const checks = structureChecks(language);
const items = structureItems(
  standIn<TextForm<StructureDocument>>({ read: JSON.parse, write: (doc: StructureDocument) => JSON.stringify(doc) }),
);
const empty = emptyCanvas;
const FEEDER = { file: 'Network/Feeder.plan', ...nth(typesIn('class Feeder'), 0) };
const SWITCH = { file: 'ISwitch.plan', ...nth(typesIn('interface ISwitch'), 0) };

function linked() {
  const doc = empty();
  const feeder = ops.addType(doc, { x: 0, y: 0 }, FEEDER);
  const pattern = ops.addFigure(doc, { x: 400, y: 0 }, 'pattern/observer');
  const arrow = ops.addRelation(doc, { id: feeder }, { id: pattern, anchor: 'observer-2' }, 'observes');
  return { doc, feeder, pattern, arrow };
}

test('every figure has its own name, sides to link and anchors on it, and its anchors have their own ids', () => {
  assert.equal(new Set(FIGURES.map(figureName)).size, FIGURES.length);
  for (const group of ['uml', 'flowchart', 'pattern']) {
    assert.ok(
      FIGURES.some(figure => figure.group === group),
      group,
    );
  }
  for (const figure of FIGURES) {
    const name = figureName(figure);
    assert.equal(figureOf(name), figure);
    const ids = figure.anchors.map(anchor => anchor.id);
    assert.equal(new Set(ids).size, ids.length, name);
    for (const side of ['top', 'right', 'bottom', 'left']) {
      assert.ok(ids.includes(side), `${name} has no ${side}`);
    }
    for (const { id, x, y } of figure.anchors) {
      assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1, `${name}: ${id} is beside the figure`);
    }
    if (figure.group === 'pattern') {
      assert.ok(figure.about && figure.anchors.some(anchor => anchor.means), `${name} says nothing of its roles`);
    }
  }
});

test('a type is drawn as its form until it is shown as something else, and its arrows stay', () => {
  const { doc, feeder, arrow } = linked();
  const one = () => {
    const found = doc.elements.find(each => each.id === feeder);
    assert.ok(found?.is === 'type');
    return found;
  };
  assert.equal(figureName(ops.drawnAs(one())), 'uml/class');
  ops.reconnect(doc, arrow, 'to', { id: feeder });
  ops.reconnect(doc, arrow, 'to', { id: nth(doc.elements, 1).id, anchor: 'observer-1' });
  ops.showAs(doc, feeder, 'pattern/strategy');
  assert.equal(figureName(ops.drawnAs(one())), 'pattern/strategy');
  assert.equal(one().type, 'Atlas.Feeder');
  assert.equal(doc.relations.length, 1);
  assert.ok(anchorsOf(one()).some(anchor => anchor.id === 'strategy-1'));
  ops.showAs(doc, feeder, undefined, 2);
  assert.equal(one().figure, undefined);
  assert.deepEqual(ops.findingsOf(doc), []);
});

test('an arrow to an anchor its element has no more arrives at a side instead, and one that cannot be is refused', () => {
  const { doc, feeder, pattern } = linked();
  assert.match(ops.whyNotRelation(doc, { id: feeder }, { id: feeder }) ?? '', /itself/);
  assert.ok(ops.whyNotRelation(doc, { id: feeder }, { id: 'nowhere' }));
  assert.ok(ops.whyNotRelation(doc, { id: feeder }, { id: pattern, anchor: 'nowhere' }));
  ops.showAs(doc, pattern, 'flowchart/process');
  const { curves } = laidOut(doc);
  assert.equal(curves.size, 1);
  for (const curve of curves.values()) {
    assert.doesNotMatch(curve.d, /NaN/);
  }
});

test('a new element goes beside the one that is selected, on no other', () => {
  const { doc, feeder } = linked();
  const place = ops.placeForNew(doc, feeder);
  assert.equal(place.x, 280);
  const [, pattern] = leading(doc.elements, 2);
  assert.ok(place.y >= pattern.y + pattern.height, 'it is on the pattern beside it');
  assert.equal(ops.placeForNew(doc).x, 0);
  assert.deepEqual(ops.placeForNew(empty()), { x: 0, y: 0 });
});

test('what is taken away takes its arrows along', () => {
  const { doc, pattern } = linked();
  ops.removeAll(doc, [pattern]);
  assert.equal(doc.elements.length, 1);
  assert.deepEqual(doc.relations, []);
});

test('the check of a file names a type its file no longer declares, and a file that is gone', async () => {
  const doc = empty();
  ops.addType(doc, { x: 0, y: 0 }, FEEDER);
  ops.addType(doc, { x: 300, y: 0 }, SWITCH);
  const SOURCES: Readonly<Record<string, string>> = { 'Network/Feeder.plan': 'class Cable' };
  const found = await checks(
    standIn<Parameters<typeof checks>[0]>({
      text: '',
      document: doc,
      beside: (path: string) => Promise.resolve(SOURCES[path]),
    }),
  );
  assert.deepEqual(found, [
    ops.missingSaid('Atlas.Feeder', 'Network/Feeder.plan'),
    ops.missingSaid('Atlas.ISwitch', 'ISwitch.plan'),
  ]);
  /* an arrow that leads nowhere is named without the source */
  doc.relations.push({ id: 'r', from: nth(doc.elements, 0).id, to: 'nowhere' });
  assert.equal(ops.findingsOf(doc).length, 1);
});

test('a new canvas is one its tool reads, with nothing wrong in it, and an empty one holds nothing', () => {
  const example = exampleOf('Plan');
  assert.equal(structureReads(example), undefined);
  assert.deepEqual(ops.findingsOf(example), []);
  assert.deepEqual(
    example.elements.map(one => one.is),
    ['note', 'figure'],
  );
  assert.notEqual(nth(exampleOf('Plan').elements, 0).id, nth(example.elements, 0).id);
  assert.deepEqual(emptyCanvas(), empty());
  assert.ok(structureReads({ elements: [{ id: 'a', is: 'cloud' }], relations: [] }));
});

test('Link lists the elements, and gives one another id with the arrows that name it', () => {
  const { doc, feeder, pattern } = linked();
  assert.deepEqual(
    items.items(doc).map(one => [one.key, one.name]),
    [
      [feeder, 'Feeder'],
      [pattern, 'Observer'],
    ],
  );
  const updated = items.update(doc, { key: pattern, newId: 'shared', name: 'Watchers' });
  assert.equal(updated?.relations[0]?.to, 'shared');
  assert.equal(nth(updated.elements, 1).id, 'shared');
  assert.equal(nth(items.items(updated), 1).name, 'Watchers');
  assert.equal(items.update(doc, { key: 'nowhere', newId: 'x' }), undefined);
});

test('every form a type can have has its box, and a file is source by its ending where no build made it', () => {
  for (const form of FORMS) {
    assert.ok(figureOf(`uml/${form}`)?.holds, form);
  }
  assert.equal(isSourcePath(language, 'network/Feeder.PLAN'), true);
  for (const path of ['../Feeder.plan', 'made/Feeder.plan', 'network/made/Feeder.plan', 'Feeder.txt']) {
    assert.equal(isSourcePath(language, path), false, path);
  }
});

test('a type is called without what it is in, and a module by its file', () => {
  assert.equal(shortName('Atlas.Grid.Box`1'), 'Box');
  assert.equal(shortName('inner::Reading'), 'Reading');
  assert.equal(shortName(nth(moduleNamed('outage.service', [], ['a']), 0).fullName), 'outage.service');
  assert.deepEqual(moduleNamed('empty', ['a'], []), []);
  assert.deepEqual(parted('a: Map<string, number>, b = (x) => x, c: Fn(u8) -> u8'), [
    'a: Map<string, number>',
    'b = (x) => x',
    'c: Fn(u8) -> u8',
  ]);
});
