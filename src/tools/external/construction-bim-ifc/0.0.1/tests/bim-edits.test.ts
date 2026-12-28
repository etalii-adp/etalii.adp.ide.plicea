/* What a person and the agent change of a model: parameters move everything that follows them, walls keep their openings
   and meet at their corners, and what is removed leaves nothing behind. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import { emptyModel, exampleModel } from '../document';
import { edited, type Edit } from '../format/edits/edits';
import { elementIn, elementsOf, storeysOf, type Element } from '../format/elements';
import { modelOf } from '../format/file';
import { findingsOf } from '../format/findings';
import { parametersOf, worked } from '../format/shapes/formulas';
import { shapeOf } from '../format/shapes/shapes';
import { volumeOf } from '../format/shapes/solids';

const house = exampleModel('House');
const called = (text: string, name: string): Element =>
  present(
    elementsOf(modelOf(text)).find(one => one.name === name),
    name,
  );
const change = (text: string, does: (edit: Edit) => void): string => edited(text, does).text;
const volume = (text: string, id: string): number => {
  const model = modelOf(text);
  return volumeOf(shapeOf(model, present(model.get(id), id)).parts.flatMap(one => one.faces));
};
const near = (a: number | undefined, b: number, by = 1e-6): void => {
  assert.ok(a !== undefined && Math.abs(a - b) < by, `${String(a)} is not ${b}`);
};

test('formulas are worked out as sums are', () => {
  const names = (name: string): number => {
    if (name === 'A') {
      return 2;
    }
    throw new Error(`there is no parameter ${name}`);
  };
  assert.equal(worked('= 1 + 2 * 3', names), 7);
  assert.equal(worked('(1 + 2) * -A', names), -6);
  assert.equal(worked('-A^2', names), -4);
  assert.equal(worked('max(1, A, min(9, 3)) / 2', names), 1.5);
  for (const wrong of ['', '1 +', '(1', 'B', '1 / 0', '2 A', 'constructor(1)', '1 $ 2']) {
    assert.throws(() => worked(wrong, names), wrong);
  }
});

test('a parameter changes the measures that follow it, by way of other parameters and of types too', () => {
  const text = change(house, edit => {
    edit.setParameter('WallHeight', { value: 3.2 });
  });
  near(parametersOf(modelOf(text)).find(one => one.name === 'WindowHeight')?.value, 1.8);
  for (const wall of ['South wall', 'East wall', 'Inner wall']) {
    near(called(text, wall).dims.Height, 3.2);
  }
  near(called(text, 'Bedroom window').dims.Height, 1.8);
  near(called(text, 'Roof').dims.Base, 3.2);
  near(called(text, 'Front door').dims.Height, 2.1);
  assert.deepEqual(findingsOf(text), []);
});

test('a measure of an element goes before the one of its type, and a number ends a formula', () => {
  const south = called(house, 'South wall').id;
  const own = change(house, edit => {
    edit.setMeasure(south, 'Height', 3.5);
  });
  near(called(own, 'South wall').dims.Height, 3.5);
  near(called(own, 'East wall').dims.Height, 2.8);
  const roof = called(own, 'Roof').id;
  const loose = change(own, edit => {
    edit.setMeasure(roof, 'Base', 4);
    edit.setParameter('WallHeight', { value: 3 });
  });
  near(called(loose, 'Roof').dims.Base, 4);
  near(called(loose, 'East wall').dims.Height, 3);
  near(called(loose, 'South wall').dims.Height, 3.5);
});

test('a new element says a measure itself where it is given another than its type has', () => {
  let type = '';
  const text = change(emptyModel('Types'), edit => {
    type = edit.addType('window', 'Window');
    edit.setTypeMeasure(type, 'Width', 1.2);
    edit.setTypeMeasure(type, 'Height', 1);
    const wall = edit.addWall([0, 0], [8, 0]);
    edit.addFilling('window', wall, 2, { name: 'Wide', of: type, dims: { Width: 2.4 } });
    edit.addFilling('window', wall, 6, { name: 'Usual', of: type });
  });
  const taller = change(text, edit => {
    edit.setTypeMeasure(type, 'Width', 1);
    edit.setTypeMeasure(type, 'Height', 1.4);
  });
  const [wide, usual] = [called(taller, 'Wide'), called(taller, 'Usual')];
  assert.deepEqual([wide.dims.Width, wide.dims.Height], [2.4, 1.4]);
  assert.deepEqual([usual.dims.Width, usual.dims.Height], [1, 1.4]);
});

test('a parameter is renamed in the formulas that use it, and is not removed while one does', () => {
  const text = change(house, edit => {
    edit.renameParameter('WallHeight', 'FloorHeight');
  });
  assert.deepEqual(findingsOf(text), []);
  near(called(text, 'East wall').dims.Height, 2.8);
  assert.throws(
    () =>
      change(text, edit => {
        edit.removeParameter('FloorHeight');
      }),
    /used by/,
  );
  assert.throws(
    () =>
      change(text, edit => {
        edit.setParameter('FloorHeight', { formula: 'WindowHeight' });
      }),
    /itself/,
  );
  assert.throws(
    () =>
      change(text, edit => {
        edit.setParameter('two words', { value: 1 });
      }),
    /no name/,
  );
});

test('the last thing of a file that is removed leaves its id to nobody in the same change', () => {
  const { text } = edited(emptyModel('House'), edit => {
    edit.setParameter('Height', { value: 3 });
  });
  const renamed = edited(text, edit => {
    edit.renameParameter('Height', 'WallHeight');
  }).text;
  assert.deepEqual(findingsOf(renamed), []);
  assert.deepEqual(
    parametersOf(modelOf(renamed)).map(one => one.name),
    ['WallHeight'],
  );
});

test('walls that meet at a corner fill it once, and each keeps its openings when it moves', () => {
  const text = change(emptyModel('Walls'), edit => {
    const a = edit.addWall([0, 0], [4, 0], { name: 'A' });
    edit.addWall([4, 0], [4, 3], { name: 'B' });
    edit.addFilling('door', a, 1, { name: 'Door' });
  });
  const [a, b] = [called(text, 'A'), called(text, 'B')];
  /* 4 m and 3 m of 0.2 m, the corner of half a wall each way beyond their lines filled once */
  near(volume(text, a.id) + volume(text, b.id), (4 + 3) * 0.2 * 3 - 0.9 * 2.1 * 0.2, 1e-6);
  const longer = change(text, edit => {
    edit.setLine(a.id, [-1, 0], [4, 0]);
  });
  near(called(longer, 'Door').dims.Offset, 0.55);
  near(called(longer, 'Door').at[0], -0.45);
  const away = change(text, edit => {
    edit.move([b.id], 2, 0);
  });
  near(volume(away, b.id), 3 * 0.2 * 3);
  near(volume(away, a.id), 4 * 0.2 * 3 - 0.9 * 2.1 * 0.2);
  const thick = change(text, edit => {
    edit.setMeasure(a.id, 'Thickness', 0.4);
  });
  near(volume(thick, a.id) + volume(thick, b.id), 4 * 0.4 * 3 + 3 * 0.2 * 3 - 0.9 * 2.1 * 0.4 + 0, 0.2);
  assert.deepEqual(findingsOf(thick), []);
});

