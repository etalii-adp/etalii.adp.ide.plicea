/* The settings of OSM Overpass, in its settings panel (Settings > Tools, under its row):
   - the Overpass endpoints, in the order they are tried, each with the parameters added to its address and a token sent
     as a bearer token; only a person or the host instance lists them (toolOwn), never a project or a workspace, as an
     address the agent's queries go to is never taken from a project's files. Each token is a secret, kept by the
     program for the person or the host instance: the page learns only whether one is set;
   - the User-Agent the endpoints are asked with, which the Overpass instances ask every program to set. */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';
import { addressRefused, DEFAULT_ENDPOINTS_TEXT, DEFAULT_USER_AGENT, SETTING, TOKEN } from '../endpoints';

export const settings: readonly ToolSetting[] = [
  {
    key: SETTING.endpoints,
    label: 'Overpass endpoints',
    about:
      'The Overpass API endpoints the agent’s queries go to, tried from the top: where one cannot be reached, is busy or runs out of time, the next is asked, and the agent is told of an error only where none answers. Each is an https address, as https://overpass-api.de/api/interpreter, with parameters added to it (name=value, joined by &) and a token sent as a bearer token, where it needs them. Only you or the host instance list them, never a project or a workspace.',
    kind: 'entries',
    own: true,
    columns: [
      { key: 'url', label: 'Address', kind: 'text', placeholder: 'https://…/api/interpreter', refused: addressRefused },
      { key: 'parameters', label: 'Parameters', kind: 'text', placeholder: 'name=value&…' },
      { key: TOKEN, label: 'Token', kind: 'secret' },
    ],
    fallback: DEFAULT_ENDPOINTS_TEXT,
  },
  {
    key: SETTING.userAgent,
    label: 'User-Agent',
    about:
      'What the endpoints are told the program asking them is called. The Overpass instances ask every program to say who it is; one that runs many queries should name a way to reach its operator.',
    kind: 'text',
    placeholder: DEFAULT_USER_AGENT,
    fallback: '',
  },
];
