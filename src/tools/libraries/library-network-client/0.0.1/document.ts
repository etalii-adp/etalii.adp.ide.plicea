/* The document of a network client, the same for every protocol: the requests a person saved, each with what it sends and
   what makes its answer valid, and the variables they share. A request holds, beside its name and its checks, a value
   for each field of its protocol (protocol.ts), of the form the field says. Everything has an id, so that the changes of
   several people are told apart while the document is shared (spec 102). */
export interface NetDocument {
  /** the version of the form, 1 */
  client: number;
  variables?: Variable[];
  requests: NetRequest[];
}
/** A value the requests name as {{name}}. The value of a secret is never in the document: each person sets their own,
    which their Plicea keeps. */
export interface Variable {
  id: string;
  name: string;
  value?: string;
  secret?: boolean;
}
export interface NetRequest {
  id: string;
  name: string;
  /** a few words of what it is for */
  description?: string;
  /** what makes its answer valid; where there is none, what its protocol calls a good answer */
  checks?: Rule[];
  /** the fields of its protocol */
  [field: string]: unknown;
}
/** A name and its value, as a header, a parameter or a cookie is; `off` keeps it without sending it. */
export interface Pair {
  name: string;
  value: string;
  off?: boolean | undefined;
}
/** A message that is sent: the text it is, or the bytes its text says. */
export interface Message {
  value: string;
  as?: MessageForm | undefined;
}
export type MessageForm = 'text' | 'hex' | 'base64';
export const MESSAGE_FORMS: readonly MessageForm[] = ['text', 'hex', 'base64'];

/** What an answer is held to: what of it is looked at (`of`, and `at` where that is one of many, as a header by its
    name or a value of the JSON by its path), and what that is to be. */
export interface Rule {
  id: string;
  of: Measure;
  at?: string | undefined;
  is: Comparison;
  value?: string | undefined;
}
export type Measure = 'status' | 'header' | 'json' | 'text' | 'hex' | 'schema' | 'time' | 'size' | 'count';
export type Comparison =
  'equals' | 'differs' | 'contains' | 'lacks' | 'matches' | 'above' | 'below' | 'exists' | 'missing' | 'fits';

export const emptyDocument = (): NetDocument => ({ client: 1, requests: [] });
/** Whether a value is the document of a network client. */
export const isNetDocument = (value: unknown): value is NetDocument =>
  typeof value === 'object' && value !== null && Array.isArray((value as NetDocument).requests);
