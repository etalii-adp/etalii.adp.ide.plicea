/* The relay between a page of Plicea and the git services it reaches. Its first passage (etalii.adp spec 105,
   contracts/relay.md) passes on the two requests of a clone or a fetch of Plicea's own repository and nothing else, and
   carries no credentials either way. Its second (spec 106, contracts/relay-push.md) passes on a visitor's fetch and
   push of a repository of their own on a listed hosting service, with the visitor's Authorization, and keeps nothing of
   it. Both answer only Plicea's own pages. It knows no platform: a request and its settings in, a response out.
   src/collaboration-relay/worker.ts runs it as a Cloudflare Worker; the tests run it in Node in front of a local `git http-backend`. */

/** The one repository the relay reads, as GitHub's path names it. */
export const REPOSITORY = '/etalii-adp/etalii.adp.ide.plicea.git';
/** The largest request body passed on: a request of a fetch lists what it wants and has, a few kilobytes. */
export const MOST_BODY = 1024 * 1024;
/** The hosting services a visitor's own repository may be on, and the largest push passed on. */
export const HOSTS = 'github.com,dev.azure.com,gitlab.com,bitbucket.org';
export const MOST_PUSH = 50 * 1024 * 1024;

export interface Settings {
  /** Where the requests go, `https://github.com` but in the tests. */
  upstream: string;
  /** The origins answered, separated by commas; `http://localhost:*` stands for every port of that host. */
  allowedOrigins: string;
  /** Whether a caller of this key may make one more request now; every caller may where it is left out. */
  limit?: (key: string) => Promise<boolean>;
  /** The caller's address, the key of the limit. */
  caller?: string | undefined;
  /** How the relay reaches the upstream; the platform's own fetch where it is left out. */
  fetch?: typeof fetch;
  /** The hosting services of the second passage, separated by commas; HOSTS where it is left out. */
  hosts?: string;
  /** The largest push of the second passage, in bytes; MOST_PUSH where it is left out. */
  mostPush?: number | undefined;
  /** Where a request of the second passage goes for a host, `https://{host}` but in the tests. */
  upstreamOf?: (host: string) => string;
}

const PASSED_ON = ['content-type', 'accept', 'git-protocol'];
/* the second passage passes on the visitor's own credential for their own repository, and passes back the service's
   question for one, so that a refusal reads as the service's */
const PASSED_ON_OWN = [...PASSED_ON, 'authorization'];
const PASSED_BACK_OWN = ['content-type', 'www-authenticate'];
const USER_AGENT = 'plicea-git-relay';

const said = (status: number, text: string, headers: Record<string, string> = {}): Response =>
  new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...headers } });

/** Whether an origin is one of the list; an entry ending in `:*` takes any port of its host. */
export function answers(origin: string | null, allowed: string): boolean {
  if (!origin) {
    return false;
  }
  return allowed
    .split(',')
    .map(entry => entry.trim())
    .filter(Boolean)
    .some(entry =>
      entry.endsWith(':*') ? new RegExp(`^${escaped(entry.slice(0, -2))}:\\d+$`).test(origin) : entry === origin,
    );
}
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A request of the second passage: the host, the repository's path there, and which of the four requests it is. */
interface Own {
  host: string;
  path: string;
  which: 'refs' | 'pack';
  service: 'git-upload-pack' | 'git-receive-pack';
}
/* one segment of a repository's path: no empty one, no . or .., nothing a path or a query could be made of */
const SEGMENT = /^(?!\.\.?$)[A-Za-z0-9._~%-]+$/;
function ownPassage(url: URL): Own | undefined {
  const parts = url.pathname.split('/').slice(1);
  if (parts.length < 4) {
    return undefined;
  }
  const [host = '', ...rest] = parts;
  let which: Own['which'];
  let service: string;
  if (rest.at(-2) === 'info' && rest.at(-1) === 'refs') {
    which = 'refs';
    service = url.searchParams.get('service') ?? '';
    if (url.search !== `?service=${service}`) {
      return undefined;
    }
    rest.splice(-2);
  } else {
    which = 'pack';
    service = rest.at(-1) ?? '';
    if (url.search !== '') {
      return undefined;
    }
    rest.splice(-1);
  }
  if (service !== 'git-upload-pack' && service !== 'git-receive-pack') {
    return undefined;
  }
  if (!rest.length || !rest.every(part => SEGMENT.test(part))) {
    return undefined;
  }
  /* a repository's path ends in .git, but on Azure DevOps, whose addresses are {organization}/{project}/_git/{name} */
  const azure = host === 'dev.azure.com' && rest.length === 4 && rest[2] === '_git';
  if (!azure && !(rest.length >= 2 && (rest.at(-1) ?? '').endsWith('.git'))) {
    return undefined;
  }
  return { host: host.toLowerCase(), path: '/' + rest.join('/'), which, service };
}
const listed = (host: string, hosts: string): boolean =>
  hosts
    .split(',')
    .map(entry => entry.trim().toLowerCase())
    .includes(host);

/** Which of the two requests this is, or none. */
function passage(url: URL): 'refs' | 'pack' | undefined {
  if (url.pathname === `${REPOSITORY}/info/refs` && url.search === '?service=git-upload-pack') {
    return 'refs';
  }
  if (url.pathname === `${REPOSITORY}/git-upload-pack` && url.search === '') {
    return 'pack';
  }
  return undefined;
}

/* Answers one request to the collaboration relay: a passage between the people of a shared document, or its own
   address. */
