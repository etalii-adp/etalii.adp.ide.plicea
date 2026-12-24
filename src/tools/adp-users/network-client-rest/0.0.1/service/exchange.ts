/* How a request to a REST API is exchanged: the address with its parameters, the headers with the cookies and who asks,
   and the body of its kind, over HTTP or HTTPS (ide-io's call); and what came back, with the cookies it sets. */
import {
  headerOf,
  valueOf,
  type CookieSet,
  type NetRequest,
  type Pair,
  type Said,
} from '../../../../libraries/library-network-client/0.0.1/public';
import {
  bodyOf,
  MOST_HEARD,
  noteOf,
  type Exchange,
} from '../../../../libraries/library-network-client/0.0.1/backend/public';
import type { HttpAsked } from '../../../../../core/platform/service/tool-service';
import { protocol } from '../model/protocol';
import { tool } from '../tool';

const textOf = (request: NetRequest, key: string): string => {
  const field = protocol.fields.find(one => one.key === key);
  const value = field ? valueOf(field, request) : undefined;
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
};
/* the pairs that are sent: those with a name that are not kept back */
const sent = (value: unknown): Pair[] => ((value as Pair[] | undefined) ?? []).filter(one => one.name && !one.off);

/** The parameters added to the address, after those it has, and before the part a browser keeps to itself. */
export function addressOf(url: string, params: readonly Pair[]): string {
  const [whole = '', mark] = url.trim().split(/#(.*)/s);
  const said = params.map(one => `${encodeURIComponent(one.name)}=${encodeURIComponent(one.value)}`).join('&');
  const full = said ? `${whole}${whole.includes('?') ? (/[?&]$/.test(whole) ? '' : '&') : '?'}${said}` : whole;
  return mark === undefined ? full : `${full}#${mark}`;
}
const base64 = (text: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
/* a name or a file name in a part of a multipart body, as a browser writes one */
const inQuotes = (text: string): string => text.replace(/\r?\n/g, '%0D%0A').replace(/"/g, '%22');

const TYPES: Readonly<Record<string, string>> = {
  json: 'application/json',
  text: 'text/plain; charset=utf-8',
  xml: 'application/xml',
  form: 'application/x-www-form-urlencoded',
};
/** What a request is sent as. */
export function askedOf(request: NetRequest, online: boolean): HttpAsked {
  const url = textOf(request, 'url').trim();
  if (!url) {
    throw new Error(`"${request.name}" has no address yet.`);
  }
  const headers: Array<readonly [string, string]> = sent(request.headers).map(one => [one.name.trim(), one.value]);
  const has = (name: string): boolean => headerOf(headers, name) !== undefined;
  const params = sent(request.params);
  const auth = textOf(request, 'auth');
  if (auth === 'basic') {
    headers.push(['Authorization', `Basic ${base64(`${textOf(request, 'user')}:${textOf(request, 'password')}`)}`]);
  } else if (auth === 'bearer') {
    headers.push(['Authorization', `Bearer ${textOf(request, 'token')}`]);
  } else if (auth === 'key') {
    const [name, value] = [textOf(request, 'keyname'), textOf(request, 'token')];
    if (textOf(request, 'keyin') === 'param') {
      params.push({ name, value });
    } else {
      headers.push([name, value]);
    }
  }
  const cookies = sent(request.cookies);
  if (cookies.length && !online) {
    headers.push(['Cookie', cookies.map(one => `${one.name}=${one.value}`).join('; ')]);
  }
  const kind = textOf(request, 'send');
  let body: string | undefined;
  let type = TYPES[kind];
  if (kind === 'form') {
    body = new URLSearchParams(sent(request.form).map(one => [one.name, one.value])).toString();
  } else if (kind === 'multipart') {
    const mark = `----plicea${crypto.randomUUID().replaceAll('-', '')}`;
    type = `multipart/form-data; boundary=${mark}`;
    body =
      sent(request.form)
        .map(one => `--${mark}\r\nContent-Disposition: form-data; name="${inQuotes(one.name)}"\r\n\r\n${one.value}\r\n`)
        .join('') + `--${mark}--\r\n`;
  } else if (kind !== 'none') {
    body = textOf(request, 'body');
  }
  const method = textOf(request, 'method');
  if (body !== undefined && online && (method === 'GET' || method === 'HEAD')) {
    throw new Error(`A browser sends no body with ${method}. Plicea on your own computer does.`);
  }
  if (body !== undefined && type && !has('Content-Type')) {
    headers.push(['Content-Type', type]);
  }
  /* what a browser says by itself, a program says where the request does not */
  if (!online) {
    if (!has('Accept')) {
      headers.push(['Accept', '*/*']);
    }
    if (!has('Accept-Encoding')) {
      headers.push(['Accept-Encoding', 'gzip, deflate, br']);
    }
    if (!has('User-Agent')) {
      headers.push(['User-Agent', 'Plicea']);
    }
  }
  const bytes = body === undefined ? undefined : new TextEncoder().encode(body);
  if (bytes && !online && !has('Content-Length')) {
    headers.push(['Content-Length', String(bytes.length)]);
  }
  return {
    address: addressOf(url, params),
    method,
    headers,
    ...(bytes ? { body: bytes } : {}),
    timeoutMs: Number(textOf(request, 'timeout')) * 1000,
    most: MOST_HEARD,
    follow: request.follow !== false,
    untrusted: request.untrusted === true,
  };
}

/** The cookies an answer sets, each with what holds for it. */
export const cookiesOf = (headers: ReadonlyArray<readonly [string, string]>): CookieSet[] =>
  headers
    .filter(([name]) => name.toLowerCase() === 'set-cookie')
    .map(([, value]) => {
      const [pair = '', ...holds] = value.split(';');
      const at = pair.indexOf('=');
      return {
        name: pair.slice(0, Math.max(at, 0)).trim(),
        value: pair.slice(at + 1).trim(),
        holds: holds.map(one => one.trim()).join('; '),
      };
    });

/* a header as the log says it: what says who a person is stays out of it */
const headerSaid = ([name, value]: readonly [string, string]): string =>
  `${name}: ${/^(proxy-)?authorization$/i.test(name) ? value.replace(/^(\S+\s)?.*$/s, '$1•••') : value}`;

/* the headers a page may not send by itself: a browser leaves them out, and says nothing of it */
const KEPT_BY_BROWSER =
  /^(accept-(charset|encoding)|access-control-.*|connection|content-length|cookie|date|dnt|expect|host|keep-alive|origin|referer|te|trailer|transfer-encoding|upgrade|via|proxy-.*|sec-.*)$/i;

export const exchange: Exchange = async (request, host) => {
  const { online } = host.offered;
  const asked = askedOf(request, online);
  const answer = await host.io(tool).call(asked);
  const received = bodyOf(answer.body, headerOf(answer.headers, 'content-type'));
  const leftOut = online
    ? [
        ...(sent(request.cookies).length ? ['the cookies'] : []),
        ...asked.headers.flatMap(([name]) => (KEPT_BY_BROWSER.test(name) ? [name] : [])),
      ]
    : [];
  const log: Said[] = [
    {
      at: 0,
      way: 'sent',
      body: {
        text: [
          `${asked.method} ${asked.address}`,
          ...asked.headers.map(headerSaid),
          ...(asked.body ? ['', new TextDecoder().decode(asked.body)] : []),
        ].join('\n'),
        size: asked.body?.length ?? 0,
      },
    },
    ...(answer.redirects
      ? [
          {
            at: answer.took.first ?? 0,
            way: 'note' as const,
            body: noteOf(`Redirected${answer.redirects > 1 ? ` ${answer.redirects} times` : ''} to ${answer.address}`),
          },
        ]
      : []),
    {
      at: answer.took.first ?? 0,
      way: 'heard',
      body: {
        text: [
          `${answer.version ? `HTTP/${answer.version} ` : ''}${answer.status} ${answer.reason}`.trim(),
          ...answer.headers.map(([name, value]) => `${name}: ${value}`),
        ].join('\n'),
        size: 0,
      },
    },
    ...(received.size ? [{ at: answer.took.all, way: 'heard' as const, body: received }] : []),
  ];
  return {
    status: String(answer.status),
    reason: answer.reason,
    good: answer.status >= 200 && answer.status < 400,
    address: answer.address,
    headers: answer.headers,
    trailers: answer.trailers,
    cookies: cookiesOf(answer.headers),
    received: received.size ? [received] : [],
    took: answer.took,
    log,
    ...(answer.cut ? { cut: true } : {}),
    ...(leftOut.length
      ? {
          notes: [
            `A browser does not send ${[...new Set(leftOut)].join(', ')} for a web page. Plicea on your own computer does.`,
          ],
        }
      : {}),
  };
};
