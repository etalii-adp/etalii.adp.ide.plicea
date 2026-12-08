/* The winget manifests of a release of the Windows installer (desktop/winget.mjs, Peter 2026-12-08): a preview is a
   version of the preview package and a release one of the release package, and both say where the installer is, what
   its SHA-256 is and how it installs silently for the person or for everyone. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from 'yaml';
// @ts-expect-error a script of the desktop app, without types
import { PREVIEW, PRODUCT_CODE, RELEASE, folderOf, manifests } from '../../desktop/winget.mjs';

const SHA = 'ab'.repeat(32);
const read = (version: string) =>
  Object.fromEntries(
    Object.entries(manifests({ version, sha256: SHA, date: '2026-12-08' }) as Record<string, string>).map(
      ([name, text]) => [name, parse(text)],
    ),
  );

test('a preview is a version of the preview package, a release one of the release package', () => {
  assert.deepEqual(Object.keys(read('0.1.3-preview.6')).sort(), [
    `${PREVIEW}.installer.yaml`,
    `${PREVIEW}.locale.en-US.yaml`,
    `${PREVIEW}.yaml`,
  ]);
  assert.deepEqual(Object.keys(read('0.2.0')).sort(), [
    `${RELEASE}.installer.yaml`,
    `${RELEASE}.locale.en-US.yaml`,
    `${RELEASE}.yaml`,
  ]);
  assert.equal(folderOf('0.1.3-preview.6').replaceAll('\\', '/'), 'manifests/e/EtAlii/Plicea/Preview/0.1.3-preview.6');
  assert.equal(folderOf('0.2.0').replaceAll('\\', '/'), 'manifests/e/EtAlii/Plicea/0.2.0');
});

test('every file names the package, its version as text and its manifest type', () => {
  for (const [name, manifest] of Object.entries(read('0.1.3-preview.6'))) {
    assert.equal(manifest.PackageIdentifier, PREVIEW, name);
    assert.equal(manifest.PackageVersion, '0.1.3-preview.6', name);
    assert.equal(manifest.ManifestVersion, '1.10.0', name);
  }
  assert.equal(read('1.0.0')[`${RELEASE}.yaml`].PackageVersion, '1.0.0');
});

test('the installer is the release asset, installed silently for the person or with /allusers for everyone', () => {
  const installer = read('0.1.3-preview.6')[`${PREVIEW}.installer.yaml`];
  assert.equal(installer.InstallerType, 'nullsoft');
  assert.equal(installer.ProductCode, PRODUCT_CODE);
  assert.equal(installer.ReleaseDate, '2026-12-08');
  assert.deepEqual(
    installer.Installers.map((one: { Scope: string; InstallerSwitches: { Custom: string } }) => [
      one.Scope,
      one.InstallerSwitches.Custom,
    ]),
    [
      ['user', '/currentuser'],
      ['machine', '/allusers'],
    ],
  );
  for (const one of installer.Installers) {
    assert.equal(
      one.InstallerUrl,
      'https://github.com/etalii-adp/etalii.adp.ide.plicea/releases/download/v0.1.3-preview.6/Plicea-0.1.3-preview.6-win-x64.exe',
    );
    assert.equal(one.InstallerSha256, SHA.toUpperCase());
  }
});

test('only the release package has the moniker plicea, and the preview says it is one', () => {
  assert.equal(read('0.2.0')[`${RELEASE}.locale.en-US.yaml`].Moniker, 'plicea');
  const preview = read('0.1.3-preview.6')[`${PREVIEW}.locale.en-US.yaml`];
  assert.equal(preview.Moniker, undefined);
  assert.equal(preview.PackageName, 'Plicea Preview');
  assert.equal(preview.License, 'Apache-2.0');
});
