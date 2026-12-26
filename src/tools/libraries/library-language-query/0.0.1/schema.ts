/* Which file of a project describes the data a query is about: the one with a name the language keeps for it
   (`schema.sql`, `schema.graphql`) in the folder of the query, or else in the nearest folder above it. The nearest wins,
   so that one schema at the top serves every query under it and a folder with data of its own can still say so. */
import type { LanguageAsking } from '../../../ide/ide-language/0.0.1/public';

/** What of the host of a call this reads: the names a folder holds and the text of a file. */
export type SchemaHost = Pick<LanguageAsking, 'text' | 'names'>;

/* a schema larger than this is not read at every pause in typing */
const MOST_SCHEMA = 1_000_000;

const folderOf = (address: string): string => address.slice(0, Math.max(address.lastIndexOf('/'), 0));

/** The text of the schema nearest to a file, by the names a schema may have, the first of them that is there; undefined
    where there is none, and for a file that is itself the schema. */
export async function schemaNear(
  address: string,
  named: readonly string[],
  host: SchemaHost,
): Promise<string | undefined> {
  const { names, text } = host;
  if (!names || !text) {
    return undefined;
  }
  for (let folder = folderOf(address); ; folder = folderOf(folder)) {
    const there = new Set(await names(folder).catch((): readonly string[] => []));
    const found = named.find(name => there.has(name));
    if (found) {
      const at = folder ? `${folder}/${found}` : found;
      const read = at === address ? undefined : await text(at);
      return read !== undefined && read.length <= MOST_SCHEMA ? read : undefined;
    }
    if (!folder) {
      return undefined;
    }
  }
}
