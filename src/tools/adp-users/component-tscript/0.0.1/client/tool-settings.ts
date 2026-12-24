/* The settings of the TypeScript component, in its settings panel (Settings > Tools, under its row). */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';

export const settings: readonly ToolSetting[] = [
  {
    key: 'check',
    label: 'Check types',
    about:
      'Whether the TypeScript compiler checks the components of the project whenever a file of them changes. What it finds is in the Problems.',
    kind: 'toggle',
    fallback: true,
  },
];
