/* What a person does to a target audience personas diagram (format/operations.ts and entries.ts): which opinions can be,
   what goes with what is taken away, and the entries everything of a sort shares. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PersonasDocument } from '../document';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { addEntry, entriesOf, moveEntry, removeEntry, textOf, write, writtenUnder } from '../format/entries';
import {
  addJoined,
  addPersona,
  addTopic,
  join,
  removeElements,
  rename,
  setColor,
  setEnds,
  setIcon,
  whyNotJoin,
} from '../format/operations';
import { arrange } from '../format/arrange';
import { keptBy } from '../format/filter';
import { bendOf, lineBetween } from '../format/lines';
import { PERSONA_BOX, TOPIC_BOX } from '../format/places';
import { findingsOf } from '../format/findings';
import { nth } from '../../../../../core/platform/present';

const AT = { x: 0, y: 0 };
/* two topics and two personas, and an opinion of the first on the first */
function small(): PersonasDocument {
  const doc = newEmptyFile();
  for (const name of ['A park', 'A tram']) {
    addTopic(doc, AT, name);
  }
  for (const name of ['Walks the dog', 'Drives to work']) {
    addPersona(doc, AT, name);
  }
  join(doc, 'p.0', 't.0');
  return doc;
}

test('an opinion joins a persona and a topic, whichever it is drawn from, and never the same two twice', () => {
  const doc = small();
  assert.equal(whyNotJoin(doc, 't.1', 'p.0'), null);
  join(doc, 't.1', 'p.0');
  assert.deepEqual(
    doc.opinions.map(one => [one.persona, one.topic]),
    [0, 1].map(at => [nth(doc.personas, 0).id, nth(doc.topics, at).id]),
  );
  for (const [from, to] of [
    ['p.0', 't.0'],
    ['t.0', 'p.0'],
    ['t.0', 't.1'],
    ['p.0', 'p.1'],
    ['p.0', 'p.0'],
  ] as const) {
    assert.ok(whyNotJoin(doc, from, to), `${from} to ${to} can be joined`);
  }
});

test('what is drawn to the empty canvas is the other sort, with the opinion between them', () => {
  const doc = small();
  addJoined(doc, 'p.1', { x: 400, y: 400 });
  addJoined(doc, 't.1');
  assert.deepEqual([doc.topics.length, doc.personas.length, doc.opinions.length], [3, 3, 3]);
  assert.deepEqual(findingsOf(doc), []);
});

test('an opinion is put on another topic, and a persona goes with its opinions and their texts', () => {
  const doc = small();
  setEnds(doc, 0, { persona: nth(doc.personas, 0).id, topic: nth(doc.topics, 1).id });
  assert.equal(nth(doc.opinions, 0).topic, nth(doc.topics, 1).id);
  const [why, goals] = [addEntry(doc, 'opinion', 'Why'), addEntry(doc, 'persona', 'Goals')];
  write(doc, nth(doc.opinions, 0).id, why, 'It is quick.');
  write(doc, nth(doc.personas, 0).id, goals, 'Fresh air.');
  write(doc, nth(doc.personas, 1).id, goals, 'A free road.');
  removeElements(doc, ['p.0']);
  assert.deepEqual([doc.personas.length, doc.opinions.length, doc.aspects.length], [1, 0, 2]);
  assert.deepEqual(
    doc.texts.map(one => one.text),
    ['A free road.'],
  );
});

test('an entry is there for everything of its sort, and is gone for all of them with what was written', () => {
  const doc = small();
  const [goals, fears] = [addEntry(doc, 'persona', 'Goals'), addEntry(doc, 'persona', 'Fears')];
  const what = addEntry(doc, 'topic', 'What it is');
  for (const { id } of doc.personas) {
    write(doc, id, goals, 'Something.');
  }
  write(doc, nth(doc.topics, 0).id, what, 'Green.');
  addPersona(doc, AT, 'Waters the flowers');
  assert.equal(textOf(doc, nth(doc.personas, 2).id, goals), '');
  assert.equal(writtenUnder(doc, goals), 2);
  moveEntry(doc, fears, 0);
  assert.deepEqual(
    entriesOf(doc, 'persona').map(one => one.name),
    ['Fears', 'Goals'],
  );
  write(doc, nth(doc.personas, 0).id, goals, '');
  assert.equal(writtenUnder(doc, goals), 1, 'an empty text is kept');
  removeEntry(doc, goals);
  assert.deepEqual(
    doc.texts.map(one => one.text),
    ['Green.'],
  );
  assert.deepEqual(
    doc.aspects.map(one => one.name).sort((a, b) => a.localeCompare(b)),
    ['Fears', 'What it is'],
  );
});

