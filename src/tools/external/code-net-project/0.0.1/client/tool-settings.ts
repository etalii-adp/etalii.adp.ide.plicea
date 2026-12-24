/* The settings of the .NET Project, in its settings panel (Settings > Tools, under its row): the debugger its programs
   are debugged with. It names a program on the person's own computer, so only the person or the host instance sets it
   (etalii.adp spec 119, FR-010c). */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';

export const settings: readonly ToolSetting[] = [
  {
    key: 'debugger',
    label: 'Debugger',
    about:
      'The netcoredbg program a project is debugged with, by its path or the folder it is in. Left empty, netcoredbg is looked for on the PATH. Where there is none, Download and install gets it for Plicea alone.',
    kind: 'text',
    own: true,
    found: true,
    placeholder: 'netcoredbg',
    fallback: '',
  },
];
