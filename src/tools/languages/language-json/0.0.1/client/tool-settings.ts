/* The settings of the JSON language, in its settings panel (Settings > Tools, under its row): whether JSON files are
   checked at all, and whether a schema a file names at an address of the internet is fetched, which only a person or
   the host instance says (toolOwn), so that a project's files never make the computer that opens it ask an address.
   Its language service is part of Plicea, so there is no program to name. */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';

export const settings: readonly ToolSetting[] = [
  {
    key: 'on',
    label: 'Check JSON files',
    about:
      'Whether a JSON file is checked as you type, with what is wrong underlined and listed in Problems. Switched off, it is not.',
    kind: 'toggle',
    fallback: true,
  },
  {
    key: 'fetchSchemas',
    label: 'Fetch schemas from the internet',
    about:
      'Whether a schema that a file names at an https address is fetched from there, on your own computer, to check the file against it. Switched off, such a file is checked for its form only; a schema in the project or one that comes with Plicea is always used. Only you or the host instance set it, never a project or a workspace.',
    kind: 'toggle',
    own: true,
    fallback: false,
  },
];
