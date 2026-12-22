/* The settings of .NET, in the settings panel of the .NET library (Settings > Tools, .NET), which every .NET tool runs
   with (../settings.ts). */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';
import { variableRefused } from '../../../../../core/platform/programs';
import { SETTING } from '../settings';
import { DEFAULT_BUILD_TYPES } from '../slnx';

export const settings: readonly ToolSetting[] = [
  {
    key: SETTING.program,
    label: 'dotnet program',
    about:
      'The dotnet program the .NET tools build, test and run with, by its whole path or that of the folder it is in, as C:\\Program Files\\dotnet or ~/.dotnet. Left empty, dotnet is looked for on the PATH. Which SDK it uses is the project’s to say, in its global.json. Only you or the host instance set it, never a project or a workspace.',
    kind: 'text',
    own: true,
    found: true,
    placeholder: 'dotnet on the PATH',
    fallback: '',
  },
  {
    key: SETTING.configuration,
    label: 'Default build type',
    about:
      'What a solution or a project is built, tested and run in until another build type is chosen in its designer. Debugging always builds in Debug.',
    kind: 'choice',
    options: DEFAULT_BUILD_TYPES.map(one => [one, one] as const),
    fallback: 'Debug',
  },
  {
    key: SETTING.variables,
    label: 'Environment variables',
    about:
      'Added to the environment of every build, test, run and debugging of the .NET tools, as DOTNET_CLI_TELEMETRY_OPTOUT or ASPNETCORE_ENVIRONMENT. Only you or the host instance set them, never a project or a workspace. They are kept as plain text, so they are no place for a password or a token.',
    kind: 'entries',
    own: true,
    columns: [
      { key: 'name', label: 'Name', kind: 'text', placeholder: 'NAME', refused: variableRefused },
      { key: 'value', label: 'Value', kind: 'text', placeholder: 'value' },
    ],
    fallback: '',
  },
];
