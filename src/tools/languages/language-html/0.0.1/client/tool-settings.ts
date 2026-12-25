/* The settings of the HTML language, in its settings panel (Settings > Tools, under its row): whether HTML files get
   its help at all. Its language service is part of Plicea, so there is no program to name. */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';

export const settings: readonly ToolSetting[] = [
  {
    key: 'on',
    label: 'Help with HTML files',
    about:
      'Whether an HTML file that is open as text gets the elements and attributes of HTML offered and described as you type, and tags that do not match underlined and listed in Problems. Switched off, it does not.',
    kind: 'toggle',
    fallback: true,
  },
];
