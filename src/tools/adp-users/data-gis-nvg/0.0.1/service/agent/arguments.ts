/* How the agent names an element of an NVG document, its symbol and what more it says of it. */
import type { AgentContext } from '../../../../../../core/platform/service/agent';
import { symbolRefused, symbolSetFor } from '../../format/symbol-set';
import { present } from '../../../../../../core/platform/present';
import { type Args, type Doc, elementAt } from './parts';
import { textArg } from '../../../../../../core/platform/service/agent-kit';
import { newShortGuid } from '../../../../../../core/platform/ids';
import { applied, escaped, inserted } from '../../format/write';
import { readable } from '../../format/edit';

/* a symbol as the agent gives it, refused where it is no scheme and code, or not of the document's symbol set (its
   entry's, else the tool's setting, else APP-6B: format/symbol-set.ts) */
export function symbolArg(value: string, context: AgentContext | undefined): string {
  const set = symbolSetFor(context?.keys, context?.settings);
  const found = /^([a-zA-Z0-9]+):(.+)$/.exec(value);
  if (!found) {
    throw new Error(`symbol is a scheme and a code of the document's symbol set, as ${EXAMPLE[set] ?? EXAMPLE.app6b}.`);
  }
  const wrong = symbolRefused(set, present(found[1], 'found[1]'), present(found[2], 'found[2]'));
  if (wrong) {
    throw new Error(`${wrong} find_symbols gives the code of a symbol in both sets.`);
  }
  return value;
}
const EXAMPLE: Readonly<Record<string, string>> = {
  app6b: 'app6b:SFGPUCI----D---',
  app6d: 'app6d:10031000001211000000',
};
/* the attributes every element may have that the agent gives: its uri, label and symbol; NVG needs a uri of every
   element it draws, so one is made where none is given */
export function namedAttributes(args: Args, context: AgentContext | undefined): string {
  const said: string[] = [];
  for (const name of ['uri', 'label', 'symbol'] as const) {
    const value = textArg(args, name, true) || (name === 'uri' ? `urn:plicea:${newShortGuid()}` : '');
    if (!value) {
      continue;
    }
    said.push(` ${name}="${escaped(name === 'symbol' ? symbolArg(value, context) : value)}"`);
  }
  return said.join('');
}
export const number = (value: number): string => String(Math.round(value * 1e7) / 1e7);

export const NAMED = {
  uri: { type: 'string', description: 'Its uri, which keys it; one is made where none is given.' },
  label: { type: 'string', description: 'Its label, shown beside it.' },
  symbol: {
    type: 'string',
    description:
      "Its symbol, as a scheme and a code, in the document's symbol set only: APP-6B where nothing else is said, app6b and a letter-based code of 15 characters (app6b:SFGPUCI----D---); or APP-6D where the document's entry (Symbol set) or the person's Settings of NATO Vector Graphics data say so, app6d and a numeric code of 20 digits (app6d:10031000001211000000). A symbol of the other set is refused. find_symbols gives the code of a symbol in both.",
  },
  into: { type: 'string', description: 'The key of the group (g or composite) it is added to; the root where none.' },
} as const;

/* adds an element of this XML into a group or the root, and says what it did */
export function added(
  before: Doc,
  xml: string,
  args: Args,
  what: string,
): { document: Doc; said: string; label: string } {
  const document = readable(before);
  const into = textArg(args, 'into', true);
  if (into) {
    elementAt(document, into);
  }
  return {
    document: applied(before, inserted(document, xml, into || undefined)),
    said: `Added ${what}.`,
    label: 'Add element',
  };
}
