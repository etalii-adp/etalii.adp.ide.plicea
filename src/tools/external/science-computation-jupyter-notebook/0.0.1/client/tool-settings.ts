/* The settings of the Jupyter Notebook Editor, in its settings panel (Settings > Tools, under its row), each kept at the
   level that is chosen there, the most specific one that sets it holding (etalii.adp spec 123):
   - whether the cells may change the files of the notebook's folder (FR-044): what a run changed in a file it was
     handed is written back after the run, as one step of Undo, only while this is on; it is off until a person turns
     it on. */
import type { ToolHost, ToolSetting } from '../../../../../core/client/common/tool/kit';
import { kind } from '../tool';

export const WRITE_FILES = 'writeFiles';

export const settings: readonly ToolSetting[] = [
  {
    key: WRITE_FILES,
    label: 'Let cells write files',
    about:
      'Cells read the files of the notebook’s folder. With this on, what a run changed in one of them is written back to the project after the run, as one step of Undo; with it off, what the cells write stays in the page.',
    kind: 'toggle',
    fallback: false,
  },
];

/** Whether the cells may change the files of the notebook's folder. */
export const writesFiles = (host: ToolHost): boolean => host.settings.setting(kind.name, WRITE_FILES) === true;
