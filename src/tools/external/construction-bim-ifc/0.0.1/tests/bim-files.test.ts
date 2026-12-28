/* The two forms of an IFC file: what another program wrote is read, shapes included, and a change touches only what it
   is about. The volumes of the shapes are those IfcOpenShell works out of the same file. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import { emptyModel, exampleModel } from '../document';
import { edited } from '../format/edits/edits';
import { elementsOf, type Element } from '../format/elements';
import { modelOf, otherForm, readModel, writeModel } from '../format/file';
import { findingsOf } from '../format/findings';
import type { Model } from '../format/model';
import { propertySetsOf } from '../format/properties';
import { shapeOf } from '../format/shapes/shapes';
import { volumeOf } from '../format/shapes/solids';
import { realWritten, textRead, textWritten } from '../format/step';
import { NESTED_XML, OTHER_STEP } from './bim-samples';

const called = (model: Model, name: string): Element =>
  present(
    elementsOf(model).find(one => one.name === name),
    name,
  );
const volume = (model: Model, name: string): number =>
  volumeOf(shapeOf(model, present(model.get(called(model, name).id), name)).parts.flatMap(one => one.faces));
const changedLines = (a: string, b: string): string[] => {
  const was = new Set(a.split('\n'));
  return b.split('\n').filter(line => !was.has(line));
};
const near = (a: number, b: number, by = 1e-3): void => {
  assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
};

test('texts and numbers are written as STEP writes them, and read again', () => {
  for (const said of ["it's", 'é ü €', 'a\\b', '日本', 'plain', '😀']) {
    assert.equal(textRead(textWritten(said).slice(1, -1)), said);
  }
  assert.equal(realWritten(3), '3.');
  assert.equal(realWritten(0.1 + 0.2), '0.3');
  assert.equal(realWritten(1.5e-7), '1.5E-7');
});

test('a file of another program is read with its units, its shapes and its properties', () => {
  const model = modelOf(OTHER_STEP);
  assert.deepEqual(model.faults, []);
  assert.equal(model.words(model.first('IfcOrganization'), 'Name'), "O'Brien é");
  const wall = called(model, 'Plain wall');
  assert.equal(wall.made, 'wall');
  assert.deepEqual(wall.dims, { Length: 4, Thickness: 0.2, Height: 2.5, Base: 0 });
  assert.equal(wall.at[2], 3);
  near(volume(model, 'Plain wall'), 2);
  near(volume(model, 'Cut wall'), 1.68);
  near(volume(model, 'Steel column'), 0.00924);
  near(volume(model, 'Table'), 0.35);
  near(volume(model, 'Large table'), 2.8);
  near(volume(model, 'Pyramid'), 0.5);
  assert.equal(called(model, 'Cut wall').made, 'free');
  const sets = propertySetsOf(model, present(model.get(wall.id), 'the wall'));
  assert.deepEqual(
    sets.map(one => [one.name, one.properties.map(property => [property.name, property.value])]),
    [['Pset_WallCommon', [['FireRating', 'F60']]]],
  );
});

test('a file that is read and written without a change is the same, byte for byte', () => {
  for (const text of [OTHER_STEP, OTHER_STEP.replace(/\n/g, '\r\n'), NESTED_XML, exampleModel('House')]) {
    assert.equal(writeModel(readModel(text)), text);
  }
});

test('a higher wall changes the one statement that says its height', () => {
  const wall = called(modelOf(OTHER_STEP), 'Plain wall');
  const { text } = edited(OTHER_STEP, edit => {
    edit.setDims(wall.id, { Height: 2.75 });
  });
  assert.deepEqual(changedLines(OTHER_STEP, text), ['#38=IFCEXTRUDEDAREASOLID(#37,#15,#13,2750.);']);
});

test('what others use too is not changed with one that uses it', () => {
  const model = modelOf(OTHER_STEP);
  const { text } = edited(OTHER_STEP, edit => {
    edit.setDims(called(model, 'Plain wall').id, { Thickness: 0.3 });
    edit.move([called(model, 'Pyramid').id], 1, 0);
    edit.setProperty(called(model, 'Plain wall').id, 'Pset_WallCommon', 'FireRating', 'F90');
  });
  const now = modelOf(text);
  assert.deepEqual(now.faults, []);
  near(volume(now, 'Plain wall'), 3);
  near(volume(now, 'Cut wall'), 1.68);
  near(called(now, 'Pyramid').at[0], 1);
  near(called(now, 'Large table').at[0], 0);
  const rating = (name: string): unknown =>
    propertySetsOf(now, present(now.get(called(now, name).id), name))[0]?.properties[0]?.value;
  assert.equal(rating('Plain wall'), 'F90');
  assert.equal(rating('Cut wall'), 'F60');
});

test('elements are made in an IFC2x3 file with what that version wants said', () => {
  const { text } = edited(OTHER_STEP, edit => {
    const wall = edit.addWall([0, 8], [6, 8], {});
    edit.addFilling('window', wall, 2);
    edit.addAt('roof', [3, 3]);
    edit.addAt('stair', [5, 3], 90);
    edit.addAt('furniture', [2, 2]);
    edit.addBeam([0, 0], [4, 0]);
    edit.addOutline('space', [
      [0, 0],
      [3, 0],
      [3, 3],
    ]);
  });
  const model = modelOf(text);
  assert.deepEqual(model.faults, []);
  assert.deepEqual(
    findingsOf(text).filter(one => !findingsOf(OTHER_STEP).some(other => other.message === one.message)),
    [],
  );
  assert.match(text, /IFCROOF\([^)]*\.GABLE_ROOF\.\)/);
});

test('ifcXML that nests entities and turns relations around says what a STEP file says', () => {
  const model = modelOf(NESTED_XML);
  assert.deepEqual(model.faults, []);
  assert.equal(model.words(model.first('IfcProject'), 'Name'), 'Nested & turned');
  const wall = called(model, 'Wall');
  assert.deepEqual(wall.dims, { Length: 5, Thickness: 0.3, Height: 2.8, Base: 0 });
  assert.equal(wall.storey, 'i10');
  assert.equal(propertySetsOf(model, present(model.get('i20'), 'i20'))[0]?.properties[0]?.value, true);
  near(volume(model, 'Wall'), 4.2);
});

test('a change of an ifcXML file rewrites the elements it is in, and adds what is new after the last', () => {
  const { text, made } = edited(NESTED_XML, edit => {
    edit.setDims('i20', { Height: 3 });
    return edit.addFilling('window', 'i20', 2.5);
  });
  const model = modelOf(text);
  assert.deepEqual(model.faults, []);
  assert.deepEqual(findingsOf(text), findingsOf(NESTED_XML));
  assert.ok(text.includes('<!-- the project holds the building -->'));
  near(volume(model, 'Wall'), 4.5 - 1.2 * 1.2 * 0.3);
  assert.equal(elementsOf(model).find(one => one.id === made)?.host, 'i20');
  /* the project was not touched but for the storey the window stands on */
  assert.equal(writeModel(readModel(text)), text);
});