export async function relay(request: Request, settings: Settings): Promise<Response> {
  const url = new URL(request.url);
  const { method } = request;
  if (method !== 'GET' && method !== 'POST' && method !== 'OPTIONS') {
    return said(405, 'Method not allowed.', { Allow: 'GET, POST, OPTIONS' });
  }
  const which = passage(url);
  if (!which) {
    const own = ownPassage(url);
    if (own) {
      return passOwn(request, url, own, settings);
    }
    return said(404, 'This relay reads etalii-adp/etalii.adp.ide.plicea only.');
  }
  const origin = request.headers.get('Origin');
  if (!answers(origin, settings.allowedOrigins)) {
    return said(403, "This relay answers Plicea's own pages only.");
  }
  const cors = { 'Access-Control-Allow-Origin': origin as string, Vary: 'Origin' };
  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...cors,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept, Git-Protocol, User-Agent',
        'Access-Control-Max-Age': '600',
      },
    });
  }
  if ((which === 'refs') !== (method === 'GET')) {
    return said(405, 'Method not allowed.', { ...cors, Allow: which === 'refs' ? 'GET, OPTIONS' : 'POST, OPTIONS' });
  }
  if (settings.limit && !(await settings.limit(settings.caller ?? 'unknown'))) {
    return said(429, "Too many requests to Plicea's repository from this address. Try again in a minute.", {
      ...cors,
      'Retry-After': '60',
    });
  }
  let body: ArrayBuffer | undefined;
  if (method === 'POST') {
    if (Number(request.headers.get('Content-Length') ?? 0) > MOST_BODY) {
      return said(413, 'The request is too large.', cors);
    }
    body = await request.arrayBuffer();
    if (body.byteLength > MOST_BODY) {
      return said(413, 'The request is too large.', cors);
    }
  }
  const headers: Record<string, string> = { 'User-Agent': USER_AGENT };
  for (const name of PASSED_ON) {
    const value = request.headers.get(name);
    if (value !== null) {
      headers[name] = value;
    }
  }
  let answer: Response;
  try {
    answer = await (settings.fetch ?? fetch)(`${settings.upstream}${url.pathname}${url.search}`, {
      method,
      headers,
      ...(body ? { body } : {}),
      redirect: 'manual',
    });
  } catch {
    return said(502, 'GitHub could not be reached. Try again later.', cors);
  }
  if (answer.status >= 500) {
    return said(502, 'GitHub could not be reached. Try again later.', cors);
  }
  const back: Record<string, string> = { ...cors };
  const type = answer.headers.get('Content-Type');
  if (type) {
    back['Content-Type'] = type;
  }
  return new Response(answer.body, { status: answer.status, headers: back });
}

/* The second passage (contracts/relay-push.md): a visitor's fetch or push of their own repository on a listed hosting
   service, with their own Authorization passed on and the service's question for one passed back. Nothing of a
   request or an answer is logged or kept; Plicea's own repository stays read-only (spec 105 FR-015). */
async function passOwn(request: Request, url: URL, own: Own, settings: Settings): Promise<Response> {
  const { method } = request;
  if (!listed(own.host, settings.hosts ?? HOSTS)) {
    return said(404, 'This relay passes on a repository of a listed hosting service only.');
  }
  if (own.host === 'github.com' && own.path.toLowerCase() === REPOSITORY) {
    return said(403, "Plicea's own repository is read-only here.");
  }
  const origin = request.headers.get('Origin');
  if (!answers(origin, settings.allowedOrigins)) {
    return said(403, "This relay answers Plicea's own pages only.");
  }
  const cors = { 'Access-Control-Allow-Origin': origin as string, Vary: 'Origin' };
  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...cors,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept, Git-Protocol, User-Agent, Authorization',
        'Access-Control-Expose-Headers': 'WWW-Authenticate',
        'Access-Control-Max-Age': '600',
      },
    });
  }
  if ((own.which === 'refs') !== (method === 'GET')) {
    return said(405, 'Method not allowed.', {
      ...cors,
      Allow: own.which === 'refs' ? 'GET, OPTIONS' : 'POST, OPTIONS',
    });
  }
  if (settings.limit && !(await settings.limit(settings.caller ?? 'unknown'))) {
    return said(429, 'Too many requests from this address. Try again in a minute.', { ...cors, 'Retry-After': '60' });
  }
  let body: ArrayBuffer | undefined;
  if (method === 'POST') {
    const most = own.service === 'git-receive-pack' ? (settings.mostPush ?? MOST_PUSH) : MOST_BODY;
    if (Number(request.headers.get('Content-Length') ?? 0) > most) {
      return said(413, 'The request is too large.', cors);
    }
    body = await request.arrayBuffer();
    if (body.byteLength > most) {
      return said(413, 'The request is too large.', cors);
    }
  }
  const headers: Record<string, string> = { 'User-Agent': USER_AGENT };
  for (const name of PASSED_ON_OWN) {
    const value = request.headers.get(name);
    if (value !== null) {
      headers[name] = value;
    }
  }
  const upstream = settings.upstreamOf ? settings.upstreamOf(own.host) : `https://${own.host}`;
  const unreachable = `${own.host} could not be reached. Try again later.`;
  let answer: Response;
  try {
    answer = await (settings.fetch ?? fetch)(
      `${upstream}${own.path}${url.pathname.endsWith('/info/refs') ? '/info/refs' : `/${own.service}`}${url.search}`,
      {
        method,
        headers,
        ...(body ? { body } : {}),
        redirect: 'manual',
      },
    );
  } catch {
    return said(502, unreachable, cors);
  }
  if (answer.status >= 500) {
    return said(502, unreachable, cors);
  }
  const back: Record<string, string> = { ...cors, 'Access-Control-Expose-Headers': 'WWW-Authenticate' };
  for (const name of PASSED_BACK_OWN) {
    const value = answer.headers.get(name);
    if (value !== null) {
      back[name] = value;
    }
  }
  return new Response(answer.body, { status: answer.status, headers: back });
}
