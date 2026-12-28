/* Installs git where none can be run, as IntelliJ's "Download and Install" does (git4idea's GitDownloadAndInstall,
   WindowsExecutableProblemHandler and MacExecutableProblemHandler):

   - Windows: the newest installer of Git for Windows for this computer's processor is downloaded from its releases on
     GitHub, checked against the SHA-256 GitHub gives for it, and run without a window (/VERYSILENT) with the rights of
     the person who runs the program: its installer asks for none (PrivilegesRequired=none in its install.iss), and
     without an administrator's rights it installs for that person alone, in %LOCALAPPDATA%\Programs\Git. The program
     looks for git there and in Program Files.
   - macOS: Apple's Command Line Tools, which hold git, are asked for with `xcode-select --install`, as IntelliJ's "Fix
     Path" does: macOS shows its own dialog, and git is there once the person finished it.
   - Linux and every other system: nothing is installed from here; the command of the system's package manager is said,
     since it needs a person with the rights to run it.

   One installation runs at a time. */
import { ignored } from '../../log';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, readText, rm, writeTo } from '../../files';
import { Refused } from '../../storage/backend';
import { requested } from '../../network';

/* how git is installed from here on a system: Git for Windows, Apple's Command Line Tools, or not from here */
export type Installer = 'windows' | 'macos' | '';
export const installerOf = (platform: string = process.platform): Installer =>
  platform === 'win32' ? 'windows' : platform === 'darwin' ? 'macos' : '';

/* where the releases of Git for Windows are listed */
export const GIT_FOR_WINDOWS = 'https://api.github.com/repos/git-for-windows/git/releases/latest';

/* the command that installs git on a Linux, by what /etc/os-release says the system is or is like */
export function linuxCommand(osRelease: string): string {
  const field = (name: string): string =>
    (new RegExp(`^${name}=(.*)$`, 'm').exec(osRelease)?.[1] ?? '').replace(/^"|"$/g, '').toLowerCase();
  const like = `${field('ID')} ${field('ID_LIKE')}`;
  if (/\b(debian|ubuntu)\b/.test(like)) {
    return 'sudo apt install git';
  }
  if (/\b(fedora|rhel|centos)\b/.test(like)) {
    return 'sudo dnf install git';
  }
  if (/\b(arch)\b/.test(like)) {
    return 'sudo pacman -S git';
  }
  if (/\b(suse|opensuse)\b/.test(like)) {
    return 'sudo zypper install git';
  }
  if (/\balpine\b/.test(like)) {
    return 'sudo apk add git';
  }
  return 'the package manager of the system, as in sudo apt install git';
}
/* how git is installed by hand where it is not installed from here */
export async function installHint(platform: string = process.platform): Promise<string> {
  if (platform === 'win32') {
    return 'Or install Git for Windows from https://git-scm.com/downloads/win and start Plicea again.';
  }
  if (platform === 'darwin') {
    return 'Or install git with Homebrew (brew install git), or from https://git-scm.com/downloads/mac.';
  }
  const release = await readText('/etc/os-release').catch(() => '');
  return `Install git with ${linuxCommand(release)}.`;
}

/* an asset of a release as GitHub lists it */
interface Asset {
  name: string;
  browser_download_url: string;
  /* "sha256:<hex>", as GitHub gives it for an asset of a release */
  digest?: string | null;
}
/* the installer of Git for Windows for a processor, among the assets of a release: Git-<version>-64-bit.exe or
   Git-<version>-arm64.exe, and nothing for another processor */
export function windowsAsset(assets: readonly Asset[], arch: string): Asset | undefined {
  const ending = arch === 'arm64' ? 'arm64' : arch === 'x64' ? '64-bit' : '';
  if (!ending) {
    return undefined;
  }
  return assets.find(asset => new RegExp(`^Git-[\\d.]+(?:\\.windows\\.\\d+)?-${ending}\\.exe$`).test(asset.name));
}
/* the SHA-256 of an asset: the digest GitHub gives, or else the line of the release's notes that names the file */
export function sha256Of(asset: Asset, notes: string): string {
  const digest = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest ?? '')?.[1];
  if (digest) {
    return digest.toLowerCase();
  }
  const line = notes.split('\n').find(one => one.includes(asset.name));
  return (/\b([0-9a-f]{64})\b/i.exec(line ?? '')?.[1] ?? '').toLowerCase();
}

