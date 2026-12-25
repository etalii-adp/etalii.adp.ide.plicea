/* The settings of the ADP languages, in their settings panel (Settings > Tools, under the tool's row): whether the
   specifications and definitions of ADP tools are checked at all. The language service is part of Plicea, so there is
   no program to name. */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';

export const settings: readonly ToolSetting[] = [
  {
    key: 'on',
    label: 'Check ADP specifications and definitions',
    about:
      'Whether a .dis, .did, .des, .ded or .fbl file is checked as you type, with what is wrong underlined and listed in Problems. Switched off, it is not.',
    kind: 'toggle',
    fallback: true,
  },
];
