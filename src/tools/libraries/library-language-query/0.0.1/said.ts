/* How a query language is said to the IDE's part for languages (ide-language): its language service is the worker of its
   own tool, asked with the text of a file, the schema nearest to it and the dialect a person chose. */
import type { LanguageOffer, LanguagePosition, LanguageSaid } from '../../../ide/ide-language/0.0.1/public';
import type { QueryAsked } from './asked';
import { schemaNear } from './schema';

/** A query language, as its tool says it. */
export interface QueryLanguage {
  /** the folder of its tool, whose worker answers */
  readonly tool: string;
  /** what a person reads, and who the Problems say found a finding */
  readonly name: string;
  /** what the protocol calls the language */
  readonly id: string;
  /** the endings of the files it serves (ToolNamed.serves) */
  readonly endings: readonly string[];
  /** what it answers of a place, beside what is wrong in a file */
  readonly offers: readonly LanguageOffer[];
  /** the names a file that describes the data has, where the language reads one */
  readonly schemas?: readonly string[];
  /** the setting that says which dialect a file is in, where the language has dialects */
  readonly dialect?: string;
}

/* Where a name is asked about with the cursor right behind it, its last letter is the place: some language services see
   only what follows the cursor. */
function onName({ line, character }: LanguagePosition, text: string): LanguagePosition {
  const written = text.split('\n')[line] ?? '';
  const behind =
    /[\p{L}\p{N}_]$/u.test(written.slice(0, character)) && !/^[\p{L}\p{N}_]/u.test(written.slice(character));
  return behind ? { line, character: character - 1 } : { line, character };
}

/** The language a query tool says, for the calls ide-language makes for every language. */
export function queryLanguage(of: QueryLanguage): LanguageSaid {
  return {
    name: of.name,
    endings: of.endings,
    id: () => of.id,
    builtIn: {
      tool: of.tool,
      offers: of.offers,
      asked: async (what, file, position, host, more): Promise<QueryAsked | undefined> => {
        if (what !== 'check' && (!position || !of.offers.includes(what))) {
          return undefined;
        }
        const schema = of.schemas ? await schemaNear(file.address, of.schemas, host) : undefined;
        const dialect = of.dialect ? await host.setting(of.dialect) : undefined;
        return {
          do: what,
          uri: file.uri,
          text: file.text,
          ...(position ? { position: what === 'describe' ? onName(position, file.text) : position } : {}),
          ...(more ? { more } : {}),
          ...(schema === undefined ? {} : { schema }),
          ...(typeof dialect === 'string' ? { dialect } : {}),
        };
      },
    },
  };
}
