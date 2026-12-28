/* The Settings dialog (src/core/client/portal/settings/): the field that searches finds every setting, those of Collaboration
   included, by the names of their fields; and every page that can open the dialog, the IDE page and the
   administration portal alike, loads its style, so that it looks the same on both. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { found } from '../../src/core/client/portal/settings/search';
import { COLLABORATION_WORDS } from '../../src/core/client/portal/ide/dialogs/settings/open-settings';

test('a setting is found where every word that is typed is part of one of the words it goes by, whatever the case', () => {
  assert.equal(found('font', ['Font size', 'Appearance']), true);
  assert.equal(found('SIZE font', ['Font size', 'Appearance']), true);
  assert.equal(found('appear', ['Font size', 'Appearance']), true);
  assert.equal(found('font colour', ['Font size', 'Appearance']), false);
  assert.equal(found('   ', ['Font size']), false);
});

test('the fields of Collaboration are found by what they are called', () => {
  const words = ['Collaboration', ...COLLABORATION_WORDS];
  for (const sought of ['collab', 'relay', 'signalling', 'nostr', 'stun', 'turn', 'credential', 'turn server']) {
    assert.equal(found(sought, words), true, `"${sought}" does not find Collaboration`);
  }
  assert.equal(found('theme', words), false);
  /* every field the section draws is named among its words */
  const drawn = readFileSync('src/core/client/portal/ide/dialogs/settings.tsx', 'utf8');
  const labels = [
    ...drawn.matchAll(/<label htmlFor="[^"]+">([^<,]+)/g),
    ...drawn.matchAll(/aria-label="([^"]+)"/g),
  ].map(([, label]) => present(label, 'label').trim());
  assert.ok(labels.length >= 5, 'the labels of the section are not read');
  for (const label of labels) {
    assert.ok(
      COLLABORATION_WORDS.some(word => label.toLowerCase().startsWith(word.toLowerCase())),
      `the field "${label}" is found by no word of Collaboration`,
    );
  }
});

test('every page with the shell of the IDE, which opens the Settings dialog, loads the style of the dialog', () => {
  const pages = readdirSync('src/core/client', { recursive: true, encoding: 'utf8' })
    .map(file => file.replaceAll('\\', '/'))
    .filter(file => file.endsWith('index.html'))
    .map(file => [file, readFileSync(`src/core/client/${file}`, 'utf8')] as const)
    .filter(([, text]) => text.includes('<!-- include: portal/ide/window/shell.html -->'));
  assert.deepEqual(pages.map(([file]) => file).sort(), [
    'admin/index.html',
    'collaborate/index.html',
    'ide/index.html',
  ]);
  for (const [file, text] of pages) {
    assert.match(
      /^styles: (.*)$/m.exec(text)?.[1] ?? '',
      /(^| )\.\.\/portal\/settings\/settings\.css( |$)/,
      `${file} does not load the style of the Settings dialog`,
    );
  }
});
