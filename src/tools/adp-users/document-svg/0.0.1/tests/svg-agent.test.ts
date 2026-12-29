/* What an SVG drawing offers the agent: it reads the elements in words by their keys, every function changes the file
   as the designer does and leaves the rest of it as it was written, and what was asked wrongly is refused with why. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { readSvg, type SvgNode } from '../format/read';
import { agent } from '../service/agent/agent';

const run = (doc: string, name: string, args: Record<string, unknown> = {}) => {
  const one = present(
    agent.functions.find(fn => fn.name === name),
    name,
  );
  return one.run(doc, args);
};
const after = (doc: string, name: string, args: Record<string, unknown>): string =>
  present(run(doc, name, args).document, name);
const elementsOf = (doc: string): SvgNode[] =>
  present(readSvg(doc).root, 'root').children.filter(node => node.drawn && node.local !== 'title');
const keyOf = (doc: string, local: string): string =>
  present(
    elementsOf(doc)
      .filter(node => node.local === local)
      .at(-1),
    local,
  ).key;

test('every function says what it does and asks for typed values, never a text of JSON', () => {
  assert.equal(agent.functions.length, 19);
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties)) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent draws shapes, a path and a text, and reads them back', () => {
  let doc = newEmptyFile();
  assert.match(run(doc, 'read_drawing').said, /640 × 400 units.*\nIt holds nothing yet/s);
  doc = after(doc, 'add_shape', {
    shape: 'rectangle',
    x: 10,
    y: 20,
    width: 100,
    height: 50,
    fill: 'tomato',
    name: 'Box',
  });
  doc = after(doc, 'add_shape', { shape: 'line', x: 10, y: 200, width: 100, height: -50 });
  doc = after(doc, 'add_path', { d: 'M300 100 L350 150 L300 200 Z', fill: '#00ff00' });
  doc = after(doc, 'add_text', { text: 'One\nTwo', x: 400, y: 100, font_size: 20, bold: true });
  assert.deepEqual(
    elementsOf(doc).map(node => node.local),
    ['rect', 'line', 'path', 'text'],
  );
  const { said } = run(doc, 'read_drawing');
  assert.match(said, /"Box", at \(10, 20\), 100 × 50, fill tomato/);
  assert.match(said, /says "One\\nTwo"/);
  assert.match(run(doc, 'read_element', { element: keyOf(doc, 'rect') }).said, /^<rect [^>]*fill="tomato"/);
});

test('elements are moved, resized, turned, ordered, grouped, copied, named and removed', () => {
  const start = newExampleFile();
  const circle = keyOf(start, 'circle');
  const moved = after(start, 'move_elements', { elements: [circle], x: 100, y: 50 });
  assert.match(moved, /cx="156" cy="106" r="56"/);
  assert.equal(moved.replace('cx="156" cy="106"', 'cx="470" cy="130"'), start, 'nothing else of the file changed');
  assert.match(after(start, 'resize_elements', { elements: [circle], width: 56 }), /r="28"/);
  assert.match(after(start, 'turn_elements', { elements: [keyOf(start, 'text')], degrees: 90 }), /transform="/);
  assert.equal(elementsOf(after(start, 'arrange_elements', { elements: [circle], how: 'front' })).at(-1)?.key, circle);
  assert.match(after(start, 'arrange_elements', { elements: [circle], how: 'centre' }), /cx="320"/);
  const group = after(start, 'group_elements', { elements: [circle, keyOf(start, 'path')], name: 'Hill' });
  const named = present(
    elementsOf(group).find(node => node.local === 'g'),
    'the group',
  );
  assert.match(run(group, 'read_drawing').said, /Group "Hill"/i);
  assert.equal(elementsOf(after(group, 'ungroup_element', { element: named.key })).length, 4);
  assert.equal(elementsOf(after(start, 'duplicate_elements', { elements: [circle], dx: 10, dy: 0 })).length, 5);
  assert.match(after(start, 'set_name', { element: circle, name: 'Sun' }), /<title>Sun<\/title>/);
  assert.match(after(start, 'set_text', { element: keyOf(start, 'text'), text: 'A < B' }), />A &lt; B<\/text>/);
  assert.match(after(start, 'set_look', { elements: [circle], fill: 'red', opacity: 0.5 }), /fill="red"/);
  assert.equal(elementsOf(after(start, 'remove_elements', { elements: [circle] })).length, 3);
  assert.match(after(start, 'set_page', { width: 800 }), /viewBox="0 0 800 400"/);
});

test('elements written as SVG are added, and what runs is refused', () => {
  const doc = after(newEmptyFile(), 'add_markup', {
    markup:
      '<defs><linearGradient id="sky"><stop offset="0" stop-color="blue"/></linearGradient></defs><g><circle r="9" fill="url(#sky)"/></g>',
  });
  assert.equal(elementsOf(doc).length, 1);
  assert.match(run(doc, 'read_drawing').said, /Defined to be used: #\w+ \(linearGradient\)/);
  for (const markup of [
    '<script>alert(1)</script>',
    '<rect width="1" height="1" onclick="alert(1)"/>',
    '<foreignObject width="9" height="9"/>',
    '<rect',
  ]) {
    assert.throws(() => run(doc, 'add_markup', { markup }), Error, markup);
  }
});

test('what is asked wrongly is refused with why', () => {
  const doc = newExampleFile();
  const elements = [keyOf(doc, 'circle')];
  assert.throws(() => run(doc, 'move_elements', { elements: ['nobody'], dx: 1 }), /no element "nobody"/);
  assert.throws(() => run(doc, 'move_elements', { elements }), /how far/);
  assert.throws(() => run(doc, 'move_elements', { elements, dx: 'far' }), /dx/);
  assert.throws(() => run(doc, 'resize_elements', { elements, width: 0 }), /more than 0/);
  assert.throws(() => run(doc, 'set_look', { elements, fill: 'javascript:alert(1)' }), /no colour/);
  assert.throws(() => run(doc, 'set_look', { elements }), /Say what to set/);
  assert.throws(() => run(doc, 'add_path', { d: 'M0 0 L10' }), /cannot be read/);
  assert.throws(() => run(doc, 'arrange_elements', { elements, how: 'sideways' }), /how is one of/);
  assert.throws(() => run(doc, 'add_shape', { shape: 'star', x: 0, y: 0, width: 1, height: 1 }), /shape is one of/);
  assert.throws(() => run('<svg', 'move_elements', { elements, dx: 1 }), Error);
  assert.match(run('<svg', 'read_drawing').said, /cannot be read/);
});