test('a wall that turns and is copied takes its doors with it', () => {
  const south = called(house, 'South wall');
  const text = change(house, edit => {
    edit.turnTo(south.id, 45);
  });
  near(called(text, 'Front door').turn, 45);
  near(called(text, 'Front door').dims.Offset, 1);
  const { text: twice, made } = edited(house, edit => edit.copy([south.id], 0, -10));
  const [copy] = made;
  const model = modelOf(twice);
  const wall = present(elementIn(model, present(copy, 'the copy')), 'the copy');
  assert.equal(wall.start?.[1], -10);
  assert.equal(wall.name, 'South wall 2');
  assert.equal(elementsOf(model).filter(one => one.host === wall.id).length, 2);
  assert.equal(wall.of, south.of);
  assert.deepEqual(findingsOf(twice), []);
});

test('what is removed leaves nothing of its own behind', () => {
  const start = change(emptyModel('Gone'), edit => {
    edit.addWall([0, 0], [4, 0], { name: 'Stays' });
  });
  const more = change(start, edit => {
    const wall = edit.addWall([0, 5], [4, 5], { name: 'Goes' });
    edit.addFilling('window', wall, 2, { name: 'Window' });
    edit.setProperty(wall, 'Mine', 'Checked', true);
    edit.colour(wall, { colour: [1, 0, 0], clear: 0 });
  });
  const gone = change(more, edit => {
    edit.remove([called(more, 'Goes').id]);
  });
  assert.equal(modelOf(gone).entities.size, modelOf(start).entities.size);
  assert.deepEqual(
    elementsOf(modelOf(gone)).map(one => one.name),
    ['Stays'],
  );
  assert.deepEqual(findingsOf(gone), []);
});