test('a model is the same after it was saved in the other form and back', () => {
  const text = exampleModel('House');
  const xml = otherForm(text, 'House');
  assert.equal(xml.ending, '.ifcxml');
  const back = otherForm(xml.text, 'House');
  assert.equal(back.ending, '.ifc');
  const said = (of: string): unknown =>
    elementsOf(modelOf(of)).map(({ name, type, made, dims, at, turn }) => ({ name, type, made, dims, at, turn }));
  assert.deepEqual(said(xml.text), said(text));
  assert.deepEqual(said(back.text), said(text));
  assert.deepEqual(findingsOf(xml.text, 'House.ifcxml'), []);
  assert.throws(() => otherForm(OTHER_STEP, 'Other'), /IFC4/);
});

test('a new model has nothing wrong in it', () => {
  assert.deepEqual(findingsOf(emptyModel('Empty'), 'Empty.ifc'), []);
  assert.deepEqual(findingsOf(exampleModel('House'), 'House.ifc'), []);
});

test('what is wrong is said on its line', () => {
  const text = exampleModel('House');
  const line = (of: string, part: string): number => of.split('\n').findIndex(one => one.includes(part)) + 1;
  const broken = text.replace(/#(\d+)=IFCMATERIAL\('Brick'/, "#$1=IFCMATERIAL('Brick");
  assert.equal(findingsOf(broken)[0]?.line, line(broken, "('Brick"));
  const missing = text.replace(/\n#5=[^\n]*/, '');
  assert.match(findingsOf(missing)[0]?.message ?? '', /#2 names #5, which is not there/);
  assert.match(findingsOf(text, 'House.ifcxml')[0]?.message ?? '', /ends in \.ifcxml/);
  assert.match(findingsOf('hello')[0]?.message ?? '', /no IFC file/);
  assert.match(findingsOf('<a><b></a>')[0]?.message ?? '', /./);
  assert.match(findingsOf('<svg/>')[0]?.message ?? '', /no ifcXML/);
  const formula = text.replace("IFCTEXT('WallThickness')", "IFCTEXT('WallThicknes')");
  assert.notEqual(formula, text);
  assert.match(findingsOf(formula)[0]?.message ?? '', /there is no parameter WallThicknes/);
});
