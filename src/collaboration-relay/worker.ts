/* The relay as a Cloudflare Worker (etalii.adp spec 105, contracts/relay.md). Everything it does is in handler.ts,
   which knows no platform; this file only hands it the Worker's settings and its rate limiting binding. */
import { relay } from './handler';

/** What this file uses of a rate limiting binding. */
interface RateLimit {
  limit: (options: { key: string }) => Promise<{ success: boolean }>;
}

interface Env {
  ALLOWED_ORIGINS: string;
  HOSTS: string;
  MOST_PUSH: string;
  LIMIT: RateLimit;
}

// oxlint-disable-next-line import/no-default-export -- Cloudflare takes a Worker as the default of its module
export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return relay(request, {
      upstream: 'https://github.com',
      allowedOrigins: env.ALLOWED_ORIGINS,
      hosts: env.HOSTS,
      mostPush: Number(env.MOST_PUSH) || undefined,
      limit: async key => (await env.LIMIT.limit({ key })).success,
      caller: request.headers.get('CF-Connecting-IP') ?? 'unknown',
    });
  },
};
