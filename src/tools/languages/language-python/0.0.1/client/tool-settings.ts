/* The settings of the Python language, in its settings panel (Settings > Tools, under its row): the program of its
   language service, which only a person or the host instance names (toolOwn), so that a project's files never say what
   runs on the computer that opens it; whether Python files are checked at all; and how long the language service is
   kept when no Python file is shown. */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';
import { SETTING } from '../installable';

export const settings: readonly ToolSetting[] = [
  {
    key: SETTING.program,
    label: 'ty program',
    about:
      'The ty program that checks Python files, by its whole path or that of the folder it is in. Left empty, ty is looked for on the PATH. Where it is not on this computer, Plicea offers to download and install it here, for Plicea alone. Only you or the host instance set it, never a project or a workspace.',
    kind: 'text',
    own: true,
    found: true,
    placeholder: 'ty on the PATH',
    fallback: '',
  },
  {
    key: SETTING.on,
    label: 'Check Python files',
    about:
      'Whether Python files are checked as you type, with what is wrong underlined and listed in Problems. Switched off, the language service is not started.',
    kind: 'toggle',
    fallback: true,
  },
  {
    key: SETTING.idle,
    label: 'Minutes kept when unused',
    about:
      'How many minutes the language service is kept running after the last Python file was closed, before it is stopped to give its memory back. It starts again when a Python file is opened.',
    kind: 'text',
    placeholder: '10',
    fallback: '',
  },
];
