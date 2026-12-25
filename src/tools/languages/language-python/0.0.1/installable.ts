/* ty as Plicea downloads and installs it where a person asks for that (etalii.adp spec 126, FR-023 to FR-026): one
   stated version, and for each system the file its publisher made, with its size and its SHA-256, which the download is
   held to. The files are the wheels Astral publishes on the Python Package Index: each is a zip that holds the one
   program. A newer version is a change to this file. */
import type { Installable, InstallFile } from '../../../ide/ide-language/0.0.1/public';

export const SETTING = { program: 'program', on: 'on', idle: 'idle' } as const;

const VERSION = '1.5.0';
const wheel = (at: string, system: string, bytes: number, sha256: string, program = 'ty'): InstallFile => ({
  address: `https://files.pythonhosted.org/packages/${at}/ty-${VERSION}-py3-none-${system}.whl`,
  bytes,
  sha256,
  unpack: 'zip',
  program: `ty-${VERSION}.data/scripts/${program}`,
});

export const TY: Installable = {
  name: 'ty',
  publisher: 'Astral',
  version: VERSION,
  licence: 'MIT',
  from: 'https://docs.astral.sh/ty/installation/',
  systems: {
    'linux-x64': wheel(
      'e9/55/3bd5e411bc3b41c457fb0c4a61e19db5223b47b2b7ce6a10273d7247fe44',
      'manylinux2014_x86_64.manylinux_2_17_x86_64',
      17_705_492,
      'af44fb4ec1a86f03c1689e45428886a9c1758307ef39af094f143d067534543a',
    ),
    'linux-arm64': wheel(
      '9f/00/71f2e242fb4194037a6f196e9289d9436fcf7b3161af9769eb1999db7e64',
      'manylinux2014_aarch64.manylinux_2_17_aarch64',
      15_989_883,
      '6e73da1399c70f802c717f1bc2983e5dc86118f80dc63653788a450c166d45b7',
    ),
    'darwin-x64': wheel(
      '88/96/d7673a811c4977e068269303f4a2d9a98a9bc9a12de45e549bbc29407c9b',
      'macosx_10_12_x86_64',
      15_279_284,
      '8108868f6654f3cd495f022d171397995d3490a22ae200e57c569c0778907402',
    ),
    'darwin-arm64': wheel(
      'b2/19/b6681ee5642d6ac2b3b40cc7599c14cd518238b14b7d94d67d8e1ab1f3ff',
      'macosx_11_0_arm64',
      14_928_729,
      'ad9f3530a051f37eae87a95abb52fb41d0ebc664c8dfed5e2b151da626423168',
    ),
    'win32-x64': wheel(
      'b2/96/e425c6d203dca6ea6a086a9773f48468221743c4fc08618c83adc0631710',
      'win_amd64',
      15_916_920,
      '17498058539ef9ba5fc90259ac0e5837f31e98812ffb7c380316aa59ccdab72a',
      'ty.exe',
    ),
    'win32-arm64': wheel(
      '34/c5/c41e424e5727b3406ea243d7d0a29e1bd48a5dc017897bf2842311b95b45',
      'win_arm64',
      14_900_433,
      'f0d81d10f852c4c4436846d66de67469e1694713dc815d3219bdda69bc226c58',
      'ty.exe',
    ),
  },
};
