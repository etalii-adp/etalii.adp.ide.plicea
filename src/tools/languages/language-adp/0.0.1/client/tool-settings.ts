/* The settings of the ADP settings language, in its settings panel (Settings > Tools, under its row): whether .adp
   files are checked at all. Its language service is part of Plicea, so there is no program to name. */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';

export const settings: readonly ToolSetting[] = [
  {
    key: 'on',
    label: 'Check .adp files',
    about:
      'Whether an .adp file that is open as text is checked as you type against the settings its kind keeps, with what is wrong underlined and listed in Problems. Switched off, it is not.',
    kind: 'toggle',
    fallback: true,
  },
];
