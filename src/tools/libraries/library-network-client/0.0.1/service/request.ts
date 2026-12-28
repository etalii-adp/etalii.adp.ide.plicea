/* What every call of a network client starts from: the document of the item, the request that is named in it, the secrets
   of the person who asks, and the pages that are told. */
import type { AgentParameters } from '../../../../../core/platform/service/agent';
import { namedIn } from '../../../../../core/platform/service/agent-kit';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import type { TextForm } from '../../../../../core/platform/disk';
import { isNetDocument, type NetDocument, type NetRequest } from '../document';
import type { Protocol } from '../format/protocol';
import { nth } from '../../../../../core/platform/present';

/** What is kept of a request is kept by person, item and request. */
export const keyOf = (host: ToolServiceHost, request: string): string => `${host.account}|${host.item}|${request}`;

/** The kept file of the secrets a person set for an item. */
export const secretsFile = (host: ToolServiceHost): string => `${host.item}.json`;
/** The secrets this person set for the item, by the ids of their variables. */
export async function secretsOf(host: ToolServiceHost): Promise<Record<string, string>> {
  try {
    const read: unknown = JSON.parse((await host.kept(secretsFile(host))) ?? '{}');
    return typeof read === 'object' && read !== null ? (read as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** What a call takes. */
export const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});
export const REQUEST = {
  type: 'string',
  minLength: 1,
  maxLength: 200,
  description: 'The request: its id, or its name where no other request has that name.',
} as const;
/** What went wrong, in words. */
export const worded = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Reads the document of the item a call is about. */
export type DocumentOf = (host: ToolServiceHost) => Promise<NetDocument>;
/** How the documents of a protocol are read. */
export const documentsOf =
  (protocol: Protocol, form: TextForm<NetDocument>): DocumentOf =>
  async host => {
    if (!host.document) {
      throw new Error(`The ${protocol.label} has no document here.`);
    }
    const read = form.read(await host.document());
    if (!isNetDocument(read)) {
      throw new Error(`The ${protocol.label} cannot read its document: it has no list of requests.`);
    }
    return read;
  };
/** The request of a document that is named, by its id or its name. */
export const requestIn = (doc: NetDocument, named: string): NetRequest =>
  nth(
    doc.requests,
    namedIn(
      doc.requests,
      named,
      'request',
      one => one.id,
      one => one.name,
    ),
  );
/** The id of the request that is named, where something is kept of it or the document has it; what was named otherwise,
    of which nothing is kept. */
export async function idIn(
  document: DocumentOf,
  host: ToolServiceHost,
  named: string,
  kept: ReadonlyMap<string, unknown>,
): Promise<string> {
  if (kept.has(keyOf(host, named))) {
    return named;
  }
  try {
    return requestIn(await document(host), named).id;
  } catch {
    return named;
  }
}
/** Tells the pages that show the item that there is something new of a request. */
export const tell = (host: ToolServiceHost, topic: string, request: string): void => {
  host.push(topic, { item: host.item, request });
};
