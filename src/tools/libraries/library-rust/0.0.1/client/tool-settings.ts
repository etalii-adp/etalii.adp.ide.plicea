/* The settings of Rust, in the settings panel of the Rust library (Settings > Tools, Rust), which every Rust tool runs with
   (../settings.ts). */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';
import { variableRefused } from '../../../../../core/platform/programs';
import { PROFILES, SETTING } from '../settings';

export const settings: readonly ToolSetting[] = [
  {
    key: SETTING.program,
    label: 'cargo program',
    about:
      'The cargo the Rust tools build, test and run with, by its whole path or that of the folder it is in, as ~/.cargo/bin. Left empty, cargo is looked for on the PATH. Only you or the host instance set it, never a project or a workspace.',
    kind: 'text',
    own: true,
    found: true,
    placeholder: 'cargo on the PATH',
    fallback: '',
  },
  {
    key: SETTING.toolchain,
    label: 'Toolchain',
    about:
      'The toolchain of rustup that is used, by its name, as stable, nightly or 1.92.0. It goes before the rust-toolchain.toml of a project. Left empty, that file or the default of rustup says it. It does nothing for a cargo that rustup did not install.',
    kind: 'text',
    placeholder: 'What the project or rustup says',
    fallback: '',
  },
  {
    key: SETTING.profile,
    label: 'Default profile',
    about:
      'What a workspace or a crate is built, tested and run in until another profile is chosen in its designer: debug builds fast, release runs fast.',
    kind: 'choice',
    options: PROFILES.map(one => [one, one] as const),
    fallback: 'debug',
  },
  {
    key: SETTING.variables,
    label: 'Environment variables',
    about:
      'Added to the environment of every build, test and run of the Rust tools, as RUSTFLAGS or RUST_LOG. Only you or the host instance set them, never a project or a workspace. They are kept as plain text, so they are no place for a password or a token.',
    kind: 'entries',
    own: true,
    columns: [
      { key: 'name', label: 'Name', kind: 'text', placeholder: 'NAME', refused: variableRefused },
      { key: 'value', label: 'Value', kind: 'text', placeholder: 'value' },
    ],
    fallback: '',
  },
];
