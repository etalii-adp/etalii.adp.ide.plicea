/* What a tool's calls reach in the online version, whose service runs in the browser: the address a person entered in a
   document of a tool that declares anyHost, as any page reaches one. The browser asks the server whether it may (CORS),
   sends no cookies and no headers it keeps to itself, follows redirects by itself and opens no TCP, UDP or HTTP/2
   connection of its own; where it may not, the browser does not say why, so that the words say what to do. */
import type {
  HttpAnswered,
  HttpAsked,
  SocketAsked,
  SocketOpened,
  SocketTold,
  ToolCallIo,
  ToolDeclaring,
} from '../../platform/service/tool-service';
import { requested, socketTo } from '../../network';

const HERE = 'Plicea on your own computer calls it.';
const nameOf = (tool: ToolDeclaring): string => tool.kind?.called ?? tool.named?.label ?? 'A tool';

async function readTo(answer: Response, most: number): Promise<{ body: Uint8Array; cut: boolean }> {
  const reader = answer.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (reader && size <= most) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    chunks.push(value);
    size += value.length;
  }
  if (size > most) {
    void reader?.cancel();
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return { body: all.subarray(0, most), cut: size > most };
}

async function call(asked: HttpAsked): Promise<HttpAnswered> {
  if (asked.http2) {
    throw new Error(`A browser speaks no gRPC. ${HERE}`);
  }
  const started = performance.now();
  const since = (): number => Math.round((performance.now() - started) * 10) / 10;
  const stopped = AbortSignal.timeout(asked.timeoutMs);
  try {
    const answer = await requested(asked.address, {
      method: asked.method,
      headers: asked.headers.map(([name, value]): [string, string] => [name, value]),
      ...(asked.body ? { body: new Uint8Array(asked.body) } : {}),
      redirect: asked.follow ? 'follow' : 'manual',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: stopped,
    });
    if (answer.type === 'opaqueredirect') {
      throw new Error(
        `${asked.address} leads elsewhere, and a browser does not say where. Follow redirects to see it.`,
      );
    }
    const first = since();
    const { body, cut } = await readTo(answer, asked.most);
    return {
      status: answer.status,
      reason: answer.statusText,
      version: '',
      address: answer.url,
      redirects: answer.redirected ? 1 : 0,
      headers: [...answer.headers.entries()],
      trailers: [],
      body,
      cut,
      took: { first, all: since() },
    };
  } catch (error) {
    if (stopped.aborted) {
      throw new Error(`${asked.address} did not answer within ${asked.timeoutMs / 1000} s.`, { cause: error });
    }
    if (error instanceof TypeError) {
      throw new Error(
        `The browser could not call ${asked.address}: it cannot be reached, or it does not let a web page call it (CORS). ${HERE}`,
        { cause: error },
      );
    }
    throw error;
  }
}

function open(asked: SocketAsked, told: SocketTold): Promise<SocketOpened> {
  if (asked.kind !== 'websocket') {
    return Promise.reject(new Error(`A browser opens no ${asked.kind.toUpperCase()} connection. ${HERE}`));
  }
  if (asked.headers?.length) {
    return Promise.reject(new Error(`A browser sends no headers of your own with a WebSocket. ${HERE}`));
  }
  return new Promise((done, refuse) => {
    let isOpen = false;
    const socket = socketTo(asked.address, asked.protocols);
    socket.binaryType = 'arraybuffer';
    const timer = setTimeout(() => {
      refuse(new Error(`${asked.address} did not answer within ${asked.timeoutMs / 1000} s.`));
      socket.close();
    }, asked.timeoutMs);
    socket.addEventListener('open', () => {
      isOpen = true;
      clearTimeout(timer);
      done({
        said: socket.protocol ? `with the subprotocol ${socket.protocol}` : '',
        send: data => {
          socket.send(typeof data === 'string' ? data : new Uint8Array(data));
        },
        close: () => {
          socket.close(1000);
        },
      });
    });
    socket.addEventListener('message', event => {
      told.heard(typeof event.data === 'string' ? event.data : new Uint8Array(event.data as ArrayBuffer));
    });
    socket.addEventListener('close', event => {
      clearTimeout(timer);
      if (isOpen) {
        told.closed(`code ${event.code}${event.reason ? `, ${event.reason}` : ''}`);
      } else {
        refuse(new Error(`${asked.address} cannot be reached from the browser.`));
      }
    });
  });
}

/** What a tool's calls reach in the online version: what a person entered, for a tool that declares it, and nothing else. */
export function webIo(tool: ToolDeclaring): ToolCallIo {
  const refuse = (): never => {
    throw new Error(`The online version offers ${nameOf(tool)} no files, commands or network.`);
  };
  const may = !!tool.io?.anyHost;
  return {
    home: '',
    files: { read: refuse, readFrom: refuse, list: refuse, watch: refuse },
    run: refuse,
    start: refuse,
    locate: refuse,
    ask: refuse,
    connect: refuse,
    call: may ? call : refuse,
    open: may ? open : refuse,
  };
}
