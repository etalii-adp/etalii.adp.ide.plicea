/* The manifests that make a release of Plicea installable with winget (Peter, 2026-12-08): the three files of a version
   of a package in microsoft/winget-pkgs, written from the version and the SHA-256 of what is installed. There are two
   products, each with a package for its releases and one for its previews (a version with a suffix, as
   0.1.3-preview.6), so `winget upgrade` takes a person who installed releases only to releases, as the app's own
   updates do (src/desktop/releases.mjs):
   - desktop: the app in a window of its own, from its Windows installer (src/desktop/, Plicea-<version>-win-x64.exe);
   - service: the program of a workspace as one executable, started in a terminal or on a server
     (src/service/service-exe.mjs, plicea-service-<version>-win-x64.exe), installed as the command plicea-service.
   .github/workflows/winget.yml writes and submits them for each release; it knows nothing of Electron, so a unit test
   reads it.

   node scripts/winget.mjs <desktop | service> <version> <file> <folder>   writes manifests/e/EtAlii/Adp/Plicea/... */
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readBytesNow, writeTextNow } from './files.mjs';

export const PRODUCTS = {
  desktop: {
    id: 'EtAlii.Adp.Plicea.Desktop',
    name: 'Plicea Desktop',
    asset: version => `Plicea-${version}-win-x64.exe`,
    moniker: 'plicea',
    description:
      'Plicea gathers what a solution knows into one hierarchy that people and agents work in, and opens each part in the tool made for it: diagrams, designers and editors. The desktop app runs the program of a workspace on a folder of your computer, kept in git, in a window of its own, and updates itself.',
  },
  service: {
    id: 'EtAlii.Adp.Plicea.Service',
    name: 'Plicea Service',
    asset: version => `plicea-service-${version}-win-x64.exe`,
    moniker: 'plicea-service',
    description:
      'Plicea gathers what a solution knows into one hierarchy that people and agents work in, and opens each part in the tool made for it: diagrams, designers and editors. The service is the program of a workspace as one command, plicea-service: started on a folder kept in git, it serves the user and administration portals to a browser, on your own computer or for others on a server.',
  },
};
const SCHEMA = '1.10.0';
const REPOSITORY = 'https://github.com/etalii-adp/etalii.adp.ide.plicea';
/* the key under which the desktop installer registers Plicea with Windows (Apps and features): electron-builder's UUID
   v5 of the appId of src/desktop/package.json, net.plicea.desktop, in its own namespace (app-builder-lib, NsisTarget) */
export const PRODUCT_CODE = 'bfb783c1-1426-5b77-894e-df91226df334';

const isPreview = version => String(version).includes('-');
export const identifier = (product, version) => PRODUCTS[product].id + (isPreview(version) ? '.Preview' : '');

/* a YAML scalar in double quotes where its text could be read as something else */
const scalar = value =>
  /^[\w./:@+-][\w ./:@+,()©-]*$/.test(value) && !/^\d/.test(value) ? value : JSON.stringify(value);

function header(type) {
  return `# Created by .github/workflows/winget.yml of ${REPOSITORY}\n# yaml-language-server: $schema=https://aka.ms/winget-manifest.${type}.${SCHEMA}.schema.json\n\n`;
}

/* how each product installs: the desktop installer asks whether to install for the person or for everyone
   (nsis.perMachine false in src/desktop/package.json), silently it installs for the person and with /allusers for
   everyone; the service is one executable that winget puts on the PATH as plicea-service */
function installing(product, url, sha256) {
  if (product === 'service') {
    return `InstallerType: portable
Commands:
- plicea-service
Installers:
- Architecture: x64
  InstallerUrl: ${url}
  InstallerSha256: ${sha256}
`;
  }
  const installer = scope => `- Architecture: x64
  Scope: ${scope}
  InstallerUrl: ${url}
  InstallerSha256: ${sha256}
  InstallerSwitches:
    Custom: ${scope === 'user' ? '/currentuser' : '/allusers'}
${scope === 'machine' ? '  ElevationRequirement: elevatesSelf\n' : ''}`;
  return `InstallerType: nullsoft
InstallModes:
- interactive
- silent
- silentWithProgress
UpgradeBehavior: install
ProductCode: ${PRODUCT_CODE}
Installers:
${installer('user')}${installer('machine')}`;
}

/* the three files of a version of a product, by name; date is the day of the release, as YYYY-MM-DD */
export function manifests({ product, version, sha256, date }) {
  const { name, asset, moniker, description } = PRODUCTS[product];
  const id = identifier(product, version);
  const preview = isPreview(version);
  const url = `${REPOSITORY}/releases/download/v${version}/${asset(version)}`;
  const top = `PackageIdentifier: ${id}\nPackageVersion: ${scalar(version)}\n`;
  const end = type => `ManifestType: ${type}\nManifestVersion: ${SCHEMA}\n`;
  const [first, ...rest] = installing(product, url, sha256.toUpperCase()).split('Installers:\n');
  return {
    [`${id}.yaml`]: `${header('version')}${top}DefaultLocale: en-US\n${end('version')}`,
    [`${id}.installer.yaml`]: `${header('installer')}${top}${first}ReleaseDate: ${date}
Dependencies:
  PackageDependencies:
  - PackageIdentifier: Git.Git
    MinimumVersion: 2.38.0
Installers:
${rest.join('Installers:\n')}${end('installer')}`,
    [`${id}.locale.en-US.yaml`]: `${header('defaultLocale')}${top}PackageLocale: en-US
Publisher: Peter Vrenken
PublisherUrl: https://github.com/etalii-adp
PublisherSupportUrl: ${REPOSITORY}/issues
Author: Peter Vrenken
PackageName: ${preview ? `${name} Preview` : name}
PackageUrl: https://plicea.net/
License: Apache-2.0
LicenseUrl: ${REPOSITORY}/blob/develop/LICENSE
Copyright: Copyright © Peter Vrenken 2026
ShortDescription: Plicea, where every context unfolds, on your own computer.
Description: ${JSON.stringify(
      description + (preview ? ` These are the previews of Plicea; ${PRODUCTS[product].id} has its releases.` : ''),
    )}
${preview ? '' : `Moniker: ${moniker}\n`}Tags:
- diagram
- designer
- editor
- knowledge-management
- git
ReleaseNotesUrl: ${REPOSITORY}/releases/tag/v${version}
${end('defaultLocale')}`,
  };
}

/* the folder winget-pkgs keeps them in: manifests/e/EtAlii/Adp/Plicea/<Product>[/Preview]/<version> */
export const folderOf = (product, version) => {
  const id = identifier(product, version);
  return join('manifests', id[0].toLowerCase(), ...id.split('.'), version);
};

/* Writes the winget manifests of one version of a product into their folder under out, with the checksum of its
   installer. */
export function write(product, version, file, out, date = new Date().toISOString().slice(0, 10)) {
  const sha256 = createHash('sha256').update(readBytesNow(file)).digest('hex');
  const folder = join(out, folderOf(product, version));
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(manifests({ product, version, sha256, date }))) {
    writeTextNow(join(folder, name), text);
  }
  return folder;
}

/* run as a script, not imported (a unit test bundles this file into its own) */
if (/(^|[\\/])winget\.mjs$/.test(process.argv[1] ?? '')) {
  const [product, version, file, out] = process.argv.slice(2);
  if (!PRODUCTS[product] || !version || !file || !out) {
    console.error('node scripts/winget.mjs <desktop | service> <version> <file> <folder>');
    process.exit(2);
  }
  console.log(write(product, version.replace(/^v/, ''), resolve(file), resolve(out)));
}
