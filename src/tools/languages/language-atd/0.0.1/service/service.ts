/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by
   tools.mjs. The ADP tool language: the calls are those ide-language makes for every language, and its language
   service is this tool's worker, which runs the WebAssembly build of the language service of etalii.adp spec 035. A
   description may be split over the files of its folder and import others there, so each ask hands the worker the
   descriptions and traces beside the file as they are on disk. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import {
  languageCalls,
  languageDisposed,
  type LanguageAsking,
  type LanguageSaid,
} from '../../../../ide/ide-language/0.0.1/public';
import { isDescription, MOST_BESIDE, MOST_BESIDE_TEXT, nameIn, namedIn, readWith, type AtdAsked } from '../asked';
import { named } from '../tool';
import { drop } from '../../../../../core/platform/drop';
import { present } from '../../../../../core/platform/present';

const OWN = 'language-atd';
/* what the protocol calls each thing the editor asks of a place */
const ASKED = {
  describe: 'hover',
  complete: 'completion',
  definition: 'definition',
  uses: 'references',
  rename: 'rename',
} as const;

/* The files beside a description that the language service may read, by their names, with their texts as they are on
   disk: the other descriptions of its folder, of which it may be a part or which it imports, and what they and it
   name there, as a grammar, with their traces. */
async function besideOf(
  file: { address: string; text: string },
  host: LanguageAsking,
): Promise<Record<string, string>> {
  const { names, text } = host;
  const { address } = file;
  const folder = address.includes('/') ? address.slice(0, address.lastIndexOf('/')) : '';
  const own = nameIn(address);
  const all = ((await names?.(folder)) ?? []).filter(name => name !== own);
  const beside: Record<string, string> = {};
  let size = 0;
  const read = async (among: readonly string[]): Promise<void> => {
    for (const name of among) {
      if (Object.keys(beside).length >= MOST_BESIDE) {
        return;
      }
      const one = await text?.(folder ? `${folder}/${name}` : name);
      if (one !== undefined && size + one.length <= MOST_BESIDE_TEXT) {
        beside[name] = one;
        size += one.length;
      }
    }
  };
  /* every description of the folder is read, and those the file is read with are handed over */
  await read(all.filter(isDescription));
  const kept = new Set(readWith(file.text, beside));
  for (const name of Object.keys(beside)) {
    if (!kept.has(name)) {
      size -= present(beside[name], 'beside[name]').length;
      drop(beside, name);
    }
  }
  await read(namedIn([file.text, ...Object.values(beside)], [own, ...kept], all));
  return beside;
}

export const said: LanguageSaid = {
  name: named.label,
  endings: named.serves,
  id: () => 'atd',
  builtIn: {
    tool: OWN,
    offers: ['describe', 'complete', 'definition', 'uses', 'rename'],
    asked: async (what, file, position, host, more): Promise<AtdAsked | undefined> => {
      if (what === 'fix' || (what !== 'check' && !position)) {
        return undefined;
      }
      return {
        do: what === 'check' ? 'check' : ASKED[what],
        uri: file.uri,
        text: file.text,
        ...(position ? { position } : {}),
        ...(more ? { more } : {}),
        beside: await besideOf(file, host),
      };
    },
  },
};

export const tool = {
  calls: languageCalls(said),
  dispose: () => {
    languageDisposed(said);
  },
} satisfies ToolService;
