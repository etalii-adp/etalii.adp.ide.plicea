/* What Sign by Sign works out: the signs in a picture and what they look like, a text read by the rules of its writing,
   and a new sentence written with the same signs. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { form } from '../disk/disk';
import { emptyDocument, isToolDocument, type Sign, type ToolDocument } from '../document';
import { addMark, addPiece, addRule, addSign, addText, addWord, nameMark, putInOrder, remove, whole } from '../model/edits'; // prettier-ignore
import { findingsOf, readsDocument } from '../model/findings';
import { findSigns, type Gray, inkIn, inOrder, smaller } from '../model/find';
import { guessesOf } from '../model/guess';
import { drawn, lookOf } from '../model/look';
import { isPicture, NEW_PICTURE, readFrom } from '../model/pictures';
import { readText } from '../model/read';
import { spell } from '../model/write';
import { agent } from '../service/agent/agent';

/* four shapes that a person draws: a block, a hill, a rod and a cross */
const SHAPES = {
  p: 'M0 0L80 0L80 100L0 100Z',
  t: 'M0 60L10 25L35 5L65 5L90 25L100 60Z',
  i: 'M0 0L18 0L18 200L0 200Z',
  x: 'M40 0L60 0L60 40L100 40L100 60L60 60L60 100L40 100L40 60L0 60L0 40L40 40Z',
};
/* a writing that is made up: signs of one sound, one of two sounds, one for a god and one that is not said */
function made(): { doc: ToolDocument; ids: Record<string, string> } {
  const doc: ToolDocument = { ...emptyDocument(), script: 'Made up' };
  const ids: Record<string, string> = {};
  const sign = (code: string, rest: Partial<Sign> = {}): void => {
    ids[code] = addSign(doc, { code, name: code, kind: 'sound', says: code, ...rest }).id;
  };
  for (const [code, shape] of Object.entries(SHAPES)) {
    sign(code, { shape });
  }
  for (const code of ['a', 'm', 'n', 's', 'k']) {
    sign(code);
  }
  sign('mn');
  sign('rw', { also: 'l' });
  sign('RA', { kind: 'word', says: 'ra' });
  sign('woman', { kind: 'silent' });
  sign('|', { kind: 'divider' });
  addWord(doc, { signs: [ids['i'] ?? '', ids['mn'] ?? '', ids['n'] ?? ''], says: 'imn', means: 'Amun', class: 'god' });
  addWord(doc, { signs: [ids['m'] ?? ''], says: 'mr', means: 'beloved of', class: 'loved' });
  addWord(doc, { signs: [ids['RA'] ?? '', ids['s'] ?? ''], says: 'ras', means: 'Ras', class: 'name' });
  addWord(doc, { signs: [ids['k'] ?? ''], says: 'k', means: 'good', class: 'quality' });
  return { doc, ids };
}
const marked = (doc: ToolDocument, ids: Record<string, string>, codes: readonly string[]) => {
  const text = addText(doc, { name: codes.join(' '), picture: 'wall.png', runs: 'right', marks: [] });
  codes.forEach((code, at) => {
    addMark(doc, text.id, { at: [at * 50, 0, 40, 40], sign: ids[code] ?? '', sure: true });
  });
  return text;
};
/* a page with the shapes on it, each at its place, dark on light */
function page(at: ReadonlyArray<readonly [keyof typeof SHAPES, number, number]>): Gray {
  const gray: Gray = { wide: 600, high: 300, dots: new Uint8Array(600 * 300).fill(235) };
  for (const [code, x, y] of at) {
    const ink = drawn(SHAPES[code], code === 'i' ? 120 : 80);
    ink.dots.forEach((dot, index) => {
      if (dot) {
        gray.dots[(y + Math.floor(index / ink.wide)) * 600 + x + (index % ink.wide)] = 30;
      }
    });
  }
  return gray;
}

