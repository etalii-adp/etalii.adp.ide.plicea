/* The Jupyter servers a notebook's kernels run on (etalii.adp spec 123, FR-045 to FR-049, research R6 to R8): Jupyter on
   this computer, which the program starts through ide-io at the loopback alone with a token it makes, and a Jupyter
   server at the address a person gave, with the token they gave. Both are asked the same things: their kernels'
   specs over REST, and a kernel's channels over a WebSocket. The token never leaves the service: no page, log or
   project holds it. */
import type { ToolCallIo, ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { tool } from '../../tool';
import { ignored } from '../../../../../../core/log';

/* a Jupyter server, as the kernels are asked of it */
export interface JupyterServer {
  /* what it is, in a few words a person reads */
  readonly said: string;
  rest: <T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown) => Promise<T>;
  channels: (
    kernel: string,
    told: { message: (text: string) => void; closed: (why: string) => void },
  ) => Promise<{ send: (text: string) => void; close: () => void }>;
  /* says it is used, and no longer used, so that Jupyter on this computer stops a while after its last kernel ended */
  use: () => () => void;
}

/* the settings a server by address is kept in: the person's own, never a project's */
export const ADDRESS = 'serverAddress';
export const TOKEN = 'serverToken';
/* how long Jupyter on this computer runs on once no kernel uses it (research R6), and how long it may take to start */
export const IDLE_MS = 10 * 60 * 1000;
const START_MS = 60 * 1000;
const ASK_MS = 30 * 1000;

/* the token a Jupyter on this computer is started with: 64 hex characters */
function tokenMade(): string {
  return [...crypto.getRandomValues(new Uint8Array(32))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

/* the answer of a server as JSON, or the reason it refused, in words */
function answerOf(status: number, text: string, where: string): unknown {
  if (status < 200 || status >= 300) {
    const reason = /"message":\s*"([^"]*)"/.exec(text)?.[1] ?? text.slice(0, 200);
    throw new Error(`${where} answered ${status}${reason ? `: ${reason}` : ''}.`);
  }
  return text ? (JSON.parse(text) as unknown) : {};
}

/* an address without the slashes it ends in */
function unslashed(address: string): string {
  let end = address.length;
  while (end > 0 && address[end - 1] === '/') {
    end--;
  }
  return address.slice(0, end);
}

/* Jupyter on this computer, one for each folder of a project while it runs */
const locals = new Map<string, Promise<JupyterServer>>();
/* the processes started, so that they end when the program does */
const stops = new Set<() => void>();
let ending = false;
function endWithProgram(): void {
  if (ending) {
    return;
  }
  ending = true;
  const running = (globalThis as { process?: { once?: (event: string, run: () => void) => void } }).process;
  running?.once?.('exit', () => {
    for (const stop of stops) {
      stop();
    }
  });
}

/* what a person is told where this computer has no Jupyter */
export const NOT_INSTALLED =
  'Jupyter is not on this computer: install it with pip install jupyter_server ipykernel, or choose Python in the page.';

/** Whether this computer has Jupyter, as the program finds it; asks nothing of it and starts nothing. */
export async function jupyterHere(host: ToolServiceHost): Promise<boolean> {
  return !!(await host.io(tool).locate('jupyter').catch(ignored('science-computation-jupyter-notebook/servers')));
}

/** Jupyter on this computer for the project's folder: started the first time a kernel of it is asked for (FR-045). */
export function localServer(host: ToolServiceHost): Promise<JupyterServer> {
  const root = host.where?.root;
  if (!root || !host.offered.processes) {
    return Promise.reject(
      new Error('This Plicea runs no programs for its tools, so it runs no Jupyter on its computer.'),
    );
  }
  let server = locals.get(root);
  if (!server) {
    server = startedLocal(host.io(tool), root);
    locals.set(root, server);
    server.catch(() => locals.delete(root));
  }
  return server;
}

