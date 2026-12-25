/* The settings of the CSS language, in its settings panel (Settings > Tools, under its row): whether CSS files get
   its help at all. Its language service is part of Plicea, so there is no program to name. */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';

export const settings: readonly ToolSetting[] = [
  {
    key: 'on',
    label: 'Check CSS files',
    about:
      'Whether a CSS file is checked as you type, with what is wrong underlined and listed in Problems, and its properties and values offered and described. Switched off, it is not.',
    kind: 'toggle',
    fallback: true,
  },
];
