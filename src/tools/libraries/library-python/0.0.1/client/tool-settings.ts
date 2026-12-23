/* The settings of Python, in the settings panel of the Python library (Settings > Tools, Python), which every Python tool
   runs with (../settings.ts). */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';
import { variableRefused } from '../../../../../core/platform/programs';
import { SETTING } from '../settings';

export const settings: readonly ToolSetting[] = [
  {
    key: SETTING.program,
    label: 'Python program',
    about:
      'The Python the virtual environments of the projects are made with, by its whole path or that of the folder it is in, as ~/.pyenv/versions/3.13.1/bin. Left empty, Python is looked for on the PATH. Only you or the host instance set it, never a project or a workspace.',
    kind: 'text',
    own: true,
    found: true,
    placeholder: 'Python on the PATH',
    fallback: '',
  },
  {
    key: SETTING.environment,
    label: 'Projects run in',
    about:
      'A virtual environment is the folder .venv beside the pyproject.toml of a project or of its workspace, made the first time it is needed. The Python program itself is used as it is, with what is installed in it.',
    kind: 'choice',
    options: [
      ['project', 'their virtual environment'],
      ['program', 'the Python program itself'],
    ],
    fallback: 'project',
  },
  {
    key: SETTING.installer,
    label: 'Installs with',
    about:
      'What installs a project and what it depends on into its virtual environment. uv is fast and keeps a uv.lock, so that everyone gets the same versions; pip comes with Python.',
    kind: 'choice',
    options: [
      ['found', 'uv where it is there, else pip'],
      ['uv', 'uv'],
      ['pip', 'pip'],
    ],
    fallback: 'found',
  },
  {
    key: SETTING.variables,
    label: 'Environment variables',
    about:
      'Added to the environment of every install, run of tests and program of the Python tools, as PYTHONPATH or UV_INDEX_URL. Only you or the host instance set them, never a project or a workspace. They are kept as plain text, so they are no place for a password or a token.',
    kind: 'entries',
    own: true,
    columns: [
      { key: 'name', label: 'Name', kind: 'text', placeholder: 'NAME', refused: variableRefused },
      { key: 'value', label: 'Value', kind: 'text', placeholder: 'value' },
    ],
    fallback: '',
  },
];
