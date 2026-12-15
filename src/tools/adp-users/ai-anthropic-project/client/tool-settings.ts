/* The settings of the Claude Project Viewer, in its settings panel (Settings > Tools, under its row): the API key it
   reads a project's threads from Anthropic with. A key is a secret: the program keeps it for the person or for the
   host instance, never in a project, a workspace or a browser, and the page learns only whether one is set. */
import type { ToolHost, ToolSetting } from '../../../../core/client/common/tool/kit';
import { kind } from '../tool';

export const API_KEY = 'apiKey';

export const settings: readonly ToolSetting[] = [
  {
    key: API_KEY,
    label: 'API key',
    about:
      'The key the viewer reads a Claude project’s threads and conversations from Anthropic with. It is kept by the Plicea program, for you or for the host instance, and never in a project, a workspace or this browser.',
    kind: 'secret',
    fallback: '',
  },
];

/** Whether an API key is set for the viewer, at any level that may keep one. */
export const keySet = (host: ToolHost): boolean => host.settings.setting(kind.name, API_KEY) === true;
