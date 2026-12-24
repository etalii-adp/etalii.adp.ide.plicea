/* What a request was answered, the same for every protocol: how it ended, what came with it, what was received, how long
   it took, and whether it is valid by the checks of the request (rules.ts). */
import type { Rule } from '../document';

/** Something that was sent or received: the text it is, or its bytes in base64. */
export interface Body {
  readonly text?: string;
  readonly base64?: string;
  readonly size: number;
  /** its media type, where one was said */
  readonly type?: string;
}
/** A line of the log of a request: when, in milliseconds since it was sent, and what was sent, received or happened. */
export interface Said {
  readonly at: number;
  readonly way: 'sent' | 'heard' | 'note';
  readonly body: Body;
}
export type Headers = ReadonlyArray<readonly [string, string]>;
/** The steps of a request and how long after its start each was done, in milliseconds. */
export type Times = Readonly<Partial<Record<'lookup' | 'connect' | 'secure' | 'first', number>>> & {
  readonly all: number;
};
/** A cookie an answer sets, with what holds for it, as its path and when it expires. */
export interface CookieSet {
  readonly name: string;
  readonly value: string;
  readonly holds: string;
}

/** What an exchange brought, before it is held to the checks. */
export interface Exchanged {
  /** what it ended with, as 200 or OK; none where nothing answered */
  readonly status?: string;
  /** the words beside the status, as Not Found */
  readonly reason?: string;
  /** whether its protocol calls it a good answer */
  readonly good: boolean;
  /** the address that answered, as it was called */
  readonly address: string;
  readonly headers?: Headers;
  readonly trailers?: Headers;
  readonly cookies?: readonly CookieSet[];
  readonly received: readonly Body[];
  readonly took: Times;
  readonly log: readonly Said[];
  /** whether more came than is kept, or it did not end in time */
  readonly cut?: boolean;
  /** what a person should know of how it was sent, as what a browser leaves out */
  readonly notes?: readonly string[];
}
/** How one check came out. */
export interface Judged {
  readonly rule?: Rule;
  readonly ok: boolean;
  /** the check in words, and what was found instead where it does not hold */
  readonly said: string;
  readonly found?: string;
}
export interface Answer extends Exchanged {
  /** why nothing answered, where nothing did */
  readonly error?: string;
  readonly valid: boolean;
  readonly judged: readonly Judged[];
  /** when it was sent, as an ISO time */
  readonly when: string;
}
/** What the list of requests shows of the last answer of each. */
export interface AnswerBrief {
  readonly request: string;
  readonly valid: boolean;
  readonly status: string;
  readonly wrong: readonly string[];
}
/** A connection that is open to talk over, and what was said over it from some line on. */
export interface Talk {
  readonly open: boolean;
  readonly lines: readonly Said[];
  /** how many lines there are in all */
  readonly count: number;
}

export const headerOf = (headers: Headers | undefined, name: string): string | undefined => {
  const found = (headers ?? []).filter(([one]) => one.toLowerCase() === name.trim().toLowerCase());
  return found.length ? found.map(([, value]) => value).join(', ') : undefined;
};
