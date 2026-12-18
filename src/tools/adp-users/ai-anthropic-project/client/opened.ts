import { type VNode, h } from 'preact';
import { draw, type Tool, type ToolHost, type Item } from '../../../../core/client/common/tool/kit';
import { chosenOf, type ClaudeProjectDocument, type ChosenProject } from '../document';
import { keySet, sourceOf } from './tool-settings';
import type { Window, Usage, NoUsage } from '../format/read';
import { whenOf } from './rows';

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
  if (!window) return '';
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
