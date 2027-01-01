/* The Visualization of a path dependency graph: where it has everything, so that what is moved or dropped in it is where
   the diagram has it too, how far its branches come, and that it takes a graph that is not whole. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { PathDocument } from '../document';
import { drawnOf } from '../client/drawn';
import { fieldOf, grownOf, kinshipsOf } from '../client/flow/glow';
import { addOffered, placeAt } from '../client/opened';
import { form } from '../disk/disk';
import { newEmptyFile } from '../disk/starter';
import { nth, present } from '../../../../../core/platform/present';

const ATLAS = 'examples/atlas-platform/documentation/how-keyboards-got-their-keys.adp';
const atlas = (): PathDocument => form.text.read(readFileSync(ATLAS, 'utf8')) as PathDocument;
const idOf = (doc: PathDocument, name: string): string => present(doc.steps.find(step => step.name === name)?.id, name);
const wayTo = (doc: PathDocument, name: string) =>
  present(
    doc.ways.find(way => way.to === idOf(doc, name)),
    name,
  );

test('what is dropped where a branch is drawn is where the diagram has it', () => {
  const doc = atlas();
  const { laid } = drawnOf(doc, true);
  const at = doc.steps.findIndex(step => step.name === 'Dvorak');
  const [box, step] = [nth(laid.steps, at), nth(doc.steps, at)];
  const place = placeAt(doc, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, true);
  assert.deepEqual(place, { x: step.x + 78, y: step.y + 28 });
  const dropped = atlas();
  addOffered(dropped, { entry: 'step', at: { x: box.x + 17, y: box.y + 400 }, picked: '' }, true);
  assert.equal(nth(dropped.steps, dropped.steps.length - 1).x, step.x);
});

test('the main path winds, glows wider as gravity grows, and a branch comes as far as its pull carries it', () => {
  const doc = atlas();
  const drawn = drawnOf(doc, true);
  const flow = present(drawn.flow, 'the Visualization');
  const heights = [...drawn.result.mainSteps].map(
    id =>
      nth(
        flow.steps,
        doc.steps.findIndex(step => step.id === id),
      ).y,
  );
  assert.equal(new Set(heights).size, 2, 'up and down in turn');
  const field = fieldOf(drawn, flow);
  assert.ok(nth(field, field.length - 1).reach > nth(field, 0).reach);
  assert.equal(grownOf(drawn, wayTo(doc, 'QWERTZ')).upTo, 1);
  const short = grownOf(drawn, wayTo(doc, 'Dvorak')).upTo;
  assert.ok(short > 0 && short < 1);
  assert.equal(grownOf(drawn, wayTo(doc, 'Nobody needs a lesson')).upTo, 0, 'behind a door that stayed shut');
  wayTo(doc, 'Dvorak').pull = 100;
  assert.ok(grownOf(drawnOf(doc, true), wayTo(doc, 'Dvorak')).upTo > short, 'more pull carries it further');
});

test('a step has the color of the main path the less the further its branch departs', () => {
  const doc = atlas();
  const kin = kinshipsOf(drawnOf(doc, true));
  const of = (name: string): number => kin.get(idOf(doc, name)) ?? Number.NaN;
  assert.equal(of('Offices keep QWERTY'), 100);
  assert.ok(of('AZERTY') > of('A better AZERTY') && of('A better AZERTY') > of('ZHJAY'));
  assert.equal(of('DHIATENSOR'), 0, 'no closer than the step before it');
});

test('a graph that is empty, goes around or leads nowhere is drawn as well', () => {
  assert.ok(drawnOf(newEmptyFile(), true).laid.width > 0);
  const around = atlas();
  wayTo(around, 'DHIATENSOR').to = idOf(around, 'QWERTY sells well');
  wayTo(around, 'Dvorak').to = 'gone';
  const { laid } = drawnOf(around, true);
  assert.ok(Number.isFinite(laid.width) && Number.isFinite(laid.height));
  assert.equal(laid.ways.filter(way => !way).length, 1);
});
