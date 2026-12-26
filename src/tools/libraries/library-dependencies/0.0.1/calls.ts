/* The calls of the service of a tool that shows how a program is composed: reading the source, for its page, and what
   the agent may ask of it. The tool of a language brings the reader (read), which runs on the computer the program is
   on. */
import type { ToolCall, ToolCalls } from '../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../core/platform/service/tool-service';
import type { Analysis } from './analysis';
import { analysisOf } from './kept';
import type { DependenciesLanguage } from './language';
import { analysisSaid } from './said';

/** Reads the source an item is, and answers it as JSON of an Analysis. */
export type SourceReader = (
  host: ToolServiceHost,
  where: { readonly root: string; readonly file: string },
) => Promise<unknown>;

interface Asked {
  readonly choices?: ReadonlyArray<{ readonly switch: string; readonly value: string }>;
  readonly about?: string;
}

/** The calls of the tool of a language, with the reader it brings. */
export function dependenciesCalls(language: DependenciesLanguage, read: SourceReader): ToolCalls {
  const analysed = async (host: ToolServiceHost): Promise<Analysis> => {
    const { offered, where } = host;
    if (!where || !offered.processes) {
      throw new Error(`Reading ${language.name} needs ${language.needs}, which the online version of Plicea has not`);
    }
    return analysisOf(await read(host, where));
  };
  const analyse: ToolCall<Record<string, never>, Analysis> = {
    title: `Read how the ${language.name} program is composed`,
    arguments: { type: 'object', properties: {} },
    run: (_, host) => analysed(host),
  };
  const composition: ToolCall<Asked, { analysis: Analysis } & Asked> = {
    title: `Say how the ${language.name} program is composed`,
    arguments: {
      type: 'object',
      properties: {
        choices: {
          type: 'array',
          maxItems: 20,
          description:
            'The values of the switches of the program to look at; every value of a switch that is left out.',
          items: {
            type: 'object',
            properties: {
              switch: { type: 'string', description: 'The name of the switch, as an answer without choices lists it.' },
              value: { type: 'string', description: 'One of its values.' },
            },
            required: ['switch', 'value'],
          },
        },
        about: { type: 'string', description: 'Only what has this in its name, or in that of what it answers for.' },
      },
    },
    run: async (args, host) => ({ analysis: await analysed(host), ...args }),
    agent: {
      description: `Reads how a ${language.name} program is put together with dependency injection, as its source is now: which ${language.type.many.toLowerCase()} answer for which ${language.service.many.toLowerCase()}, what each takes and how long it lives, the switches the program chooses with, what is never used together, and what goes wrong, as something nothing is registered for.`,
      meta: { title: `Read the ${language.name} dependencies`, effect: { does: 'reads' } },
      said: ({ analysis, choices, about }) => analysisSaid(analysis, language, choices, about),
    },
  };
  return { analyse, composition };
}