test('names, colors and the icon of a topic are set and taken away; a persona keeps the icon of a person', () => {
  const doc = small();
  rename(doc, 'o.0', 'Yes please');
  setColor(doc, 'p.0', 'teal');
  setIcon(doc, 't.0', 'leaf');
  setIcon(doc, 'p.0', 'leaf');
  assert.deepEqual(
    [nth(doc.opinions, 0).name, nth(doc.personas, 0).color, nth(doc.topics, 0).icon, 'icon' in nth(doc.personas, 0)],
    ['Yes please', 'teal', 'leaf', false],
  );
  rename(doc, 'o.0', '');
  setColor(doc, 'p.0', undefined);
  setIcon(doc, 't.0', '');
  assert.ok(!('color' in nth(doc.personas, 0)) && !('icon' in nth(doc.topics, 0)) && !nth(doc.opinions, 0).name);
});

/* fails where two boxes of a diagram are over each other */
function nothingOver(doc: PersonasDocument): void {
  const boxes = [
    ...doc.topics.map(one => ({ ...one, ...TOPIC_BOX })),
    ...doc.personas.map(one => ({ ...one, ...PERSONA_BOX })),
  ];
  for (const [at, one] of boxes.entries()) {
    const over = boxes
      .slice(at + 1)
      .find(
        other =>
          one.x < other.x + other.width &&
          other.x < one.x + one.width &&
          one.y < other.y + other.height &&
          other.y < one.y + one.height,
      );
    assert.equal(over, undefined, `${one.name} is over ${over?.name ?? ''}`);
  }
}
test('Tidy Up puts nothing over something else, and the same diagram at the same places each time', () => {
  const doc = newExampleFile();
  for (const name of ['One', 'Two', 'Three', 'Four']) {
    addPersona(doc, AT, name);
  }
  addTopic(doc, AT, 'Another');
  const again = structuredClone(doc);
  arrange(doc);
  arrange(again);
  nothingOver(doc);
  assert.deepEqual(again, doc);
});

test('Tidy Up does not take long in a large diagram, and puts nothing over something else there either', () => {
  const doc = newEmptyFile();
  for (let topic = 0; topic < 15; topic++) {
    addTopic(doc, AT, `Topic ${topic}`);
  }
  for (let persona = 0; persona < 60; persona++) {
    addPersona(doc, AT, `Persona ${persona}`);
    for (const topic of [persona % 15, (persona * 7 + 3) % 15]) {
      if (whyNotJoin(doc, `p.${persona}`, `t.${topic}`) === null) {
        join(doc, `p.${persona}`, `t.${topic}`);
      }
    }
  }
  const began = performance.now();
  arrange(doc);
  assert.ok(performance.now() - began < 10_000, 'it takes longer than ten seconds');
  nothingOver(doc);
});

test('the filter keeps what its words are in, by name or description, with what it is joined to', () => {
  const doc = small();
  rename(doc, 'o.0', 'Yes please');
  const kept = (filter: string): unknown => {
    const now = keptBy(doc, filter);
    return now && [[...now.elements].sort((a, b) => a.localeCompare(b)), now.found];
  };
  assert.equal(kept('  '), null, 'an empty filter keeps something out');
  assert.deepEqual(kept('TRAM'), [['t.1'], 1]);
  assert.deepEqual(kept('dog walks'), [['o.0', 'p.0', 't.0'], 1], 'a persona is kept without what it thinks');
  assert.deepEqual(kept('please'), [['o.0', 'p.0', 't.0'], 1], 'an opinion is kept without its ends');
  assert.deepEqual(kept('dog tram'), [[], 0], 'one of the words is enough');
  write(doc, nth(doc.personas, 1).id, addEntry(doc, 'persona', 'Goals'), 'A free road.');
  assert.deepEqual(kept('free road'), [['p.1'], 1]);
});

test('the line of an opinion bends, the same way each time, and begins and ends at the edges of what it joins', () => {
  const [persona, topic] = [AT, { x: 400, y: 150 }];
  const bends = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(id => bendOf(id, 'topic'));
  assert.deepEqual(bendOf('a', 'topic'), nth(bends, 0));
  assert.ok(new Set(bends.map(([near]) => Math.sign(near))).size === 2, 'all bend to the same side');
  for (const bend of bends) {
    const { from, to, middle } = lineBetween(persona, topic, bend);
    const beside = Math.abs((to.x - from.x) * (middle.y - from.y) - (to.y - from.y) * (middle.x - from.x));
    assert.ok(beside / Math.hypot(to.x - from.x, to.y - from.y) > 15, 'a line is straight');
    const [out, high] = [
      Math.abs(to.x - topic.x - TOPIC_BOX.width / 2),
      Math.abs(to.y - topic.y - TOPIC_BOX.height / 2),
    ];
    assert.ok(
      Math.abs(out - TOPIC_BOX.width / 2) < 0.01 || Math.abs(high - TOPIC_BOX.height / 2) < 0.01,
      'a line does not end at the edge of the topic',
    );
  }
});
