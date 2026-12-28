/* What an agent reads to write the code of a tool: the guide, and Plicea's own sources as this Plicea was built of them. */
import type { ToolCall } from '../../../../../../core/platform/service/tool-call';
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import type { Asked, FoundIcons, KnownTool, Said } from '../../format/work';
import { ask, knownTools } from './code';

/* a call the worker answers in words */
const said = <A>(
  title: string,
  description: string,
  parameters: AgentParameters,
  examples: ReadonlyArray<Readonly<Record<string, unknown>>>,
  asked: (args: A) => Asked,
): ToolCall<A, Said> => ({
  title,
  arguments: parameters,
  looked: true,
  run: (args, host) => ask<Said>(host, asked(args)),
  agent: { description, meta: { title, effect: { does: 'reads' }, examples }, said: answer => answer.said },
});

export const guide = said<{ topic?: string }>(
  'Read the guide to writing a tool',
  'The guide to writing a tool of Plicea: how a tool is made up, each of its files with an example, and how it calls other tools, libraries and the core. Without a topic it says what there is; read the parts you need before you write.',
  {
    type: 'object',
    properties: { topic: { type: 'string', description: 'A part of the guide, by words of its heading.' } },
  },
  [{}, { topic: 'agent functions' }],
  ({ topic }) => ({ do: 'guide', ...(topic ? { topic } : {}) }),
);

export const find_api = said<{ words: string; of?: string }>(
  'Find what the code of a tool can call',
  "Finds what Plicea's core, its tools and its libraries offer the code of a tool, by words: functions, components, types, each with its declaration, what it is for, the import line to write and the tool to name among the needs. Use this rather than guess a name.",
  {
    type: 'object',
    properties: {
      words: {
        type: 'string',
        description: 'What you look for, as words or part of a name: toolbox, zoom, readTable.',
      },
      of: { type: 'string', description: 'The id of one tool, to look in that alone.' },
    },
    required: ['words'],
  },
  [{ words: 'zoom canvas' }, { words: 'layout', of: 'library-graph-query' }],
  ({ words, of }) => ({ do: 'find', words, ...(of ? { tool: of } : {}) }),
);

export const read_source = said<{ path: string; from?: number; lines?: number }>(
  "Read a file of Plicea's sources",
  "Reads a file of the sources this Plicea was built of: the core (src/core), every tool (src/tools) and the pages on how tools are made (docs). A tool that does something like yours is the best example. It is Plicea's, not the project's, and is never changed.",
  {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path of the file, as src/tools/adp-users/network-snmp/0.0.1/client/view.ts.',
      },
      from: { type: 'integer', minimum: 1, description: 'The line to begin at; 1 where it is left out.' },
      lines: { type: 'integer', minimum: 1, maximum: 400, description: 'How many lines; 400 where it is left out.' },
    },
    required: ['path'],
  },
  [{ path: 'src/core/client/portal/tool/kit.ts' }],
  ({ path, from, lines }) => ({ do: 'read', path, ...(from ? { from } : {}), ...(lines ? { lines } : {}) }),
);

export const list_sources = said<{ folder?: string }>(
  "List a folder of Plicea's sources",
  "Lists what a folder of Plicea's sources holds.",
  {
    type: 'object',
    properties: { folder: { type: 'string', description: 'The folder, as src/tools; the root where it is left out.' } },
  },
  [{ folder: 'src/tools/libraries' }],
  ({ folder = '' }) => ({ do: 'list', folder }),
);

export const find_icons: ToolCall<{ words?: string }, FoundIcons> = {
  title: 'Find an icon',
  arguments: {
    type: 'object',
    properties: {
      words: {
        type: 'string',
        description: 'What it shows or stands for, as calendar; the first of all icons without.',
      },
    },
  },
  looked: true,
  run: ({ words = '' }, host) => ask<FoundIcons>(host, { do: 'icons', words }),
  agent: {
    description:
      'Finds the icons Plicea has, for the icon of the tool and for those its page draws with ico(name). A name that is not among them shows as a plain file.',
    meta: { title: 'Find an icon', effect: { does: 'reads' }, examples: [{ words: 'calendar' }] },
    said: ({ icons, more }) =>
      icons.length
        ? `${icons.map(one => `- ${one.name}: ${one.label}`).join('\n')}${more ? `\nand ${more} more.` : ''}`
        : 'No icon has those words. Try another word for what it shows.',
  },
};

export const list_tools: ToolCall<{ words?: string }, readonly KnownTool[]> = {
  title: 'List the tools Plicea comes with',
  arguments: {
    type: 'object',
    properties: {
      words: { type: 'string', description: 'Words of the id or of what it is for; every tool where it is left out.' },
    },
  },
  looked: true,
  run: async ({ words = '' }, host) => {
    const asked = words.toLowerCase().split(/\s+/).filter(Boolean);
    return (await knownTools(host)).filter(one =>
      asked.every(word => `${one.tool} ${one.about}`.toLowerCase().includes(word)),
    );
  },
  agent: {
    description:
      'Lists the tools and libraries Plicea comes with: the id to name among the needs or to copy, the version, what it is for, and the public files it offers other tools.',
    meta: { title: 'List the tools Plicea comes with', effect: { does: 'reads' }, examples: [{ words: 'library' }] },
    said: tools =>
      tools.length
        ? tools
            .map(
              one =>
                `- ${one.tool} ${one.version}: ${one.about}${one.faces.length ? ` Offers ${one.faces.map(face => `${one.folder}/${face}`).join(', ')}.` : ''}`,
            )
            .join('\n')
        : 'No tool has those words.',
  },
};
