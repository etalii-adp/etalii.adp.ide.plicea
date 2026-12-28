/* What the page keeps of each language: its marks, its state and what the status bar says of it. */
import type { Item, MenuEntry, PageReach, ServingTool } from '../../../../../core/client/common/tool/kit';
import type { LanguageMark, LanguageStateOf } from '../served';
import { page } from './reach';

/* how long the text of a file waits before it is told on, so that typing tells it once */
export const TOLD_MS = 150;
/* the most text of one file that is told: a larger file gets no help */
export const MOST_TEXT = 2_000_000;
/* how long a file that no longer shows is kept open for its language service */
const KEPT_MS = 5 * 60_000;

interface Shown {
  readonly item: Item;
  readonly by: ServingTool;
  text: string;
  version: number;
  /* the count of the text the service was told, 0 before it was told any */
  told: number;
  timer?: ReturnType<typeof setTimeout> | undefined;
  seen: number;
}
export const shown = new Map<string, Shown>();
export const marks = new Map<string, readonly LanguageMark[]>();
/* how each language's service is, by the type of its tool, as far as it was asked or told */
export const states = new Map<string, LanguageStateOf>();
export const followed = new Set<string>();

/** The tool that serves a file, by the file's address: the one with the longest ending the address ends in. */
export function servedBy(serving: readonly ServingTool[], address: string): ServingTool | undefined {
  const name = address.toLowerCase();
  let best: { tool: ServingTool; length: number } | undefined;
  for (const tool of serving) {
    for (const ending of tool.serves) {
      if (name.endsWith(ending.toLowerCase()) && (!best || ending.length > best.length)) {
        best = { tool, length: ending.length };
      }
    }
  }
  return best?.tool;
}
export const serverOf = (address: string): ServingTool | undefined => {
  const reach = page();
  return reach ? servedBy(reach.serving(), address) : undefined;
};

/* the item of the file of each language that showed last, by the type of its tool: what is asked of a language as a
   whole (how it is, to start again, whether its project is trusted) is asked for that item */
export const lastOf = new Map<string, Item>();
/* The item a language's service is asked for. A language service is of the folder its files are checked out in: the
   project's, or the one a link to a repository leads to, and the service learns which from the item of the call
   (ToolServiceHost.where). So a call about a file is made for the file's own item, never for the project's root, or
   a file under a link would be named to its language service by a path nothing is at. */
export const itemOf = (reach: PageReach, by: ServingTool, item?: Item): string =>
  owner(item ?? lastOf.get(by.tool))?.id ?? reach.model.root().id;
/* a file of the File System view is no item of the project: the item it belongs to is asked for it */
const owner = (item?: Item): Item | undefined => (item?.pseudo && item.parent ? owner(item.parent) : item);

/* asks a language tool's service, for the item of a file or the one that showed last: nothing where it refuses, as
   when the tool is switched off */
export async function ask<R>(
  reach: PageReach,
  by: ServingTool,
  name: string,
  args: Record<string, unknown>,
  item?: Item,
): Promise<R | undefined> {
  try {
    return await reach.project().tools.call<R>(itemOf(reach, by, item), name, args, by.tool);
  } catch {
    return undefined;
  }
}

/* tells the files that have not shown for a while as closed */
export function sweep(reach: PageReach): void {
  const now = Date.now();
  for (const [address, one] of shown) {
    if (now - one.seen > KEPT_MS && !one.timer) {
      shown.delete(address);
      void ask(reach, one.by, 'closed', { file: address }, one.item);
    }
  }
}

const WORDS: Readonly<Record<LanguageStateOf['state'], string>> = {
  'not-installed': 'not installed',
  off: 'off',
  untrusted: 'not trusted',
  starting: 'starting',
  running: '',
  resting: '',
  stopped: 'stopped',
};
const megabytes = (bytes: number): string => `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`;

/** What the status bar says of a language that is not served where this Plicea runs. */
export function elsewhereSaid(by: ServingTool): { text: string; title: string; menu: () => MenuEntry[] } {
  const how = 'Its language service is a program, which needs Plicea on your own computer.';
  return {
    text: `${by.label}: needs Plicea on your own computer`,
    title: `${by.label}. ${how}`,
    menu: () => [{ label: how, disabled: true }],
  };
}

/** What the status bar says of a language, and the lines of its menu. */
export function statusOf(
  by: ServingTool,
  state: LanguageStateOf | undefined,
  does: { restart: () => void; settings: () => void; trust: (trusted: boolean) => void },
): { text: string; title: string; menu: () => MenuEntry[] } {
  const word = state ? WORDS[state.state] : '';
  const how = state
    ? state.state === 'running'
      ? 'Its language service runs.'
      : state.state === 'resting'
        ? 'Its language service starts when it is needed.'
        : (state.why ?? `Its language service is ${word}.`)
    : 'Its language service was not asked yet.';
  return {
    text: word ? `${by.label}: ${word}` : by.label,
    title: `${by.label}. ${how}`,
    menu: () => [
      { label: how, disabled: true },
      ...(state?.version ? [{ label: `Version ${state.version}`, disabled: true }] : []),
      ...(state?.memory ? [{ label: `Uses ${megabytes(state.memory)} of memory`, disabled: true }] : []),
      { label: 'Restart', icon: 'refresh', disabled: !state || state.state === 'off', action: does.restart },
      /* of a language whose service can run code of the project: the person's answer, which they can change here */
      ...(state?.trust && state.trust !== 'trusted'
        ? [
            {
              label: 'Trust Project',
              icon: 'shield',
              action: () => {
                does.trust(true);
              },
            },
          ]
        : []),
      ...(state?.trust === 'trusted'
        ? [
            {
              label: 'Stop Trusting Project',
              icon: 'shield',
              action: () => {
                does.trust(false);
              },
            },
          ]
        : []),
      { label: 'Tool Settings', icon: 'settings', action: does.settings },
    ],
  };
}
