import type { Thread, Message } from '../format/read';
import type { RefObject } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { type VNode, h } from 'preact';
import { draw, type Tool, type ToolHost, type Item, follow } from '../../../../../core/client/common/tool/kit';
import { chosenOf, type ClaudeProjectDocument, type ChosenProject } from '../document';
import { keySet, sourceOf } from './tool-settings';
import type { Window, Usage, NoUsage } from '../format/read';
import { whenOf } from './rows';
import { type Reading, readingOf, closeReading, send } from './live';
import { useRef, useEffect, useState } from 'preact/hooks';
import { followOf } from './links';

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith =
  ({ ProjectView }: { ProjectView: (props: ProjectProps) => VNode }): Tool =>
  (area, item, host) => {
    const doc = host.hierarchy.doc<ClaudeProjectDocument>(item);
    if (doc === undefined) {
      host.shell.waiting(area, item);
      return;
    }
    draw(
      area,
      h(ProjectView, {
        key: item.id,
        host,
        item,
        chosen: chosenOf(typeof doc === 'string' ? doc : ''),
        keySet: keySet(host),
        source: sourceOf(host),
      }),
    );
  };

export interface ProjectProps {
  readonly host: ToolHost;
  readonly item: Item;
  readonly chosen: ChosenProject | null;
  readonly keySet: boolean;
  readonly source: string;
}

export const SOURCES: Readonly<Record<string, string>> = {
  local: 'Local Claude Code projects',
  compliance: 'Claude Compliance API',
  managed: 'Managed Agents sessions',
};

/* how wide the list of threads may be, and the name its width is kept under for the person, in this browser */
const LIST = { least: 160, most: 520, first: 260 };

export const WIDTH = 'claude-project-viewer.list';

/** The width of the list a person left it at, held within its bounds. */
export function listWidth(kept: unknown): number {
  return typeof kept === 'number' && Number.isFinite(kept)
    ? Math.round(Math.min(LIST.most, Math.max(LIST.least, kept)))
    : LIST.first;
}

/** One window of the plan as the prompt says it: "5-hour limit 42%, resets 16:00". */
export function windowText(label: string, window: Window | undefined): string {
  if (!window) {
    return '';
  }
  const resets = window.resets ? `, resets ${whenOf(window.resets)}` : '';
  return `${label} ${Math.round(window.used * 100)}%${resets}`;
}

export const usageText = (usage: Usage | NoUsage | undefined): string =>
  !usage
    ? ''
    : 'unread' in usage
      ? usage.unread
      : [windowText('5-hour limit', usage.fiveHour), windowText('Weekly limit', usage.week)]
          .filter(Boolean)
          .join(' · ');

/* what Conversation shows and what its events do, worked out before it is drawn */
export function useConversation({ host, item, reading }: { host: ToolHost; item: Item; reading: Reading }): {
  thread: Thread | undefined;
  said: { items: readonly Message[]; cursor: string } | undefined;
  end: RefObject<HTMLDivElement | null>;
  followLink: (address: string) => void;
  host: ToolHost;
  item: Item;
  reading: Reading;
} {
  const thread = reading.threads.find(one => one.id === reading.chosen);
  const said = reading.chosen ? reading.messages.get(reading.chosen) : undefined;
  const end = useRef<HTMLDivElement>(null);
  const count = said?.items.length ?? 0;
  /* a conversation that grows shows its newest message, as a chat does */
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [reading.chosen, count]);
  const followLink = followOf(host, item, reading);
  return { thread, said, end, followLink, host, item, reading };
}

/* what Shown shows and what its events do, worked out before it is drawn */
export function useShown({
  host,
  item,
  chosen,
  source,
}: {
  host: ToolHost;
  item: Item;
  chosen: ChosenProject;
  source: string;
}): {
  reading: Reading;
  width: number;
  grab: (event: PointerEvent) => void;
  host: ToolHost;
  item: Item;
  chosen: ChosenProject;
  source: string;
} {
  const reading = readingOf(host, item, chosen.id);
  useEffect(
    () => () => {
      closeReading(host, item);
    },
    [item.id],
  );
  const [width, setWidth] = useState(() => listWidth(host.shell.looked(WIDTH)));
  const grab = (event: PointerEvent): void => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    const from = width;
    let now = from;
    follow(event, event.currentTarget as HTMLElement, {
      move: dx => {
        setWidth((now = listWidth(from + dx)));
      },
      up: () => {
        host.shell.look(WIDTH, now);
      },
    });
  };
  return { reading, width, grab, host, item, chosen, source };
}

/* what Prompt shows and what its events do, worked out before it is drawn */
export function usePrompt({ host, item, reading }: { host: ToolHost; item: Item; reading: Reading }): {
  host: ToolHost;
  reading: Reading;
  text: string;
  setText: Dispatch<StateUpdater<string>>;
  go: () => Promise<void>;
  usage: string;
} {
  const [text, setText] = useState('');
  const go = async (): Promise<void> => {
    if (await send(host, item, reading, text)) {
      setText('');
    }
  };
  const usage = usageText(reading.usage);
  return { host, reading, text, setText, go, usage };
}