async function startedLocal(io: ToolCallIo, root: string): Promise<JupyterServer> {
  const jupyter = await io.locate('jupyter');
  if (!jupyter) {
    throw new Error(NOT_INSTALLED);
  }
  const token = tokenMade();
  let address = '';
  let heard = '';
  let found!: (base: string) => void;
  let failed!: (error: Error) => void;
  const listening = new Promise<string>((done, refuse) => {
    found = done;
    failed = refuse;
  });
  const started = await io.start(
    jupyter,
    [
      'server',
      '--no-browser',
      '--ServerApp.ip=127.0.0.1',
      '--ServerApp.port=0',
      '--ServerApp.port_retries=0',
      `--ServerApp.root_dir=${root}`,
      '--ServerApp.allow_remote_access=False',
    ],
    { root, cwd: root, env: { JUPYTER_TOKEN: token } },
    {
      out: line => {
        heard = line;
        const at = /(http:\/\/127\.0\.0\.1:\d+)\//.exec(line);
        if (at && !address) {
          address = at[1] ?? '';
          found(address);
        }
      },
      exit: code => {
        locals.delete(root);
        stops.delete(stop);
        failed(new Error(`Jupyter on this computer ended (exit code ${code})${heard ? `: ${heard}` : ''}.`));
      },
    },
  );
  const stop = (): void => {
    started.stop();
  };
  stops.add(stop);
  endWithProgram();
  const late = setTimeout(() => {
    failed(new Error(`Jupyter on this computer did not start within ${START_MS / 1000} s.`));
    stop();
  }, START_MS);
  try {
    address = await listening;
  } finally {
    clearTimeout(late);
  }
  let users = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const where = 'Jupyter on this computer';
  return {
    said: where,
    async rest<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
      const answered = await io.ask(`${address}${path}`, {
        method,
        headers: { Authorization: `token ${token}`, 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(ASK_MS),
      });
      return answerOf(answered.status, await answered.text(), where) as T;
    },
    channels: (kernel, told) =>
      io.connect(
        `${address.replace('http:', 'ws:')}/api/kernels/${encodeURIComponent(kernel)}/channels?token=${token}`,
        {
          message: told.message,
          closed: () => {
            told.closed(`${where} closed the kernel’s channels.`);
          },
        },
      ),
    use() {
      users++;
      clearTimeout(idle);
      return () => {
        users--;
        if (users <= 0) {
          idle = setTimeout(() => {
            locals.delete(root);
            stops.delete(stop);
            stop();
          }, IDLE_MS);
          /* a server that waits to end keeps no program running */
          (idle as { unref?: () => void }).unref?.();
        }
      };
    },
  };
}

/** Stops every Jupyter this service started on this computer, as when the tool is unloaded. */
export function stopLocals(): void {
  for (const stop of [...stops]) {
    stop();
  }
  stops.clear();
  locals.clear();
}

/** The Jupyter server at the address the person gave in the notebook's settings, with their token (FR-047). */
export async function addressServer(host: ToolServiceHost): Promise<JupyterServer> {
  const given = await host.setting(ADDRESS);
  const raw = typeof given === 'string' ? unslashed(given.trim()) : '';
  if (!raw) {
    throw new Error('No Jupyter server is given: enter its address in the settings of the Jupyter notebook editor.');
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${raw} is no address of a Jupyter server.`);
  }
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
    throw new Error(`${raw} is reached over https, or over http on this computer alone.`);
  }
  const token = (await host.secret(TOKEN)) ?? '';
  const io = host.io(tool);
  const where = `The Jupyter server at ${url.host}`;
  const headers: Array<readonly [string, string]> = token ? [['Authorization', `token ${token}`]] : [];
  return {
    said: where,
    async rest<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
      const answered = await io.call({
        address: `${raw}${path}`,
        method,
        headers: [...headers, ['Content-Type', 'application/json']],
        ...(body === undefined ? {} : { body: new TextEncoder().encode(JSON.stringify(body)) }),
        timeoutMs: ASK_MS,
        most: 20_000_000,
      });
      if (answered.status === 403 && /origin/i.test(new TextDecoder().decode(answered.body))) {
        throw new Error(`${where} refuses Plicea: let it in with its setting ServerApp.allow_origin.`);
      }
      return answerOf(answered.status, new TextDecoder().decode(answered.body), where) as T;
    },
    async channels(kernel, told) {
      const opened = await io.open(
        {
          kind: 'websocket',
          address: `${raw.replace(/^http/, 'ws')}/api/kernels/${encodeURIComponent(kernel)}/channels`,
          headers,
          timeoutMs: ASK_MS,
        },
        {
          heard: data => {
            told.message(typeof data === 'string' ? data : new TextDecoder().decode(data));
          },
          closed: why => {
            told.closed(`${where} closed the kernel’s channels${why ? `: ${why}` : ''}.`);
          },
        },
      );
      return {
        send: text => {
          opened.send(text);
        },
        close: () => {
          opened.close();
        },
      };
    },
    use: () => () => undefined,
  };
}
