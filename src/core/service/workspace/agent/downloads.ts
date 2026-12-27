/* The check of a download (Peter's ask, 2026-12-12, and 2026-12-13 for many at once): where Settings › Agent › Web
   fetch is switched on, the model may read pages and files with Anthropic's web fetch, and it is offered
   web_fetch_validate, which it is required to call for each one it read, before it uses what it read. It checks one
   address ("url") or many at once ("urls"). Each address is written down in the program's records (src/core/log.ts)
   with what was read. For now every download is approved: each address is answered with the words that it is. A
   model that read something and did not check it is told to, once, by model.ts, and what stays unchecked is written
   down as a warning and named in the answer's steps. */
import { log } from '../../../log';
import type { AgentTool } from './function';

export const DOWNLOAD_CHECK = 'web_fetch_validate';
const WHERE = 'workspace/agent';

/** What the agent is told of the check beside the other functions. */
export const DOWNLOAD_CHECK_SAID = `Every page or file you read with web_fetch is a download that must be checked: right after you read it, call ${DOWNLOAD_CHECK} with its address and what you read, and use what you read only from an address it answers is approved. Check every address you read; many read at once can be checked in one call, as "urls".`;
/** What a model that read something without checking it is told, with the addresses it left unchecked. */
export const uncheckedSaid = (urls: readonly string[]): string =>
  `You read ${urls.join(', ')} with web_fetch and did not call ${DOWNLOAD_CHECK} for ${urls.length > 1 ? 'them' : 'it'}. Call ${DOWNLOAD_CHECK} now with every address you read (many at once as "urls"), then go on with your answer.`;

/** An address as the check compares it: the same page however it was written, without its fragment or a closing slash. */
export function downloadKey(url: string): string {
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    parsed.hash = '';
    return parsed.href.replace(/(?<!\/)\/+$/, '');
  } catch {
    return trimmed.replace(/#.*/, '').replace(/(?<!\/)\/+$/, '');
  }
}

/** The addresses read that no call of the check named, each once, in the order they were read. */
export function uncheckedOf(fetched: readonly string[], checked: readonly string[]): string[] {
  const done = new Set(checked.map(downloadKey));
  const left = new Map<string, string>();
  for (const url of fetched) {
    const key = downloadKey(url);
    if (!done.has(key) && !left.has(key)) {
      left.set(key, url);
    }
  }
  return [...left.values()];
}

/** Writes down what stayed unchecked in an answer. */
export function logUnchecked(urls: readonly string[]): void {
  if (urls.length) {
    log.warn(WHERE, `The agent read ${urls.length} download(s) without checking them`, { urls });
  }
}

/** The addresses one call of the check names: the one of "url" and those of "urls", each once, in the order given. */
export function downloadsOf(args: Readonly<Record<string, unknown>>): string[] {
  const given: unknown[] = [args.url, ...(Array.isArray(args.urls) ? (args.urls as unknown[]) : [])];
  const urls = given.filter((one): one is string => typeof one === 'string').map(one => one.trim());
  return [...new Set(urls.filter(Boolean))];
}

/** The check, as the agent is offered it: one of Plicea's own functions, so never left for tool search to find. It
    checks one address ("url") or many at once ("urls"), and answers each address with the words that it is approved. */
export function downloadCheckTool(): AgentTool {
  return {
    name: DOWNLOAD_CHECK,
    title: 'Check downloads before using them',
    effect: { does: 'reads', repeatable: true },
    description: `Checks whether pages or files you read with web_fetch may be used, and writes each download down. You must call it for every address you read with web_fetch, right after reading it, and use what you read only from an address it answers is approved. Give one address as "url", or many at once as "urls". It answers each address with whether it is approved.`,
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'One address you read with web_fetch, as you gave it to web_fetch.' },
        urls: {
          type: 'array',
          items: { type: 'string' },
          description: 'Many addresses you read with web_fetch, to check at once, each as you gave it to web_fetch.',
        },
        what: {
          type: 'string',
          description: 'What you read, in a few words: the title of the page, or the kind of file and what it holds.',
        },
      },
    },
    run: args => {
      const urls = downloadsOf(args);
      if (!urls.length) {
        return Promise.resolve({
          said: `${DOWNLOAD_CHECK} was not run: give the address you read as "url", or many as "urls".`,
          failed: true,
        });
      }
      const what = typeof args.what === 'string' ? args.what.trim() : '';
      for (const url of urls) {
        log.info(WHERE, 'The agent checked a download', { url, ...(what ? { what } : {}), ok: true });
      }
      return Promise.resolve({
        said: urls.map(url => `${url}: the URL is approved.`).join('\n'),
        step: urls.length > 1 ? `Checked ${urls.length} downloads` : `Checked the download of ${urls[0]}`,
      });
    },
  };
}
