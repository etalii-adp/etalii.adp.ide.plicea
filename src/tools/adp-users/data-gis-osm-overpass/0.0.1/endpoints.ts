/* The Overpass endpoints, as both sides read them: those OSM Overpass comes with, and the list a person or the host
   instance keeps in its settings panel (Settings > Tools > OSM Overpass), in the order they are tried. The list is kept
   as one text, the JSON of its entries: each an id, its address and the parameters added to it. Each entry's token is
   a secret of its own (toolSecrets.overpass.token_<id>), kept by the program for the person or the host instance and
   never in the list, so the page learns only whether one is set. */

import { shortGuidOf } from '../../../../core/platform/ids';

/** One endpoint of the list. */
export interface Endpoint {
  /* a ShortGuid (those it comes with made from their names): what its token is kept by */
  readonly id: string;
  readonly url: string;
  /* added to its address as a query, as name=value pairs joined by & */
  readonly parameters?: string;
}

/* the keys of its settings */
export const SETTING = { endpoints: 'endpoints', userAgent: 'userAgent' } as const;
/* the column of an entry whose value is a secret: its token, kept as toolSecrets.overpass.token_<id> */
export const TOKEN = 'token';
export const tokenKey = (id: string): string => `${TOKEN}_${id}`;

/* The endpoints it comes with, in the order they are tried: the main instance of FOSSGIS, Private.coffee's, which has no
   rate limit, VK Maps', and the Russian community's, each of the whole planet, as the OpenStreetMap wiki lists them. */
export const DEFAULT_ENDPOINTS: readonly Endpoint[] = [
  { id: shortGuidOf('overpass:fossgis'), url: 'https://overpass-api.de/api/interpreter' },
  { id: shortGuidOf('overpass:privatecoffee'), url: 'https://overpass.private.coffee/api/interpreter' },
  { id: shortGuidOf('overpass:vkmaps'), url: 'https://maps.mail.ru/osm/tools/overpass/api/interpreter' },
  { id: shortGuidOf('overpass:osmru'), url: 'https://overpass.openstreetmap.ru/api/interpreter' },
];
export const DEFAULT_ENDPOINTS_TEXT = JSON.stringify(DEFAULT_ENDPOINTS);

/* the User-Agent it asks with where its settings name none: the Overpass instances ask every program to say who it is */
export const DEFAULT_USER_AGENT = 'Plicea-OSM-Overpass/0.0.1 (+https://plicea.net)';

/** What is wrong with the address of an endpoint, or nothing: it is an https address. */
export function addressRefused(url: string): string | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return `${url} is no address.`;
  }
  if (parsed.protocol !== 'https:') {
    return `${url} is not an https address.`;
  }
  return undefined;
}

/** The endpoints a kept text lists, in their order, each whole: an entry with no address, or one that is not https,
    is left out. A text that is no list is read as none. */
export function endpointsIn(text: string | undefined): Endpoint[] {
  if (text === undefined) {
    return [...DEFAULT_ENDPOINTS];
  }
  let read: unknown;
  try {
    read = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(read)) {
    return [];
  }
  return read.flatMap((one: unknown): Endpoint[] => {
    if (!one || typeof one !== 'object') {
      return [];
    }
    const { id, url, parameters } = one as Record<string, unknown>;
    if (typeof id !== 'string' || !/^[A-Za-z0-9]+$/.test(id)) {
      return [];
    }
    if (typeof url !== 'string' || !url.trim() || addressRefused(url.trim())) {
      return [];
    }
    return [
      {
        id,
        url: url.trim(),
        ...(typeof parameters === 'string' && parameters.trim() ? { parameters: parameters.trim() } : {}),
      },
    ];
  });
}

/** The address an endpoint is asked at: its own, with its parameters added as a query. */
export function addressOf(endpoint: Endpoint): string {
  const url = new URL(endpoint.url);
  const parameters = new URLSearchParams(endpoint.parameters?.replace(/\r?\n/g, '&') ?? '');
  for (const [name, value] of parameters) {
    if (name) {
      url.searchParams.append(name, value);
    }
  }
  return url.href;
}

/** An endpoint as the agent and a person are told of it: its address without its parameters, which may hold a key. */
export const shownAddress = (endpoint: Endpoint): string => {
  const url = new URL(endpoint.url);
  return `${url.origin}${url.pathname}`;
};
