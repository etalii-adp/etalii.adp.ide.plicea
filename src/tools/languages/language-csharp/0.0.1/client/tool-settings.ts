/* The settings of the C# language, in its settings panel (Settings > Tools, under its row): the program of its
   language service, which only a person or the host instance names (toolOwn), so that a project's files never say what
   runs on the computer that opens it; whether C# files are checked at all; and how long the language service is
   kept when no such file is shown. */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';
import { SETTING } from '../installable';

export const settings: readonly ToolSetting[] = [
  {
    key: SETTING.program,
    label: 'Roslyn language server program',
    about:
      'The roslyn-language-server program that checks C# files, by its whole path or that of the folder it is in. Left empty, it is looked for on the PATH. Where it is not on this computer, Plicea offers to download and install it here, for Plicea alone. Only you or the host instance set it, never a project or a workspace.',
    kind: 'text',
    own: true,
    found: true,
    placeholder: 'roslyn-language-server on the PATH',
    fallback: '',
  },
  {
    key: SETTING.dotnet,
    label: '.NET runtime',
    about:
      'The dotnet program of the .NET 10 runtime the Roslyn language server runs on, by its whole path or that of the folder it is in. Left empty, dotnet is looked for on the PATH. Where it is not on this computer, Plicea offers to download and install it here, for Plicea alone. Loading a project also needs the .NET SDK, which you install yourself. Only you or the host instance set it, never a project or a workspace.',
    kind: 'text',
    own: true,
    found: true,
    placeholder: 'dotnet on the PATH',
    fallback: '',
  },
  {
    key: SETTING.on,
    label: 'Check C# files',
    about:
      'Whether C# files are checked as you type, with what is wrong underlined and listed in Problems. Switched off, the language service is not started.',
    kind: 'toggle',
    fallback: true,
  },
  {
    key: SETTING.idle,
    label: 'Minutes kept when unused',
    about:
      'How many minutes the language service is kept running after the last of its files was closed, before it is stopped to give its memory back. It starts again when one is opened.',
    kind: 'text',
    placeholder: '10',
    fallback: '',
  },
];
