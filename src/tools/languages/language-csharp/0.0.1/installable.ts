/* The Roslyn language service and the .NET runtime it runs on, as Plicea downloads and installs each where a person
   asks for that (etalii.adp spec 126, FR-023 to FR-026): one stated version of each, and for each system the file its
   publisher made, with the checksum its publisher states, which the download is held to. Roslyn's files are the
   packages Microsoft publishes on NuGet for each system (`roslyn-language-server.<system>`), with their sizes and
   SHA-256. The runtime's files are those Microsoft publishes for .NET, with the SHA-512 its release notes state; they
   state no size, so a download is held to the most it may be. A newer version is a change to this file. */
import type { Installable, InstallFile } from '../../../ide/ide-language/0.0.1/public';

export const SETTING = { program: 'program', dotnet: 'dotnet', on: 'on', idle: 'idle' } as const;

const VERSION = '5.11.0';
const packed = (system: string, bytes: number, sha256: string): InstallFile => {
  const folder = `tools/net10.0/${system}`;
  const exe = system.startsWith('win') ? '.exe' : '';
  return {
    address: `https://api.nuget.org/v3-flatcontainer/roslyn-language-server.${system}/${VERSION}/roslyn-language-server.${system}.${VERSION}.nupkg`,
    bytes,
    sha256,
    unpack: 'nupkg',
    program: `${folder}/roslyn-language-server${exe}`,
    /* the program starts the language service itself, which is the file beside it */
    runs: [`${folder}/Microsoft.CodeAnalysis.LanguageServer${exe}`],
  };
};

export const ROSLYN: Installable = {
  name: 'Roslyn language server',
  publisher: 'Microsoft',
  version: VERSION,
  licence: 'MIT',
  from: 'https://www.nuget.org/packages/roslyn-language-server',
  systems: {
    'linux-x64': packed('linux-x64', 68_965_300, '9680fd63baf9512bf8ff937260fda3e8c402903310baa11bb5f24d6afdf6eac6'),
    'linux-arm64': packed(
      'linux-arm64',
      66_055_355,
      '8a7d1c94e9a25091e6049e690ae93bb8fb5d1211e7c9eb21b34c16400ca8be8b',
    ),
    'darwin-x64': packed('osx-x64', 69_177_488, '9d0d4c4c6e91447aee19060d505c30a1fb8e9052237af299505bdd03beba5bbd'),
    'darwin-arm64': packed('osx-arm64', 66_160_655, 'db3de4312b1ccaa3a1645e5821b18af1748c548ba549cfd078414c3d20e498a5'),
    'win32-x64': packed('win-x64', 69_074_442, 'c06d68dda27dfb5ec314b49e59c3daf5140ee6b7f168199a86e99238e5d899d4'),
    'win32-arm64': packed('win-arm64', 66_956_998, '9577899ea57bd4ef8411a6347ad3dc09d31889ad295671bcd57fd19de1e1a26a'),
  },
};

/** The version of .NET the Roslyn language service runs on: any of its updates will do. */
export const DOTNET_MAJOR = 10;
const RUNTIME = '10.0.16';
/* the most a runtime's file may be: its publisher states no size */
const MOST_RUNTIME = 120 * 1024 * 1024;
const runtime = (system: string, sha512: string): InstallFile => {
  const zip = system.startsWith('win');
  return {
    address: `https://builds.dotnet.microsoft.com/dotnet/Runtime/${RUNTIME}/dotnet-runtime-${RUNTIME}-${system}.${zip ? 'zip' : 'tar.gz'}`,
    most: MOST_RUNTIME,
    sha512,
    unpack: zip ? 'zip' : 'tar.gz',
    program: zip ? 'dotnet.exe' : 'dotnet',
  };
};

export const DOTNET: Installable = {
  name: '.NET runtime',
  publisher: 'Microsoft',
  version: RUNTIME,
  licence: 'MIT',
  from: 'https://dotnet.microsoft.com/download/dotnet/10.0',
  systems: {
    'linux-x64': runtime(
      'linux-x64',
      'b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d',
    ),
    'linux-arm64': runtime(
      'linux-arm64',
      'b49e0acb2ec8c0c0d47b10d7aaef4d400f3bf621823bf3522e589fa3ffe2afd2728a1b8405ef5bc2df6ff5d04ec77389878bc0c0e351d2fe07bfac6e1b8895c7',
    ),
    'darwin-x64': runtime(
      'osx-x64',
      'd0ee2807121728e01e0520f8e87c6cec3f0b450c86e6ceb41e52b73df2a02cf5f13d9845f7c2df0085ae93346710c4de12c91ddafe079d336f5ce78b9a2fa5cb',
    ),
    'darwin-arm64': runtime(
      'osx-arm64',
      '33373e33c543962c02936761c1f5f0fa766896b503f878bc4b6bcb153175f1595e2788c40a9c8592bfc338cfc13080189668cc9b97dba396d8370dee1ba727f7',
    ),
    'win32-x64': runtime(
      'win-x64',
      '49d59abed15d08c1369a9b8b4441dc472ef95a915d38c0c1090d0b2d6b5fa9e430cf4e6a410629afeab54dac4b3b0d102ebcdc07ae3930f5954dcf8fe0c30858',
    ),
    'win32-arm64': runtime(
      'win-arm64',
      'e72917884cf40bc236d201797916dda0d0f40a1f753163affaecd9b022f115f27bf37fa1e2d44a294370ff27c4233c1c8ef669c5ccf1ef781ef5b498cbf04caf',
    ),
  },
};
