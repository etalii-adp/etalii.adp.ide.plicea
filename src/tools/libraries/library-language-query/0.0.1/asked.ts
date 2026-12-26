/* What the worker of a query language is asked: plain data, copied from the service's thread to the worker's. The
   positions and what is answered are those of the Language Server Protocol, lines and characters from 0, so that the
   IDE's part for languages reads them as it reads any language service's. */
import type { LanguageOffer, LanguagePosition } from '../../../ide/ide-language/0.0.1/public';

export type QueryPosition = LanguagePosition;
/** What is wrong in a text, or what is asked of a place in it. */
export type QueryDoes = 'check' | LanguageOffer;

export interface QueryAsked {
  readonly do: QueryDoes;
  /** what the protocol calls the file */
  readonly uri: string;
  readonly text: string;
  /** the place asked about; none for a check */
  readonly position?: QueryPosition;
  /** what the protocol's request says beside the file and the place, as the new name of a rename */
  readonly more?: Readonly<Record<string, unknown>>;
  /** the text of the file that describes the data, where one is near the query */
  readonly schema?: string;
  /** the dialect a person chose in the settings of the language, where it has any */
  readonly dialect?: string;
}