const run = (command: string, args: readonly string[], timeout: number): Promise<void> =>
  new Promise((done, failed) => {
    execFile(command, args, { timeout, windowsHide: true }, (error, _out, err) => {
      if (error) {
        failed(new Error(String(err || '').trim() || error.message));
      } else {
        done();
      }
    });
  });

let installing: Promise<string> | undefined;
/* Installs git as this system has it installed from here, and says what was done; refused where nothing is installed
   from here, and while an installation runs. */
export function installGit(
  platform: string = process.platform,
  arch: string = process.arch,
  says: (text: string) => void = () => undefined,
): Promise<string> {
  if (installing) {
    return Promise.reject(new Refused('busy', 'Git is being installed already.'));
  }
  const how = installerOf(platform);
  if (!how) {
    return installHint(platform).then(hint => {
      throw new Refused('cannot-install', `Git is not installed from here on this system. ${hint}`);
    });
  }
  installing = (how === 'windows' ? installForWindows(arch, says) : installForMac(says)).finally(() => {
    installing = undefined;
  });
  return installing;
}

async function installForWindows(arch: string, says: (text: string) => void): Promise<string> {
  const failed = (why: string): Refused => new Refused('install-failed', `Git could not be installed. ${why}`);
  says('Looking for the newest Git for Windows.\n');
  const listed = await requested(GIT_FOR_WINDOWS, { headers: { accept: 'application/vnd.github+json' } }).catch(
    (error: unknown) => {
      throw failed(`GitHub could not be reached: ${error instanceof Error ? error.message : String(error)}`);
    },
  );
  if (!listed.ok) {
    throw failed(`GitHub answered ${listed.status} for the releases of Git for Windows.`);
  }
  const release = (await listed.json()) as { tag_name?: string; body?: string; assets?: Asset[] };
  const asset = windowsAsset(release.assets ?? [], arch);
  if (!asset) {
    throw failed(`Git for Windows ${release.tag_name ?? ''} has no installer for a ${arch} processor.`);
  }
  const sha256 = sha256Of(asset, release.body ?? '');
  if (!sha256) {
    throw failed(`GitHub gives no SHA-256 for ${asset.name}, so it is not run.`);
  }
  says(`Downloading ${asset.name}.\n`);
  /* Aikido warns of an address that somebody else can choose. This one is out of GitHub's own answer to a fixed address
     (GIT_FOR_WINDOWS), and what it gives is run only where its SHA-256 is the one GitHub lists.
     nosemgrep: AIK_js_ssrf */
  const got = await requested(asset.browser_download_url).catch((error: unknown) => {
    throw failed(`${asset.name} could not be downloaded: ${error instanceof Error ? error.message : String(error)}`);
  });
  if (!got.ok) {
    throw failed(`${asset.name} could not be downloaded: ${got.status}.`);
  }
  const bytes = Buffer.from(await got.arrayBuffer());
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== sha256) {
    throw failed(`${asset.name} is not the file GitHub lists: its SHA-256 differs.`);
  }
  const folder = await mkdtemp(join(tmpdir(), 'plicea-git-'));
  const file = join(folder, asset.name);
  try {
    await writeTo(file, bytes);
    says(`Installing ${asset.name}.\n`);
    await run(file, ['/VERYSILENT', '/NORESTART', '/NOCANCEL', '/SUPPRESSMSGBOXES', '/SP-'], 600_000).catch(
      (error: unknown) => {
        throw failed(error instanceof Error ? error.message : String(error));
      },
    );
  } finally {
    await rm(folder, { recursive: true, force: true }).catch(ignored('git/program/install'));
  }
  return `Git for Windows ${release.tag_name ?? ''} is installed.`.replace('  ', ' ');
}

async function installForMac(says: (text: string) => void): Promise<string> {
  says("Asking macOS for Apple's Command Line Tools, which hold git.\n");
  try {
    await run('xcode-select', ['--install'], 60_000);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    /* the tools are there already: what is wrong is elsewhere */
    if (/already installed/i.test(why)) {
      throw new Refused(
        'install-failed',
        "Apple's Command Line Tools are installed already. Set the path of git, or run sudo xcodebuild -license.",
      );
    }
    throw new Refused('install-failed', `Apple's Command Line Tools could not be asked for. ${why}`);
  }
  return "macOS shows its dialog for Apple's Command Line Tools: install them there, and git can be run once they are.";
}
