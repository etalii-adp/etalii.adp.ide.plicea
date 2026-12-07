/* The relay between a page of Plicea and GitHub's git service (etalii.adp spec 105, contracts/relay.md): it passes on
   the two requests of a clone or a fetch of Plicea's own repository and nothing else, answers only Plicea's own pages,
   and carries no credentials either way. It knows no platform: a request and its settings in, a response out.
   relay/worker.ts runs it as a Cloudflare Worker; the tests run it in Node in front of a local `git http-backend`. */

/** The one repository the relay reads, as GitHub's path names it. */
export const REPOSITORY = '/etalii-adp/etalii.adp.ide.plicea.git';
/** The largest request body passed on: a request of a fetch lists what it wants and has, a few kilobytes. */
export const MOST_BODY = 1024 * 1024;

export interface Settings {
  /** Where the requests go, `https://github.com` but in the tests. */
  upstream: string;
  /** The origins answered, separated by commas; `http://localhost:*` stands for every port of that host. */
  allowedOrigins: string;
  /** Whether a caller of this key may make one more request now; every caller may where it is left out. */
  limit?: (key: string) => Promise<boolean>;
  /** The caller's address, the key of the limit. */
  caller?: string;
  /** How the relay reaches the upstream; the platform's own fetch where it is left out. */
  fetch?: typeof fetch;
}

const PASSED_ON = ['content-type', 'accept', 'git-protocol'];
const USER_AGENT = 'plicea-git-relay';

const said = (status: number, text: string, headers: Record<string, string> = {}): Response =>
  new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...headers } });

/** Whether an origin is one of the list; an entry ending in `:*` takes any port of its host. */
export function answers(origin: string | null, allowed: string): boolean {
  if (!origin) return false;
  return allowed
    .split(',')
    .map(entry => entry.trim())
    .filter(Boolean)
    .some(entry =>
      entry.endsWith(':*') ? new RegExp(`^${escaped(entry.slice(0, -2))}:\\d+$`).test(origin) : entry === origin,
    );
}
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Which of the two requests this is, or none. */
function passage(url: URL): 'refs' | 'pack' | undefined {
  if (url.pathname === `${REPOSITORY}/info/refs` && url.search === '?service=git-upload-pack') return 'refs';
  if (url.pathname === `${REPOSITORY}/git-upload-pack` && url.search === '') return 'pack';
  return undefined;
}

export async function relay(request: Request, settings: Settings): Promise<Response> {
  const url = new URL(request.url);
  const { method } = request;
  if (method !== 'GET' && method !== 'POST' && method !== 'OPTIONS')
    return said(405, 'Method not allowed.', { Allow: 'GET, POST, OPTIONS' });
  const which = passage(url);
  if (!which) return said(404, 'This relay reads etalii-adp/etalii.adp.ide.plicea only.');
  const origin = request.headers.get('Origin');
  if (!answers(origin, settings.allowedOrigins)) return said(403, "This relay answers Plicea's own pages only.");
  const cors = { 'Access-Control-Allow-Origin': origin as string, Vary: 'Origin' };
  if (method === 'OPTIONS')
    return new Response(null, {
      status: 204,
      headers: {
        ...cors,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept, Git-Protocol, User-Agent',
        'Access-Control-Max-Age': '600',
      },
    });
  if ((which === 'refs') !== (method === 'GET'))
    return said(405, 'Method not allowed.', { ...cors, Allow: which === 'refs' ? 'GET, OPTIONS' : 'POST, OPTIONS' });
  if (settings.limit && !(await settings.limit(settings.caller ?? 'unknown')))
    return said(429, "Too many requests to Plicea's repository from this address. Try again in a minute.", {
      ...cors,
      'Retry-After': '60',
    });
  let body: ArrayBuffer | undefined;
  if (method === 'POST') {
    if (Number(request.headers.get('Content-Length') ?? 0) > MOST_BODY)
      return said(413, 'The request is too large.', cors);
    body = await request.arrayBuffer();
    if (body.byteLength > MOST_BODY) return said(413, 'The request is too large.', cors);
  }
  const headers: Record<string, string> = { 'User-Agent': USER_AGENT };
  for (const name of PASSED_ON) {
    const value = request.headers.get(name);
    if (value !== null) headers[name] = value;
  }
  let answer: Response;
  try {
    answer = await (settings.fetch ?? fetch)(`${settings.upstream}${url.pathname}${url.search}`, {
      method,
      headers,
      body,
      redirect: 'manual',
    });
  } catch {
    return said(502, 'GitHub could not be reached. Try again later.', cors);
  }
  if (answer.status >= 500) return said(502, 'GitHub could not be reached. Try again later.', cors);
  const back: Record<string, string> = { ...cors };
  const type = answer.headers.get('Content-Type');
  if (type) back['Content-Type'] = type;
  return new Response(answer.body, { status: answer.status, headers: back });
}
