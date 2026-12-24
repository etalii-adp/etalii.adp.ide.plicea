/* rust-analyzer as Plicea downloads and installs it where a person asks for that (etalii.adp spec 126, FR-023 to
   FR-026): one stated release, and for each system the file its publisher made, with its size and its SHA-256, which
   the download is held to. The files are those of the release on GitHub that the rust-analyzer project names by its
   day: the program alone, gzipped, or zipped for Windows. It runs by itself, and uses the Rust tools of the computer
   (cargo and rustc) to read a project. A newer release is a change to this file. */
import type { Installable, InstallFile } from '../../../ide/ide-language/0.0.1/public';

export const SETTING = { program: 'program', on: 'on', idle: 'idle' } as const;

/* the day the release is named by, and the version its program says */
const RELEASE = '2026-12-21';
const VERSION = '0.3.3162';
const released = (file: string, bytes: number, sha256: string): InstallFile => ({
  address: `https://github.com/rust-lang/rust-analyzer/releases/download/${RELEASE}/rust-analyzer-${file}`,
  bytes,
  sha256,
  unpack: file.endsWith('.zip') ? 'zip' : 'gz',
  program: file.endsWith('.zip') ? 'rust-analyzer.exe' : 'rust-analyzer',
});

export const RUST_ANALYZER: Installable = {
  name: 'rust-analyzer',
  publisher: 'the Rust project',
  version: VERSION,
  licence: 'MIT or Apache-2.0',
  from: 'https://rust-analyzer.github.io/book/installation.html',
  systems: {
    'linux-x64': released(
      'x86_64-unknown-linux-gnu.gz',
      15_782_390,
      'bd94a6cf8f3487179a19b5d3f398670ea21054b0e27c75ca69fae6f2dbd6c84c',
    ),
    'linux-arm64': released(
      'aarch64-unknown-linux-gnu.gz',
      15_277_638,
      '4f541d0f7a0d2960bceb84429d4bf572ae50bc5aca9dc05034cb5529e3ab257d',
    ),
    'darwin-x64': released(
      'x86_64-apple-darwin.gz',
      15_263_093,
      'fab6a5fbfcfd6acfd5367de920f25b2cc48a2be6fb20eb3e6a15afdd1db04bd1',
    ),
    'darwin-arm64': released(
      'aarch64-apple-darwin.gz',
      14_555_362,
      'eb71f5344cb3ab3c91ebd392390388d829c82fe2629a421871cc7247534aad7d',
    ),
    'win32-x64': released(
      'x86_64-pc-windows-msvc.zip',
      18_325_094,
      '7017954a289487bf62a7d72a95f122ad70278a24bbbb8914b30492bb73ab7138',
    ),
    'win32-arm64': released(
      'aarch64-pc-windows-msvc.zip',
      16_423_287,
      '2ef63798abd7aa687d9db8a049c98f586855e393780ae67117e26878d2eedbac',
    ),
  },
};

/** Where a person finds Rust's own tools, which rust-analyzer reads a project with: they are installed for the person
    and change the PATH, so Plicea offers no button for them (FR-028). */
export const RUST_FROM = 'https://rustup.rs';
