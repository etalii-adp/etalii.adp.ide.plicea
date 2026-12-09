/* Which newer release the desktop app is told of (src/desktop/releases.cjs, Peter 2026-12-07): a preview of the app hears
   of previews and releases, a release of the app of releases alone, and never of an older or a draft one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error a CommonJS module of the desktop app, without types
import { compare, newest } from '../../src/desktop/releases.cjs';

const release = (tag: string, prerelease = tag.includes('-'), draft = false) => ({
  tag_name: tag,
  prerelease,
  draft,
  html_url: `https://github.com/etalii-adp/etalii.adp.ide.plicea/releases/tag/${tag}`,
});
const RELEASES = [
  release('v0.1.3-preview.3'),
  release('v0.1.3-preview.2'),
  release('v0.1.2', true),
  release('v0.1.1'),
  release('v0.1.0'),
];

test('versions are ordered as semantic versioning orders them', () => {
  const sorted = ['0.1.3', '0.1.3-preview.10', '0.1.2', '0.1.3-preview.2', '0.2.0', '0.1.3-preview.9'].sort(compare);
  assert.deepEqual(sorted, ['0.1.2', '0.1.3-preview.2', '0.1.3-preview.9', '0.1.3-preview.10', '0.1.3', '0.2.0']);
});

test('a preview of the app hears of a newer preview', () => {
  assert.deepEqual(newest(RELEASES, '0.1.3-preview.2'), {
    version: '0.1.3-preview.3',
    url: 'https://github.com/etalii-adp/etalii.adp.ide.plicea/releases/tag/v0.1.3-preview.3',
    preview: true,
  });
  assert.equal(newest(RELEASES, '0.1.3-preview.3'), undefined);
});

test('a preview of the app hears of the release of its version, which is newer than every preview of it', () => {
  assert.equal(newest([...RELEASES, release('v0.1.3')], '0.1.3-preview.3')?.version, '0.1.3');
});

test('a release of the app hears of releases alone, and a release marked pre-release counts as a preview', () => {
  assert.equal(newest(RELEASES, '0.1.0')?.version, '0.1.1');
  assert.equal(newest(RELEASES, '0.1.1'), undefined);
  assert.equal(newest([...RELEASES, release('v0.2.0')], '0.1.1')?.version, '0.2.0');
});

test('a draft, a tag that is no version and an older release are never told of', () => {
  assert.equal(newest([release('v0.9.0', false, true), release('nightly'), release('v0.0.9')], '0.1.0'), undefined);
});
