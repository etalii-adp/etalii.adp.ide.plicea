/* What a website bookmark offers the agent a person set (src/core/platform/service/agent.ts): the address of the
   website it shows, and the functions that set another address and clear it. An address is held to what the
   Properties take before it is written: a web address of https or http. Nothing here reads a disk or the website. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import { urlFault, urlOf, useOf, withUrl, type BookmarkDocument } from '../../document';
import { meta } from './meta';

type Doc = BookmarkDocument;

/* What the agent is told of the document: the website it shows, or why it shows none. */
export function describe(doc: Doc): string {
  const url = urlOf(doc);
  if (!url) {
    return 'It shows no website yet: no address was entered.';
  }
  const fault = urlFault(url);
  if (fault) {
    return `Its URL ${fault}.`;
  }
  return useOf(url) === 'shown'
    ? `It shows the website ${url}.`
    : `It names the website ${url}, which is not https: Plicea does not show it, a browser opens it.`;
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'set_url',
    'Sets the address of the website the bookmark shows: a web address that starts with https:// (or http://, which only a browser opens).',
    {
      url: {
        type: 'string',
        minLength: 8,
        maxLength: 2048,
        description: 'The address of the website, as https://example.org/page.',
      },
    },
    ['url'],
    (before, args) => {
      const url = textArg(args, 'url').trim();
      const fault = urlFault(url);
      if (fault) {
        throw new Error(`The URL ${fault}.`);
      }
      return { document: withUrl(before, url), said: `It shows ${url}.`, label: 'Set URL' };
    },
  ),
  fn('clear_url', 'Clears the address: the bookmark shows no website until another is entered.', {}, [], before => ({
    document: withUrl(before, ''),
    said: 'It shows no website.',
    label: 'Clear URL',
  })),
];

export const agent: AgentForm<Doc> = {
  name: 'bookmark',
  about:
    'A website bookmark is a .url file, an Internet Shortcut, that names the address of one website, which Plicea shows as the document. Set the address with set_url; Plicea shows https websites; the desktop app shows every one of them, and in a browser a website that refuses to be shown inside another page stays empty there and is opened in the browser instead.',
  read: source => source,
  write: doc => doc,
  describe,
  functions: withMeta(functions, meta),
};
