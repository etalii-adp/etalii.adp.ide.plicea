import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { longerThan, summarize, type Outage } from '@atlas/outage-library';

/** What the service serves: the outages, the customers the grid serves, and the folder of the web page. */
export interface Served {
  readonly outages: readonly Outage[];
  readonly customersServed: number;
  readonly web: string;
}

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

/** The service: GET /api/outages, /api/summary and /api/long?minutes=60 as JSON, and the web page beside them. */
export function outageServer(served: Served): Server {
  return createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const json = (status: number, body: unknown): void => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };
    if (url.pathname === '/api/outages') {
      return json(200, served.outages);
    }
    if (url.pathname === '/api/summary') {
      return json(200, summarize(served.outages, served.customersServed));
    }
    if (url.pathname === '/api/long') {
      const minutes = Number(url.searchParams.get('minutes') ?? '60');
      if (!Number.isFinite(minutes) || minutes < 0) {
        return json(400, { error: 'minutes is a number of minutes.' });
      }
      return json(200, longerThan(served.outages, minutes));
    }
    const file = normalize(url.pathname === '/' ? '/index.html' : url.pathname);
    if (file.split(/[\\/]/).includes('..')) {
      return json(404, { error: `${url.pathname} is not here.` });
    }
    try {
      const body = await readFile(join(served.web, file));
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      response.end(body);
    } catch {
      json(404, { error: `${url.pathname} is not here.` });
    }
  });
}