test('the signs in a clear drawing are found, in the order they are read, and looked up in the set', () => {
  const { doc, ids } = made();
  const gray = page([['p', 60, 60], ['t', 220, 70], ['x', 400, 60]]); // prettier-ignore
  const { signs } = findSigns(gray);
  assert.equal(signs.length, 3);
  const across = inOrder(signs.map(at => ({ at })), 'right', false); // prettier-ignore
  const text = addText(doc, { name: 'Drawing', picture: 'drawing.png', runs: 'right', marks: [] });
  const best = across.map(
    ({ at }) => guessesOf(doc, text, { id: 'one', look: lookOf(inkIn(gray, at)) ?? '' })[0]?.sign,
  );
  assert.deepEqual(best, [ids['p'], ids['t'], ids['x']]);
  /* a large photo is looked through at a smaller size, and holds the same three */
  assert.equal(findSigns(smaller(gray, 2)).signs.length, 3);
  assert.equal(smaller(gray, 1), gray);
  const back = inOrder(signs.map(at => ({ at })), 'left', false); // prettier-ignore
  assert.deepEqual(back, [...across].reverse());
});
test('a picture from disk fills the text that waits for one, and is a text of its own otherwise', () => {
  const { doc } = made();
  const waiting = addText(doc, { name: NEW_PICTURE, runs: 'right', marks: [] });
  const sentence = addText(doc, { name: 'Written', runs: 'right', pieces: [] });
  assert.equal(readFrom(doc, 'temple_wall-2.jpg', [600, 200], waiting.id), waiting.id);
  assert.deepEqual([waiting.name, waiting.picture, waiting.size], ['Temple wall 2', 'temple_wall-2.jpg', [600, 200]]);
  const own = readFrom(doc, 'pictures/horn.png', undefined, sentence.id);
  assert.equal(doc.texts.length, 3);
  assert.deepEqual(doc.texts.find(one => one.id === own)?.name, 'Horn');
  assert.equal(sentence.picture, undefined);
  assert.deepEqual(['wall.JPG', 'wall.webp', 'wall.heic', 'wall'].map(isPicture), [true, true, false, false]);
});
test('a sign that a person named is an example for the next one', () => {
  const { doc, ids } = made();
  const text = marked(doc, ids, ['p']);
  const cross = lookOf(drawn(SHAPES.x)) ?? '';
  const odd = addMark(doc, text.id, { at: [90, 0, 40, 40], look: cross });
  assert.ok(odd);
  assert.equal(guessesOf(doc, text, { id: 'next', look: cross })[0]?.sign, ids['x']);
  nameMark(doc, odd.id, ids['k'] ?? '');
  assert.equal(guessesOf(doc, text, { id: 'next', look: cross })[0]?.sign, ids['k']);
});
test('an echo is said once, a silent sign is not said, and a god who is written first is read last', () => {
  const { doc, ids } = made();
  const wall = marked(doc, ids, ['i', 'mn', 'n', 'm', 'RA', 's', 'woman']);
  addRule(doc, { name: 'Silent', is: 'silent' });
  assert.equal(readText(doc, wall).means, 'Amun · beloved of · Ras');
  addRule(doc, { name: 'Echo', is: 'echo' });
  const god = addRule(doc, { name: 'The god first', is: 'order', classes: ['god', 'loved', 'name'], reads: [3, 2, 1], means: '{3}, {2} {1}' }); // prettier-ignore
  const read = readText(doc, wall);
  assert.equal(read.means, 'Ras, beloved of Amun');
  assert.equal(read.says, 'ras mr imn');
  assert.deepEqual(read.signs.map(one => one.used), ['said', 'said', 'echo', 'said', 'said', 'said', 'silent']); // prettier-ignore
  god.off = true;
  assert.equal(readText(doc, wall).means, 'Amun · beloved of · Ras');
});
test('a divider ends a word, and a word that nobody knows is spelled out', () => {
  const { doc, ids } = made();
  addRule(doc, { name: 'Dividers', is: 'divider' });
  const read = readText(doc, marked(doc, ids, ['a', 't', '|', 'k']));
  assert.equal(read.means, '“at” · good');
});
test('a name is spelled by its sounds: with foreign sounds, filled up, or with another sign for a sound that is not there', () => {
  const { doc, ids } = made();
  addRule(doc, { name: 'Foreign', is: 'loan' });
  assert.deepEqual(spell(doc, 'Mila').signs, [ids['m'], ids['i'], ids['rw'], ids['a']]);
  assert.deepEqual(spell(doc, 'Milo').missing, ['o']);
  const syllables: ToolDocument = { ...emptyDocument(), script: 'Syllables' };
  const by = new Map(['ko', 'no', 'so', 'mi', 'ra', 'ti', 'ri', 'po'].map(says => [says, addSign(syllables, { code: says, name: says, kind: 'sound', says }).id])); // prettier-ignore
  addRule(syllables, { name: 'Filled up', is: 'fill' });
  addRule(syllables, { name: 'l is r', is: 'swap', from: 'l', to: 'r' });
  const written = (name: string): string[] =>
    spell(syllables, name).signs.map(id => [...by].find(([, one]) => one === id)?.[0] ?? '');
  assert.deepEqual(written('Knossos'), ['ko', 'no', 'so']);
  assert.deepEqual(written('Tripos'), ['ti', 'ri', 'po']);
  assert.deepEqual(written('Mila'), ['mi', 'ra']);
});
test('a sentence whose words stand in another order is noticed, and put in order', () => {
  const { doc } = made();
  addRule(doc, { name: 'Good comes first', is: 'order', classes: ['quality', 'name'], reads: [1, 2], means: '{2} is {1}' }); // prettier-ignore
  addRule(doc, { name: 'Foreign', is: 'loan' });
  const text = addText(doc, { name: 'New', runs: 'right', pieces: [] });
  addPiece(doc, text.id, { name: 'Mila' });
  addPiece(doc, text.id, { word: doc.words.find(one => one.means === 'good')?.id ?? '' });
  assert.equal(readText(doc, text).misordered?.name, 'Good comes first');
  assert.ok(
    findingsOf(doc).some(line => line.includes('order')),
    findingsOf(doc).join('\n'),
  );
  putInOrder(doc, text.id);
  const [now] = doc.texts;
  assert.ok(now);
  assert.equal(readText(doc, now).means, 'Mila is good');
});
test('a sign that is taken away is no longer in its words, and leaves its box open', () => {
  const { doc, ids } = made();
  const wall = marked(doc, ids, ['i', 'mn', 'n']);
  remove(doc, [ids['mn'] ?? '']);
  assert.equal(doc.signs.some(one => one.id === ids['mn']), false); // prettier-ignore
  assert.equal(readText(doc, wall).signs[1]?.used, 'open');
  assert.deepEqual(findingsOf(doc).filter(line => /no sign|not there|does not exist/.test(line)), []); // prettier-ignore
});
test('a document is the same after it is written and read, and what is no writing system is refused', () => {
  const { doc, ids } = made();
  marked(doc, ids, ['p', 't']);
  const back = form.text.read(form.text.write(doc));
  assert.ok(isToolDocument(back));
  assert.deepEqual(whole(back), whole(doc));
  assert.equal(readsDocument(doc), undefined);
  assert.ok(readsDocument({ signs: 'none' } as unknown as ToolDocument));
});
test('every function of the agent has a title, what it does and an example', () => {
  for (const { name, meta } of agent.functions) {
    assert.ok(meta?.title && meta.effect.does && meta.examples?.length, name);
  }
});
