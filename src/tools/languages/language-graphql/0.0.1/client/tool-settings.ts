/* The settings of the GraphQL language, in its settings panel (Settings > Tools, under its row): whether GraphQL files get
   its help at all. Its language service is part of Plicea, so there is no program to name. */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';

export const settings: readonly ToolSetting[] = [
  {
    key: 'on',
    label: 'Help with GraphQL files',
    about:
      'Whether a GraphQL file that is open as text is checked as you type, with what is wrong underlined and listed in Problems, and what a place may hold offered. Switched off, it is not.',
    kind: 'toggle',
    fallback: true,
  },
];
