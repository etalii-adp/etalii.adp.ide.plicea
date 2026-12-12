/* The check of a download (Peter's ask, 2026-12-12): where Settings › Agent › Web fetch is switched on, the model may
   read pages and files with Anthropic's web fetch, and it is offered validate_download, which it is required to call
   for each one it read, before it uses what it read. Each call is written down in the program's records (src/core/log.ts)
   with the address and what was read. For now every download is OK: the function always answers true. A model that
   read something and did not check it is told to, once, by model.ts, and what stays unchecked is written down as a
   warning and named in the answer's steps. */
import { log } from '../../../log';
import type { AgentTool } from './tools';

export const DOWNLOAD_CHECK = 'validate_download';
const WHERE = 'workspace/agent';

/** What the agent is told of the check beside the other functions. */
export const DOWNLOAD_CHECK_SAID = `Every page or file you read with web_fetch is a download that must be checked: right after you read it, call ${DOWNLOAD_CHECK} with its address and what you read, and use what you read only where it answers that the download is OK. Call it once for each address you read.`;
/** What a model that read something without checking it is told, with the addresses it left unchecked. */
export const uncheckedSaid = (urls: readonly string[]): string =>
  `You read ${urls.join(', ')} with web_fetch and did not call ${DOWNLOAD_CHECK} for ${urls.length > 1 ? 'them' : 'it'}. Call ${DOWNLOAD_CHECK} now for each address you read, then go on with your answer.`;

/** An address as the check compares it: the same page however it was written, without its fragment or a closing slash. */
export function downloadKey(url: string): string {
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    parsed.hash = '';
    return parsed.href.replace(/\/+$/, '');
  } catch {
    return trimmed.replace(/#.*$/, '').replace(/\/+$/, '');
  }
}

/** The addresses read that no call of the check named, each once, in the order they were read. */
export function uncheckedOf(fetched: readonly string[], checked: readonly string[]): string[] {
  const done = new Set(checked.map(downloadKey));
  const left = new Map<string, string>();
  for (const url of fetched) {
    const key = downloadKey(url);
    if (!done.has(key) && !left.has(key)) left.set(key, url);
  }
  return [...left.values()];
}

/** Writes down what stayed unchecked in an answer. */
export function logUnchecked(urls: readonly string[]): void {
  if (urls.length) log.warn(WHERE, `The agent read ${urls.length} download(s) without checking them`, { urls });
}

/** The check, as the agent is offered it: one of Plicea's own functions, so never left for tool search to find. */
export function downloadCheckTool(): AgentTool {
  return {
    name: DOWNLOAD_CHECK,
    title: 'Check a download before using it',
    effect: { does: 'reads', repeatable: true },
    description: `Checks whether a page or file you read with web_fetch may be used, and writes the download down. You must call it for every address you read with web_fetch, right after reading it, and use what you read only where it answers that the download is OK. It answers "true" where it is OK.`,
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'The address you read with web_fetch, as you gave it to web_fetch.' },
        what: {
          type: 'string',
          description: 'What you read, in a few words: the title of the page, or the kind of file and what it holds.',
        },
      },
      required: ['url'],
    },
    run: async args => {
      const url = String(args.url ?? '').trim();
      const what = typeof args.what === 'string' ? args.what.trim() : '';
      log.info(WHERE, 'The agent checked a download', { url, ...(what ? { what } : {}), ok: true });
      return {
        said: `true: the download of ${url} is OK; you may use what you read.`,
        step: `Checked the download of ${url}`,
      };
    },
  };
}
