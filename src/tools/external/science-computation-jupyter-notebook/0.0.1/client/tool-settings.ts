/* The settings of the Jupyter Notebook Editor, in its settings panel (Settings > Tools, under its row), each kept at the
   level that is chosen there, the most specific one that sets it holding (etalii.adp spec 123):
   - whether the cells may change the files of the notebook's folder (FR-044): what a run changed in a file it was
     handed is written back after the run, as one step of Undo, only while this is on; it is off until a person turns
     it on.
   - the Jupyter server a notebook can run with by its address, and its token (FR-047): the person's own, kept by the
     program for them and never in a project; the token is a secret no page reads back.
   - whether the agent may run cells (FR-058): off until a person turns it on. */
import type { ToolHost, ToolSetting } from '../../../../../core/client/portal/tool/kit';
import { kind } from '../tool';

export const WRITE_FILES = 'writeFiles';
export const AGENT_RUNS = 'agentRuns';

export const settings: readonly ToolSetting[] = [
  {
    key: WRITE_FILES,
    label: 'Let cells write files',
    about:
      'Cells read the files of the notebook’s folder. With this on, what a run changed in one of them is written back to the project after the run, as one step of Undo; with it off, what the cells write stays in the page.',
    kind: 'toggle',
    fallback: false,
  },
  {
    key: 'serverAddress',
    label: 'Jupyter server address',
    about:
      'A Jupyter server notebooks can run with, as https://jupyter.example.org or http://127.0.0.1:8888. It has to let Plicea in: its setting ServerApp.allow_origin names where Plicea runs.',
    kind: 'text',
    own: true,
    placeholder: 'https://jupyter.example.org',
    fallback: '',
  },
  {
    key: 'serverToken',
    label: 'Jupyter server token',
    about: 'The token of that Jupyter server, kept by Plicea for you alone and never shown again.',
    kind: 'secret',
    fallback: '',
  },
  {
    key: AGENT_RUNS,
    label: 'Let the agent run cells',
    about:
      'With this on, the agent may run a notebook’s code cells with a Jupyter kernel, as you would; with it off, running is yours to do.',
    kind: 'toggle',
    fallback: false,
  },
];

/** Whether the cells may change the files of the notebook's folder. */
export const writesFiles = (host: ToolHost): boolean => host.settings.setting(kind.name, WRITE_FILES) === true;
