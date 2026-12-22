/* The settings of Node.js, in the settings panel of the Node.js library (Settings > Tools, Node.js), which every Node.js tool
   runs with (../settings.ts). */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';
import { variableRefused } from '../../../../../core/platform/programs';
import { MANAGERS, SETTING } from '../settings';

export const settings: readonly ToolSetting[] = [
  {
    key: SETTING.program,
    label: 'node program',
    about:
      'The Node.js the Node.js tools install, build, test and run with, by its whole path or that of the folder it is in, as C:\\Program Files\\nodejs or ~/.nvm/versions/node/v24.0.0/bin. What a script starts finds the same one. Left empty, node is looked for on the PATH. TypeScript needs no setting: a project is built with the compiler it depends on itself. Only you or the host instance set it, never a project or a workspace.',
    kind: 'text',
    own: true,
    found: true,
    placeholder: 'node on the PATH',
    fallback: '',
  },
  {
    key: SETTING.manager,
    label: 'Package manager',
    about:
      'What installs the dependencies. What the project uses is the one its package.json names (packageManager) or whose lock file it has, and npm where it says neither.',
    kind: 'choice',
    options: [['', 'What the project uses'], ...MANAGERS.map(one => [one, one] as const)],
    fallback: '',
  },
  {
    key: SETTING.variables,
    label: 'Environment variables',
    about:
      'Added to the environment of every install, build, test, run and debugging of the Node.js tools, as NODE_ENV or NODE_OPTIONS. Only you or the host instance set them, never a project or a workspace. They are kept as plain text, so they are no place for a password or a token.',
    kind: 'entries',
    own: true,
    columns: [
      { key: 'name', label: 'Name', kind: 'text', placeholder: 'NAME', refused: variableRefused },
      { key: 'value', label: 'Value', kind: 'text', placeholder: 'value' },
    ],
    fallback: '',
  },
];
