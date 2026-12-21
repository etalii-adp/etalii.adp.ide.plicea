/* A website bookmark's .url file (document.ts), what the service finds wrong in it (service/checks/checks.ts), what it
   offers the agent (service/agent/agent.ts), and an address as the Properties take it (client/properties.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { urlFault, urlOf, useOf, withUrl } from '../document';
import { checks } from '../service/checks/checks';
import type { Finding } from '../../../../../core/platform/service/statement';
import { agent } from '../service/agent/agent';
import { newExampleFile } from '../disk/starter';
import { typedUrl } from '../client/properties';
import { present } from '../../../../../core/platform/present';

const found = async (text: string) => (await checks({ text })) as readonly Finding[];

test('the URL of a bookmark is read from its [InternetShortcut] section and written back with every other line kept', () => {
  assert.equal(urlOf(newExampleFile('Grid')), '');
  const windows = '[InternetShortcut]\r\nIDList=\r\nurl=https://example.org/a\r\nIconIndex=0\r\n';
  assert.equal(urlOf(windows), 'https://example.org/a');
  assert.equal(
    withUrl(windows, 'https://example.org/b'),
    '[InternetShortcut]\r\nIDList=\r\nURL=https://example.org/b\r\nIconIndex=0\r\n',
  );
  assert.equal(withUrl(newExampleFile('Grid'), 'https://plicea.net'), '[InternetShortcut]\nURL=https://plicea.net\n');
  assert.equal(withUrl('', 'https://plicea.net'), '[InternetShortcut]\nURL=https://plicea.net\n');
  assert.equal(urlOf('[Other]\nURL=https://not.read\n'), '');
  assert.equal(withUrl('[InternetShortcut]\nURL=https://plicea.net\n', ''), '[InternetShortcut]\nURL=\n');
});

test('an address is shown where it is https, opened in a browser where it is http, and refused otherwise', () => {
  assert.equal(useOf('https://en.wikipedia.org/wiki/Smart_grid'), 'shown');
  assert.equal(useOf('http://example.org'), 'browser');
  assert.equal(useOf(''), undefined);
  assert.match(present(urlFault('example.org'), "urlFault('example.org')"), /is not a web address/);
  assert.match(present(urlFault('ftp://example.org'), "urlFault('ftp://example.org')"), /is no website/);
  assert.match(present(urlFault('https://exa mple.org'), "urlFault('https://exa mple.org')"), /holds a space/);
  assert.equal(urlFault('https://example.org/a?b=c#d'), undefined);
});

test('the Properties take a website typed without https:// as one of https', () => {
  assert.equal(typedUrl(' plicea.net/docs '), 'https://plicea.net/docs');
  assert.equal(typedUrl('http://example.org'), 'http://example.org');
  assert.equal(typedUrl(''), '');
  assert.equal(typedUrl('nonsense'), 'nonsense');
});

test('the service finds a wrong address as an error at its line, and a file that is no Internet Shortcut as a warning', async () => {
  assert.deepEqual(await found(newExampleFile('Grid')), []);
  assert.deepEqual(await found('[InternetShortcut]\nURL=https://plicea.net\n'), []);
  const [wrong] = await found('[InternetShortcut]\nURL=plicea.net\n');
  assert.equal(present(wrong, 'wrong').severity, 'error');
  assert.equal(present(wrong, 'wrong').line, 2);
  assert.match(present(wrong, 'wrong').message, /^The URL "plicea.net" is not a web address/);
  const [plain] = await found('[InternetShortcut]\nURL=http://example.org\n');
  assert.equal(present(plain, 'plain').severity, 'warning');
  assert.match(present(plain, 'plain').message, /not https/);
  const [none] = await found('just some text\n');
  assert.match(present(none, 'none').message, /no Internet Shortcut/);
  const twice = await found('[InternetShortcut]\nURL=https://a.org\nURL=https://b.org\n');
  assert.equal(twice.length, 1);
  assert.equal(present(twice[0], 'twice[0]').line, 3);
});

test('the agent sets and clears the address, and refuses one that is not a web address', () => {
  const run = (doc: string, name: string, args: Record<string, unknown>) =>
    present(
      agent.functions.find(fn => fn.name === name),
      'agent.functions.find(fn => fn.name === name)',
    ).run(doc, args);
  const set = run(newExampleFile('Grid'), 'set_url', { url: 'https://en.wikipedia.org/wiki/Smart_grid' });
  assert.equal(urlOf(present(set.document, 'set.document')), 'https://en.wikipedia.org/wiki/Smart_grid');
  assert.match(agent.describe(present(set.document, 'set.document')), /shows the website https:\/\/en\.wikipedia\.org/);
  assert.throws(() => run(newExampleFile('Grid'), 'set_url', { url: 'not a url' }), /The URL/);
  assert.equal(
    urlOf(
      present(
        run(present(set.document, 'set.document'), 'clear_url', {}).document,
        "run(present(set.document, 'set.document'), 'clear_url', {...",
      ),
    ),
    '',
  );
  for (const fn of agent.functions) {
    assert.ok(fn.meta?.title && fn.meta.effect, fn.name);
  }
});
