/* TypeScript's own program as Plicea downloads and installs it where a person asks for that (etalii.adp spec 126,
   FR-023 to FR-026): one stated version, and for each system the file its publisher made, with its size and its
   SHA-256, which the download is held to. The files are the packages Microsoft publishes on npm for each system
   (`@typescript/typescript-<system>`): each is a gzipped archive that holds the program `tsc`, which is the compiler
   and the language service in one and runs by itself, and the declarations of the standard library beside it. A newer
   version is a change to this file. */
import type { Installable, InstallFile } from '../../../ide/ide-language/0.0.1/public';

export const SETTING = { program: 'program', on: 'on', idle: 'idle' } as const;

const VERSION = '7.1.2';
const packed = (system: string, bytes: number, sha256: string): InstallFile => ({
  address: `https://registry.npmjs.org/@typescript/typescript-${system}/-/typescript-${system}-${VERSION}.tgz`,
  bytes,
  sha256,
  unpack: 'tgz',
  program: system.startsWith('win32') ? 'package/lib/tsc.exe' : 'package/lib/tsc',
});

export const TYPESCRIPT: Installable = {
  name: 'TypeScript',
  publisher: 'Microsoft',
  version: VERSION,
  licence: 'Apache-2.0',
  from: 'https://www.typescriptlang.org/download/',
  systems: {
    'linux-x64': packed('linux-x64', 11_185_715, 'aebf2043dea481bfe914e5c5243c3cd988ab3b390a412340de0f96583938e866'),
    'linux-arm64': packed(
      'linux-arm64',
      10_239_631,
      '4a04ab4ee5df406b2de7fa09e8c32bdb6992d759cb7d646e176e19bbd8f2d7ea',
    ),
    'darwin-x64': packed('darwin-x64', 11_622_209, 'd1765962e9176fda231636bcf6e7b42ac0db538dcf52f01c93786a6cd27a1c60'),
    'darwin-arm64': packed(
      'darwin-arm64',
      10_658_185,
      '2b7fe05be9042551561fe37c9e5e9056d2dd44682593e236246a99c45698e673',
    ),
    'win32-x64': packed('win32-x64', 11_301_666, '8b337c0f12bdd65c6377bee8a9457e0f9ad5684d738601af0557de550f4b6b66'),
    'win32-arm64': packed(
      'win32-arm64',
      10_252_489,
      '48b913856b0a9dc61c41e755db47c19b41d32b39eb07200617aee8ee173b4646',
    ),
  },
};
