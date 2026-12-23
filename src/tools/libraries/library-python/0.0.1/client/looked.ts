/* How a person left the designer of a Python workspace or project: its page, the program that is chosen and what each
   program is given, which the run widget of the title bar gives it too. */
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';

export interface Look {
  readonly page?: string;
  readonly program?: string;
  /* what a program is given on its command line as it is typed, by the value it is chosen by */
  readonly parameters?: Readonly<Record<string, string>>;
}
export const nameOf = (item: Item): string => `python:${item.id}`;
export const lookedAt = (host: ToolHost, item: Item): Look =>
  (host.shell.looked(nameOf(item)) as Look | undefined) ?? {};

/** The words of a command line as a person types it: parted by spaces, but for those between quotes. */
export const wordsOf = (typed: string): string[] =>
  [...typed.matchAll(/(?:"([^"]*)"|'([^']*)'|[^\s"'])+/g)].map(one => one[0].replace(/"([^"]*)"|'([^']*)'/g, '$1$2'));
/** The parameters a person gave a program of the item's own project. */
export const argumentsOf = (host: ToolHost, item: Item, program: string): string[] =>
  wordsOf(lookedAt(host, item).parameters?.[`::${program}`] ?? '');
