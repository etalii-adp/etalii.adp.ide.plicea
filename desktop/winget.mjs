/* The manifests that make a release of the Windows installer installable with winget (Peter, 2026-12-08): the three
   files of a version of a package in microsoft/winget-pkgs, written from the version and the installer's SHA-256.
   A preview (a version with a suffix, as 0.1.3-preview.6) is a version of the package PREVIEW, a release one of the
   package RELEASE, so `winget upgrade` takes a person who installed releases only to releases, as the app's own
   updates do (releases.cjs). .github/workflows/winget.yml writes and submits them for each release; it knows nothing
   of Electron, so a unit test reads it.

   node desktop/winget.mjs <version> <installer.exe> <folder>   writes manifests/<p>/<Publisher>/<Name>/<version>/ */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const RELEASE = 'EtAlii.Plicea';
export const PREVIEW = 'EtAlii.Plicea.Preview';
const SCHEMA = '1.10.0';
const REPOSITORY = 'https://github.com/etalii-adp/etalii.adp.ide.plicea';
/* the key under which the installer registers Plicea with Windows (Apps and features): electron-builder's UUID v5 of
   the appId of package.json, net.plicea.desktop, in its own namespace (app-builder-lib, NsisTarget) */
export const PRODUCT_CODE = 'bfb783c1-1426-5b77-894e-df91226df334';

const isPreview = version => String(version).includes('-');
export const identifier = version => (isPreview(version) ? PREVIEW : RELEASE);

/* a YAML scalar in double quotes where its text could be read as something else */
const scalar = value =>
  /^[\w./:@+-][\w ./:@+,()©-]*$/.test(value) && !/^\d/.test(value) ? value : JSON.stringify(value);

function header(type) {
  return `# Created by .github/workflows/winget.yml of ${REPOSITORY}\n# yaml-language-server: $schema=https://aka.ms/winget-manifest.${type}.${SCHEMA}.schema.json\n\n`;
}

/* the three files of the version, by name; date is the day of the release, as YYYY-MM-DD */
export function manifests({ version, sha256, date }) {
  const id = identifier(version);
  const preview = isPreview(version);
  const url = `${REPOSITORY}/releases/download/v${version}/Plicea-${version}-win-x64.exe`;
  const top = `PackageIdentifier: ${id}\nPackageVersion: ${scalar(version)}\n`;
  const end = type => `ManifestType: ${type}\nManifestVersion: ${SCHEMA}\n`;
  /* the installer asks whether to install for the person or for everyone (nsis.perMachine false in package.json);
     silently it installs for the person, and /allusers for everyone */
  const installer = scope => `- Architecture: x64
  Scope: ${scope}
  InstallerUrl: ${url}
  InstallerSha256: ${sha256.toUpperCase()}
  InstallerSwitches:
    Custom: ${scope === 'user' ? '/currentuser' : '/allusers'}
${scope === 'machine' ? '  ElevationRequirement: elevatesSelf\n' : ''}`;
  return {
    [`${id}.yaml`]: `${header('version')}${top}DefaultLocale: en-US\n${end('version')}`,
    [`${id}.installer.yaml`]: `${header('installer')}${top}InstallerType: nullsoft
InstallModes:
- interactive
- silent
- silentWithProgress
UpgradeBehavior: install
ProductCode: ${PRODUCT_CODE}
ReleaseDate: ${date}
Dependencies:
  PackageDependencies:
  - PackageIdentifier: Git.Git
    MinimumVersion: 2.38.0
Installers:
${installer('user')}${installer('machine')}${end('installer')}`,
    [`${id}.locale.en-US.yaml`]: `${header('defaultLocale')}${top}PackageLocale: en-US
Publisher: Peter Vrenken
PublisherUrl: https://github.com/etalii-adp
PublisherSupportUrl: ${REPOSITORY}/issues
Author: Peter Vrenken
PackageName: ${preview ? 'Plicea Preview' : 'Plicea'}
PackageUrl: https://plicea.net/
License: Apache-2.0
LicenseUrl: ${REPOSITORY}/blob/develop/LICENSE
Copyright: Copyright © Peter Vrenken 2026
ShortDescription: Plicea, where every context unfolds, on your own computer.
Description: ${JSON.stringify(
      'Plicea gathers what a solution knows into one hierarchy that people and agents work in, and opens each part in the tool made for it: diagrams, designers and editors. The app runs the program of a workspace on a folder of your computer, kept in git, in a window of its own, and updates itself.' +
        (preview ? ' These are the previews of Plicea; EtAlii.Plicea has its releases.' : ''),
    )}
${preview ? '' : 'Moniker: plicea\n'}Tags:
- diagram
- designer
- editor
- knowledge-management
- git
- electron
ReleaseNotesUrl: ${REPOSITORY}/releases/tag/v${version}
${end('defaultLocale')}`,
  };
}

/* the folder winget-pkgs keeps them in: manifests/e/EtAlii/Plicea[/Preview]/<version> */
export const folderOf = version =>
  join('manifests', identifier(version)[0].toLowerCase(), ...identifier(version).split('.'), version);

export function write(version, installerPath, out, date = new Date().toISOString().slice(0, 10)) {
  const sha256 = createHash('sha256').update(readFileSync(installerPath)).digest('hex');
  const folder = join(out, folderOf(version));
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(manifests({ version, sha256, date })))
    writeFileSync(join(folder, name), text);
  return folder;
}

/* run as a script, not imported (a unit test bundles this file into its own) */
if (/(^|[\\/])winget\.mjs$/.test(process.argv[1] ?? '')) {
  const [version, installerPath, out] = process.argv.slice(2);
  if (!version || !installerPath || !out) {
    console.error('node desktop/winget.mjs <version> <installer.exe> <folder>');
    process.exit(2);
  }
  console.log(write(version.replace(/^v/, ''), installerPath, out));
}
