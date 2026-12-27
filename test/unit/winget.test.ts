/* The winget manifests of a release (winget.mjs, Peter 2026-12-08): two products, the desktop app and the service, each
   with a package for its releases and one for its previews, and each saying where what it installs is, what its
   SHA-256 is and how it installs silently. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from 'yaml';
import { PRODUCT_CODE, folderOf, manifests } from '../../scripts/winget.mjs';
import { nth, present } from '../../src/core/platform/present';

const SHA = 'ab'.repeat(32);
/* what the test reads of a manifest */
interface Manifest {
  PackageIdentifier: string;
  PackageVersion: string;
  ManifestVersion: string;
  InstallerType: string;
  ProductCode?: string;
  ReleaseDate: string;
  Commands: string[];
  Dependencies: { PackageDependencies: Array<{ PackageIdentifier: string }> };
  Installers: Array<{
    Scope: string;
    InstallerSwitches: { Custom: string };
    InstallerUrl: string;
    InstallerSha256: string;
  }>;
  [other: string]: unknown;
}
const read = (product: string, version: string): Record<string, Manifest> =>
  Object.fromEntries(
    Object.entries(manifests({ product, version, sha256: SHA, date: '2026-12-08' })).map(([name, text]) => [
      name,
      parse(text) as Manifest,
    ]),
  );
const files = (id: string) => [`${id}.installer.yaml`, `${id}.locale.en-US.yaml`, `${id}.yaml`];

test('each product has a package for its releases and one for its previews', () => {
  assert.deepEqual(Object.keys(read('desktop', '0.2.0')).sort(), files('EtAlii.Adp.Plicea.Desktop'));
  assert.deepEqual(Object.keys(read('desktop', '0.1.3-preview.6')).sort(), files('EtAlii.Adp.Plicea.Desktop.Preview'));
  assert.deepEqual(Object.keys(read('service', '0.2.0')).sort(), files('EtAlii.Adp.Plicea.Service'));
  assert.deepEqual(Object.keys(read('service', '0.1.3-preview.6')).sort(), files('EtAlii.Adp.Plicea.Service.Preview'));
  const folder = (product: string, version: string) => folderOf(product, version).replaceAll('\\', '/');
  assert.equal(folder('desktop', '0.2.0'), 'manifests/e/EtAlii/Adp/Plicea/Desktop/0.2.0');
  assert.equal(folder('service', '0.1.3-preview.6'), 'manifests/e/EtAlii/Adp/Plicea/Service/Preview/0.1.3-preview.6');
});

test('every file names its package, its version as text and the schema', () => {
  for (const product of ['desktop', 'service']) {
    for (const [name, manifest] of Object.entries(read(product, '0.1.3-preview.6'))) {
      assert.match(manifest.PackageIdentifier, /^EtAlii\.Adp\.Plicea\.(Desktop|Service)\.Preview$/, name);
      assert.equal(manifest.PackageVersion, '0.1.3-preview.6', name);
      assert.equal(manifest.ManifestVersion, '1.10.0', name);
    }
  }
  assert.equal(
    present(
      read('service', '1.0.0')['EtAlii.Adp.Plicea.Service.yaml'],
      "read('service', '1.0.0')['EtAlii.Adp.Plicea.Service.yaml']",
    ).PackageVersion,
    '1.0.0',
  );
});

test('the desktop installer is the release asset, silent for the person or with /allusers for everyone', () => {
  const installer = present(
    read('desktop', '0.1.3-preview.6')['EtAlii.Adp.Plicea.Desktop.Preview.installer.yaml'],
    "read('desktop', '0.1.3-preview.6')['EtAlii.Adp.Plicea.Desktop.Preview.installer.yaml']",
  );
  assert.equal(installer.InstallerType, 'nullsoft');
  assert.equal(installer.ProductCode, PRODUCT_CODE);
  assert.equal(installer.ReleaseDate, '2026-12-08');
  assert.equal(nth(installer.Dependencies.PackageDependencies, 0).PackageIdentifier, 'Git.Git');
  assert.deepEqual(
    installer.Installers.map(one => [one.Scope, one.InstallerSwitches.Custom]),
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

test('the service is one executable, put on the PATH as plicea-service', () => {
  const installer = present(
    read('service', '0.2.0')['EtAlii.Adp.Plicea.Service.installer.yaml'],
    "read('service', '0.2.0')['EtAlii.Adp.Plicea.Service.installer.yaml']",
  );
  assert.equal(installer.InstallerType, 'portable');
  assert.deepEqual(installer.Commands, ['plicea-service']);
  assert.equal(installer.ProductCode, undefined);
  assert.equal(nth(installer.Dependencies.PackageDependencies, 0).PackageIdentifier, 'Git.Git');
  assert.deepEqual(installer.Installers, [
    {
      Architecture: 'x64',
      InstallerUrl:
        'https://github.com/etalii-adp/etalii.adp.ide.plicea/releases/download/v0.2.0/plicea-service-0.2.0-win-x64.exe',
      InstallerSha256: SHA.toUpperCase(),
    },
  ]);
});

test('only a release package has a moniker, and a preview says it is one', () => {
  assert.equal(
    present(
      read('desktop', '0.2.0')['EtAlii.Adp.Plicea.Desktop.locale.en-US.yaml'],
      "read('desktop', '0.2.0')['EtAlii.Adp.Plicea.Desktop.locale.en-US.yaml']",
    ).Moniker,
    'plicea',
  );
  assert.equal(
    present(
      read('service', '0.2.0')['EtAlii.Adp.Plicea.Service.locale.en-US.yaml'],
      "read('service', '0.2.0')['EtAlii.Adp.Plicea.Service.locale.en-US.yaml']",
    ).Moniker,
    'plicea-service',
  );
  const preview = present(
    read('service', '0.1.3-preview.6')['EtAlii.Adp.Plicea.Service.Preview.locale.en-US.yaml'],
    "read('service', '0.1.3-preview.6')['EtAlii.Adp.Plicea.Service.Preview.locale.en-US.yaml']",
  );
  assert.equal(preview.Moniker, undefined);
  assert.equal(preview.PackageName, 'Plicea Service Preview');
  assert.equal(preview.License, 'Apache-2.0');
});
