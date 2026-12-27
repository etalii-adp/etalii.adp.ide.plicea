/* What the query languages share: how the schema of a query is found, and what the worker of a language is asked. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LanguageAsking } from '../../../../ide/ide-language/0.0.1/public';
import { queryLanguage, schemaNear, type QueryAsked } from '../public';
import { standIn } from '../../../../../../test/support/stand-in';

const hostOn = (files: Readonly<Record<string, string>>, settings: Readonly<Record<string, string>> = {}) =>
  standIn<LanguageAsking>({
    text: (address: string) => Promise.resolve(files[address]),
    names: (folder: string) =>
      Promise.resolve(
        Object.keys(files)
          .filter(one => one.slice(0, Math.max(one.lastIndexOf('/'), 0)) === folder)
          .map(one => one.slice(one.lastIndexOf('/') + 1)),
      ),
    setting: (key: string) => Promise.resolve(settings[key]),
  });

test('the nearest schema above a query is the one it is held against', async () => {
  const host = hostOn({ 'schema.sql': 'top', 'a/b/schema.sql': 'near', 'a/b/c/q.sql': '', 'a/q.sql': '' });
  assert.equal(await schemaNear('a/b/c/q.sql', ['schema.sql'], host), 'near');
  assert.equal(await schemaNear('a/q.sql', ['schema.sql'], host), 'top');
  assert.equal(await schemaNear('q.sql', ['schema.sql'], host), 'top');
  assert.equal(await schemaNear('a/q.sql', ['schema.kql'], host), undefined);
});

test('a schema is held against no other, and one that is too large is not read', async () => {
  const host = hostOn({ 'schema.sql': 'top', 'a/schema.sql': 'near', 'big/schema.sql': 'x'.repeat(1_000_001) });
  assert.equal(await schemaNear('a/schema.sql', ['schema.sql'], host), undefined);
  assert.equal(await schemaNear('big/q.sql', ['schema.sql'], host), undefined);
});

test('the worker is asked with the text, the place, the schema and the dialect', async () => {
  const { builtIn } = queryLanguage({
    tool: 'language-x',
    name: 'X',
    id: 'x',
    endings: ['.x'],
    offers: ['complete'],
    schemas: ['schema.x'],
    dialect: 'dialect',
  });
  const file: Parameters<NonNullable<typeof builtIn>['asked']>[1] = { uri: 'file:///q.x', address: 'q.x', text: 'ask' };
  const host = hostOn({ 'schema.x': 'described' }, { dialect: 'other' });
  const position = { line: 0, character: 1 };
  assert.deepEqual(await builtIn?.asked('complete', file, position, host), {
    do: 'complete',
    uri: 'file:///q.x',
    text: 'ask',
    position,
    schema: 'described',
    dialect: 'other',
  });
  assert.equal(await builtIn?.asked('describe', file, position, host), undefined);
  assert.equal(await builtIn?.asked('complete', file, undefined, host), undefined);
});

test('a name is asked about with the cursor in it and right behind it', async () => {
  const { builtIn } = queryLanguage({ tool: 'language-x', name: 'X', id: 'x', endings: ['.x'], offers: ['describe'] });
  const file: Parameters<NonNullable<typeof builtIn>['asked']>[1] = {
    uri: 'file:///q.x',
    address: 'q.x',
    text: 'count (a)',
  };
  const placeOf = async (character: number): Promise<number | undefined> =>
    ((await builtIn?.asked('describe', file, { line: 0, character }, hostOn({}))) as QueryAsked).position?.character;
  assert.equal(await placeOf(2), 2);
  assert.equal(await placeOf(5), 4);
  assert.equal(await placeOf(6), 6);
  assert.equal(await placeOf(0), 0);
});
