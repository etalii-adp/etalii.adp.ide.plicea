/* Every id of Plicea is a ShortGuid (Peter, 2026-12-16: "change all ids in plicea to be base36 encoded UUIDs, no
   exceptions"): a UUID in lowercase base 36, left-padded with 0 to 25 characters, made by src/core/platform/ids.ts and
   nowhere else. What files held before is read as it was: a shorter id of 0-9 and a-z is that number padded to 25
   ("make the id mechanism backward compatible"), and an id written by hand is the ShortGuid made from its text.

   This holds the generator to that shape, refuses another way of making an id in the sources, and refuses an id of
   another shape in the example projects. Left as they are: the numbers of requirements (GOAL-1, REQ-1.2; Peter's
   choice, 2026-12-16), and the catalogue of the examples (examples.yaml, history.yaml, source/), whose ids are the
   names of examples and hosting services rather than ids of items. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  SHORT_GUID_LENGTH,
  asShortGuid,
  isShortGuid,
  keptIds,
  newShortGuid,
  newShortGuidBeside,
  sameId,
  shortGuidOf,
  withShortGuids,
} from '../../src/core/platform/ids';

/* the 128 bits of a ShortGuid, as the 32 hex digits of a UUID */
const hexOf = (id: string): string =>
  Array.from(id)
    .reduce((sum, digit) => sum * 36n + BigInt(Number.parseInt(digit, 36)), 0n)
    .toString(16)
    .padStart(32, '0');

test('a new id is a random UUID (version 4) in base 36, 25 characters of 0-9 and a-z, and never the same twice', () => {
  const made = new Set<string>();
  for (let i = 0; i < 20000; i++) {
    const id = newShortGuid();
    assert.ok(isShortGuid(id), id);
    assert.equal(id.length, SHORT_GUID_LENGTH);
    const hex = hexOf(id);
    assert.equal(hex.length, 32, id);
    assert.equal(hex[12], '4', `${id} is a UUID of version 4`);
    assert.match(present(hex[16], 'hex[16]'), /[89ab]/, `${id} is a UUID of the variant of RFC 9562`);
    made.add(id);
  }
  assert.equal(made.size, 20000);
  /* the largest UUID fits in 25 characters, and a small one is padded to them */
  assert.equal((2n ** 128n - 1n).toString(36).length, 25);
  assert.ok(36n ** 24n < 2n ** 128n, 'fewer characters do not hold every UUID');
});

test('a new id beside others is none of them', () => {
  const taken = Array.from({ length: 50 }, () => newShortGuid());
  const id = newShortGuidBeside(taken);
  assert.ok(isShortGuid(id));
  assert.ok(!taken.includes(id));
});

test('an operation that is run again makes the ids it made the first time, in their order, and more if it asks for more', () => {
  let more = false;
  const operation = keptIds((list: string[]) => {
    list.push(newShortGuid(), newShortGuidBeside(list));
    if (more) {
      list.push(newShortGuid());
    }
    return list;
  });
  const first = operation([]);
  assert.deepEqual(operation([]), first);
  more = true;
  const third = operation([]);
  assert.deepEqual(third.slice(0, 2), first);
  assert.ok(isShortGuid(third[2]) && !first.includes(present(third[2], 'third[2]')));
  assert.deepEqual(operation([]), third);
  /* outside it, ids are new again */
  assert.ok(!first.includes(newShortGuid()));
  /* another operation keeps ids of its own */
  assert.notDeepEqual(keptIds((list: string[]) => [...list, newShortGuid()])([]), [first[0]]);
});

test('an id made from a name is the same for that name on every load, another for another name, and a UUID of version 8', () => {
  assert.equal(shortGuidOf('spec-kit/specs/001-x/spec.md'), shortGuidOf('spec-kit/specs/001-x/spec.md'));
  assert.notEqual(shortGuidOf('a'), shortGuidOf('b'));
  assert.notEqual(shortGuidOf(''), shortGuidOf(' '));
  for (const name of ['', 'a', 'decision-to-go', 'GOAL-1', 'row1', 'ü — ✓']) {
    const id = shortGuidOf(name);
    assert.ok(isShortGuid(id), `${name}: ${id}`);
    assert.equal(hexOf(id)[12], '8', `${name}: ${id}`);
  }
});

test('an id of before is read as a ShortGuid: a shorter one of 0-9 and a-z padded with 0, any other made from its text', () => {
  const id = newShortGuid();
  assert.equal(asShortGuid(id), id);
  /* the 10 characters of a Link, the 12 of a node of a mind map: the same number, padded */
  assert.equal(asShortGuid('k3x9a0b1c2'), '000000000000000k3x9a0b1c2');
  assert.equal(asShortGuid('fs4m1a0r8kqe'), '0000000000000fs4m1a0r8kqe');
  assert.equal(BigInt(Number.parseInt('k3x9a0b1c2', 36)), BigInt('0x' + hexOf(asShortGuid('k3x9a0b1c2'))));
  /* what is not of that alphabet is the ShortGuid of its text */
  assert.equal(asShortGuid('decision-to-go'), shortGuidOf('decision-to-go'));
  assert.equal(asShortGuid('T-1001'), shortGuidOf('T-1001'));
  assert.ok(isShortGuid(asShortGuid('x'.repeat(40))));
  /* and two ids name one thing when they are one id read so */
  assert.ok(sameId('k3x9a0b1c2', '000000000000000k3x9a0b1c2'));
  assert.ok(sameId('decision-to-go', shortGuidOf('decision-to-go')));
  assert.ok(!sameId('k3x9a0b1c2', 'k3x9a0b1c3'));
  assert.ok(!sameId(undefined, undefined));
  assert.ok(!sameId('a', undefined));
});

