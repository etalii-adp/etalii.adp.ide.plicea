/* The settings of the Claude Project Viewer, in its settings panel (Settings > Tools, under its row), as data-model.md
   of etalii.adp spec 119 says them: the source its projects and threads are read from (FR-010), what that source needs
   (FR-010a to FR-010c), and the claude.ai sign-in token the plan usage is read with (FR-030). A key is a secret: the
   program keeps it for the person or for the host instance, never in a project, a workspace or a browser, and the
   page learns only whether one is set. What names something on the person's own computer, and the source itself, only
   the person or the host instance sets. */
import type { ToolHost, ToolSetting } from '../../../../../core/client/common/tool/kit';
import { SETTING } from '../format/settings';
import { kind } from '../tool';

const LOCAL = { key: SETTING.source, is: ['local'] } as const;
const COMPLIANCE = { key: SETTING.source, is: ['compliance'] } as const;
const MANAGED = { key: SETTING.source, is: ['managed'] } as const;

export const settings: readonly ToolSetting[] = [
  {
    key: SETTING.source,
    label: 'Source',
    about:
      'Where the viewer reads Claude projects and their threads from. Local Claude Code projects are read only by the Plicea program on your own computer; a host instance reads the Claude Compliance API instead.',
    kind: 'choice',
    own: true,
    options: [
      ['local', 'Local Claude Code projects'],
      ['compliance', 'Claude Compliance API'],
      ['managed', 'Managed Agents sessions'],
    ],
    fallback: 'local',
  },
  {
    key: SETTING.claudeFolder,
    label: 'Claude Code folder',
    about: 'The folder Claude Code keeps its sessions in. Left empty, it is the .claude folder in your home folder.',
    kind: 'text',
    own: true,
    shownWhen: LOCAL,
    placeholder: '~/.claude',
    fallback: '',
  },
  {
    key: SETTING.claudeCommand,
    label: 'Claude Code command',
    about: 'The command a message is sent with, by resuming the session: its name, or the path to the program.',
    kind: 'text',
    own: true,
    shownWhen: LOCAL,
    placeholder: 'claude',
    fallback: '',
  },
  {
    key: SETTING.complianceKey,
    label: 'Compliance access key',
    about:
      'A Compliance API access key, made by the primary owner of a Claude Enterprise organization in claude.ai. It reads the data of every member of the organization, and only reads.',
    kind: 'secret',
    shownWhen: COMPLIANCE,
    fallback: '',
  },
  {
    key: SETTING.organization,
    label: 'Organization',
    about:
      'The id of the organization whose projects are shown, where the key reads more than one. Left empty, all of them.',
    kind: 'text',
    shownWhen: COMPLIANCE,
    fallback: '',
  },
  {
    key: SETTING.checkEvery,
    label: 'Check every',
    about: 'How often the Compliance API is read again while a viewer shows a project. It tells no changes by itself.',
    kind: 'choice',
    shownWhen: COMPLIANCE,
    options: [
      ['1', '1 minute'],
      ['2', '2 minutes'],
      ['5', '5 minutes'],
      ['10', '10 minutes'],
    ],
    fallback: '2',
  },
  {
    key: SETTING.apiKey,
    label: 'Claude API key',
    about:
      'The Claude API key Managed Agents sessions are read with, and messages sent into them. It is kept by the Plicea program, for you or for the host instance, and never in a project, a workspace or this browser.',
    kind: 'secret',
    shownWhen: MANAGED,
    fallback: '',
  },
  {
    key: SETTING.showArchived,
    label: 'Show archived',
    about: 'Whether archived agents and sessions are shown too.',
    kind: 'toggle',
    shownWhen: MANAGED,
    fallback: false,
  },
  {
    key: SETTING.usageToken,
    label: 'Usage sign-in token',
    about:
      'A claude.ai sign-in token, as Claude Code keeps one, to show your plan’s usage and limits beside the prompt. It is read from an address Anthropic does not document, which may change without notice.',
    kind: 'secret',
    fallback: '',
  },
];

/** The source the settings choose, as the page reads it. */
export function sourceOf(host: ToolHost): string {
  const said = host.settings.setting(kind.name, SETTING.source);
  return typeof said === 'string' && said ? said : 'local';
}

/** Whether the key the chosen source reads with is set, or no key is needed (local). */
export function keySet(host: ToolHost): boolean {
  const source = sourceOf(host);
  if (source === 'local') {
    return true;
  }
  const key = source === 'compliance' ? SETTING.complianceKey : SETTING.apiKey;
  return host.settings.setting(kind.name, key) === true;
}