test('a storey is lifted with all that stands on it, and walls follow how high their storey is', () => {
  let text = change(house, edit => {
    edit.addStorey('First floor', 3);
  });
  const [ground, first] = storeysOf(modelOf(text));
  assert.ok(ground && first);
  near(ground.height, 3);
  text = change(text, edit => {
    const wall = edit.addWall([0, 0], [3, 0], { name: 'Upper', storey: first.id });
    edit.addFilling('window', wall, 1.5, { name: 'Upper window' });
    edit.setMeasure(called(house, 'Inner wall').id, 'Height', '=StoreyHeight - 0.2');
  });
  near(called(text, 'Inner wall').dims.Height, 2.8);
  text = change(text, edit => {
    edit.setElevation(first.id, 3.4);
  });
  near(called(text, 'Upper').at[2], 3.4);
  near(called(text, 'Upper window').at[2], 4.3);
  near(called(text, 'Inner wall').dims.Height, 3.2);
  text = change(text, edit => {
    edit.toStorey([called(text, 'Upper').id], ground.id);
  });
  near(called(text, 'Upper').at[2], 0);
  assert.equal(called(text, 'Upper window').storey, ground.id);
  text = change(text, edit => {
    edit.remove([ground.id]);
  });
  assert.equal(elementsOf(modelOf(text)).length, 0);
});

test('a storey that lies at a formula is lifted when its parameter changes, before what follows its height', () => {
  let text = change(house, edit => {
    edit.setParameter('FloorHeight', { value: 3 });
    const upper = edit.addStorey('First floor', 3);
    edit.setElevation(upper, '=FloorHeight');
    edit.setMeasure(called(house, 'Inner wall').id, 'Height', '=StoreyHeight - 0.2');
  });
  text = change(text, edit => {
    edit.setParameter('FloorHeight', { value: 4 });
  });
  near(storeysOf(modelOf(text))[1]?.elevation, 4);
  near(called(text, 'Inner wall').dims.Height, 3.8);
  text = change(text, edit => {
    edit.renameParameter('FloorHeight', 'Floor');
    assert.throws(() => {
      edit.removeParameter('Floor');
    }, /First floor/);
  });
  const [, upper] = storeysOf(modelOf(text));
  assert.ok(upper);
  assert.deepEqual(findingsOf(text), []);
  text = change(text, edit => {
    edit.setElevation(upper.id, 3.5);
  });
  assert.ok(!text.includes("'Elevation',$,IFCTEXT("));
});

test('what cannot be is refused in words', () => {
  const south = called(house, 'South wall').id;
  assert.throws(
    () =>
      change(house, edit => {
        edit.setMeasure(south, 'Height', -1);
      }),
    /more than zero/,
  );
  assert.throws(
    () =>
      change(house, edit => {
        edit.setMeasure(south, 'Colour', 1);
      }),
    /no measure Colour/,
  );
  assert.throws(() => change(house, edit => edit.addWall([1, 1], [1, 1])), /longer than/);
  assert.throws(
    () =>
      change(house, edit => {
        edit.setMeasure(called(house, 'Front door').id, 'Offset', 7.5);
      }),
    /does not fit/,
  );
  assert.throws(
    () =>
      change(house, edit => {
        edit.assignType([south], called(house, 'Kitchen window').of);
      }),
    /cannot be of the type/,
  );
  assert.throws(() => change(house, edit => edit.addFilling('door', '99999', 1)), /has the id 99999/);
});

test('two who add at the same moment give what they make other ids and other relations', () => {
  const base = emptyModel('Together');
  const one = edited(base, edit => edit.addWall([0, 0], [1, 0]), 0.2);
  const other = edited(base, edit => edit.addWall([0, 2], [1, 2]), 0.7);
  assert.notEqual(one.made, other.made);
  const [mine, theirs] = [one, other].map(
    ({ text }) => text.slice(base.indexOf('ENDSEC;\nEND-ISO')).split('ENDSEC;')[0] ?? '',
  );
  const both = base.replace('ENDSEC;\nEND-ISO', () => `${mine ?? ''}\n${theirs ?? ''}ENDSEC;\nEND-ISO`);
  assert.deepEqual(findingsOf(both), []);
  assert.equal(elementsOf(modelOf(both)).length, 2);
});