test('a starter names its parts and is given new ids for them each time, the same name by the same id', () => {
  const starter = {
    elements: [
      { id: 'one', name: 'One' },
      { id: 'two', name: 'Two' },
    ],
    links: [{ id: 'l1', from: 'one', to: 'two', note: 'One' }],
  };
  const first = withShortGuids(starter, ['one', 'two', 'l1']);
  const second = withShortGuids(starter, ['one', 'two', 'l1']);
  const [one, two] = first.elements.map(element => element.id);
  assert.ok([one, two, present(first.links[0], 'first.links[0]').id].every(isShortGuid));
  assert.deepEqual(first.links[0], {
    id: present(first.links[0], 'first.links[0]').id,
    from: one,
    to: two,
    note: 'One',
  });
  assert.equal(present(first.elements[0], 'first.elements[0]').name, 'One', 'a text that is no name it is given stays');
  assert.notEqual(present(second.elements[0], 'second.elements[0]').id, one);
  assert.equal(present(starter.elements[0], 'starter.elements[0]').id, 'one', 'the starter itself stays as it is');
});

const files = (folder: string, keep: (path: string) => boolean): string[] =>
  readdirSync(folder).flatMap(name => {
    const path = join(folder, name).replaceAll('\\', '/');
    if (statSync(path).isDirectory()) {
      return name === 'node_modules' ? [] : files(path, keep);
    }
    return keep(path) ? [path] : [];
  });

/* Where an id-like text may be made otherwise, and why: none of them is the id of anything a person makes. */
const ELSEWHERE = new Map([
  ['src/core/platform/ids.ts', 'the one place every id is made'],
  [
    'src/tools/external/reporting-jrxml/0.0.1/disk/values.ts',
    'the UUID JasperReports wrote on an item, in the form of an id of Plicea and back; none is made there',
  ],
  [
    'src/core/client/worker/shims/crypto.ts',
    "the online version's stand-in for Node's crypto, which passes randomUUID on",
  ],
  ['src/core/client/worker/administration.ts', 'the password of the administrator of the online version, no id'],
  ['src/core/client/worker/shims/fs-promises.ts', "the name of a temporary folder (mkdtemp's six characters), no id"],
]);
const MADE = /\.toString\(36\)|0123456789abcdefghijklmnopqrstuvwxyz|\brandomUUID\(/g;

test('the sources make no id but through src/core/platform/ids.ts', () => {
  const found: string[] = [];
  for (const file of files('src', path => /\.(ts|tsx|mjs)$/.test(path) && !path.includes('/tests/'))) {
    if (ELSEWHERE.has(file)) {
      continue;
    }
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(MADE)) {
      found.push(`${file}:${text.slice(0, match.index).split('\n').length} ${match[0]}`);
    }
  }
  assert.deepEqual(found, []);
  /* and every exception is still needed */
  for (const [file, why] of ELSEWHERE) {
    /* search starts at the beginning of each file, where a match would go on from where it found the one before */
    assert.ok(readFileSync(file, 'utf8').search(MADE) >= 0, `${file} (${why}) makes nothing of the kind any more`);
  }
});

/* the files of the examples that are not documents of a tool, or whose ids are no ids of items */
const CATALOGUE = /^examples\/(examples\.yaml|history\.yaml|history\.schema\.json|source\/)/;
/* the texts of the examples a tool reads ids from: its documents and their levels; code, styles, notes and scores of
   the example repositories hold no id of Plicea */
const DOCUMENT = /\.(adp|yaml|json|jsonl|ded|did|geojson|gmap|gview|tml|mm|dgr|cld|owm|nvg)$|\/page\.html$/;
const ID = /(?:^|[\s{,[])"?id"?:\s*"?([^\s",}\]]+)|<section id="([^"]*)"|urn:plicea:([^\s"<]*)/gm;

test('every id of the example projects is a ShortGuid, the numbers of requirements and the catalogue aside', () => {
  const found: string[] = [];
  let seen = 0;
  for (const file of files('examples', path => DOCUMENT.test(path) && !CATALOGUE.test(path))) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(ID)) {
      const id = match[1] ?? match[2] ?? present(match[3], 'match[3]');
      seen++;
      if (!isShortGuid(id)) {
        found.push(`${file}:${text.slice(0, match.index).split('\n').length} ${match[0].trim()}`);
      }
    }
  }
  assert.ok(seen > 1000, `${seen} ids were read`);
  assert.deepEqual(found, []);
});
